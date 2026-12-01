/**
 * The two dashboards as HTML strings, built at build time from the files the site config names.
 * Both renderers wrap this HTML in their own page; neither has a copy of the markup. Every word
 * comes from the project's files, except the generic headings ("Tickets", "Table", "Column").
 *
 * Each renderer returns the HTML and the page's headings, in the shape Starlight's table of
 * contents takes, so a dashboard page lays out like a doc page.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cellValue, countBy, modulesFrom, ownersOf, parseTickets } from '../core/board.js';
import { barChartSvg } from '../core/chart.js';
import { moduleMapSvg } from '../core/modulemap.js';
import { resolveLink } from '../core/links.js';
import { createSlugger } from '../core/slug.js';
import { captionOf, tableFromMarkdown, withoutRows } from '../core/results.js';
import { escapeHtml, inlineHtml } from './inline.js';
import { urlOf } from './urls.js';
import type { Module, ModuleGraph, ParsedModules, Ticket } from '../core/board.js';
import type { LinkRules } from '../core/links.js';
import type { ResultTable } from '../core/results.js';
import type { ProgressFiles, ResultsConfig, SiteConfig } from './config.js';

export type Heading = { depth: number; slug: string; text: string };
export type DashboardHtml = { html: string; headings: Heading[] };
/** Adds a heading to the page's list and returns its HTML. */
type AddHeading = (depth: number, text: string) => string;
type CellHtml = (text: string) => string;

// The board's columns, in order, with their headings.
const BOARD_COLUMNS: [Ticket['status'], string][] = [['open', 'Open'], ['partial', 'Partly done'], ['done', 'Done']];

/** A collector of a page's headings: `add` returns the heading's HTML with a GitHub anchor. */
function headingList(): { headings: Heading[]; add: AddHeading } {
  const slug = createSlugger();
  const headings: Heading[] = [];
  const add: AddHeading = (depth, text) => {
    const id = slug(text);
    headings.push({ depth, slug: id, text });
    return `<h${depth} id="${id}">${escapeHtml(text)}</h${depth}>`;
  };
  return { headings, add };
}

function statusHtml(status: string, label: string): string {
  return `<span class="status status-${status}"><span class="status-dot"></span>${escapeHtml(label)}</span>`;
}

function tilesHtml(counts: { status: string; count: number }[], labelOf: (status: string) => string): string {
  const tiles = counts.map(({ status, count }) => `<figure class="tile"><figcaption class="tile-label">${escapeHtml(labelOf(status))}</figcaption><div class="tile-value">${count}</div></figure>`);
  return `<div class="tiles">${tiles.join('')}</div>`;
}

/** One ticket as a card: ID and group, text, then owners, due date and dependencies. */
function ticketCardHtml(ticket: Ticket, cellHtml: CellHtml): string {
  const owners = ownersOf(ticket);
  const due = cellValue(ticket.due);
  const tags = owners.map((owner) => `<span class="tag owner">${escapeHtml(owner)}</span>`);
  if (due !== '') tags.push(`<span class="tag due">Due ${escapeHtml(due)}</span>`);
  for (const id of ticket.depends) tags.push(`<span class="tag needs">needs ${escapeHtml(id)}</span>`);
  const data = `data-id="${escapeHtml(ticket.id)}" data-owners="${escapeHtml(owners.join('|'))}" data-depends="${escapeHtml(ticket.depends.join(' '))}"`;
  const head = `<div class="card-head"><span class="ticket-id">${escapeHtml(ticket.id)}</span><span class="ticket-group">${escapeHtml(ticket.group)}</span></div>`;
  const tagsHtml = tags.length === 0 ? '' : `<div class="tags">${tags.join('')}</div>`;
  return `<li class="ticket" ${data}>${head}<div class="ticket-text">${cellHtml(ticket.text)}</div>${tagsHtml}</li>`;
}

/**
 * The tickets as a board: one column per status. The owner buttons stay hidden until
 * shared/board-ui.js runs; without it every ticket shows. `not-content` keeps Starlight's
 * spacing between Markdown blocks out of the cards.
 */
function ticketBoardHtml(tickets: Ticket[], cellHtml: CellHtml, add: AddHeading): string {
  const owners = [...new Set(tickets.flatMap(ownersOf))].sort();
  const buttons = ['All', ...owners].map((owner, index) => {
    const pressed = index === 0 ? 'true' : 'false';
    const value = index === 0 ? '' : owner;
    return `<button type="button" data-owner="${escapeHtml(value)}" aria-pressed="${pressed}">${escapeHtml(owner)}</button>`;
  });
  const parts = [`<div class="owner-filter" role="group" aria-label="Owner" hidden>${buttons.join('')}</div>`, '<div class="board not-content">'];
  for (const [status, title] of BOARD_COLUMNS) {
    const inColumn = tickets.filter((ticket) => ticket.status === status);
    const cards = inColumn.map((ticket) => ticketCardHtml(ticket, cellHtml));
    const heading = add(3, title);
    parts.push(`<section class="column column-${status}"><div class="column-head">${heading}<span class="count">${inColumn.length}</span></div><ul>${cards.join('')}</ul></section>`);
  }
  parts.push('</div>');
  return parts.join('');
}

