/**
 * Runs a Web handler, `(Request) => Promise<Response>`, as a plain Node server: the way out of
 * Cloudflare for every part of the kit. Any machine with Node, no package install. Put it behind
 * a TLS proxy (Caddy, nginx) on the open web. Bodies stream both ways, so large uploads and
 * video pass through without being held in memory. Design: docs/design/shared-parts.md.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';

/** A Web handler: what a Cloudflare Worker's `fetch` is, without its environment. */
export type Handler = (request: Request) => Promise<Response>;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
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

/** A handler that serves the folder `root`, with its `404.html` for a missing file. */
export function staticFiles(root: string): Handler {
  const folder = resolve(root);
  return async (request) => {
    const url = new URL(request.url);
    const path = await fileFor(folder, url.pathname);
    if (path === null) {
      const notFound = await fileFor(folder, '/404.html');
      const body = notFound === null ? 'Not found' : await readFile(notFound);
      return new Response(body, { status: 404, headers: { 'content-type': TYPES['.html'] } });
    }
    const body = await readFile(path);
    const type = TYPES[extname(path)] ?? 'application/octet-stream';
    return new Response(body, { headers: { 'content-type': type } });
  };
}

/** The Node request as a Web Request, its body still a stream. */
function toRequest(incoming: IncomingMessage, port: number): Request {
  // A request a Node server receives always has a URL; only client requests lack one.
  const path = incoming.url ?? '/';
  const url = new URL(path, `http://${incoming.headers.host ?? `localhost:${port}`}`);
  const headers = new Headers();
  for (let i = 0; i < incoming.rawHeaders.length; i += 2) headers.append(incoming.rawHeaders[i], incoming.rawHeaders[i + 1]);
  const hasBody = incoming.method !== 'GET' && incoming.method !== 'HEAD';
  if (!hasBody) return new Request(url, { method: incoming.method, headers });
  const body = Readable.toWeb(incoming) as ReadableStream<Uint8Array>;
  // `duplex` is how fetch takes a streamed body; DOM's RequestInit does not list it yet.
  const init = { method: incoming.method, headers, body, duplex: 'half' };
  return new Request(url, init as RequestInit);
}

function sendResponse(response: Response, outgoing: ServerResponse): void {
  const headers: Record<string, string | string[]> = {};
  response.headers.forEach((value, key) => {
    headers[key] = key === 'set-cookie' ? response.headers.getSetCookie() : value;
  });
  outgoing.writeHead(response.status, headers);
  if (response.body === null) {
    outgoing.end();
    return;
  }
  const body = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
  body.pipe(outgoing);
}

/** Serves `handler` on `port`; `label` names it in the start-up line. Returns the server. */
export function serveHandler(handler: Handler, port: number, label = 'server'): Server {
  const server = createServer(async (incoming, outgoing) => {
    const request = toRequest(incoming, port);
    // A handler that throws would leave the browser waiting; answer 500 and log why.
    const response = await handler(request).catch((error: unknown) => {
      console.error(error);
      return new Response('Internal error\n', { status: 500 });
    });
    sendResponse(response, outgoing);
  });
  server.listen(port, () => console.log(`${label} on http://localhost:${port}`));
  return server;
}
