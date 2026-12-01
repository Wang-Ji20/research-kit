/**
 * Checks that the fallback still covers the Starlight site: every page of the Starlight build
 * must exist in the fallback build at the same address, and every internal link in the fallback
 * must resolve. A fallback nobody runs breaks unnoticed, so `site-kit check` builds both and
 * runs this.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// Pages only Starlight makes, which the fallback leaves out on purpose.
const STARLIGHT_ONLY = new Set(['404.html']);

function pagesIn(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true, recursive: true });
  const pages = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.html'));
  return pages.map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

function brokenLinks(dir: string, pages: string[]): string[] {
  const broken: string[] = [];
  for (const page of pages) {
    const html = readFileSync(join(dir, page), 'utf8');
    const hrefs = [...html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)].map((match) => match[1]);
    for (const href of hrefs) {
      const path = join(dir, decodeURIComponent(href));
      const exists = existsSync(path) && (!href.endsWith('/') || existsSync(join(path, 'index.html')));
      if (!exists) broken.push(`${page} -> ${href}`);
    }
  }
  return broken;
}

/** Compares the two build folders; returns the exit code, 0 when they match. */
export function checkParity(dist: string, distPlain: string): number {
  const starlight = pagesIn(dist).filter((page) => !STARLIGHT_ONLY.has(page));
  const fallbackPages = pagesIn(distPlain);
  const fallbackSet = new Set(fallbackPages);
  const missing = starlight.filter((page) => !fallbackSet.has(page));
  const broken = brokenLinks(distPlain, fallbackPages);
  for (const page of missing) console.error(`missing in fallback: ${page}`);
  for (const link of broken) console.error(`broken in fallback: ${link}`);
  console.log(`parity: ${starlight.length} Starlight pages, ${fallbackPages.length} fallback pages, ${missing.length} missing, ${broken.length} broken links`);
  return missing.length + broken.length === 0 ? 0 : 1;
}
