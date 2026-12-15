/**
 * The project's site config: `site.config.mjs` in the project folder, or the file `--config`
 * names. A project owns its config file and keeps it in its own repository; the kit only reads it.
 *
 * Paths in the config are relative to `root`, which is relative to the config file and
 * defaults to the config file's folder. `glossary`, `progress`, `results` and `evidence` are optional:
 * without them the site has no such dashboard, and spec docs keep their Evidence links. See README.md for every field.
 *
 * Everything the kit writes goes to `.site-kit/` next to the config file (`work`): the Starlight
 * project it generates and both builds. The kit never writes into its own folder.
 */

import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LinkRules } from '../core/links.js';
import type { SidebarEntry } from '../core/sidebar.js';

/**
 * What a project's `prepareDocs` hook receives, once every doc is read and before anything is
 * rendered. The hook may rewrite a doc's `body` in place, for example to render a board from a
 * project's own format; `inline` renders one line of Markdown to HTML with the site's links, and
 * `createSlugger` gives heading anchors as the site makes them.
 */
export type PrepareDocsInput = {
  docs: { path: string; title: string; body: string; date: string }[];
  sidebar: SidebarEntry[];
  files: Set<string>;
  titles: Record<string, string>;
  inline: (text: string, fromDoc: string) => string;
  createSlugger: () => (text: string) => string;
};

export const DEFAULT_CONFIG = 'site.config.mjs';

/** The progress dashboard's files, relative to `docsDir`. */
export type ProgressFiles = { modules: string; tickets: string };

/** The results dashboard, with every default filled in; `file` is absolute. */
export type ResultsConfig = {
  file: string;
  columns: string[] | null;
  referenceGroups: string[];
  tableOnlyRows: string[];
  max: number;
};

/** The browser runner for runnable spec cases: the Pyodide release it loads, and the packages. */
export type RunnerConfig = { packages: string[]; pyodide: string };

/** Pyodide 314.0.8, the newest release on 2026-12-12; a config may name another. */
export const DEFAULT_PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';

/** The sidebar on wide screens: always shown, or with a header button that hides and shows it. */
export type SidebarMode = 'fixed' | 'toggle';
const SIDEBAR_MODES: SidebarMode[] = ['fixed', 'toggle'];

/** The config file as a project writes it. */
export type SiteConfigFile = {
  title: string;
  subtitle?: string;
  worker?: string;
  gate?: boolean;
  logo?: string;
  sidebar?: SidebarMode;
  root?: string;
  docsDir?: string;
  unserved?: string[];
  glossary?: string;
  papers?: string;
  progress?: ProgressFiles;
  results?: { file: string; columns?: string[]; referenceGroups?: string[]; tableOnlyRows?: string[]; max?: number };
  evidence?: string;
  runner?: { packages: string[]; pyodide?: string };
  prepareDocs?: (input: PrepareDocsInput) => void;
};

/** The config with every default filled in and every path absolute. */
export type SiteConfig = {
  title: string;
  subtitle: string;
  worker: string | null;
  gate: boolean;
  logo: string | null;
  sidebar: SidebarMode;
  root: string;
  docsDir: string;
  work: string;
  glossary: string | null;
  links: LinkRules;
  progress: ProgressFiles | null;
  results: ResultsConfig | null;
  evidence: string | null;
  runner: RunnerConfig | null;
  prepareDocs: ((input: PrepareDocsInput) => void) | null;
};

/** A dashboard page the site has, with the part of the config it reads. */
export type Dashboard =
  | { kind: 'progress'; route: string; title: string; progress: ProgressFiles }
  | { kind: 'results'; route: string; title: string; results: ResultsConfig };

function normalize(raw: SiteConfigFile, configPath: string): SiteConfig {
  const configDir = dirname(configPath);
  const root = resolve(configDir, raw.root ?? '.');
  const sidebar = raw.sidebar ?? 'fixed';
  // A misspelt mode would otherwise give the default without a word.
  if (!SIDEBAR_MODES.includes(sidebar)) throw new Error(`site config: sidebar must be ${SIDEBAR_MODES.join(' or ')}, not ${String(sidebar)}`);
  const results = raw.results === undefined ? null : {
    file: resolve(root, raw.results.file),
    columns: raw.results.columns ?? null,
    referenceGroups: raw.results.referenceGroups ?? [],
    tableOnlyRows: raw.results.tableOnlyRows ?? [],
    max: raw.results.max ?? 100,
  };
  return {
    title: raw.title,
    subtitle: raw.subtitle ?? '',
    worker: raw.worker ?? null,
    // True unless the config says false: a config that forgets the field keeps its docs private.
    gate: raw.gate ?? true,
    logo: raw.logo === undefined ? null : resolve(root, raw.logo),
    sidebar,
    root,
    docsDir: resolve(root, raw.docsDir ?? 'docs'),
    work: resolve(configDir, '.site-kit'),
    // The glossary doc, relative to docsDir: its terms link from every other doc. Null for none.
    glossary: raw.glossary ?? null,
    // The rules core/links.ts follows: folders left out, and the folder of arXiv PDFs.
    links: { unserved: raw.unserved ?? [], papers: raw.papers === undefined ? '' : raw.papers.replace(/\/?$/, '/') },
    progress: raw.progress ?? null,
    results,
    // The spec evidence JSON the project's tests write (core/evidence.ts). Null for none.
    evidence: raw.evidence === undefined ? null : resolve(root, raw.evidence),
    // Runs runnable spec cases in the browser (shared/runner-ui.ts). Null for none.
    runner: raw.runner === undefined ? null : { packages: raw.runner.packages, pyodide: raw.runner.pyodide ?? DEFAULT_PYODIDE },
    prepareDocs: raw.prepareDocs ?? null,
  };
}

/** Loads and resolves the config file at `path`, relative to the working folder. */
export async function loadConfig(path: string, revision = 0): Promise<SiteConfig> {
  const configPath = resolve(path);
  const configUrl = pathToFileURL(configPath);
  if (revision) configUrl.searchParams.set('revision', String(revision));
  const loaded: { default: SiteConfigFile } = await import(configUrl.href);
  return normalize(loaded.default, configPath);
}

/** The dashboards this project has, in sidebar order. */
export function dashboardsOf(siteConfig: SiteConfig): Dashboard[] {
  const pages: Dashboard[] = [];
  if (siteConfig.progress !== null) pages.push({ kind: 'progress', route: 'dashboard/progress', title: 'Progress', progress: siteConfig.progress });
  if (siteConfig.results !== null) pages.push({ kind: 'results', route: 'dashboard/results', title: 'Results', results: siteConfig.results });
  return pages;
}

/** The folders under `work` the kit writes. */
export function workPaths(siteConfig: SiteConfig): { astro: string; content: string; generated: string; public: string; dist: string; distPlain: string } {
  const astro = resolve(siteConfig.work, 'astro');
  return {
    astro,
    content: resolve(astro, 'src/content/docs'),
    generated: resolve(astro, 'src/generated'),
    public: resolve(astro, 'public'),
    dist: resolve(siteConfig.work, 'dist'),
    distPlain: resolve(siteConfig.work, 'dist-plain'),
  };
}
