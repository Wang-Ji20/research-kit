import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serveHandler, staticFiles } from './serve.js';
import type { AddressInfo } from 'node:net';
import type { Handler } from './serve.js';

/** Starts `handler` on a free port, runs `check` against its base URL, then stops it. */
async function withServer(handler: Handler, check: (base: string) => Promise<void>): Promise<void> {
  const server = serveHandler(handler, 0, 'test');
  await new Promise((done) => server.once('listening', done));
  const { port } = server.address() as AddressInfo;
  try {
    await check(`http://localhost:${port}`);
  } finally {
    server.close();
  }
}

test('staticFiles serves a file, a folder index and the 404 page, and stays inside its folder', async () => {
  const root = mkdtempSync(join(tmpdir(), 'serve-test-'));
  writeFileSync(join(root, 'index.html'), 'home');
  writeFileSync(join(root, '404.html'), 'missing');
  writeFileSync(join(root, 'a.css'), 'body{}');
  await withServer(staticFiles(root), async (base) => {
    const home = await fetch(`${base}/`);
    assert.equal(await home.text(), 'home');
    const css = await fetch(`${base}/a.css`);
    assert.match(css.headers.get('content-type') ?? '', /text\/css/);
    const none = await fetch(`${base}/nope`);
    assert.equal(none.status, 404);
    assert.equal(await none.text(), 'missing');
    const escape = await fetch(`${base}/..%2f..%2fetc%2fpasswd`);
    assert.equal(escape.status, 404);
  });
});

test('a request body reaches the handler and the response comes back, headers and cookies included', async () => {
  const echo: Handler = async (request) => {
    const text = await request.text();
    const headers = new Headers({ 'x-method': request.method });
    headers.append('set-cookie', 'a=1');
    headers.append('set-cookie', 'b=2');
    return new Response(text.toUpperCase(), { status: 201, headers });
  };
  await withServer(echo, async (base) => {
    const response = await fetch(`${base}/x`, { method: 'PUT', body: 'hello' });
    assert.equal(response.status, 201);
    assert.equal(await response.text(), 'HELLO');
    assert.equal(response.headers.get('x-method'), 'PUT');
    assert.deepEqual(response.headers.getSetCookie(), ['a=1', 'b=2']);
  });
});

test('a handler that throws gets a 500, not a hung request', async () => {
  const broken: Handler = async () => {
    throw new Error('expected in this test');
  };
  await withServer(broken, async (base) => {
    const response = await fetch(`${base}/`);
    assert.equal(response.status, 500);
  });
});
