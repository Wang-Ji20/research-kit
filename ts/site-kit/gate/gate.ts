/**
 * The login gate in front of a static site: every request needs the shared secret, in the
 * auth_token cookie or an "Authorization: Bearer" header. Without it the gate answers with a
 * login form; with it, the gate passes the request to `serve`, which returns the file.
 *
 * Web-standard Request and Response only, no imports: a Cloudflare Worker (gate/worker.ts)
 * and a plain Node server (gate/serve-node.ts) both run it. One high-entropy token,
 * kept 30 days in an HttpOnly cookie.
 */

const COOKIE = 'auth_token';
const MAX_AGE = 30 * 24 * 60 * 60;
const LOGIN = '/_auth/login';
const LOGOUT = '/_auth/logout';

/** Returns the file a request names; the gate calls it only for a request with the token. */
export type Serve = (request: Request) => Promise<Response>;

/** Compares two secrets in constant time, by comparing their SHA-256 hashes byte by byte. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const encoder = new TextEncoder();
  const hashA = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(a)));
  const hashB = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(b)));
  let diff = 0;
  for (let i = 0; i < hashA.length; i++) diff |= hashA[i] ^ hashB[i];
  return diff === 0;
}

function providedToken(request: Request): string {
  const header = request.headers.get('authorization') ?? '';
  const bearer = /^Bearer\s+(.+)$/i.exec(header);
  if (bearer !== null) return bearer[1].trim();
  const cookies = request.headers.get('cookie') ?? '';
  const cookie = cookies.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  return cookie === undefined ? '' : decodeURIComponent(cookie.slice(COOKIE.length + 1));
}

/** A same-site path to return to after login; anything else becomes "/". */
function safeNext(next: unknown): string {
  const isPath = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//');
  return isPath ? next : '/';
}

function escapeHtml(text: string): string {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function loginPage(next: string, message: string, status: number): Response {
  const note = message === '' ? '' : `<p role="alert">${escapeHtml(message)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Sign in</title>
<style>body{font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans',Arial,sans-serif;display:grid;place-items:center;min-height:90vh}
form{display:grid;gap:.75rem;width:min(22rem,90vw)}input,button{font:inherit;padding:.5rem}
[role=alert]{color:#d03b3b}</style></head><body>
<form method="post" action="${LOGIN}"><h1>Sign in</h1>${note}
<label>Access token <input name="token" type="password" autocomplete="current-password" required autofocus></label>
<input type="hidden" name="next" value="${escapeHtml(next)}"><button>Sign in</button></form></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

function redirect(location: string, cookie: string): Response {
  const headers = new Headers({ location, 'cache-control': 'no-store' });
  headers.append('set-cookie', cookie);
  return new Response(null, { status: 303, headers });
}

async function login(request: Request, token: string): Promise<Response> {
  const form = await request.formData();
  const given = String(form.get('token') ?? '').trim();
  const next = safeNext(form.get('next'));
  const valid = await sameSecret(given, token);
  if (!valid) return loginPage(next, 'That token is not valid.', 401);
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  const cookie = `${COOKIE}=${encodeURIComponent(given)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`;
  return redirect(next, cookie);
}

/** Serves `request` through `serve` only with the right token; `token` is the server's secret. */
export async function gate(request: Request, token: string, serve: Serve): Promise<Response> {
  if (!token) return new Response('The gate has no token: set AUTH_TOKEN.', { status: 500 });
  const url = new URL(request.url);
  if (url.pathname === LOGIN && request.method === 'POST') return login(request, token);
  if (url.pathname === LOGOUT) return redirect('/', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);

  const given = providedToken(request);
  const valid = await sameSecret(given, token);
  if (!valid) return loginPage(url.pathname + url.search, '', 401);
  const response = await serve(request);
  const gated = new Response(response.body, response);
  gated.headers.set('cache-control', 'private, no-cache');
  return gated;
}
