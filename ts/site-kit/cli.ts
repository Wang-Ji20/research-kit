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

import { parseArgs } from 'node:util';
import { DEFAULT_CONFIG, loadConfig, workPaths } from './shared/config.js';
import { buildPlain } from './fallback/build.js';
import { checkParity } from './fallback/parity.js';
import { deploy } from './gate/deploy.js';
import { serveGated } from './gate/serve-node.js';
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
  serve          the Starlight build behind the gate (needs AUTH_TOKEN)
  serve-plain    the fallback build behind the gate (needs AUTH_TOKEN)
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

async function check(config: SiteConfig): Promise<number> {
  const paths = workPaths(config);
  await buildStarlight(config);
  buildPlain(config);
  const { checkTheme } = await import('./adapter/theme-check.js');
  const parity = checkParity(paths.dist, paths.distPlain);
  const theme = checkTheme(paths.dist);
  return parity === 0 && theme === 0 ? 0 : 1;
}

async function dev(config: SiteConfig): Promise<number> {
  const astro = await import('astro');
  const astroConfig = await starlightConfig(config);
  await astro.dev(astroConfig);
  return 0;
}

async function preview(config: SiteConfig): Promise<number> {
  const astro = await import('astro');
  const astroConfig = await starlightConfig(config);
  await astro.build(astroConfig);
  await astro.preview(astroConfig);
  return 0;
}

function serve(folder: string, port: number): number {
  const token = (process.env.AUTH_TOKEN ?? '').trim();
  if (token === '') {
    console.error('serve: set AUTH_TOKEN, the access token readers type in; use a long random string');
    return 1;
  }
  serveGated(folder, port, token);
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
    case 'build': return buildStarlight(config);
    case 'build-plain': buildPlain(config); return 0;
    case 'check': return check(config);
    case 'dev': return dev(config);
    case 'preview': return preview(config);
    case 'serve': return serve(paths.dist, port);
    case 'serve-plain': return serve(paths.distPlain, port);
    case 'deploy': return deploy(config, paths.dist, extra);
    case 'deploy-plain': return deploy(config, paths.distPlain, extra);
  }
}

process.exitCode = await main();
