/**
 * The module map: each module of modules.toml as a box on its grid (`row`, `col`, `span`), with
 * an arrow from a module to each module it `feeds`. An SVG string; its classes are styled in
 * shared/viz.css. Pure function with no imports but types.
 */

import type { Module, ModuleGraph } from './board.js';

type Box = { x: number; y: number; w: number };

const WIDTH = 960;
const MARGIN = 24;
const GAP = 24;
const BOX = 62;
const ROW = 108;
const SHADOW = 5;

function escapeXml(text: string): string {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function boxOf(module: Module, column: number): Box {
  return { x: MARGIN + module.col * column + GAP / 2, y: MARGIN + module.row * ROW, w: module.span * column - GAP };
}

/** A curve from one box to another: bottom to top between rows, side to side within a row. */
function edgePath(from: Box, to: Box): string {
  const fromCenter = from.x + from.w / 2;
  const toCenter = to.x + to.w / 2;
  if (to.y > from.y) {
    const mid = (from.y + BOX + to.y) / 2;
    return `M ${fromCenter} ${from.y + BOX} C ${fromCenter} ${mid}, ${toCenter} ${mid}, ${toCenter} ${to.y - 4}`;
  }
  if (to.y < from.y) {
    const mid = (to.y + BOX + from.y) / 2;
    return `M ${fromCenter} ${from.y} C ${fromCenter} ${mid}, ${toCenter} ${mid}, ${toCenter} ${to.y + BOX + 4}`;
  }
  const rightward = to.x > from.x;
  const x1 = rightward ? from.x + from.w : from.x;
  const x2 = rightward ? to.x - 4 : to.x + to.w + 4;
  const y = from.y + BOX / 2;
  return `M ${x1} ${y} L ${x2} ${y}`;
}

/**
 * The map of `graph` (from modulesFrom in board.ts). `hrefOf(module)` gives the URL a box links
 * to, or null; the caller owns the site's URL layout.
 */
export function moduleMapSvg(graph: ModuleGraph, hrefOf: (module: Module) => string | null): string {
  const columns = Math.max(...graph.modules.map((module) => module.col + module.span));
  const rows = Math.max(...graph.modules.map((module) => module.row)) + 1;
  const column = (WIDTH - 2 * MARGIN) / columns;
  const height = 2 * MARGIN + (rows - 1) * ROW + BOX + SHADOW;
  const boxes = new Map(graph.modules.map((module) => [module.id, boxOf(module, column)]));
  const parts: string[] = [];

  for (const module of graph.modules) {
    for (const feed of module.feeds) {
      const to = boxes.get(feed);
      if (to === undefined) continue;
      const from = boxOf(module, column);
      const path = edgePath(from, to);
      parts.push(`<path d="${path}" class="edge" marker-end="url(#module-arrow)"/>`);
    }
  }
  for (const module of graph.modules) {
    const box = boxOf(module, column);
    const href = hrefOf(module);
    const status = graph.statuses[module.status] ?? module.status;
    parts.push(href === null ? '<g class="node">' : `<a href="${escapeXml(href)}" class="node">`);
    parts.push(`<title>${escapeXml(`${module.name}: ${status}. ${module.note}`)}</title>`);
    parts.push(`<rect x="${box.x + SHADOW}" y="${box.y + SHADOW}" width="${box.w}" height="${BOX}" class="shadow"/>`);
    parts.push(`<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${BOX}" class="box status-${escapeXml(module.status)}"/>`);
    if (module.status === 'partial') parts.push(`<rect x="${box.x}" y="${box.y}" width="10" height="${BOX}" class="partial-bar"/>`);
    parts.push(`<text x="${box.x + 20}" y="${box.y + 26}" class="name">${escapeXml(module.name)}</text>`);
    parts.push(`<text x="${box.x + 20}" y="${box.y + 46}" class="note">${escapeXml(module.note)}</text>`);
    parts.push(href === null ? '</g>' : '</a>');
  }

  const arrow = '<marker id="module-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker>';
  return `<svg viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${escapeXml(graph.title)}"><defs>${arrow}</defs>${parts.join('')}</svg>`;
}
