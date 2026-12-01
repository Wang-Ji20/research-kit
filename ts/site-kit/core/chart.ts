/**
 * A horizontal bar chart for one column of a ResultTable, as an SVG string. Bars are grouped and
 * coloured by row group (var(--series-N)); reference groups (such as chance) are dashed lines.
 * Its classes are styled in shared/viz.css.
 * Pure function with no imports beyond core, so every site renderer draws the same chart.
 */

import { barsFor } from './results.js';
import type { Bar, ResultTable } from './results.js';

/** A line of the chart: a group's heading, or a bar. */
type ChartRow =
  | { kind: 'group'; y: number; label: string; color: string }
  | { kind: 'bar'; y: number; label: string; group: string; value: number; color: string };

const WIDTH = 720;
const LABEL = 210;
const RIGHT = 16;
const TOP = 28;
const ROW = 26;
const BAR = 14;
// A band under the bars for the reference lines' labels, so no label covers a bar.
const BOTTOM = 22;

function escapeXml(text: string | number): string {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function layoutRows(bars: Bar[], barGroups: string[]): { rows: ChartRow[]; plotBottom: number; height: number } {
  const rows: ChartRow[] = [];
  let y = TOP;
  for (const [groupIndex, group] of barGroups.entries()) {
    const inGroup = bars.filter((bar) => bar.group === group);
    if (inGroup.length === 0) continue;
    const color = `var(--series-${groupIndex + 1})`;
    rows.push({ kind: 'group', y, label: group, color });
    y += ROW;
    for (const bar of inGroup) {
      rows.push({ kind: 'bar', y, label: bar.label, group, value: bar.value, color });
      y += ROW;
    }
  }
  return { rows, plotBottom: y + 4, height: y + 4 + BOTTOM };
}

/** Options of a chart: groups drawn as reference lines, and the value at the axis's right end. */
export type ChartOptions = { referenceGroups?: string[]; max?: number };

export function barChartSvg(table: ResultTable, column: string, { referenceGroups = [], max = 100 }: ChartOptions = {}): string {
  const plotWidth = WIDTH - LABEL - RIGHT;
  const x = (value: number): number => LABEL + (Math.min(value, max) / max) * plotWidth;
  const bars = barsFor(table, column);
  const groupNames = table.groups.map((group) => group.name);
  const barGroups = groupNames.filter((name) => !referenceGroups.includes(name));
  const references = bars.filter((bar) => referenceGroups.includes(bar.group));
  const { rows, plotBottom, height } = layoutRows(bars, barGroups);
  const parts: string[] = [];

  for (const tick of [0, 0.25, 0.5, 0.75, 1].map((share) => share * max)) {
    const kind = tick === 0 ? 'axis' : 'grid';
    parts.push(`<line x1="${x(tick)}" x2="${x(tick)}" y1="${TOP - 6}" y2="${plotBottom}" class="${kind}"/>`);
    parts.push(`<text x="${x(tick)}" y="${TOP - 12}" class="tick" text-anchor="middle">${tick}</text>`);
  }
  for (const row of rows) {
    if (row.kind === 'group') {
      parts.push(`<rect x="8" y="${row.y + 7}" width="10" height="10" rx="2" fill="${row.color}"/>`);
      parts.push(`<text x="24" y="${row.y + 16}" class="group-label">${escapeXml(row.label)}</text>`);
      continue;
    }
    const tip = escapeXml(`${row.label} · ${row.group} · ${column} ${row.value}`);
    const width = Math.max(x(row.value) - LABEL, 1);
    parts.push(`<g class="row" data-tip="${tip}">`);
    parts.push(`<rect x="0" y="${row.y}" width="${WIDTH}" height="${ROW}" class="hit"/>`);
    parts.push(`<text x="${LABEL - 8}" y="${row.y + 17}" class="row-label" text-anchor="end">${escapeXml(row.label)}</text>`);
    parts.push(`<rect x="${LABEL}" y="${row.y + (ROW - BAR) / 2}" width="${width}" height="${BAR}" rx="4" fill="${row.color}"/>`);
    parts.push('</g>');
  }
  for (const reference of references) {
    const tip = escapeXml(`${reference.label} · ${column} ${reference.value}`);
    const at = x(reference.value);
    parts.push(`<g class="row" data-tip="${tip}">`);
    parts.push(`<line x1="${at}" x2="${at}" y1="${TOP}" y2="${plotBottom + 6}" class="reference"/>`);
    parts.push(`<rect x="${at - 6}" y="${TOP}" width="12" height="${height - TOP}" class="hit"/>`);
    parts.push(`<text x="${at}" y="${height - 4}" class="reference-label" text-anchor="middle">${escapeXml(reference.label)}</text>`);
    parts.push('</g>');
  }
  const label = escapeXml(`${column} by row; the table lists every value.`);
  return `<svg viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${label}">${parts.join('')}</svg>`;
}
