/**
 * Broken links in the docs: a relative Markdown link whose file does not exist, or whose
 * "#fragment" names no heading or `id` in the doc it points to. Links in fenced code are left
 * out; links to other sites are not checked. Pure: the caller passes the docs' text and a test
 * for whether a path exists.
 */

import { joinPath } from './links.js';
import { createSlugger } from './slug.js';

const LINK = /\]\(([^)\s]+)\)/g;
const HEADING = /^#{1,6}\s+(.*)$/gm;
const HTML_ID = /id="([^"]+)"/g;
const FENCE = /```[\s\S]*?```/g;

/** The anchors of a doc: its headings as GitHub slugs them, and every `id="…"` in it. */
export function anchorsOf(text: string): Set<string> {
  const slug = createSlugger();
  const headings = [...text.matchAll(HEADING)].map((match) => match[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'));
  const ids = [...text.matchAll(HTML_ID)].map((match) => match[1]);
  return new Set([...headings.map((heading) => slug(heading)), ...ids]);
}

/**
 * One line per broken link, such as "a.md: no anchor b.md#x". `texts` maps each doc's path in
 * docs/ to its text; `exists` says whether a path relative to docs/ (it may start with "../")
 * names a file or folder.
 */
export function brokenLinks(texts: Record<string, string>, exists: (path: string) => boolean): string[] {
  const anchors = new Map<string, Set<string>>();
  const anchorsAt = (path: string) => {
    if (!anchors.has(path)) anchors.set(path, anchorsOf(texts[path]));
    return anchors.get(path) as Set<string>;
  };
  const problems: string[] = [];
  for (const [doc, text] of Object.entries(texts)) {
    const prose = text.replace(FENCE, '');
    for (const match of prose.matchAll(LINK)) {
      const href = match[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
      const hashAt = href.indexOf('#');
      const pathPart = hashAt >= 0 ? href.slice(0, hashAt) : href;
      const fragment = hashAt >= 0 ? decodeURIComponent(href.slice(hashAt + 1)) : '';
      const target = pathPart === '' ? doc : joinPath(doc, decodeURIComponent(pathPart));
      if (!exists(target)) {
        problems.push(`${doc}: missing ${href}`);
        continue;
      }
      const checkable = fragment !== '' && target in texts;
      if (checkable && !anchorsAt(target).has(fragment)) problems.push(`${doc}: no anchor ${href}`);
    }
  }
  return problems;
}
