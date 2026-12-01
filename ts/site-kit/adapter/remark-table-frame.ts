/**
 * A remark plugin: puts each table in a `<div class="kit-table">`, the frame that
 * shared/theme.css draws and scrolls sideways. The table inside can then fill the frame's width,
 * which a table that is itself the scrolling box cannot. The fallback renderer adds the same
 * frame (fallback/build.ts).
 */

import { SKIP, visit } from 'unist-util-visit';
import type { Root, RootContent, Table } from 'mdast';

/** The frame: a node with no Markdown meaning, which remark turns into the `div` its data names. */
function frameOf(table: Table): RootContent {
  const data = { hName: 'div', hProperties: { className: ['kit-table'] } };
  const frame = { type: 'kitTableFrame', data, children: [table] };
  return frame as unknown as RootContent;
}

export function remarkTableFrame() {
  return (tree: Root): void => {
    visit(tree, 'table', (node, index, parent) => {
      if (parent === undefined || index === undefined) return;
      parent.children[index] = frameOf(node) as Table;
      return SKIP;
    });
  };
}
