/**
 * Spec evidence: the test cases that check each spec rule, shown beside the rule
 * (docs/design/doc-structure.md, "Spec rules and their evidence").
 *
 * A spec doc names a rule in a heading and points at its tests in a line of its own:
 *
 *     ## SCORE-2 · Timely reply
 *     A reply counts only when it falls within 5 seconds after the trigger.
 *     Evidence: [SCORE-2](../../../tests/test_timing.py)
 *
 * The project's test run writes every marked case to one JSON file (EvidenceFile). The site
 * replaces each Evidence line with a table of that rule's cases; on GitHub the link still opens
 * the test file.
 *
 * A runnable case can also run in the reader's browser (shared/runner-ui.ts): its row carries the
 * test's node ID and its inputs, and the file's `runner` part holds the source files the browser
 * needs and the outside packages they import.
 */

/** One test case for one rule. `params` holds each parameter as a Python literal; `node` is pytest's ID. */
export type EvidenceCase = {
  rule: string;
  runnable: boolean;
  test: string;
  node: string;
  id: string;
  params: Record<string, string>;
  outcome: string;
};

/**
 * What a runnable case needs in the browser: each source file by its path there (test files and
 * the project modules they import, as they were when the tests ran), and the outside packages
 * those files import, standard library left out.
 */
export type RunnerSources = { files: Record<string, string>; imports: string[] };

/** The evidence file: the commit the tests ran on, every marked case, and the runner's sources. */
export type EvidenceFile = { commit: string; cases: EvidenceCase[]; runner?: RunnerSources };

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

function inputsHtml(params: Record<string, string>): string {
  const names = Object.keys(params);
  const parts = names.map((name) => `<code>${escapeHtml(name)} = ${escapeHtml(params[name])}</code>`);
  return parts.join('<br>');
}

function rowHtml(one: EvidenceCase): string {
  const passed = one.outcome === 'passed';
  const mark = passed ? '✓ passed' : `✗ ${escapeHtml(one.outcome)}`;
  const cls = passed ? 'evidence-pass' : 'evidence-fail';
  const cells = [escapeHtml(one.id), inputsHtml(one.params), `<span class="${cls}">${mark}</span>`];
  const tds = cells.map((cell) => `<td>${cell}</td>`).join('');
  if (!one.runnable) return `<tr>${tds}</tr>`;
  const params = JSON.stringify(one.params);
  return `<tr data-node="${escapeHtml(one.node)}" data-params="${escapeHtml(params)}">${tds}</tr>`;
}

/**
 * The HTML that replaces a rule's Evidence line: a table of its cases, each with its
 * inputs and its result, and the test files and commit they come from. One line, so
 * Markdown keeps it as one HTML block.
 */
export function evidenceHtml(rule: string, cases: EvidenceCase[], commit: string): string {
  if (cases.length === 0) {
    return `<p class="evidence-missing" data-rule="${escapeHtml(rule)}">No test marks ${escapeHtml(rule)}.</p>`;
  }
  const tests = [...new Set(cases.map((one) => one.test))];
  const source = `${tests.map((test) => `<code>${escapeHtml(test)}</code>`).join(', ')} at <code>${escapeHtml(commit.slice(0, 12))}</code>`;
  const head = '<thead><tr><th>Case</th><th>Inputs</th><th>Result</th></tr></thead>';
  const rows = cases.map(rowHtml).join('');
  const caption = `<caption>${source}</caption>`;
  const runnable = cases.some((one) => one.runnable) ? ' data-runnable' : '';
  return `<table class="evidence" data-rule="${escapeHtml(rule)}"${runnable}>${caption}${head}<tbody>${rows}</tbody></table>`;
}

/** The doc's body with each Evidence line replaced by its rule's table. */
export function withEvidence(body: string, evidence: EvidenceFile): string {
  const byRule = casesByRule(evidence);
  return body.replace(EVIDENCE_LINE, (_line, rule: string) => {
    const cases = byRule.get(rule) ?? [];
    return evidenceHtml(rule, cases, evidence.commit);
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
