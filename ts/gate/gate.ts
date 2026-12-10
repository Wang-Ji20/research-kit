/**
 * The login gate: every request needs the shared secret, in the auth_token cookie or an
 * "Authorization: Bearer" header. With it, the gate passes the request to `serve`. Without it,
 * a browser asking for a page gets a login form, and anything else gets a plain 401.
 *
 * Web-standard Request and Response only, no imports: a Cloudflare Worker and a plain Node
 * server (research-kit/serve) both run it. One high-entropy token, kept 30 days in an
 * HttpOnly cookie. A page in a browser keeps no token itself: it signs in once, and its own
 * requests carry the cookie. Design: docs/design/shared-parts.md.
 */

const COOKIE = 'auth_token';
const MAX_AGE = 30 * 24 * 60 * 60;
const LOGIN = '/_auth/login';
const LOGOUT = '/_auth/logout';

/** Answers a request that passed the gate. */
export type Serve = (request: Request) => Promise<Response>;

export type GateOptions = {
  /** The server's secret. Without one, the gate refuses everything. */
  token: string | undefined;
  /** Exact paths that pass without the token, such as `/api/health`. */
  open?: string[];
};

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

/** True for a browser asking for a page, which can show the login form. */
function wantsPage(request: Request): boolean {
  const accept = request.headers.get('accept') ?? '';
  return accept.includes('text/html');
}

function isJson(request: Request): boolean {
  const type = request.headers.get('content-type') ?? '';
  return type.includes('application/json');
}

function plain(text: string, status: number, cookie?: string): Response {
  const headers = new Headers({ 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  if (cookie !== undefined) headers.append('set-cookie', cookie);
  return new Response(`${text}\n`, { status, headers });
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

function sessionCookie(request: Request, value: string, maxAge: number): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

/** A login as JSON, `{"token": "..."}`, from a page with its own login screen: 200 or 401. */
async function loginJson(request: Request, token: string): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const field = typeof body === 'object' && body !== null ? (body as { token?: unknown }).token : undefined;
  const given = typeof field === 'string' ? field.trim() : '';
  const valid = await sameSecret(given, token);
  if (!valid) return plain('That token is not valid.', 401);
  const cookie = sessionCookie(request, given, MAX_AGE);
  return plain('signed in', 200, cookie);
}

/** A login from the form: back to the page it came from, or the form again. */
async function loginForm(request: Request, token: string): Promise<Response> {
  const form = await request.formData();
  const given = String(form.get('token') ?? '').trim();
  const next = safeNext(form.get('next'));
  const valid = await sameSecret(given, token);
  if (!valid) return loginPage(next, 'That token is not valid.', 401);
  const cookie = sessionCookie(request, given, MAX_AGE);
  return redirect(next, cookie);
}

function logout(request: Request): Response {
  const cookie = sessionCookie(request, '', 0);
  if (wantsPage(request)) return redirect('/', cookie);
  return plain('signed out', 200, cookie);
}

/** Serves `request` through `serve` only with the right token, or on an open path. */
export async function gate(request: Request, options: GateOptions, serve: Serve): Promise<Response> {
  const token = (options.token ?? '').trim();
  if (!token) return plain("The gate has no token: set the site's secret, such as AUTH_TOKEN.", 500);
  const url = new URL(request.url);
  if (url.pathname === LOGIN && request.method === 'POST') {
    return isJson(request) ? loginJson(request, token) : loginForm(request, token);
  }
  if (url.pathname === LOGOUT) return logout(request);
  const open = options.open ?? [];
  if (open.includes(url.pathname)) return serve(request);

  const given = providedToken(request);
  const valid = await sameSecret(given, token);
  if (!valid) {
    const back = url.pathname + url.search;
    return wantsPage(request) ? loginPage(back, '', 401) : plain('wrong or missing token', 401);
  }
  const response = await serve(request);
  const gated = new Response(response.body, response);
  gated.headers.set('cache-control', 'private, no-cache');
  return gated;
}
