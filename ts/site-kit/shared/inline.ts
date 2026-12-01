/**
 * Small HTML helpers for both renderers: escaping and unescaping, and inline Markdown (code, bold, links) in
 * one table cell, with links resolved from the doc the cell comes from.
 */

import { resolveLink } from '../core/links.js';
import type { LinkRules } from '../core/links.js';
import { urlOf } from './urls.js';

export function escapeHtml(text: string | number): string {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function unescapeHtml(html: string): string {
  return html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

export function inlineHtml(text: string, fromDoc: string, files: Set<string>, rules: LinkRules): string {
  const escaped = escapeHtml(text);
  const withCode = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
  const withBold = withCode.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return withBold.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
    const target = resolveLink(fromDoc, href, files, rules);
    const url = urlOf(target);
    return url === null ? label : `<a href="${url}">${label}</a>`;
  });
}
