/**
 * Links inside a docs folder. A doc path is relative to docs/, such as "design/data.md".
 * Pure functions with no imports: the site framework calls them, they never call it.
 */

/**
 * The link rules from the site config: `unserved` lists folder prefixes the site leaves out;
 * `papers` is a folder (with a trailing "/") of PDFs named by arXiv ID, which open the paper's
 * arXiv page instead, or "" for none.
 */
export type LinkRules = { unserved: string[]; papers: string };

/**
 * What a link points to: a doc on the site, a picture, a page elsewhere, or a file outside the
 * served docs (shown but not linked).
 */
export type LinkTarget =
  | { kind: 'doc'; path: string; anchor: string }
  | { kind: 'asset'; path: string }
  | { kind: 'external'; href: string }
  | { kind: 'repo'; path: string };

// The link rules of a site that serves all of docs/ and has no paper folder.
export const NO_RULES: LinkRules = { unserved: [], papers: '' };

const ASSET_EXTENSIONS = ['.png', '.svg', '.jpg', '.jpeg', '.gif', '.webp', '.avif'];

// A paper's PDF link and the abstract page it opens instead: [pattern, replacement].
const ABSTRACT_PAGES: [RegExp, string][] = [
  [/^https?:\/\/arxiv\.org\/(?:pdf|html)\/(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?\/?$/, 'https://arxiv.org/abs/$1'],
  [/^(https?:\/\/openaccess\.thecvf\.com\/content\/[^/]+)\/papers\/(.+)\.pdf$/, '$1/html/$2.html'],
  [/^(https?:\/\/proceedings\.(?:iclr|neurips)\.cc\/paper_files\/paper\/\d{4})\/file\/(\w+)-Paper-(\w+)\.pdf$/, '$1/hash/$2-Abstract-$3.html'],
  [/^(https?:\/\/aclanthology\.org\/[^/]+)\.pdf$/, '$1/'],
  [/^(https?:\/\/openreview\.net)\/pdf\?id=(.+)$/, '$1/forum?id=$2'],
];
// A PDF named by its arXiv ID, such as "2501.01234.pdf" or "2501.01234v2.pdf".
const ARXIV_FILE = /^(\d{4}\.\d{4,5}(?:v\d+)?)\.pdf$/;

/** The abstract page for a link to a paper's PDF, or the link unchanged. */
export function abstractPage(href: string): string {
  for (const [pattern, replacement] of ABSTRACT_PAGES) {
    if (pattern.test(href)) return href.replace(pattern, replacement);
  }
  return href;
}

/** Joins a relative href to the folder of a doc. Paths outside docs/ start with "../". */
export function joinPath(fromDoc: string, href: string): string {
  const parts = fromDoc.split('/').slice(0, -1);
  for (const part of href.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..' && parts.length > 0 && parts[parts.length - 1] !== '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  const joined = parts.join('/');
  return href.endsWith('/') && joined !== '' ? `${joined}/` : joined;
}

function extensionOf(path: string): string {
  const name = path.split('/').pop() ?? '';
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
}

/**
 * What a Markdown link in `fromDoc` points to. `files` holds every doc path the site serves;
 * `rules` comes from the site config.
 */
export function resolveLink(fromDoc: string, href: string, files: Set<string>, rules: LinkRules = NO_RULES): LinkTarget {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return { kind: 'external', href: abstractPage(href) };

  const hashAt = href.indexOf('#');
  const pathPart = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const anchor = hashAt >= 0 ? decodeURIComponent(href.slice(hashAt + 1)) : '';
  if (pathPart === '') return { kind: 'doc', path: fromDoc, anchor };

  const path = joinPath(fromDoc, decodeURIComponent(pathPart));
  const inPapers = rules.papers !== '' && path.startsWith(rules.papers);
  const paper = inPapers ? ARXIV_FILE.exec(path.slice(rules.papers.length)) : null;
  if (paper !== null) return { kind: 'external', href: `https://arxiv.org/abs/${paper[1]}` };
  const isUnserved = rules.unserved.some((prefix) => path.startsWith(prefix));
  if (path.startsWith('../') || isUnserved) return { kind: 'repo', path: path.replace(/^(\.\.\/)+/, '') };

  const extension = extensionOf(path);
  if (extension === '') {
    const readme = `${path.replace(/\/?$/, '/')}README.md`;
    if (files.has(readme)) return { kind: 'doc', path: readme, anchor };
    return { kind: 'repo', path: `docs/${path}` };
  }
  if (extension === '.md' && files.has(path)) return { kind: 'doc', path, anchor };
  if (ASSET_EXTENSIONS.includes(extension)) return { kind: 'asset', path };
  return { kind: 'repo', path: `docs/${path}` };
}

/** The site route of a doc: "design/README.md" -> "design", "README.md" -> "", lower case. */
export function docRoute(path: string): string {
  const route = path.replace(/\.md$/, '').replace(/(^|\/)README$/, '');
  return route.replace(/\/$/, '').toLowerCase();
}

/** The title of a Markdown doc: its first "# " heading, or its file name. */
export function docTitle(markdown: string, path: string): string {
  const heading = /^# (.+)$/m.exec(markdown);
  if (heading !== null) return heading[1].trim();
  const name = path.split('/').pop() ?? path;
  return name.replace(/\.md$/, '');
}

/**
 * For each doc, the docs that link to it, sorted, without itself: { "design/data.md":
 * ["README.md", ...] }. `markdownByPath` maps each doc path to its text. A Markdown link inside
 * a code block counts too.
 */
export function backlinksFrom(markdownByPath: Record<string, string>, files: Set<string>, rules: LinkRules = NO_RULES): Record<string, string[]> {
  const backlinks: Record<string, string[]> = {};
  for (const [fromDoc, markdown] of Object.entries(markdownByPath)) {
    const hrefs = [...markdown.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]);
    const targets = hrefs.map((href) => resolveLink(fromDoc, href, files, rules));
    const docs = targets.flatMap((target) => (target.kind === 'doc' && target.path !== fromDoc ? [target.path] : []));
    for (const path of new Set(docs)) {
      backlinks[path] = [...(backlinks[path] ?? []), fromDoc];
    }
  }
  for (const path of Object.keys(backlinks)) backlinks[path].sort();
  return backlinks;
}
