/**
 * Builds lib/, the folder the package runs from: tsc compiles the TypeScript, then this script
 * copies the files tsc does not handle (.astro components, CSS, browser scripts, vendored bundles
 * and their licenses). Node runs TypeScript only outside node_modules/, so an installed kit needs
 * lib/; a git install runs this through the `prepare` script.
 *
 *     node tools/build.ts
 */

import { spawnSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = fileURLToPath(new URL('..', import.meta.url));
const LIB = join(KIT, 'lib');
const FOLDERS = ['core', 'shared', 'adapter', 'fallback', 'gate'];
// tsc writes these; everything else in FOLDERS is copied as it is, but for local state such as
// wrangler's .wrangler/ folder.
const COMPILED = /\.ts$/;

function isCopied(path: string): boolean {
  const name = basename(path);
  return !COMPILED.test(name) && !name.startsWith('.');
}

function compile(): number {
  const kit = createRequire(join(KIT, 'package.json'));
  const typescript = kit.resolve('typescript/package.json');
  const tsc = join(dirname(typescript), 'bin', 'tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', KIT], { stdio: 'inherit' });
  return result.status ?? 1;
}

function main(): number {
  rmSync(LIB, { recursive: true, force: true });
  const status = compile();
  if (status !== 0) return status;
  for (const folder of FOLDERS) {
    const source = join(KIT, folder);
    const target = join(LIB, folder);
    cpSync(source, target, { recursive: true, filter: isCopied });
  }
  return 0;
}

process.exitCode = main();
