/**
 * One file of a private Hugging Face repository, read through the server with the server's token,
 * so a page (a `<video>` in a viewer) can show it without ever holding the token.
 *
 *     hfFile(request, { repo: 'CoEgoGuide/CoEgoGuide1', kind: 'datasets', path, token: env.HF_TOKEN })
 *
 * The site fixes the repository; only the path inside it comes from the request. GET and HEAD,
 * with Range passed through so a video can seek. Web-standard Request and Response only, no
 * imports: a Worker and Node (research-kit/serve) both run it. Put research-kit/gate in front.
 * Design: docs/design/shared-parts.md.
 */

export type HfFileOptions = {
  /** `owner/name`, fixed by the site, never taken from the request. */
  repo: string;
  /** The kind of repository. Default `datasets`. */
  kind?: 'datasets' | 'models' | 'spaces';
  /** A branch, tag or commit. Default `main`. */
  revision?: string;
  /** The file inside the repository, such as `videos/a.mp4`. */
  path: string;
  /** The server's Hugging Face token. Sent to huggingface.co only. */
  token?: string;
  /** For tests: the fetch to use. Default the global fetch. */
  fetcher?: typeof fetch;
};

const HF_HOST = 'huggingface.co';
// Large files redirect to signed storage URLs, sometimes twice.
const MAX_HOPS = 2;
// What comes back to the browser. Hugging Face's cache-control is dropped, so a gate's `private` holds.
const PASSED = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified'];
// Storage often answers application/octet-stream, which some browsers will not play.
const VIDEO_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
};

function plain(status: number, text: string, headers: Record<string, string> = {}): Response {
  return new Response(`${text}\n`, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...headers } });
}

/** The path's segments, or null if it is empty or could leave the repository. */
export function cleanPath(path: string): string[] | null {
  const segments = path.split('/').filter((segment) => segment !== '');
  if (segments.length === 0) return null;
  if (segments.some((segment) => segment === '.' || segment === '..' || segment.includes('\\'))) return null;
  return segments;
}

/** The file's resolve URL on huggingface.co. */
export function resolveUrl(options: Pick<HfFileOptions, 'repo' | 'kind' | 'revision'>, segments: string[]): URL {
  const kind = options.kind ?? 'datasets';
  const prefix = kind === 'models' ? '' : `${kind}/`;
  const revision = encodeURIComponent(options.revision ?? 'main');
  const file = segments.map(encodeURIComponent).join('/');
  return new URL(`https://${HF_HOST}/${prefix}${options.repo}/resolve/${revision}/${file}`);
}

function upstreamHeaders(range: string | null, target: URL, token: string): Headers {
  const headers = new Headers();
  if (range !== null) headers.set('range', range);
  // The token goes to huggingface.co only, never to the storage host it redirects to.
  if (token !== '' && target.hostname === HF_HOST) headers.set('authorization', `Bearer ${token}`);
  return headers;
}

export async function hfFile(request: Request, options: HfFileOptions): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'GET or HEAD', { allow: 'GET, HEAD' });
  const segments = cleanPath(options.path);
  if (segments === null) return plain(400, `not a file path: ${options.path}`);
  const fetcher = options.fetcher ?? fetch;
  const token = (options.token ?? '').trim();
  const range = request.headers.get('range');
  let target = resolveUrl(options, segments);
  let upstream: Response;
  try {
    upstream = await fetcher(target, { method: request.method, headers: upstreamHeaders(range, target, token), redirect: 'manual' });
    for (let hop = 0; hop < MAX_HOPS && upstream.status >= 300 && upstream.status < 400; hop++) {
      const location = upstream.headers.get('location');
      if (location === null) break;
      await upstream.body?.cancel();
      target = new URL(location, target);
      upstream = await fetcher(target, { method: request.method, headers: upstreamHeaders(range, target, token), redirect: 'manual' });
    }
  } catch (error) {
    return plain(502, `Hugging Face did not answer: ${error instanceof Error ? error.message : String(error)}`);
  }
  const headers = new Headers();
  for (const name of PASSED) {
    const value = upstream.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const type = headers.get('content-type');
  const extension = segments.at(-1)!.split('.').pop()!.toLowerCase();
  if ((type === null || type.startsWith('application/octet-stream')) && extension in VIDEO_TYPES) {
    headers.set('content-type', VIDEO_TYPES[extension]);
  }
  const body = request.method === 'HEAD' ? null : upstream.body;
  return new Response(body, { status: upstream.status, headers });
}
