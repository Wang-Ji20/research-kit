/**
 * The site's URL layout: a doc at "design/data.md" lives at /design/data/, a picture at
 * /_docs/<path>, the site's own files under /_kit/. Both renderers (Starlight and the fallback) use this layout, so links and
 * bookmarks keep working when one replaces the other.
 */

import { docRoute } from '../core/links.js';
import type { LinkTarget } from '../core/links.js';

export const ASSET_PREFIX = '/_docs/';
// Files of the site itself rather than of the docs: the logo, and the fallback's CSS.
export const KIT_PREFIX = '/_kit/';

/** The URL the site's logo, the picture at `logo`, is served at. */
export function logoUrl(logo: string): string {
  const extension = logo.slice(logo.lastIndexOf('.'));
  return `${KIT_PREFIX}logo${extension}`;
}

/** The URL of a doc route: "" -> "/", "design" -> "/design/". */
export function routeUrl(route: string): string {
  return route === '' ? '/' : `/${route}/`;
}

/** The URL of a doc, and of a place in it when `anchor` is not "". */
export function docUrl(path: string, anchor: string): string {
  const route = docRoute(path);
  const page = routeUrl(route);
  return anchor === '' ? page : `${page}#${anchor}`;
}

/** The URL of a core link target, or null when it is not linkable on the site. */
export function urlOf(target: LinkTarget): string | null {
  if (target.kind === 'external') return target.href;
  if (target.kind === 'asset') return `${ASSET_PREFIX}${target.path}`;
  if (target.kind === 'doc') return docUrl(target.path, target.anchor);
  return null;
}
