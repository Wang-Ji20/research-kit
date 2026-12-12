/**
 * Spec evidence: the tests that check each spec rule, shown beside the rule
 * (docs/design/doc-structure.md, "Spec rules and their evidence").
 *
 * A spec doc names a rule in a heading and points at its tests in a line of its own:
 *
 *     ## SCORE-2 · Timely reply
 *     A reply counts only when it falls within 5 seconds after the trigger.
 *     Evidence: [SCORE-2](../../../tests/test_timing.py)
 *
 * The project's test run writes every marked case, and the code of each marked test function,
 * to one JSON file (EvidenceFile). The site replaces each Evidence line with the code of the
 * tests that mark that rule, each followed by the outcome of each of its cases; on GitHub the
 * link still opens the test file.
 *
 * A runnable test can also run in the reader's browser, with the reader's edits to its code
 * (shared/runner-ui.ts): the file's `runner` part holds the source files the browser needs and
 * the outside packages they import.
 */

/** One test case for one rule; `node` is pytest's ID, `test` the test function's. */
export type EvidenceCase = {
  rule: string;
  runnable: boolean;
  test: string;
  node: string;
  id: string;
  params: Record<string, string>;
  outcome: string;
};

/** A marked test function: its file, its name and its code, decorators included. */
export type TestSource = { file: string; function: string; source: string };

/**
 * What a runnable test needs in the browser: each source file by its path there (test files and
 * the project modules they import, as they were when the tests ran), and the outside packages
 * those files import, standard library left out.
 */
export type RunnerSources = { files: Record<string, string>; imports: string[] };

/** The evidence file: the commit the tests ran on, every marked case, each test's code, the runner's sources. */
export type EvidenceFile = { commit: string; cases: EvidenceCase[]; tests: Record<string, TestSource>; runner?: RunnerSources };

const RULE_ID = '[A-Z][A-Z0-9]*-\\d+';
const RULE_HEADING = new RegExp(`^#{2,3} (${RULE_ID}) · `, 'gm');
const EVIDENCE_LINE = new RegExp(`^Evidence: \\[(${RULE_ID})\\]\\([^)]*\\)[ \\t]*$`, 'gm');

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** The rule IDs a doc defines, one per heading `## ID · Name`, in order. */
export function ruleIdsOf(body: string): string[] {
  const matches = body.matchAll(RULE_HEADING);
  return [...matches].map((match) => match[1]);
}

/** The cases of each rule, in the file's order. */
export function casesByRule(evidence: EvidenceFile): Map<string, EvidenceCase[]> {
  const byRule = new Map<string, EvidenceCase[]>();
  for (const one of evidence.cases) {
    const list = byRule.get(one.rule) ?? [];
    list.push(one);
    byRule.set(one.rule, list);
  }
  return byRule;
}

/** A Markdown code fence longer than any run of backticks in the code. */
function fenceFor(code: string): string {
  let fence = '```';
  while (code.includes(fence)) fence += '`';
  return fence;
}

/** One line per case: its outcome and its description. One HTML line, so Markdown keeps it whole. */
function resultsHtml(cases: EvidenceCase[]): string {
  const items = cases.map((one) => {
    const passed = one.outcome === 'passed';
    const mark = passed ? '✓' : `✗ ${escapeHtml(one.outcome)}:`;
    const cls = passed ? 'evidence-pass' : 'evidence-fail';
    return `<li class="${cls}" data-node="${escapeHtml(one.node)}"><span class="evidence-mark">${mark}</span> ${escapeHtml(one.id)}</li>`;
  });
  return `<ul class="evidence-results">${items.join('')}</ul>`;
}

/** One test's block: its code as a Python code block, then its cases' outcomes, file and commit. */
function testMarkdown(rule: string, test: string, cases: EvidenceCase[], source: TestSource | undefined, commit: string): string {
  const runnable = cases.some((one) => one.runnable) ? ' data-runnable' : '';
  const open = `<div class="evidence" data-rule="${escapeHtml(rule)}" data-test="${escapeHtml(test)}"${runnable}>`;
  const file = source === undefined ? test : source.file;
  const where = `<p class="evidence-source"><code>${escapeHtml(file)}</code> at <code>${escapeHtml(commit.slice(0, 12))}</code></p>`;
  const tail = `${resultsHtml(cases)}${where}\n</div>`;
  if (source === undefined) return [open, '', tail].join('\n');
  const code = source.source.trimEnd();
  const fence = fenceFor(code);
  return [open, '', `${fence}python`, code, fence, '', tail].join('\n');
}

/**
 * The Markdown that replaces a rule's Evidence line: for each test that marks the rule, in the
 * evidence file's order, the test's code and the outcome of each of its cases.
 */
export function evidenceMarkdown(rule: string, cases: EvidenceCase[], tests: Record<string, TestSource>, commit: string): string {
  if (cases.length === 0) {
    return `<p class="evidence-missing" data-rule="${escapeHtml(rule)}">No test marks ${escapeHtml(rule)}.</p>`;
  }
  const names = [...new Set(cases.map((one) => one.test))];
  const blocks = names.map((name) => {
    const own = cases.filter((one) => one.test === name);
    return testMarkdown(rule, name, own, tests[name], commit);
  });
  return blocks.join('\n\n');
}

/** The doc's body with each Evidence line replaced by its rule's tests. */
export function withEvidence(body: string, evidence: EvidenceFile): string {
  const byRule = casesByRule(evidence);
  return body.replace(EVIDENCE_LINE, (_line, rule: string) => {
    const cases = byRule.get(rule) ?? [];
    return evidenceMarkdown(rule, cases, evidence.tests, evidence.commit);
  });
}

/** The rule IDs a doc's Evidence lines name, in order. */
export function evidenceIdsOf(body: string): string[] {
  const matches = body.matchAll(EVIDENCE_LINE);
  return [...matches].map((match) => match[1]);
}

/**
 * Mismatches between the docs and the tests: an Evidence line for a rule no test marks, and
 * a rule a test marks that no doc defines in a heading. A rule without an Evidence line needs
 * no test. `bodies` maps a doc's path to its text.
 */
export function ruleIdProblems(bodies: Record<string, string>, evidence: EvidenceFile): string[] {
  const marked = casesByRule(evidence);
  const defined = new Set<string>();
  const problems: string[] = [];
  for (const [doc, body] of Object.entries(bodies)) {
    for (const rule of ruleIdsOf(body)) defined.add(rule);
    for (const rule of evidenceIdsOf(body)) {
      if (!marked.has(rule)) problems.push(`${doc}: no test marks ${rule}`);
    }
  }
  for (const [rule, cases] of marked) {
    if (!defined.has(rule)) problems.push(`${cases[0].test}: marks ${rule}, which no doc defines`);
  }
  return problems;
}

/** True when some case can run in the browser. */
export function hasRunnable(evidence: EvidenceFile): boolean {
  return evidence.cases.some((one) => one.runnable);
}

/**
 * Problems that keep runnable cases from running in the browser: no runner in the site config,
 * no sources in the evidence file, or an outside package the runner does not load. `packages`
 * is the site config's runner packages, or null when it has no runner.
 */
export function runnerProblems(evidence: EvidenceFile, packages: string[] | null): string[] {
  if (!hasRunnable(evidence)) return [];
  if (packages === null) return ['runnable cases, but the site config has no runner'];
  if (evidence.runner === undefined) return ['runnable cases, but the evidence file has no runner sources'];
  const loaded = new Set(packages);
  const missing = evidence.runner.imports.filter((name) => !loaded.has(name));
  return missing.map((name) => `runnable code imports ${name}, which the runner does not load`);
}
