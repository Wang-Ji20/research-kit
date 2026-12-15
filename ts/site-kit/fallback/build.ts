/**
 * The fallback site: docs/ and the dashboards as plain HTML in `.site-kit/dist-plain/` in the
 * project, with nothing but Node and the vendored files in fallback/vendor/. No npm install, no
 * network.
 *
 * It uses the same core rules, URL layout, sidebar and dashboard HTML as the Starlight site,
 * so every page lives at the same address, and the same look (shared/theme.css). It has no
 * search. `site-kit build-plain` runs it.
 */

import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dashboardsOf, workPaths } from '../shared/config.js';
import { buildTermMatcher, entryForBold, notLinkedIn, splitTerms } from '../core/glossary.js';
import { docRoute, resolveLink } from '../core/links.js';
import { breadcrumbsOf, readmeOf } from '../core/sidebar.js';
import { createSlugger } from '../core/slug.js';
import { linkedFromHtml, pageHeadHtml, siteTitleHtml } from '../shared/chrome.js';
import { progressHtml, resultsHtml } from '../shared/dashboards.js';
import { readDocs, readEvidence } from '../shared/docs-source.js';
import { writeRunnerFiles } from '../shared/runner-files.js';
import { SIDEBAR_STATE_SCRIPT } from '../shared/sidebar-state.js';
import { escapeHtml, unescapeHtml } from '../shared/inline.js';
import { ASSET_PREFIX, KIT_PREFIX, docUrl, logoUrl, routeUrl, urlOf } from '../shared/urls.js';
import { Marked } from './vendor/marked.js';
import type { RendererObject } from './vendor/marked.js';
import type { GlossaryEntry, TermMatcher, TermPart } from '../core/glossary.js';
import type { SidebarEntry } from '../core/sidebar.js';
import type { SiteConfig } from '../shared/config.js';
import { parse as parseToml } from './vendor/toml.js';

const KIT = fileURLToPath(new URL('..', import.meta.url));

/** The site's glossary, as the renderer needs it. */
type Glossary = { path: string; entries: GlossaryEntry[]; matcher: TermMatcher; termsByDoc: Record<string, string[]> };

/** One page's parts: its title, rendered body, sidebar, the part above the title, and below. */
type Page = { title: string; body: string; nav: string; head: string; foot?: string; scripts?: string[] };

/**
 * A Markdown renderer for one doc: links follow the core rules, headings get GitHub anchors,
 * tables sit in a frame (as adapter/remark-table-frame.ts does), and the glossary terms this doc
 * uses first on the site link to their entry (as adapter/remark-glossary.ts does). `glossary` is
 * null when the site has none.
 */
function markedFor(config: SiteConfig, fromDoc: string, files: Set<string>, glossary: Glossary | null): Marked {
  const slug = createSlugger();
  const linked = glossary === null ? new Set<string>() : notLinkedIn(glossary.entries, glossary.termsByDoc[fromDoc] ?? []);
  const isGlossary = glossary !== null && fromDoc === glossary.path;
  let plainDepth = 0; // > 0 inside headings and links, where terms are not linked.
  const urlFor = (href: string) => {
    const target = resolveLink(fromDoc, href, files, config.links);
    return { target, url: urlOf(target) };
  };
  const termHtml = (glossaryPath: string, part: TermPart): string => {
    if (part.entry === undefined) return escapeHtml(part.text);
    const url = docUrl(glossaryPath, part.entry.id);
    return `<a class="kit-term" href="${escapeHtml(url)}" title="${escapeHtml(part.entry.definition)}">${escapeHtml(part.text)}</a>`;
  };
  const renderer: RendererObject = {
    heading(token) {
      plainDepth++;
      const text = this.parser.parseInline(token.tokens);
      plainDepth--;
      const id = slug(token.text);
      return `<h${token.depth} id="${id}">${text}</h${token.depth}>\n`;
    },
    link(token) {
      plainDepth++;
      const text = this.parser.parseInline(token.tokens);
      plainDepth--;
      const { url } = urlFor(token.href);
      return url === null ? text : `<a href="${escapeHtml(url)}">${text}</a>`;
    },
    image(token) {
      const { target, url } = urlFor(token.href);
      const alt = token.text || ('path' in target ? target.path : token.href);
      if (url === null) return escapeHtml(`[picture: ${alt}]`);
      return `<img src="${escapeHtml(url)}" alt="${escapeHtml(token.text)}">`;
    },
    text(token) {
      if ('tokens' in token && token.tokens !== undefined) return this.parser.parseInline(token.tokens);
      const raw = 'escaped' in token && token.escaped ? unescapeHtml(token.text) : token.text;
      if (glossary === null || isGlossary || plainDepth > 0) return escapeHtml(raw);
      const parts = splitTerms(raw, glossary.matcher, linked);
      return parts.map((part) => termHtml(glossary.path, part)).join('');
    },
    strong(token) {
      const text = this.parser.parseInline(token.tokens);
      const entry = glossary !== null && isGlossary ? entryForBold(glossary.entries, token.text) : undefined;
      const id = entry === undefined ? '' : ` id="${escapeHtml(entry.id)}"`;
      return `<strong${id}>${text}</strong>`;
    },
    table(token) {
      // Marked's own table HTML, in the frame adapter/remark-table-frame.ts adds on Starlight.
      const markedTable = Object.getPrototypeOf(this).table as (this: unknown, table: typeof token) => string;
      const html = markedTable.call(this, token);
      return `<div class="kit-table">${html}</div>\n`;
    },
  };
  return new Marked({ gfm: true, renderer });
}