/** The module map with its legend and description, in a framed panel. */
function moduleMapHtml(graph: ModuleGraph, files: Set<string>, rules: LinkRules): string {
  const hrefOf = (module: Module): string | null => {
    if (module.doc === '') return null;
    const target = resolveLink('README.md', module.doc, files, rules);
    return urlOf(target);
  };
  const svg = moduleMapSvg(graph, hrefOf);
  const legend = Object.entries(graph.statuses).map(([status, label]) => `<li>${statusHtml(status, label)}</li>`);
  return `<figure class="module-map"><ul class="legend">${legend.join('')}</ul>${svg}<figcaption>${escapeHtml(graph.description)}</figcaption></figure>`;
}

/** The progress dashboard. `parseToml` is injected, so this module needs no TOML library. */
export function progressHtml(config: SiteConfig, progress: ProgressFiles, files: Set<string>, parseToml: (text: string) => unknown): DashboardHtml {
  const modulesText = readFileSync(join(config.docsDir, progress.modules), 'utf8');
  const ticketsText = readFileSync(join(config.docsDir, progress.tickets), 'utf8');
  // The file's shape is documented in core/board.ts; a TOML parser cannot know it.
  const parsedModules = parseToml(modulesText) as ParsedModules;
  const graph = modulesFrom(parsedModules);
  const tickets = parseTickets(ticketsText);
  const moduleCounts = countBy(graph.modules, ['done', 'partial', 'todo']);
  const cellHtml: CellHtml = (text) => inlineHtml(text, progress.tickets, files, config.links);

  const { headings, add } = headingList();
  // The module map first: the whole project at a glance.
  const parts = ['<div class="viz-root">', add(2, graph.title)];
  parts.push(tilesHtml(moduleCounts, (status) => `Modules ${graph.statuses[status]}`));
  parts.push(moduleMapHtml(graph, files, config.links));
  parts.push(add(2, 'Tickets'), ticketBoardHtml(tickets, cellHtml, add), '</div>');
  return { html: parts.join('\n'), headings };
}

function resultTableHtml(table: ResultTable): string {
  const format = (value: number | null): string => (value === null ? '–' : String(value));
  const header = ['Model', ...table.columns].map((column) => `<th>${escapeHtml(column)}</th>`).join('');
  const rows: string[] = [];
  for (const group of table.groups) {
    if (group.name !== '') rows.push(`<tr class="group-row"><th colspan="${table.columns.length + 1}">${escapeHtml(group.name)}</th></tr>`);
    for (const row of group.rows) {
      const cells = table.columns.map((column) => `<td class="number">${format(row.values[column])}</td>`).join('');
      rows.push(`<tr><td>${escapeHtml(row.label)}</td>${cells}</tr>`);
    }
  }
  return `<div class="table-scroll"><table><thead><tr>${header}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

/** The results dashboard: a column picker, one chart per column, and the full table. */
export function resultsHtml(results: ResultsConfig): DashboardHtml {
  const markdown = readFileSync(results.file, 'utf8');
  const table = tableFromMarkdown(markdown);
  const chartTable = withoutRows(table, results.tableOnlyRows);
  const wanted = results.columns ?? table.columns;
  const columns = wanted.filter((column) => table.columns.includes(column));
  const options = { referenceGroups: results.referenceGroups, max: results.max };

  const { headings, add } = headingList();
  const parts = ['<div class="viz-root">', `<p>${escapeHtml(table.title)}</p>`];
  const choices = columns.map((column) => `<option value="${escapeHtml(column)}">${escapeHtml(column)}</option>`);
  parts.push(`<label class="picker">Column <select id="column-picker">${choices.join('')}</select></label>`);
  for (const [index, column] of columns.entries()) {
    const svg = barChartSvg(chartTable, column, options);
    const hidden = index === 0 ? '' : ' hidden';
    parts.push(`<figure class="chart" data-column="${escapeHtml(column)}"${hidden}>${svg}</figure>`);
  }
  parts.push('<div id="chart-tooltip" role="status" hidden></div>');
  parts.push(add(2, 'Table'), `<p class="caption">${escapeHtml(captionOf(markdown))}</p>`, resultTableHtml(table), '</div>');
  return { html: parts.join('\n'), headings };
}
