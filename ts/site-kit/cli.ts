#!/usr/bin/env node
/**
 * The site-kit command. Run it in a project's folder; it reads the project's site config
 * (`site.config.mjs`, or the file `--config` names) and writes only to `.site-kit/` next to it.
 *
 *     site-kit <command> [--config <file>] [--port <port>] [--dry-run]
 *
 * The Starlight commands load Astro only when they run, so `build-plain`, `serve-plain` and
 * `serve` need nothing but Node and the kit's own files. README.md lists every command.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ruleIdProblems, runnerProblems } from './core/evidence.js';
import { brokenLinks } from './core/link-check.js';
import { DEFAULT_CONFIG, loadConfig, workPaths } from './shared/config.js';
import { buildPlain } from './fallback/build.js';
import { listDocFiles, readEvidence } from './shared/docs-source.js';
import { checkParity } from './fallback/parity.js';
import { gate } from '../gate/gate.js';
import { serveHandler, staticFiles } from '../serve/serve.js';
import { deploy } from './deploy/deploy.js';
import type { AstroInlineConfig } from 'astro';
import type { SiteConfig } from './shared/config.js';

const COMMANDS = ['build', 'build-plain', 'check', 'dev', 'preview', 'serve', 'serve-plain', 'deploy', 'deploy-plain'] as const;
type Command = (typeof COMMANDS)[number];

function isCommand(word: string | undefined): word is Command {
  return COMMANDS.some((command) => command === word);
}
const USAGE = `usage: site-kit <command> [--config <file>] [--port <port>] [--dry-run]

  build          Starlight site into .site-kit/dist/
  build-plain    plain-HTML fallback into .site-kit/dist-plain/ (Node only)
  check          both builds, then compare them and check the theme
  dev            Starlight dev server with live reload, no gate
  preview        Starlight build, served without the gate
  serve          the Starlight build, behind the gate unless the config says gate: false
  serve-plain    the fallback build, the same way (the gate needs AUTH_TOKEN)
  deploy         the Starlight build to the config's Cloudflare Worker
  deploy-plain   the fallback build to the config's Cloudflare Worker`;

/** Writes the Starlight project and returns its Astro config. */
async function starlightConfig(config: SiteConfig): Promise<AstroInlineConfig> {
  const { syncDocs } = await import('./adapter/sync-docs.js');
  const { astroConfigOf } = await import('./adapter/astro-config.js');
  syncDocs(config);
  return astroConfigOf(config);
}

async function buildStarlight(config: SiteConfig): Promise<number> {
  const astro = await import('astro');
  const astroConfig = await starlightConfig(config);
  await astro.build(astroConfig);
  return 0;
}

/**
 * The spec's rule IDs against the tests', and the runnable code's imports against the runner's
 * packages (core/evidence.ts); 0 when all agree or there is no evidence file.
 */
function checkEvidence(config: SiteConfig): number {
  const evidence = readEvidence(config);
  if (evidence === null) return 0;
  const paths = listDocFiles(config);
  const docPaths = paths.filter((path) => path.endsWith('.md'));
  const texts = docPaths.map((path) => readFileSync(join(config.docsDir, path), 'utf8'));
  const bodies = Object.fromEntries(docPaths.map((path, i) => [path, texts[i]]));
  const idProblems = ruleIdProblems(bodies, evidence);
  const packages = config.runner === null ? null : config.runner.packages;
  const runProblems = runnerProblems(evidence, packages);
  const problems = [...idProblems, ...runProblems];
  for (const problem of problems) console.error(`evidence: ${problem}`);
  if (problems.length === 0) console.log(`evidence: ${evidence.cases.length} cases agree with the spec`);
  return problems.length === 0 ? 0 : 1;
}

/** Broken relative links and anchors in the docs (core/link-check.ts); 0 when there are none. */
function checkLinks(config: SiteConfig): number {
  const docPaths = listDocFiles(config).filter((path) => path.endsWith('.md'));
  const texts = Object.fromEntries(docPaths.map((path) => [path, readFileSync(join(config.docsDir, path), 'utf8')]));
  const exists = (path: string) => existsSync(join(config.docsDir, path));
  const problems = brokenLinks(texts, exists);
  for (const problem of problems) console.error(`links: ${problem}`);
  if (problems.length === 0) console.log(`links: every relative link in ${docPaths.length} docs resolves`);
  return problems.length === 0 ? 0 : 1;
}

async function check(config: SiteConfig): Promise<number> {
  const paths = workPaths(config);
  await buildStarlight(config);
  buildPlain(config);
  const { checkTheme } = await import('./adapter/theme-check.js');
  const parity = checkParity(paths.dist, paths.distPlain);
  const theme = checkTheme(paths.dist);
  const evidence = checkEvidence(config);
  const links = checkLinks(config);
  return parity === 0 && theme === 0 && evidence === 0 && links === 0 ? 0 : 1;
}

async function preview(config: SiteConfig): Promise<number> {
  const astro = await import('astro');
  const astroConfig = await starlightConfig(config);
  await astro.build(astroConfig);
  await astro.preview(astroConfig);
  return 0;
}

/** Says once that the site is public, so that turning the gate off is never silent. */
function notePublic(config: SiteConfig): void {
  if (!config.gate) console.log('public site: no gate (the site config says gate: false)');
}

function serve(config: SiteConfig, folder: string, port: number): number {
  const files = staticFiles(folder);
  if (!config.gate) {
    notePublic(config);
    serveHandler(files, port, `public ${folder}`);
    return 0;
  }
  const token = (process.env.AUTH_TOKEN ?? '').trim();
  if (token === '') {
    console.error('serve: set AUTH_TOKEN, the access token readers type in; use a long random string');
    return 1;
  }
  const gated = (request: Request): Promise<Response> => gate(request, { token }, files);
  serveHandler(gated, port, `gated ${folder}`);
  return 0;
}

async function main(): Promise<number> {
  const options = {
    config: { type: 'string', default: DEFAULT_CONFIG },
    port: { type: 'string', default: '8787' },
    'dry-run': { type: 'boolean', default: false },
  } as const;
  const { values, positionals } = parseArgs({ options, allowPositionals: true });
  const [command] = positionals;
  if (!isCommand(command)) {
    console.error(USAGE);
    return 1;
  }
  const config = await loadConfig(values.config);
  const paths = workPaths(config);
  const port = Number(values.port);
  const extra = values['dry-run'] ? ['--dry-run'] : [];
  switch (command) {
    case 'build': notePublic(config); return buildStarlight(config);
    case 'build-plain': notePublic(config); buildPlain(config); return 0;
    case 'check': return check(config);
    case 'dev': {
      const { dev } = await import('./adapter/dev.js');
      await dev(config, values.config);
      return 0;
    }
    case 'preview': return preview(config);
    case 'serve': return serve(config, paths.dist, port);
    case 'serve-plain': return serve(config, paths.distPlain, port);
    case 'deploy': notePublic(config); return deploy(config, paths.dist, extra);
    case 'deploy-plain': notePublic(config); return deploy(config, paths.distPlain, extra);
  }
}

process.exitCode = await main();
