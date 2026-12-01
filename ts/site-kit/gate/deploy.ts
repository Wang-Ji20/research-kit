/**
 * Deploys a build behind the gate as the Cloudflare Worker the site config names (`worker`), so
 * two projects never deploy over each other. `site-kit deploy` and `site-kit deploy-plain` run it.
 *
 * It writes the wrangler config `.site-kit/wrangler.json` in the project, then runs the
 * project's own wrangler: the project installs wrangler itself, since only a project that
 * deploys to Cloudflare needs it. The config file stays, so `wrangler dev -c .site-kit/wrangler.json`
 * runs the Worker locally, and `wrangler secret put AUTH_TOKEN -c .site-kit/wrangler.json` sets
 * its token.
 *
 * This script reads the site config; the gate itself (gate.ts, worker.ts) reads nothing.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SiteConfig } from '../shared/config.js';

const WORKER = fileURLToPath(new URL('./worker.js', import.meta.url));

/** The wrangler config for one build folder of one site. */
function wranglerConfig(worker: string, folder: string): object {
  return {
    name: worker,
    main: WORKER,
    compatibility_date: '2026-10-06',
    assets: {
      directory: folder,
      binding: 'ASSETS',
      // Every request, pictures and search index included, passes the gate.
      run_worker_first: true,
      not_found_handling: '404-page',
    },
  };
}

/** The wrangler command the project installed, or undefined. Searched like a package. */
function projectWrangler(projectDir: string): string | undefined {
  const project = createRequire(join(projectDir, 'package.json'));
  // Null only for Node's own modules, such as 'fs'.
  const searched = project.resolve.paths('') ?? [];
  const bins = searched.map((folder) => join(folder, '.bin', 'wrangler'));
  return bins.find((bin) => existsSync(bin));
}

/**
 * Deploys the build in `folder` to the config's Worker. `extra` goes to wrangler, such as
 * --dry-run. Returns the exit code.
 */
export function deploy(config: SiteConfig, folder: string, extra: string[]): number {
  if (config.worker === null) {
    console.error('deploy: the site config has no `worker` field, the name of its Cloudflare Worker');
    return 1;
  }
  const wrangler = projectWrangler(dirname(config.work));
  if (wrangler === undefined) {
    console.error('deploy: wrangler not found; install it in the project, such as `pnpm add -D wrangler`');
    return 1;
  }
  const configPath = join(config.work, 'wrangler.json');
  const settings = wranglerConfig(config.worker, folder);
  mkdirSync(config.work, { recursive: true });
  writeFileSync(configPath, JSON.stringify(settings, null, 2));
  const args = ['deploy', '-c', configPath, ...extra];
  const result = spawnSync(wrangler, args, { stdio: 'inherit' });
  return result.status ?? 1;
}
