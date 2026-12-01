/**
 * The project board: modules and tickets. Pure functions with no imports.
 * Module data arrives already parsed (the caller picks the TOML parser); tickets are parsed
 * from the Markdown tables of tickets.md.
 */

export type TicketStatus = 'open' | 'partial' | 'done';

export type Ticket = {
  id: string;
  group: string;
  status: TicketStatus;
  text: string;
  owner: string;
  due: string;
  depends: string[];
};

/** One part of the project on the module map. */
export type Module = {
  id: string;
  name: string;
  note: string;
  status: string;
  row: number;
  col: number;
  span: number;
  feeds: string[];
  doc: string;
};

export type ModuleGraph = { title: string; description: string; statuses: Record<string, string>; modules: Module[] };

/** modules.toml as its TOML parser returns it; `modulesFrom` fills in the defaults. */
export type ParsedModules = {
  title?: string;
  description?: string;
  statuses?: Record<string, string>;
  module?: { id: string; name: string; note?: string; status: string; row: number; col: number; span?: number; feeds?: string[]; doc?: string }[];
};

// A ticket ID: capital letters, a dash and a number, such as T-12 or K-3.
const TICKET_ID = /\b[A-Z]+-\d+\b/g;
const MARKERS: Record<string, TicketStatus> = { '☐': 'open', '◐': 'partial', '☑': 'done' };

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function statusOf(text: string): TicketStatus | null {
  const marker = Object.keys(MARKERS).find((key) => text.trimStart().startsWith(key));
  return marker === undefined ? null : MARKERS[marker];
}

function withoutMarker(text: string): string {
  return text.replace(/^\s*[☐◐☑]\s*/, '');
}

/** Every ticket row under a "## Group" heading, with status from its ☐ ◐ ☑ marker. */
export function parseTickets(markdown: string): Ticket[] {
  const tickets: Ticket[] = [];
  let group = '';
  let header: string[] | null = null;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) {
      group = line.slice(3).trim();
      header = null;
      continue;
    }
    if (!line.startsWith('|')) {
      header = null;
      continue;
    }
    const cells = splitRow(line);
    if (cells[0] === 'ID') {
      header = cells.map((cell) => cell.toLowerCase());
      continue;
    }
    if (header === null || /^-+$/.test(cells[0].replace(/:/g, ''))) continue;

    const names: string[] = header;
    const cellOf = (name: string): string => cells[names.indexOf(name)] ?? '';
    const textCell = cellOf('ticket') || cellOf('item');
    tickets.push({
      id: cells[0],
      group,
      status: statusOf(textCell) ?? statusOf(cellOf('status')) ?? 'open',
      text: withoutMarker(textCell),
      owner: cellOf('owner'),
      due: cellOf('due').replace(/\*/g, ''),
      depends: cellOf('depends').match(TICKET_ID) ?? [],
    });
  }
  return tickets;
}

// What a table cell holds when it is empty on purpose.
const EMPTY = new Set(['', '—', '–', '-']);

/** The owners a ticket names, split on "+" or ","; a dash means none. */
export function ownersOf(ticket: { owner: string }): string[] {
  const owners = ticket.owner.split(/[+,]/).map((owner) => owner.trim());
  return owners.filter((owner) => !EMPTY.has(owner));
}

/** A cell's text, or "" when it holds a dash for "none". */
export function cellValue(text: string): string {
  return EMPTY.has(text.trim()) ? '' : text.trim();
}

/** How many items have each status, in the order of `statuses`. */
export function countBy<S extends string>(items: { status: string }[], statuses: S[]): { status: S; count: number }[] {
  return statuses.map((status) => ({ status, count: items.filter((item) => item.status === status).length }));
}

/**
 * modules.toml, already parsed into a plain object, as a sorted list of modules. The file has a
 * `title`, a `description`, a [statuses] table (status key -> label) and one [[module]] per part:
 * `id`, `name`, `note`, `status` (a key of [statuses]), `row` and `col` on the map's grid (from
 * 0), `span` (columns covered, default 1), `feeds` (ids of the modules that use this one's
 * output, default none) and `doc` (the doc that owns it, relative to docs/).
 */
export function modulesFrom(parsed: ParsedModules): ModuleGraph {
  const modules: Module[] = (parsed.module ?? []).map((module) => ({
    id: module.id,
    name: module.name,
    note: module.note ?? '',
    status: module.status,
    row: module.row,
    col: module.col,
    span: module.span ?? 1,
    feeds: module.feeds ?? [],
    doc: module.doc ?? '',
  }));
  modules.sort((a, b) => a.row - b.row || a.col - b.col);
  return { title: parsed.title ?? '', description: parsed.description ?? '', statuses: parsed.statuses ?? {}, modules };
}
