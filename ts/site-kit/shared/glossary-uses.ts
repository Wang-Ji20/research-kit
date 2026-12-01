/**
 * Which doc links each glossary term: the doc that uses it first in reading order. Both builds
 * read this, so a term is linked on the same page in each, however Starlight orders its pages.
 * The docs are parsed with the fallback's vendored marked, which needs only Node.
 */

import { buildTermMatcher, firstUses } from '../core/glossary.js';
import { readingOrder } from '../core/sidebar.js';
import type { GlossaryEntry } from '../core/glossary.js';
import type { SidebarEntry } from '../core/sidebar.js';
import { Lexer } from '../fallback/vendor/marked.js';
import type { Token } from '../fallback/vendor/marked.js';
import { unescapeHtml } from './inline.js';

// Tokens whose text is never linked to the glossary, as in both renderers.
const PLAIN = new Set(['heading', 'link', 'code', 'codespan', 'html']);

/** The runs of linkable text in Markdown tokens, in order. */
function textsOf(tokens: Token[]): string[] {
  const texts: string[] = [];
  for (const token of tokens) {
    if (PLAIN.has(token.type)) continue;
    if (token.type === 'text' && token.tokens === undefined) {
      texts.push(token.escaped ? unescapeHtml(token.text) : token.text);
      continue;
    }
    if (token.type === 'table') {
      const cells = [...token.header, ...token.rows.flat()];
      texts.push(...cells.flatMap((cell) => textsOf(cell.tokens)));
      continue;
    }
    if ('tokens' in token && token.tokens !== undefined) texts.push(...textsOf(token.tokens));
    if (token.type === 'list') texts.push(...textsOf(token.items));
  }
  return texts;
}

/** { docPath: [entry ids it links] } for every doc but the glossary itself. */
export function termsByDoc(docs: { path: string; body: string }[], sidebar: SidebarEntry[], glossaryPath: string | null, entries: GlossaryEntry[]): Record<string, string[]> {
  const order = readingOrder(sidebar, new Set(docs.map((doc) => doc.path)));
  const linkable = docs.filter((doc) => doc.path !== glossaryPath);
  const byPath = new Map(linkable.map((doc) => [doc.path, doc.body]));
  const textsInOrder: [string, string[]][] = [];
  for (const path of order) {
    const body = byPath.get(path);
    if (body === undefined) continue;
    const tokens = new Lexer({ gfm: true }).lex(body);
    textsInOrder.push([path, textsOf(tokens)]);
  }
  const matcher = buildTermMatcher(entries);
  return firstUses(textsInOrder, matcher);
}
