/**
 * Glossary terms, and the rule that links the first use of each term in a doc to its entry.
 * Pure functions with no imports.
 *
 * A glossary entry is a bold term at the start of a table row or of a paragraph:
 *
 *     | **Term** | Meaning |
 *     **Term.** Meaning, on one or more lines.
 *
 * A term with a part in brackets, such as "AFK (away from keyboard)" or "Deadline (DDL)", is
 * found under both names. Its anchor is "term-" and the slug of the whole bold text, so links
 * such as `glossary.md#term-routine` stay stable.
 */

/** A glossary entry: the bold text, its anchor, the names it is found under, its definition. */
export type GlossaryEntry = { term: string; id: string; names: string[]; definition: string };

/** Finds terms in text: one pattern for every name, and the entry a match stands for. */
export type TermMatcher = { pattern: RegExp; find: (match: string) => GlossaryEntry | undefined };

/** A run of text, and the entry when the run is a linked term. */
export type TermPart = { text: string; entry?: GlossaryEntry };

/** The anchor of a term: "term-" and its slug, "AFK (away from keyboard)" -> "term-afk-away-from-keyboard". */
export function glossaryId(term: string): string {
  const kept = term.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '');
  return `term-${kept.replace(/\s+/g, '-')}`;
}

/** Markdown as one line of plain text, for a tooltip: no links, code marks or emphasis. */
function plainText(markdown: string): string {
  const unlinked = markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
  const unmarked = unlinked.replace(/[`*]/g, '');
  return unmarked.replace(/\s+/g, ' ').trim();
}

/** "AFK (away from keyboard)" -> ["AFK", "away from keyboard"]; "Agenda" -> ["Agenda"]. */
function namesOf(term: string): string[] {
  const bracketed = /^(.+?)\s*\((.+)\)$/.exec(term);
  if (bracketed === null) return [term];
  return [bracketed[1], bracketed[2]];
}

/**
 * Text with curly quotes made straight. Starlight turns "don't" into "don’t"; terms are matched
 * on straight quotes in both builds. Each quote is one character, so offsets stay the same.
 */
function straightQuotes(text: string): string {
  return text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

function entryOf(bold: string, definition: string): GlossaryEntry {
  const term = straightQuotes(bold).trim().replace(/\.$/, '');
  return { term, id: glossaryId(term), names: namesOf(term), definition: plainText(definition) };
}

/** The entries of a glossary doc, in the order they appear. */
export function parseGlossary(markdown: string): GlossaryEntry[] {
  const entries: GlossaryEntry[] = [];
  for (const block of markdown.split(/\n\s*\n/)) {
    const text = block.trim();
    const paragraph = /^\*\*(.+?)\*\*\s*([\s\S]*)$/.exec(text);
    if (paragraph !== null) {
      entries.push(entryOf(paragraph[1], paragraph[2]));
      continue;
    }
    for (const line of text.split('\n')) {
      const row = /^\|\s*\*\*(.+?)\*\*\s*\|(.*)$/.exec(line);
      if (row === null) continue;
      const definition = row[2].replace(/\|\s*$/, '').replace(/\s\|\s/g, ' ');
      entries.push(entryOf(row[1], definition));
    }
  }
  return entries;
}

/** The entry whose bold text this is, in the glossary doc itself, or undefined. */
export function entryForBold(entries: GlossaryEntry[], bold: string): GlossaryEntry | undefined {
  const term = straightQuotes(bold).trim().replace(/\.$/, '');
  return entries.find((entry) => entry.term === term);
}

/** Acronyms such as GTD or A100 match only in their own case; words match in any case. */
function isCaseSensitive(name: string): boolean {
  const capitals = name.replace(/[^A-Z0-9]/g, '').length;
  return capitals >= 2;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * One pattern for every name, longest first, with an optional plural "s" or "es", and a lookup
 * from a match to its entry. A name inside a longer word, path or file name does not match.
 */
export function buildTermMatcher(entries: GlossaryEntry[]): TermMatcher {
  const byName = new Map<string, { name: string; entry: GlossaryEntry }>();
  for (const entry of entries) {
    for (const name of entry.names) byName.set(name.toLowerCase(), { name, entry });
  }
  const names = [...byName.values()].map((value) => value.name).sort((a, b) => b.length - a.length);
  const alternatives = names.map(escapeRegExp).join('|');
  // A glossary with no entries yet matches nothing.
  const pattern = names.length === 0
    ? /(?!)/gu
    : new RegExp(`(?<![\\p{L}\\p{N}_/.\\-])(?:${alternatives})(?:s|es)?(?![\\p{L}\\p{N}_/\\-])`, 'giu');

  const find = (match: string): GlossaryEntry | undefined => {
    const lower = match.toLowerCase();
    const found = byName.get(lower) ?? byName.get(lower.replace(/s$/, '')) ?? byName.get(lower.replace(/es$/, ''));
    if (found === undefined) return undefined;
    const stem = match.slice(0, found.name.length);
    if (isCaseSensitive(found.name) && stem !== found.name) return undefined;
    return found.entry;
  };
  return { pattern, find };
}

/**
 * Splits text into plain parts and term parts: [{text}, {text, entry}, ...]. Only the first use
 * of an entry becomes a term part; `linked` holds the ids already linked (or not to be linked),
 * and this function adds to it.
 */
export function splitTerms(text: string, matcher: TermMatcher, linked: Set<string>): TermPart[] {
  const parts: TermPart[] = [];
  let last = 0;
  for (const match of straightQuotes(text).matchAll(matcher.pattern)) {
    const entry = matcher.find(match[0]);
    if (entry === undefined || linked.has(entry.id)) continue;
    linked.add(entry.id);
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    const end = match.index + match[0].length;
    parts.push({ text: text.slice(match.index, end), entry });
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/**
 * Where each term is linked: only at its first use on the whole site, so a word with several
 * meanings is linked once, not on every page. `textsInOrder` lists [docPath, texts] in reading
 * order, each text a run of linkable doc text (no headings, links or code). Returns
 * { docPath: [entry ids it links] }.
 */
export function firstUses(textsInOrder: [string, string[]][], matcher: TermMatcher): Record<string, string[]> {
  const linked = new Set<string>();
  const byDoc: Record<string, string[]> = {};
  for (const [path, texts] of textsInOrder) {
    const parts = texts.flatMap((text) => splitTerms(text, matcher, linked));
    const terms = parts.flatMap((part) => (part.entry === undefined ? [] : [part.entry]));
    byDoc[path] = terms.map((entry) => entry.id);
  }
  return byDoc;
}

/** The ids a doc must not link: every entry but those `firstUses` gave it. Seeds `linked`. */
export function notLinkedIn(entries: GlossaryEntry[], ids: string[]): Set<string> {
  const own = new Set(ids);
  return new Set(entries.map((entry) => entry.id).filter((id) => !own.has(id)));
}
