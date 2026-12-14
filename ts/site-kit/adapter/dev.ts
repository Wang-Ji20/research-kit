/** Keep the generated Starlight project in step with the project's own files. */
import { copyFileSync, watch, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { dev as startAstro } from 'astro';
import { loadConfig, workPaths } from '../shared/config.js';
import { readDocs } from '../shared/docs-source.js';
import { astroConfigOf } from './astro-config.js';
import { contentPathOf, pageText, syncDocs } from './sync-docs.js';
import type { SiteConfig } from '../shared/config.js';
import type { DocsSource } from '../shared/docs-source.js';

/** Astro captures navigation, links and glossary rules at startup. */
export function needsRestart(before: DocsSource, after: DocsSource): boolean {
  const { docs: oldDocs, ...oldIndex } = before;
  const { docs: newDocs, ...newIndex } = after;
  return !isDeepStrictEqual(oldIndex, newIndex);
}

async function start(config: SiteConfig, source: DocsSource) {
  syncDocs(config, source);
  const options = astroConfigOf(config);
  let reload = () => {};
  options.integrations!.push({
    name: 'site-kit-reload',
    hooks: {
      'astro:server:setup': ({ server }) => {
        reload = () => server.ws.send({ type: 'full-reload' });
      },
    },
  });
  const server = await startAstro(options);
  return { server, reload };
}

/** Only write changed pages. Astro watches those writes. Dashboard data and images
 * can change without a page write, so ask the browser to reload them explicitly. */
export function syncChanges(config: SiteConfig, before: DocsSource, after: DocsSource, changes: Set<string>) {
  const paths = workPaths(config);
  const old = new Map(before.docs.map(doc => [doc.path, doc.body]));
  for (const doc of after.docs) {
    if (old.get(doc.path) === doc.body) continue;
    const output = contentPathOf(doc.path);
    const target = join(paths.content, output);
    const text = pageText(doc);
    writeFileSync(target, text);
  }
  let reload = false;
  for (const asset of after.assets) {
    const input = join(config.docsDir, asset);
    if (!changes.has(input)) continue;
    const target = join(paths.public, '_docs', asset);
    copyFileSync(input, target);
    reload = true;
  }
  return reload;
}

export function watchInputs(config: SiteConfig, file: string, changed: (path: string) => void) {
  const docs = watch(config.docsDir, { recursive: true }, (_, name) => {
    if (name !== null) changed(join(config.docsDir, name));
  });
  // Watch the directory so an editor can replace the config with a new inode.
  const settings = watch(dirname(file), (_, name) => {
    if (name !== null && join(dirname(file), name) === file) changed(file);
  });
  return () => { docs.close(); settings.close(); };
}

export async function dev(initial: SiteConfig, path: string): Promise<void> {
  const file = resolve(path);
  let config = initial;
  let revision = 0;
  let source = readDocs(config);
  let running: Awaited<ReturnType<typeof start>> | undefined;
  const pending = new Set<string>();
  let timer: NodeJS.Timeout;
  let queue: Promise<void>;

  async function refresh() {
    if (!pending.size) return;
    const changes = new Set(pending);
    pending.clear();
    const settings = changes.has(file);
    const next = settings ? await loadConfig(file, ++revision) : config;
    // Keep commit dates for this session instead of spawning git per page on each save.
    const dates = settings ? undefined : new Map(source.docs.map(doc => [doc.path, doc.date]));
    const updated = readDocs(next, dates);
    if (!running || settings || needsRestart(source, updated)) {
      if (running) await running.server.stop();
      running = undefined;
      if (settings) {
        const close = watchInputs(next, file, changed);
        unwatch();
        unwatch = close;
        config = next;
      }
      running = await start(config, updated);
    } else {
      const reload = syncChanges(config, source, updated, changes);
      if (reload) running.reload();
    }
    source = updated;
  }

  function changed(input: string) {
    pending.add(input);
    clearTimeout(timer);
    timer = setTimeout(() => {
      queue = queue.then(refresh).catch((error) => console.error('site-kit dev:', error));
    }, 120);
  }

  let unwatch = watchInputs(config, file, changed);
  queue = start(config, source).then((active) => { running = active; });
  try {
    await queue;
  } catch (error) {
    unwatch();
    throw error;
  }
}
