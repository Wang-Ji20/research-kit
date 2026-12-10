/**
 * Keeps the package's parts apart, so any of them can later move into a package of its own
 * (docs/design/shared-parts.md, "Packaging"):
 *
 * - a part imports another part only through that part's entry file, `<part>/<part>.ts`;
 * - gate imports nothing outside itself; serve imports only Node; filestore imports nothing but
 *   in its Node store, folder.ts; hf-proxy imports nothing; nothing imports site-kit.
 *
 * Runs on the TypeScript sources, so it needs no build: `node --test tools/parts.test.ts`.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PARTS = ['gate', 'serve', 'filestore', 'hf-proxy', 'site-kit'];
// Which parts each part may import, through their entry files.
const ALLOWED: Record<string, string[]> = { gate: [], serve: [], filestore: [], 'hf-proxy': [], 'site-kit': ['gate', 'serve'] };
// Packages a part may import by name. Tests may also use node:test and node:assert.
const PACKAGES: Record<string, RegExp> = {
  gate: /^node:(test|assert\/strict|assert)$/,
  serve: /^node:/,
  filestore: /^node:(test|assert\/strict|assert)$/,
  'hf-proxy': /^node:(test|assert\/strict|assert)$/,
  'site-kit': /./,
};
// Files that may import Node though their part may not: filestore's own Node store and the tests.
const NODE_FILES = /^filestore[/\\](folder\.ts|.*\.test\.ts)$/;
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm;

function sourcesOf(folder: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    const skipped = entry.name === 'node_modules' || entry.name === 'vendor' || entry.name.startsWith('.');
    if (skipped) continue;
    if (entry.isDirectory()) found.push(...sourcesOf(path));
    else if (/\.(ts|astro)$/.test(entry.name)) found.push(path);
  }
  return found;
}

/** The part a file belongs to, or null for a file outside every part. */
function partOf(path: string): string | null {
  const [first] = relative(ROOT, path).split(sep);
  return PARTS.includes(first) ? first : null;
}

/** Every rule an import in `file` breaks, one line each. */
function problemsIn(file: string): string[] {
  const part = partOf(file);
  if (part === null) return [];
  const text = readFileSync(file, 'utf8');
  const problems: string[] = [];
  for (const match of text.matchAll(IMPORT)) {
    const specifier = match[1];
    const where = `${relative(ROOT, file)} imports ${specifier}`;
    if (!specifier.startsWith('.')) {
      if (NODE_FILES.test(relative(ROOT, file)) && specifier.startsWith('node:')) continue;
      if (!PACKAGES[part].test(specifier)) problems.push(`${where}: ${part} may not import packages`);
      continue;
    }
    const target = resolve(dirname(file), specifier);
    const targetPart = partOf(target);
    if (targetPart === part) continue;
    const entry = targetPart === null ? '' : join(ROOT, targetPart, `${targetPart}.js`);
    const allowed = targetPart !== null && ALLOWED[part].includes(targetPart) && target === entry;
    if (!allowed) problems.push(`${where}: only the entry file of an allowed part`);
  }
  return problems;
}

test('each part imports other parts only through their entry files', () => {
  const files = PARTS.flatMap((part) => sourcesOf(join(ROOT, part)));
  const problems = files.flatMap(problemsIn);
  assert.deepEqual(problems, []);
});
