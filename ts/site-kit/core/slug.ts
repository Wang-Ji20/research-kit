/**
 * Heading anchors as GitHub makes them, so "#section" links in docs/ work on GitHub, in
 * Starlight (which uses github-slugger) and in the fallback alike. Pure, no imports.
 */

/** A slugger for one page: a repeated heading gets "-1", "-2" appended, as on GitHub. */
export function createSlugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text) => {
    const base = text.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}
