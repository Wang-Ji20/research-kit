/**
 * The sidebar, in the order docs/README.md links its pages. Pure functions with no imports.
 * A linked folder README becomes a group of that folder: its README first, then its other docs
 * sorted, then each subfolder as a nested group, sorted by name. A nested group takes its
 * README's title, or the folder's name when it has no README.
 */

import { NO_RULES, resolveLink } from './links.js';
import type { LinkRules } from './links.js';

export type SidebarPage = { type: 'page'; path: string };

export type SidebarGroup = { type: 'group'; label: string; folder: string; entries: SidebarEntry[] };

export type SidebarEntry = SidebarPage | SidebarGroup;

/** A doc above a page, in its breadcrumbs. */
export type Crumb = { label: string; path: string };

function directPages(folder: string, docs: Set<string>): SidebarPage[] {
  const inFolder = [...docs].filter((path) => path.startsWith(folder) && !path.slice(folder.length).includes('/'));
  const readme = `${folder}README.md`;
  const rest = inFolder.filter((path) => path !== readme).sort();
  const ordered = docs.has(readme) ? [readme, ...rest] : rest;
  return ordered.map((path) => ({ type: 'page', path }));
}

function subfolders(folder: string, docs: Set<string>): string[] {
  const nested = [...docs].filter((path) => path.startsWith(folder) && path.slice(folder.length).includes('/'));
  const names = nested.map((path) => path.slice(folder.length).split('/')[0]);
  const unique = [...new Set(names)].sort();
  return unique.map((name) => `${folder}${name}/`);
}

function groupOf(folder: string, docs: Set<string>, titles: Record<string, string>): SidebarGroup {
  const pages = directPages(folder, docs);
  const nested = subfolders(folder, docs).map((sub) => groupOf(sub, docs, titles));
  const name = folder.slice(0, -1).split('/').pop() ?? folder;
  const label = titles[`${folder}README.md`] ?? name;
  return { type: 'group', label, folder, entries: [...pages, ...nested] };
}

export function sidebarFrom(readmeText: string, docs: Set<string>, titles: Record<string, string>, rules: LinkRules = NO_RULES): SidebarEntry[] {
  const hrefs = [...readmeText.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]);
  const seen = new Set<string>();
  const entries: SidebarEntry[] = [];
  for (const href of hrefs) {
    const target = resolveLink('README.md', href, docs, rules);
    if (target.kind !== 'doc' || seen.has(target.path)) continue;
    seen.add(target.path);
    if (target.path.endsWith('/README.md')) {
      const folder = target.path.slice(0, -'README.md'.length);
      entries.push(groupOf(folder, docs, titles));
    } else {
      entries.push({ type: 'page', path: target.path });
    }
  }
  return entries;
}

/** Every page in a list of entries, depth first, in sidebar order. */
export function pagesOf(entries: SidebarEntry[]): string[] {
  return entries.flatMap((entry) => (entry.type === 'page' ? [entry.path] : pagesOf(entry.entries)));
}

/**
 * Every doc in reading order: the index, then the sidebar's pages and groups in order, then the
 * docs the sidebar does not list, sorted.
 */
export function readingOrder(sidebar: SidebarEntry[], docs: Set<string>): string[] {
  const listed = pagesOf(sidebar);
  const ordered = [...new Set(['README.md', ...listed])].filter((path) => docs.has(path));
  const rest = [...docs].filter((path) => !ordered.includes(path)).sort();
  return [...ordered, ...rest];
}

/** The groups that hold a page, outermost first. */
function groupsAbove(entries: SidebarEntry[], path: string): SidebarGroup[] {
  for (const entry of entries) {
    if (entry.type === 'page' || !pagesOf(entry.entries).includes(path)) continue;
    const inner = groupsAbove(entry.entries, path);
    return [entry, ...inner];
  }
  return [];
}

/**
 * The docs above a page, as { label, path } from the docs index down: the index ("Docs") for
 * every page but the index itself, then each group the page is in, outermost first. A group is
 * left out when the page is its own README, or when it has no README to link to. A page the
 * sidebar does not list (a dashboard) sits under the index.
 */
export function breadcrumbsOf(sidebar: SidebarEntry[], path: string): Crumb[] {
  if (path === 'README.md') return [];
  const groups = groupsAbove(sidebar, path);
  const linkable = groups.filter((group) => {
    const readme = `${group.folder}README.md`;
    return readme !== path && pagesOf(group.entries).includes(readme);
  });
  const crumbs = linkable.map((group) => ({ label: group.label, path: `${group.folder}README.md` }));
  return [{ label: 'Docs', path: 'README.md' }, ...crumbs];
}
