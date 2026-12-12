/**
 * The files the browser runner needs, written into a build: `_kit/spec-runner.json` (the Pyodide
 * release, its packages, the project's sources and each runnable test's code, from the evidence file) and
 * `_kit/spec-runner.py` (shared/spec-runner.py). Both builds call it; shared/runner-ui.ts reads them.
 */

import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasRunnable } from '../core/evidence.js';
import { KIT_PREFIX } from './urls.js';
import type { EvidenceFile, TestSource } from '../core/evidence.js';
import type { SiteConfig } from './config.js';

const RUNNER_PY = fileURLToPath(new URL('./spec-runner.py', import.meta.url));

/** What runner-ui.ts fetches: the Pyodide release and packages, the source files, each runnable test's code. */
export type RunnerData = { pyodide: string; packages: string[]; files: Record<string, string>; tests: Record<string, TestSource> };

/** Writes the runner's files under `out` when some case is runnable; returns whether it did. */
export function writeRunnerFiles(config: SiteConfig, evidence: EvidenceFile | null, out: string): boolean {
  if (evidence === null || config.runner === null || evidence.runner === undefined) return false;
  if (!hasRunnable(evidence)) return false;
  const folder = join(out, KIT_PREFIX);
  mkdirSync(folder, { recursive: true });
  const runnable = new Set(evidence.cases.filter((one) => one.runnable).map((one) => one.test));
  const tests = Object.fromEntries(Object.entries(evidence.tests).filter(([name]) => runnable.has(name)));
  const data: RunnerData = { pyodide: config.runner.pyodide, packages: config.runner.packages, files: evidence.runner.files, tests };
  writeFileSync(join(folder, 'spec-runner.json'), JSON.stringify(data));
  copyFileSync(RUNNER_PY, join(folder, 'spec-runner.py'));
  return true;
}
