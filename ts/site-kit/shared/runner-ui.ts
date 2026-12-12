// The spec runner, in both renderers: each runnable row of an evidence table (core/evidence.ts)
// gets editable inputs and a Run button. The first Run loads Pyodide (CPython compiled to
// WebAssembly) from the release the site config names, writes the project's sources into its file
// system and runs the case through pytest there (shared/spec-runner.py). Pyodide loads only on a
// press of Run, so pages stay fast. Without this script, or offline, the table stays as built:
// each case with its inputs and its result from the project's own test run.
// A module, so its names stay its own.
import type { RunnerData } from './runner-files.js';

/** The part of Pyodide's API the runner uses. */
type Pyodide = {
  loadPackage(names: string[]): Promise<void>;
  FS: { mkdirTree(path: string): void; writeFile(path: string, data: string): void };
  runPython(code: string): unknown;
  globals: { get(name: string): (...args: unknown[]) => unknown };
};

type LoadPyodide = (options: { indexURL: string }) => Promise<Pyodide>;

/** What spec-runner.py's run_case returns. */
type CaseResult = { outcome: string; text: string };

const ROOT = '/home/pyodide/spec';
// shared/urls.ts's KIT_PREFIX, written out: urls.ts imports core/, which the fallback does not serve.
const KIT_PREFIX = '/_kit/';
const rows = document.querySelectorAll<HTMLTableRowElement>('table.evidence[data-runnable] tr[data-node]');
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

/** Loads Pyodide and its packages, writes the sources and defines run_case. Runs once per page. */
async function startPython(): Promise<Pyodide> {
  const dataText = await fetchText(`${KIT_PREFIX}spec-runner.json`);
  const data: RunnerData = JSON.parse(dataText);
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

function inputFor(name: string, value: string): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'evidence-input';
  const code = document.createElement('code');
  code.textContent = `${name} =`;
  const input = document.createElement('input');
  input.type = 'text';
  input.name = name;
  input.value = value;
  input.spellcheck = false;
  input.size = Math.max(4, value.length);
  label.append(code, input);
  return label;
}

function showResult(output: HTMLElement, result: CaseResult): void {
  const passed = result.outcome === 'passed';
  output.className = passed ? 'evidence-pass' : 'evidence-fail';
  output.textContent = passed ? '✓ passed' : `✗ ${result.outcome}`;
  if (result.text === '') return;
  const detail = document.createElement('pre');
  detail.className = 'evidence-detail';
  detail.textContent = result.text;
  output.append(detail);
}

async function run(row: HTMLTableRowElement, inputs: HTMLInputElement[], output: HTMLElement, button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  output.className = 'evidence-running';
  output.textContent = python === null ? 'loading Python…' : 'running…';
  try {
    python ??= startPython();
    const pyodide = await python;
    output.textContent = 'running…';
    const values = Object.fromEntries(inputs.map((input) => [input.name, input.value]));
    const runCase = pyodide.globals.get('run_case');
    const text = runCase(row.dataset.node, JSON.stringify(values));
    const result: CaseResult = JSON.parse(String(text));
    showResult(output, result);
  } catch (error) {
    python = null;
    showResult(output, { outcome: 'error', text: String(error) });
  } finally {
    button.disabled = false;
  }
}

/** Turns one row's inputs into fields and adds a Run button beside the recorded result. */
function enhance(row: HTMLTableRowElement): void {
  const params: Record<string, string> = JSON.parse(row.dataset.params ?? '{}');
  const inputsCell = row.cells[1];
  const resultCell = row.cells[2];
  const labels = Object.entries(params).map(([name, value]) => inputFor(name, value));
  inputsCell.replaceChildren(...labels);
  const inputs = labels.map((label) => label.querySelector('input') as HTMLInputElement);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'evidence-run';
  button.textContent = 'Run';
  const output = document.createElement('div');
  button.addEventListener('click', () => {
    void run(row, inputs, output, button);
  });
  resultCell.append(button, output);
}

for (const row of rows) enhance(row);
