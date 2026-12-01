/**
 * The gate as a plain Node server, for hosting the site anywhere without Cloudflare: any
 * machine with Node, no package install. Put it behind a TLS proxy (Caddy, nginx) on the open web.
 * `site-kit serve` runs it.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { arrayBuffer } from 'node:stream/consumers';
import { gate } from './gate.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Serve } from './gate.js';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.pf_meta': 'application/octet-stream',
};

/** The file a URL path names inside `root`, or null when it escapes `root` or does not exist. */
async function fileFor(root: string, pathname: string): Promise<string | null> {
  const decoded = decodeURIComponent(pathname);
  const candidate = resolve(root, normalize(`.${decoded}`));
  const inside = candidate === root || candidate.startsWith(`${root}${sep}`);
  if (!inside) return null;
  const info = await stat(candidate).catch(() => null);
  if (info === null) return null;
  if (!info.isDirectory()) return candidate;
  const index = join(candidate, 'index.html');
  const indexInfo = await stat(index).catch(() => null);
  return indexInfo === null ? null : index;
}

function staticServer(root: string): Serve {
  return async (request) => {
    const url = new URL(request.url);
    const path = await fileFor(root, url.pathname);
    if (path === null) {
      const notFound = await fileFor(root, '/404.html');
      const body = notFound === null ? 'Not found' : await readFile(notFound);
      return new Response(body, { status: 404, headers: { 'content-type': TYPES['.html'] } });
    }
    const body = await readFile(path);
    const type = TYPES[extname(path)] ?? 'application/octet-stream';
    return new Response(body, { headers: { 'content-type': type } });
  };
}

/**
 * The Node request as a Web Request. The body is read whole: the only request with a body the
 * gate reads is the small login form.
 */
async function toRequest(incoming: IncomingMessage, port: number): Promise<Request> {
  // A request a Node server receives always has a URL; only client requests lack one.
  const path = incoming.url ?? '/';
  const url = new URL(path, `http://${incoming.headers.host ?? `localhost:${port}`}`);
  const headers = new Headers();
  for (let i = 0; i < incoming.rawHeaders.length; i += 2) headers.append(incoming.rawHeaders[i], incoming.rawHeaders[i + 1]);
  const hasBody = incoming.method !== 'GET' && incoming.method !== 'HEAD';
  const body = hasBody ? await arrayBuffer(incoming) : undefined;
  return new Request(url, { method: incoming.method, headers, body });
}

async function sendResponse(response: Response, outgoing: ServerResponse): Promise<void> {
  const headers: Record<string, string | string[]> = {};
  response.headers.forEach((value, key) => {
    headers[key] = key === 'set-cookie' ? response.headers.getSetCookie() : value;
  });
  outgoing.writeHead(response.status, headers);
  const body = Buffer.from(await response.arrayBuffer());
  outgoing.end(body);
}

/** Serves the folder `root` behind the gate on `port`; `token` is the access token. */
export function serveGated(root: string, port: number, token: string): void {
  const serve = staticServer(root);
  const server = createServer(async (incoming, outgoing) => {
    const request = await toRequest(incoming, port);
    const response = await gate(request, token, serve);
    await sendResponse(response, outgoing);
  });
  server.listen(port, () => console.log(`gated ${root} on http://localhost:${port}`));
}
