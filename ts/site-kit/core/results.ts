/**
 * Result tables: the shape a results dashboard reads, and a reader for Markdown tables.
 * Pure functions with no imports.
 *
 * A pipeline can write a ResultTable as JSON directly; `tableFromMarkdown` reads the tables our
 * scripts already print.
 */

/** One row: its label, and per column a number, or null for "–". */
export type ResultRow = { label: string; values: Record<string, number | null> };
export type ResultGroup = { name: string; rows: ResultRow[] };
export type ResultTable = { title: string; columns: string[]; groups: ResultGroup[] };
/** One bar of a chart: a row that has a value in the charted column. */
export type Bar = { label: string; group: string; value: number };

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function numberOf(cell: string): number | null {
  const value = Number.parseFloat(cell.replace(/,/g, ''));
  return Number.isNaN(value) ? null : value;
}

/**
 * The first Markdown table under the heading `## <title>` (or the first table in the text).
 * A row whose first cell is *italic* and whose other cells are empty starts a group.
 */
export function tableFromMarkdown(markdown: string): ResultTable {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => line.startsWith('|'));
  const headingLine = lines.slice(0, start).reverse().find((line) => line.startsWith('## '));
  const tableLines: string[] = [];
  for (const line of lines.slice(start)) {
    if (!line.startsWith('|')) break;
    tableLines.push(line);
  }
  const columns = splitRow(tableLines[0]).slice(1);
  const groups: ResultGroup[] = [];
  for (const line of tableLines.slice(2)) {
    const [label, ...cells] = splitRow(line);
    const groupName = /^\*([^*]+)\*$/.exec(label);
    if (groupName !== null && cells.every((cell) => cell === '')) {
      groups.push({ name: groupName[1], rows: [] });
      continue;
    }
    if (groups.length === 0) groups.push({ name: '', rows: [] });
    const values = Object.fromEntries(columns.map((column, index) => [column, numberOf(cells[index] ?? '')]));
    groups[groups.length - 1].rows.push({ label, values });
  }
  return { title: headingLine === undefined ? '' : headingLine.slice(3).trim(), columns, groups };
}

/** One column of a table as bars: every row that has a value, with its group. */
export function barsFor(table: ResultTable, column: string): Bar[] {
  const bars: Bar[] = [];
  for (const group of table.groups) {
    for (const row of group.rows) {
      const value = row.values[column];
      if (value !== null && value !== undefined) bars.push({ label: row.label, group: group.name, value });
    }
  }
  return bars;
}

/** The table without the rows whose label is in `labels`, such as counts that are not scores. */
export function withoutRows(table: ResultTable, labels: string[]): ResultTable {
  const groups = table.groups.map((group) => ({ ...group, rows: group.rows.filter((row) => !labels.includes(row.label)) }));
  return { ...table, groups };
}

/** The italic line a generated table starts with, such as "*All runs: ...*". */
export function captionOf(markdown: string): string {
  const match = /^\*(.+)\*/.exec(markdown);
  return match === null ? '' : match[1];
}
