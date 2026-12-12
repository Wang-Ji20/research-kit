// The spec runner, in both renderers: each runnable test under a spec rule (core/evidence.ts)
// gets an "Edit and run" button. It turns the test's code into an editor; Run loads Pyodide
// (CPython compiled to WebAssembly) from the release the site config names, writes the project's
// sources into its file system and runs the edited test through pytest there
// (shared/spec-runner.py). Each case's line then shows the browser's outcome. Pyodide loads only on
// the first Run, so pages stay fast. Without this script, or offline, the page stays as built: the
// test's code and each case's outcome from the project's own test run.
// A module, so its names stay its own.
import type { TestSource } from '../core/evidence.js';
import type { RunnerData } from './runner-files.js';

/** The part of Pyodide's API the runner uses. */
type Pyodide = {
  loadPackage(names: string[]): Promise<void>;
  FS: { mkdirTree(path: string): void; writeFile(path: string, data: string): void };
  runPython(code: string): unknown;
  globals: { get(name: string): (...args: unknown[]) => unknown };
};

type LoadPyodide = (options: { indexURL: string }) => Promise<Pyodide>;

/** One case as spec-runner.py's run_test returns it. */
type CaseResult = { node: string; outcome: string; text: string };

const ROOT = '/home/pyodide/spec';
// shared/urls.ts's KIT_PREFIX, written out: urls.ts imports core/, which the fallback does not serve.
const KIT_PREFIX = '/_kit/';
const blocks = document.querySelectorAll<HTMLElement>('.evidence[data-runnable]');
let runnerData: Promise<RunnerData> | null = null;
let python: Promise<Pyodide> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.append(script);
  });
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not load ${url}: ${response.status}`);
  return response.text();
}

async function loadRunnerData(): Promise<RunnerData> {
  const text = await fetchText(`${KIT_PREFIX}spec-runner.json`);
  return JSON.parse(text);
}

/** Loads Pyodide and its packages, writes the sources and defines run_test. Runs once per page. */
async function startPython(data: RunnerData): Promise<Pyodide> {
  await loadScript(`${data.pyodide}pyodide.js`);
  const load = (window as unknown as { loadPyodide: LoadPyodide }).loadPyodide;
  const pyodide = await load({ indexURL: data.pyodide });
  await pyodide.loadPackage(data.packages);
  for (const [path, source] of Object.entries(data.files)) {
    const target = `${ROOT}/${path}`;
    pyodide.FS.mkdirTree(target.slice(0, target.lastIndexOf('/')));
    pyodide.FS.writeFile(target, source);
  }
  const runner = await fetchText(`${KIT_PREFIX}spec-runner.py`);
  pyodide.runPython(runner);
  return pyodide;
}

/** The rendered code block of a test: the first block before its results list. */
function codeBlockOf(block: HTMLElement): HTMLElement | null {
  return block.querySelector<HTMLElement>('.expressive-code, pre');
}

function editorFor(source: string): HTMLTextAreaElement {
  const editor = document.createElement('textarea');
  editor.className = 'evidence-editor';
  editor.value = source;
  editor.spellcheck = false;
  editor.rows = source.split('\n').length + 1;
  return editor;
}

/** A case's name from its pytest ID: the part in brackets, or the test function's name. */
function caseName(node: string): string {
  const open = node.indexOf('[');
  if (open >= 0) return node.slice(open + 1, -1);
  return node.slice(node.lastIndexOf(':') + 1);
}

/** Sets one case's line to the browser's outcome, with the message of a failure under it. */
function showCase(item: HTMLLIElement, result: CaseResult | undefined): void {
  item.querySelector('.evidence-detail')?.remove();
  const mark = item.querySelector<HTMLElement>('.evidence-mark');
  if (mark === null) return;
  if (result === undefined) {
    item.className = 'evidence-fail';
    mark.textContent = '– not run:';
    return;
  }
  const passed = result.outcome === 'passed';
  item.className = passed ? 'evidence-pass' : 'evidence-fail';
  mark.textContent = passed ? '✓' : `✗ ${result.outcome}:`;
  if (passed || result.text === '') return;
  const detail = document.createElement('pre');
  detail.className = 'evidence-detail';
  detail.textContent = result.text;
  item.append(detail);
}

/**
 * Shows the browser's outcomes in the case lines. A case the edit added gets a line of its own,
 * marked as added; a recorded case the edited test no longer has shows as not run.
 */
function showResults(block: HTMLElement, results: CaseResult[]): void {
  const list = block.querySelector<HTMLUListElement>('.evidence-results');
  if (list === null) return;
  for (const added of list.querySelectorAll('li[data-added]')) added.remove();
  const byNode = new Map(results.map((result) => [result.node, result]));
  const recorded = [...list.querySelectorAll<HTMLLIElement>('li[data-node]')];
  for (const item of recorded) showCase(item, byNode.get(item.dataset.node ?? ''));
  const known = new Set(recorded.map((item) => item.dataset.node));
  for (const result of results.filter((one) => !known.has(one.node))) {
    const item = document.createElement('li');
    item.dataset.node = result.node;
    item.dataset.added = '';
    const mark = document.createElement('span');
    mark.className = 'evidence-mark';
    item.append(mark, ` ${caseName(result.node)} (added)`);
    showCase(item, result);
    list.append(item);
  }
}

async function run(block: HTMLElement, test: TestSource, editor: HTMLTextAreaElement, status: HTMLElement, button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  status.textContent = python === null ? 'loading Python…' : 'running…';
  try {
    runnerData ??= loadRunnerData();
    const data = await runnerData;
    python ??= startPython(data);
    const pyodide = await python;
    status.textContent = 'running…';
    const runTest = pyodide.globals.get('run_test');
    const text = runTest(test.file, test.function, test.source, `${editor.value}\n`);
    const results: CaseResult[] = JSON.parse(String(text));
    showResults(block, results);
    const failed = results.filter((result) => result.outcome !== 'passed').length;
    status.textContent = `ran in the browser: ${results.length - failed} passed, ${failed} not`;
  } catch (error) {
    python = null;
    status.textContent = `could not run: ${String(error)}`;
  } finally {
    button.disabled = false;
  }
}

function button(label: string): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'evidence-run';
  element.textContent = label;
  return element;
}

/** Swaps the test's code block for an editor with Run and Reset. */
async function edit(block: HTMLElement, start: HTMLButtonElement): Promise<void> {
  runnerData ??= loadRunnerData();
  const data = await runnerData;
  const test = data.tests[block.dataset.test ?? ''];
  const code = codeBlockOf(block);
  if (test === undefined || code === null) return;
  const editor = editorFor(test.source.trimEnd());
  const runButton = button('Run');
  const resetButton = button('Reset');
  const status = document.createElement('span');
  status.className = 'evidence-status';
  const bar = document.createElement('div');
  bar.className = 'evidence-bar';
  bar.append(runButton, resetButton, status);
  code.replaceWith(editor);
  start.replaceWith(bar);
  runButton.addEventListener('click', () => {
    void run(block, test, editor, status, runButton);
  });
  resetButton.addEventListener('click', () => {
    editor.value = test.source.trimEnd();
  });
}

/** Adds the "Edit and run" button after a runnable test's code. */
function enhance(block: HTMLElement): void {
  const code = codeBlockOf(block);
  if (code === null) return;
  const start = button('Edit and run');
  code.after(start);
  start.addEventListener('click', () => {
    void edit(block, start);
  });
}

for (const block of blocks) enhance(block);
