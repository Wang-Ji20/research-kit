/**
 * A remark plugin: links each glossary term to its entry, with the definition as the link's
 * tooltip, at the term's first use on the site: `termsByDoc` (from shared/docs-source.ts) says
 * which terms each doc links. Terms inside headings, links and code are left alone. In the
 * glossary doc itself, each entry's bold term gets the entry's anchor instead.
 * Runs after remark-doc-links, so the links it adds already hold site URLs.
 */

import { relative } from 'node:path';
import { buildTermMatcher, entryForBold, notLinkedIn, splitTerms } from '../core/glossary.js';
import { docUrl } from '../shared/urls.js';
import type { Nodes, PhrasingContent, Root } from 'mdast';
import type { GlossaryEntry, TermMatcher, TermPart } from '../core/glossary.js';
import type { MarkdownFile } from './remark-doc-links.js';

export type GlossaryOptions = {
  contentDir: string;
  byContent: Record<string, string>;
  glossaryPath: string;
  entries: GlossaryEntry[];
  termsByDoc: Record<string, string[]>;
};

// Nodes whose text is never linked to the glossary.
const PLAIN = new Set(['heading', 'link', 'linkReference']);

function textOf(node: Nodes): string {
  if (node.type === 'text') return node.value;
  if (!('children' in node)) return '';
  return node.children.map(textOf).join('');
}

function termNodes(parts: TermPart[], glossaryPath: string): PhrasingContent[] {
  return parts.map((part): PhrasingContent => {
    if (part.entry === undefined) return { type: 'text', value: part.text };
    const url = docUrl(glossaryPath, part.entry.id);
    const data = { hProperties: { className: ['kit-term'] } };
    return { type: 'link', url, title: part.entry.definition, children: [{ type: 'text', value: part.text }], data };
  });
}

function linkTerms(node: Nodes, matcher: TermMatcher, linked: Set<string>, glossaryPath: string): void {
  if (PLAIN.has(node.type) || !('children' in node)) return;
  const children: Nodes[] = [];
  for (const child of node.children) {
    if (child.type !== 'text') {
      linkTerms(child, matcher, linked, glossaryPath);
      children.push(child);
      continue;
    }
    const parts = splitTerms(child.value, matcher, linked);
    children.push(...termNodes(parts, glossaryPath));
  }
  // Text only ever turns into text and links, which fit wherever the text did.
  node.children = children as typeof node.children;
}

function anchorEntries(node: Nodes, entries: GlossaryEntry[]): void {
  if (node.type === 'strong') {
    const entry = entryForBold(entries, textOf(node));
    if (entry !== undefined) node.data = { hProperties: { id: entry.id } };
    return;
  }
  if (!('children' in node)) return;
  for (const child of node.children) anchorEntries(child, entries);
}

export function remarkGlossary({ contentDir, byContent, glossaryPath, entries, termsByDoc }: GlossaryOptions) {
  const matcher = buildTermMatcher(entries);
  return () => (tree: Root, file: MarkdownFile): void => {
    const fromDoc = byContent[relative(contentDir, file.path)];
    if (fromDoc === undefined) return;
    if (fromDoc === glossaryPath) {
      anchorEntries(tree, entries);
      return;
    }
    const linked = notLinkedIn(entries, termsByDoc[fromDoc] ?? []);
    linkTerms(tree, matcher, linked, glossaryPath);
  };
}
