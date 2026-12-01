/**
 * The parts of a page around the doc, as HTML strings for both renderers: the site title in the
 * header, the breadcrumbs and last-updated line above a page's title, and the docs that link to
 * it below the doc. Styled in shared/theme.css.
 */

import { docRoute } from '../core/links.js';
import type { Crumb } from '../core/sidebar.js';
import type { SiteConfig } from './config.js';
import { escapeHtml } from './inline.js';
import { logoUrl, routeUrl } from './urls.js';

/** The header's site title: the logo and subtitle when the config names them. */
export function siteTitleHtml(config: Pick<SiteConfig, 'title' | 'subtitle' | 'logo'>): string {
  const parts = ['<a class="kit-site-title" href="/">'];
  if (config.logo !== null) {
    const logo = logoUrl(config.logo);
    parts.push(`<img class="kit-logo" src="${logo}" alt="">`);
  }
  parts.push('<span class="kit-site-names">', `<span class="kit-site-name">${escapeHtml(config.title)}</span>`);
  if (config.subtitle !== '') parts.push(`<span class="kit-site-subtitle">${escapeHtml(config.subtitle)}</span>`);
  parts.push('</span></a>');
  return parts.join('');
}

/** Breadcrumbs (from core/sidebar.ts) and the last commit date, or "". */
export function pageHeadHtml(crumbs: Crumb[], title: string, date: string): string {
  const parts: string[] = [];
  if (crumbs.length > 0) {
    const items = crumbs.map((crumb) => `<li><a href="${routeUrl(docRoute(crumb.path))}">${escapeHtml(crumb.label)}</a></li>`);
    items.push(`<li aria-current="page">${escapeHtml(title)}</li>`);
    parts.push(`<nav class="kit-crumbs" aria-label="Breadcrumbs"><ol>${items.join('')}</ol></nav>`);
  }
  if (date !== '') parts.push(`<p class="kit-updated">Last updated <time datetime="${escapeHtml(date)}">${escapeHtml(date)}</time></p>`);
  return parts.join('');
}

/** The docs that link to a page, as a framed list, or "" when none does. */
export function linkedFromHtml(fromPaths: string[], titles: Record<string, string>): string {
  if (fromPaths.length === 0) return '';
  const items = fromPaths.map((path) => `<li><a href="${routeUrl(docRoute(path))}">${escapeHtml(titles[path])}</a></li>`);
  return `<nav class="kit-linked-from" aria-label="Linked from"><h2>Linked from</h2><ul>${items.join('')}</ul></nav>`;
}
