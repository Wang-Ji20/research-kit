/**
 * The sidebar: every doc in docs/, each once, in its own folder. Pure functions with no imports.
 * A folder's README orders it: the README comes first, then the folder's docs and subfolders in
 * the order the README first links into them (a link to "proposals/x.md" places the subfolder
 * "proposals/"), then the ones it does not link, docs sorted, then subfolders sorted. Each
 * subfolder is a nested group that takes its README's title, or the folder's name when it has no
 * README. docs/README.md orders the top level; it is the site's index, not a sidebar entry.
 * A group with a README holds it as its first page; the renderers show it as the group's own
 * link (`readmeOf`), so a click on a folder opens its README.
 */

import { NO_RULES, resolveLink } from './links.js';
import type { LinkRules } from './links.js';

export type SidebarPage = { type: 'page'; path: string };

export type SidebarGroup = { type: 'group'; label: string; folder: string; entries: SidebarEntry[] };

export type SidebarEntry = SidebarPage | SidebarGroup;

/** A doc above a page, in its breadcrumbs. */
export type Crumb = { label: string; path: string };

/**
 * The folder's direct docs and subfolders, as "folder/doc.md" and "folder/sub/", the README left
 * out: docs sorted, then subfolders sorted.
 */
function membersOf(folder: string, docs: Set<string>): string[] {
  const inside = [...docs].filter((path) => path.startsWith(folder)).map((path) => path.slice(folder.length));
  const pages = inside.filter((rest) => !rest.includes('/') && rest !== 'README.md').sort();
  const names = inside.filter((rest) => rest.includes('/')).map((rest) => `${rest.split('/')[0]}/`);
  const subfolders = [...new Set(names)].sort();
  return [...pages, ...subfolders].map((rest) => `${folder}${rest}`);
}

/** The members of a folder in the order its README first links into them. */
function linkedMembers(folder: string, readmeText: string, docs: Set<string>, rules: LinkRules): string[] {
  const hrefs = [...readmeText.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]);
  const members: string[] = [];
  for (const href of hrefs) {
    const target = resolveLink(`${folder}README.md`, href, docs, rules);
    if (target.kind !== 'doc' || !target.path.startsWith(folder)) continue;
    const rest = target.path.slice(folder.length);
    if (rest === 'README.md') continue;
    const member = rest.includes('/') ? `${folder}${rest.split('/')[0]}/` : target.path;
    if (!members.includes(member)) members.push(member);
  }
  return members;
}

/** The entries of a folder: its README (unless top level), then its members in README order. */
function entriesOf(folder: string, readmes: Record<string, string>, docs: Set<string>, titles: Record<string, string>, rules: LinkRules): SidebarEntry[] {
  const readme = `${folder}README.md`;
  const members = membersOf(folder, docs);
  const linked = linkedMembers(folder, readmes[readme] ?? '', docs, rules);
  const unlinked = members.filter((member) => !linked.includes(member));
  const ordered = [...linked, ...unlinked];
  const entries: SidebarEntry[] = ordered.map((member) => (member.endsWith('/') ? groupOf(member, readmes, docs, titles, rules) : { type: 'page', path: member }));
  return folder !== '' && docs.has(readme) ? [{ type: 'page', path: readme }, ...entries] : entries;
}

function groupOf(folder: string, readmes: Record<string, string>, docs: Set<string>, titles: Record<string, string>, rules: LinkRules): SidebarGroup {
  const entries = entriesOf(folder, readmes, docs, titles, rules);
  const name = folder.slice(0, -1).split('/').pop() ?? folder;
  const label = titles[`${folder}README.md`] ?? name;
  return { type: 'group', label, folder, entries };
}

/** The sidebar of every doc; `readmes` maps each README's path, such as "past/README.md", to its text. */
export function sidebarFrom(readmes: Record<string, string>, docs: Set<string>, titles: Record<string, string>, rules: LinkRules = NO_RULES): SidebarEntry[] {
  return entriesOf('', readmes, docs, titles, rules);
}

/** The README a group opens, or null when its folder has none. */
export function readmeOf(group: SidebarGroup): string | null {
  const first = group.entries[0];
  const readme = `${group.folder}README.md`;
  return first?.type === 'page' && first.path === readme ? readme : null;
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