function navItemHtml(route: string, label: string, current: string): string {
  const mark = route === current ? ' aria-current="page"' : '';
  return `<li><a href="${routeUrl(route)}"${mark}>${escapeHtml(label)}</a></li>`;
}

/** Sidebar entries as list items; a group is a <details>, open when it holds the current page. */
function navEntriesHtml(entries: SidebarEntry[], titles: Record<string, string>, current: string): string[] {
  return entries.map((entry) => {
    if (entry.type === 'page') return navItemHtml(docRoute(entry.path), titles[entry.path], current);
    const readme = readmeOf(entry);
    const rest = readme === null ? entry.entries : entry.entries.slice(1);
    const items = navEntriesHtml(rest, titles, current);
    const route = readme === null ? null : docRoute(readme);
    const here = route !== null && route === current;
    const open = here || items.some((html) => html.includes('aria-current')) ? ' open' : '';
    const mark = here ? ' aria-current="page"' : '';
    const label = route === null ? escapeHtml(entry.label) : `<a href="${routeUrl(route)}"${mark}>${escapeHtml(entry.label)}</a>`;
    return `<li><details${open}><summary>${label}</summary><ul>${items.join('')}</ul></details></li>`;
  });
}

function navHtml(config: SiteConfig, sidebar: SidebarEntry[], titles: Record<string, string>, current: string): string {
  const parts = ['<ul>', navItemHtml('', titles['README.md'] ?? config.title, current)];
  const dashboards = dashboardsOf(config).map((page) => navItemHtml(page.route, page.title, current));
  if (dashboards.length > 0) parts.push(`<li><span class="group">Dashboards</span><ul>${dashboards.join('')}</ul></li>`);
  const entries = navEntriesHtml(sidebar, titles, current);
  parts.push(...entries, '</ul>');
  return parts.join('');
}

function pageHtml(config: SiteConfig, { title, body, nav, head, foot = '', scripts = [] }: Page): string {
  const scriptTag = scripts.map((script) => `<script type="module" src="${script}"></script>`).join('\n');
  const hasToggle = config.sidebar === 'toggle';
  // The toggle: its CSS, its last choice restored before the page is drawn, and its button.
  const sidebarHead = hasToggle
    ? `<link rel="stylesheet" href="${KIT_PREFIX}sidebar-toggle.css">\n<script>${SIDEBAR_STATE_SCRIPT}</script>\n<script type="module" src="${KIT_PREFIX}sidebar-ui.js"></script>\n`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} | ${escapeHtml(config.title)}</title>
