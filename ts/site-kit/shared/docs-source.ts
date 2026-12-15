/**
 * Reading the project's docs/ folder, for both renderers: which files it serves, and each doc's
 * title, body (without its "# " heading, with its Evidence lines replaced by evidence tables) and
 * last commit date.
 */

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { withEvidence } from '../core/evidence.js';
import { parseGlossary } from '../core/glossary.js';
import { backlinksFrom, docTitle } from '../core/links.js';
import { sidebarFrom } from '../core/sidebar.js';
import { createSlugger } from '../core/slug.js';
import { termsByDoc } from './glossary-uses.js';
import { inlineHtml } from './inline.js';
import type { EvidenceFile } from '../core/evidence.js';
import type { GlossaryEntry } from '../core/glossary.js';
import type { SidebarEntry } from '../core/sidebar.js';
import type { SiteConfig } from './config.js';

/** One doc: its path relative to docs/, title, text without the "# " heading, last commit date. */
export type Doc = { path: string; title: string; body: string; date: string };

/** Everything both builds read from docs/. */
export type DocsSource = {
  docs: Doc[];
  files: Set<string>;
  titles: Record<string, string>;
  sidebar: SidebarEntry[];
  assets: string[];
  backlinks: Record<string, string[]>;
  glossary: GlossaryEntry[];
  termsByDoc: Record<string, string[]>;
};

/** Every served file under docs/, as paths relative to it, sorted. */
export function listDocFiles(config: SiteConfig): string[] {
  const entries = readdirSync(config.docsDir, { withFileTypes: true, recursive: true });
  const files = entries.filter((entry) => entry.isFile());
  const paths = files.map((entry) => relative(config.docsDir, join(entry.parentPath, entry.name)));
  const served = paths.filter((path) => !config.links.unserved.some((prefix) => path.startsWith(prefix)));
  return served.sort();
}

/** The date of the file's last commit, or "" when it has none (new, or docs not in git). */
function lastCommitDate(config: SiteConfig, path: string): string {
  const args = ['-C', config.docsDir, 'log', '-1', '--format=%cs', '--', path];
  try {
    const output = execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return output.trim();
  } catch {
    return '';
  }
}

/** The evidence file the config names, or null when it names none. */
export function readEvidence(config: SiteConfig): EvidenceFile | null {
  if (config.evidence === null) return null;
  const text = readFileSync(config.evidence, 'utf8');
  return JSON.parse(text);
}

export function readDoc(config: SiteConfig, path: string, evidence: EvidenceFile | null, date = lastCommitDate(config, path)): Doc {
  const markdown = readFileSync(join(config.docsDir, path), 'utf8');
  const title = docTitle(markdown, path);
  const text = markdown.replace(/^# .+\n/m, '');
  const body = evidence === null ? text : withEvidence(text, evidence);
  return { path, title, body, date };
}

/**
 * Every doc read, plus the sidebar that the folder READMEs order, each doc's backlinks, the
 * glossary entries, and the terms each doc links (its first uses on the site).
 */
export function readDocs(config: SiteConfig, dates?: Map<string, string>): DocsSource {
  const paths = listDocFiles(config);
  const docPaths = paths.filter((path) => path.endsWith('.md'));
  const evidence = readEvidence(config);
  const docs = docPaths.map((path) => readDoc(config, path, evidence, dates?.get(path)));
  const titles = Object.fromEntries(docs.map((doc) => [doc.path, doc.title]));
  const files = new Set(docPaths);
  const readmeDocs = docs.filter((doc) => doc.path === 'README.md' || doc.path.endsWith('/README.md'));
  const readmes = Object.fromEntries(readmeDocs.map((doc) => [doc.path, doc.body]));
  const sidebar = sidebarFrom(readmes, files, titles, config.links);
  if (config.prepareDocs !== null) {
    const inline = (text: string, fromDoc: string) => inlineHtml(text, fromDoc, files, config.links);
    config.prepareDocs({ docs, sidebar, files, titles, inline, createSlugger });
  }
  const assets = paths.filter((path) => !path.endsWith('.md'));
  const bodies = Object.fromEntries(docs.map((doc) => [doc.path, doc.body]));
  const backlinks = backlinksFrom(bodies, files, config.links);
  const glossaryDoc = docs.find((doc) => doc.path === config.glossary);
  if (config.glossary !== null && glossaryDoc === undefined) throw new Error(`glossary not found in docs: ${config.glossary}`);
  const glossary = glossaryDoc === undefined ? [] : parseGlossary(glossaryDoc.body);
  const terms = termsByDoc(docs, sidebar, config.glossary, glossary);
  return { docs, files, titles, sidebar, assets, backlinks, glossary, termsByDoc: terms };
}
