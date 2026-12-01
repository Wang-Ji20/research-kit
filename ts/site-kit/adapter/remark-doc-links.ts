/**
 * A remark plugin: rewrites each link and picture in a synced doc with the core link rules.
 * A link to a file the site does not serve (code, contracts) keeps its text but loses its link;
 * such a picture becomes its alt text. Reference-style links ([text][id]) are turned into plain
 * links first, so both styles follow the same rules.
 */

import { relative } from 'node:path';
import { SKIP, visit } from 'unist-util-visit';
import { resolveLink } from '../core/links.js';
import { urlOf } from '../shared/urls.js';
import type { Definition, PhrasingContent, Root } from 'mdast';
import type { LinkRules } from '../core/links.js';

/** What the plugin needs: where the synced docs are, and which doc each synced file is. */
/** The part of a remark file the plugins read: its path on disk. */
export type MarkdownFile = { path: string };

export type DocLinksOptions = { contentDir: string; files: string[]; byContent: Record<string, string>; rules: LinkRules };

function definitionsOf(tree: Root): Map<string, Definition> {
  const definitions = new Map<string, Definition>();
  visit(tree, 'definition', (node) => {
    definitions.set(node.identifier, node);
  });
  return definitions;
}

/** Replaces each reference-style link or picture with a plain one, in its parent. */
function inlineReferences(tree: Root, definitions: Map<string, Definition>): void {
  visit(tree, (node, index, parent) => {
    if (node.type !== 'linkReference' && node.type !== 'imageReference') return;
    const definition = definitions.get(node.identifier);
    if (definition === undefined || parent === undefined || index === undefined) return;
    const { url, title } = definition;
    const inlined: PhrasingContent = node.type === 'linkReference'
      ? { type: 'link', url, title, children: node.children }
      : { type: 'image', url, title, alt: node.alt };
    parent.children.splice(index, 1, inlined);
  });
}

export function remarkDocLinks({ contentDir, files, byContent, rules }: DocLinksOptions) {
  const fileSet = new Set(files);
  return () => (tree: Root, file: MarkdownFile): void => {
    const fromDoc = byContent[relative(contentDir, file.path)];
    if (fromDoc === undefined) return;
    const definitions = definitionsOf(tree);
    inlineReferences(tree, definitions);
    visit(tree, (node, index, parent) => {
      if (node.type !== 'link' && node.type !== 'image' && node.type !== 'definition') return undefined;
      const target = resolveLink(fromDoc, node.url, fileSet, rules);
      const url = urlOf(target);
      if (url !== null) {
        node.url = url;
        return undefined;
      }
      if (parent === undefined || index === undefined) return undefined;
      if (node.type === 'definition') {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
      const alt = node.type === 'image' ? node.alt || ('path' in target ? target.path : node.url) : '';
      const kept: PhrasingContent[] = node.type === 'image' ? [{ type: 'text', value: `[picture: ${alt}]` }] : node.children;
      parent.children.splice(index, 1, ...kept);
      return [SKIP, index];
    });
  };
}