<link rel="stylesheet" href="${KIT_PREFIX}theme.css">
<link rel="stylesheet" href="${KIT_PREFIX}site.css">
<link rel="stylesheet" href="${KIT_PREFIX}viz.css">
<link rel="stylesheet" href="${KIT_PREFIX}reader.css">
${sidebarHead}</head>
<body>
<header class="topbar">${siteTitleHtml(config)}</header>
<div class="layout">
<nav class="sidebar">${nav}</nav>
<main>${head}<h1 class="kit-title">${escapeHtml(title)}</h1>
<article class="kit-prose">
${body}
</article>
${foot}</main>
</div>
${scriptTag}
</body>
</html>
`;
}

function writePage(out: string, route: string, html: string): void {
  const target = join(out, route, 'index.html');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html);
}

function copyInto(out: string, source: string, published: string): void {
  const target = join(out, published);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
}

/** Builds `config`'s site as plain HTML. */
export function buildPlain(config: SiteConfig): void {
  const out = workPaths(config).distPlain;
  const dashboards = dashboardsOf(config);
  rmSync(out, { recursive: true, force: true });
  const { docs, files, titles, sidebar, assets, backlinks, glossary: entries, termsByDoc } = readDocs(config);
  const matcher = buildTermMatcher(entries);
  const glossary = config.glossary === null ? null : { path: config.glossary, entries, matcher, termsByDoc };
  for (const asset of assets) copyInto(out, join(config.docsDir, asset), `${ASSET_PREFIX}${asset}`);
  copyInto(out, join(KIT, 'shared/theme.css'), `${KIT_PREFIX}theme.css`);
  copyInto(out, join(KIT, 'fallback/site.css'), `${KIT_PREFIX}site.css`);
  copyInto(out, join(KIT, 'shared/viz.css'), `${KIT_PREFIX}viz.css`);
  copyInto(out, join(KIT, 'shared/chart-ui.js'), `${KIT_PREFIX}chart-ui.js`);
  copyInto(out, join(KIT, 'shared/board-ui.js'), `${KIT_PREFIX}board-ui.js`);
  copyInto(out, join(KIT, 'shared/reader-ui.js'), `${KIT_PREFIX}reader-ui.js`);
  copyInto(out, join(KIT, 'shared/runner-ui.js'), `${KIT_PREFIX}runner-ui.js`);
  const evidence = readEvidence(config);
  writeRunnerFiles(config, evidence, out);
  copyInto(out, join(KIT, 'shared/reader.css'), `${KIT_PREFIX}reader.css`);
  copyInto(out, join(KIT, 'fallback/sidebar-toggle.css'), `${KIT_PREFIX}sidebar-toggle.css`);
  copyInto(out, join(KIT, 'shared/sidebar-ui.js'), `${KIT_PREFIX}sidebar-ui.js`);
  copyInto(out, join(KIT, 'shared/sidebar-state.js'), `${KIT_PREFIX}sidebar-state.js`);
  if (config.logo !== null) {
    const logo = logoUrl(config.logo);
    copyInto(out, config.logo, logo);
  }

  for (const doc of docs) {
    const route = docRoute(doc.path);
    const marked = markedFor(config, doc.path, files, glossary);
    const body = marked.parse(doc.body, { async: false });
    const nav = navHtml(config, sidebar, titles, route);
    const crumbs = breadcrumbsOf(sidebar, doc.path);
    const head = pageHeadHtml(crumbs, doc.title, doc.date);
    const foot = linkedFromHtml(backlinks[doc.path] ?? [], titles);
    const scripts = [`${KIT_PREFIX}reader-ui.js`, `${KIT_PREFIX}runner-ui.js`];
    writePage(out, route, pageHtml(config, { title: doc.title, body, nav, head, foot, scripts }));
  }
  for (const page of dashboards) {
    const dashboard = page.kind === 'results' ? resultsHtml(page.results) : progressHtml(config, page.progress, files, parseToml);
    const nav = navHtml(config, sidebar, titles, page.route);
    const script = page.kind === 'results' ? `${KIT_PREFIX}chart-ui.js` : `${KIT_PREFIX}board-ui.js`;
    const crumbs = breadcrumbsOf(sidebar, page.route);
    const head = pageHeadHtml(crumbs, page.title, '');
    writePage(out, page.route, pageHtml(config, { title: page.title, body: dashboard.html, nav, head, scripts: [script] }));
  }
  console.log(`fallback: ${docs.length} docs and ${dashboards.length} dashboards in ${out}`);
}
