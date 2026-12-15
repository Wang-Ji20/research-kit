/**
 * Writes the Starlight project for one site into `.site-kit/astro/` in the project, so docs/
 * stays plain Markdown that reads well on GitHub and knows nothing about Starlight.
 *
 * Each doc gets Starlight frontmatter (its title) and loses its "# " heading, since Starlight
 * prints the title itself. README.md becomes the folder's index page.
 * Pictures go to public/_docs/, the logo and the spec runner's files to public/_kit/. It also writes
 * src/generated/docs-index.json (files, sidebar, titles, last commit dates, backlinks and
 * glossary entries and where each is linked, for the link and glossary plugins, the page title and footer, and the
 * dashboards), src/generated/sidebar.json (the core sidebar in Starlight's format),
 * src/generated/site-config.json (the resolved site config, for the dashboard pages,
 * which Astro bundles and so cannot load the config file themselves) and src/content.config.ts,
 * which hands Astro the kit's collection (adapter/content.ts). Run before every build.
 *
 * Astro and Starlight look up some packages from the Starlight project's folder, such as
 * Starlight's own 404 page, and the pages Astro renders import packages from `.site-kit/dist/`.
 * A package manager puts the kit's dependencies where only the kit finds them, so
 * `.site-kit/node_modules/`, above both, links each of them.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workPaths } from '../shared/config.js';
import { docRoute } from '../core/links.js';
import { readDocs, readEvidence } from '../shared/docs-source.js';
import { writeRunnerFiles } from '../shared/runner-files.js';
import { KIT_PREFIX, logoUrl } from '../shared/urls.js';
import type { GlossaryEntry } from '../core/glossary.js';
import { readmeOf } from '../core/sidebar.js';
import type { SidebarEntry } from '../core/sidebar.js';
import type { SiteConfig } from '../shared/config.js';
import type { Doc } from '../shared/docs-source.js';

/**
 * docs-index.json: what the link and glossary plugins, the page title, the footer and the
 * dashboards read. `byContent` maps a file in the content folder to its doc path.
 */
export type DocsIndex = {
  files: string[];
  byContent: Record<string, string>;
  sidebar: SidebarEntry[];
  dates: Record<string, string>;
  titles: Record<string, string>;
  backlinks: Record<string, string[]>;
  glossary: GlossaryEntry[];
  termsByDoc: Record<string, string[]>;
};

/** An entry of Starlight's sidebar config. */
export type StarlightSidebarEntry = { slug: string; attrs?: Record<string, string> } | { label: string; collapsed: boolean; items: StarlightSidebarEntry[] };

const CONTENT_MODULE = fileURLToPath(new URL('./content.js', import.meta.url));
// This file runs from lib/site-kit/adapter/; the package's own package.json is three folders up.
const KIT_PACKAGE = fileURLToPath(new URL('../../../package.json', import.meta.url));

/** Links each of the kit's dependencies into `nodeModules`, where the kit finds it. */
function linkDependencies(nodeModules: string): void {
  const packageText = readFileSync(KIT_PACKAGE, 'utf8');
  const manifest: { dependencies: Record<string, string> } = JSON.parse(packageText);
  const names = Object.keys(manifest.dependencies);
  // The node_modules folders Node searches from the kit, nearest first. Not every package
  // exports its package.json, so look for the folder rather than resolve a file in it.
  const kit = createRequire(KIT_PACKAGE);
  // Null only for Node's own modules, such as 'fs'.
  const searched = kit.resolve.paths('') ?? [];
  for (const name of names) {
    const folders = searched.map((folder) => join(folder, name));
    const target = folders.find((folder) => existsSync(folder));
    if (target === undefined) throw new Error(`site-kit: its dependency ${name} is not installed`);
    const link = join(nodeModules, name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(target, link, 'dir');
  }
}

export function contentPathOf(path: string): string {
  const route = docRoute(path);
  if (route === '') return 'index.md';
  return path.endsWith('README.md') ? `${route}/index.md` : `${route}.md`;
}

export function pageText(doc: Doc): string {
  const frontmatter = ['---', `title: ${JSON.stringify(doc.title)}`, '---', ''];
  return frontmatter.join('\n') + doc.body;
}

/**
 * The core sidebar in Starlight's format: a page is its slug, a group lists its entries. A
 * group's README stays its first item, marked `data-kit-readme`, so Starlight still opens the
 * group on that page; FOLDER_LINK_SCRIPT turns it into the group's label.
 */
function starlightSidebar(sidebar: SidebarEntry[]): StarlightSidebarEntry[] {
  return sidebar.map((entry) => {
    if (entry.type === 'page') return { slug: docRoute(entry.path) };
    const items = starlightSidebar(entry.entries);
    const readme = readmeOf(entry);
    if (readme !== null) items[0] = { slug: docRoute(readme), attrs: { 'data-kit-readme': '' } };
    return { label: entry.label, collapsed: true, items };
  });
}

/**
 * Writes the Starlight project. The whole folder is written again each time: Astro's caches
 * (`.astro/` and `node_modules/.astro/` in it) do not notice a changed link plugin or code block
 * options, and a full build takes seconds.
 */
export function syncDocs(config: SiteConfig, source = readDocs(config)): void {
  const paths = workPaths(config);
  const nodeModules = join(config.work, 'node_modules');
  rmSync(paths.astro, { recursive: true, force: true });
  rmSync(nodeModules, { recursive: true, force: true });
  mkdirSync(paths.generated, { recursive: true });
  linkDependencies(nodeModules);

  const { docs, files, titles, sidebar, assets, backlinks, glossary, termsByDoc } = source;
  for (const asset of assets) {
    const target = join(paths.public, '_docs', asset);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(config.docsDir, asset), target);
  }
  const byContent: Record<string, string> = {};
  for (const doc of docs) {
    const contentPath = contentPathOf(doc.path);
    const target = join(paths.content, contentPath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, pageText(doc));
    byContent[contentPath] = doc.path;
  }

  const dates = Object.fromEntries(docs.map((doc) => [doc.path, doc.date]));
  const index: DocsIndex = { files: [...files], byContent, sidebar, dates, titles, backlinks, glossary, termsByDoc };
  if (config.logo !== null) {
    const logo = logoUrl(config.logo);
    mkdirSync(join(paths.public, KIT_PREFIX), { recursive: true });
    copyFileSync(config.logo, join(paths.public, logo));
  }
  const evidence = readEvidence(config);
  writeRunnerFiles(config, evidence, paths.public);
  const starlight = starlightSidebar(sidebar);
  writeFileSync(join(paths.generated, 'docs-index.json'), JSON.stringify(index, null, 2));
  writeFileSync(join(paths.generated, 'sidebar.json'), JSON.stringify(starlight, null, 2));
  writeFileSync(join(paths.generated, 'site-config.json'), JSON.stringify(config, null, 2));
  const contentConfig = `export { collections } from ${JSON.stringify(CONTENT_MODULE)};\n`;
  writeFileSync(join(paths.astro, 'src/content.config.ts'), contentConfig);
  console.log(`synced ${docs.length} docs and ${assets.length} other files from ${config.docsDir}`);
}
