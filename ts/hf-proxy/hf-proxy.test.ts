import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPath, hfFile, resolveUrl } from './hf-proxy.js';

type Call = { url: string; headers: Headers; method: string };

/** A fake Hugging Face: huggingface.co redirects to storage, which serves the bytes. */
function fakeHf(options: { hops?: number; type?: string; status?: number } = {}) {
  const calls: Call[] = [];
  const hops = options.hops ?? 1;
  const fetcher = (async (input: URL | RequestInfo, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, headers: new Headers(init.headers), method: init.method ?? 'GET' });
    const hop = calls.length - 1;
    if (hop < hops) {
      return new Response(null, { status: 302, headers: { location: `https://cas-bridge.example/file?hop=${hop + 1}` } });
    }
    const range = new Headers(init.headers).get('range');
    return new Response('0123456789'.slice(0, range ? 4 : 10), {
      status: options.status ?? (range ? 206 : 200),
      headers: {
        'content-type': options.type ?? 'application/octet-stream',
        'content-length': range ? '4' : '10',
        ...(range ? { 'content-range': 'bytes 0-3/10' } : {}),
        'accept-ranges': 'bytes',
        'cache-control': 'public, max-age=31536000',
        'x-amz-secret': 'internal',
        etag: '"abc"',
      },
    });
  }) as typeof fetch;
  return { fetcher, calls };
}

const BASE = { repo: 'owner/data', path: 'videos/a b.mp4', token: 'hf_secret' };

test('streams a file, with Range, through a redirect, the token to huggingface.co only', async () => {
  const hf = fakeHf();
  const response = await hfFile(new Request('https://site.example/hf/x', { headers: { range: 'bytes=0-3' } }), { ...BASE, fetcher: hf.fetcher });
  assert.equal(response.status, 206);
  assert.equal(await response.text(), '0123');
  assert.equal(hf.calls[0].url, 'https://huggingface.co/datasets/owner/data/resolve/main/videos/a%20b.mp4');
  assert.equal(hf.calls[0].headers.get('authorization'), 'Bearer hf_secret');
  assert.equal(hf.calls[1].headers.get('authorization'), null);
  for (const call of hf.calls) assert.equal(call.headers.get('range'), 'bytes=0-3');
  assert.equal(response.headers.get('content-range'), 'bytes 0-3/10');
});

test('passes only the listed headers, and drops cache-control', async () => {
  const hf = fakeHf();
  const response = await hfFile(new Request('https://site.example/'), { ...BASE, fetcher: hf.fetcher });
  assert.equal(response.headers.get('cache-control'), null);
  assert.equal(response.headers.get('x-amz-secret'), null);
  assert.equal(response.headers.get('etag'), '"abc"');
  assert.equal(response.headers.get('accept-ranges'), 'bytes');
});

test("names a video's type when storage says octet-stream, and keeps a real type", async () => {
  const video = await hfFile(new Request('https://site.example/'), { ...BASE, fetcher: fakeHf().fetcher });
  assert.equal(video.headers.get('content-type'), 'video/mp4');
  const json = await hfFile(new Request('https://site.example/'), { ...BASE, path: 'meta.json', fetcher: fakeHf({ type: 'application/json' }).fetcher });
  assert.equal(json.headers.get('content-type'), 'application/json');
});

test('follows at most two redirects', async () => {
  const two = fakeHf({ hops: 2 });
  assert.equal((await hfFile(new Request('https://site.example/'), { ...BASE, fetcher: two.fetcher })).status, 200);
  const three = fakeHf({ hops: 3 });
  assert.equal((await hfFile(new Request('https://site.example/'), { ...BASE, fetcher: three.fetcher })).status, 302);
  assert.equal(three.calls.length, 3);
});

test('answers HEAD without a body, and refuses other methods', async () => {
  const head = await hfFile(new Request('https://site.example/', { method: 'HEAD' }), { ...BASE, fetcher: fakeHf().fetcher });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const post = await hfFile(new Request('https://site.example/', { method: 'POST', body: 'x' }), { ...BASE, fetcher: fakeHf().fetcher });
  assert.equal(post.status, 405);
});

test('refuses a path that could leave the repository', async () => {
  for (const path of ['', '/', '../other/x.mp4', 'a/../../x', 'a/./b', 'a\\b']) {
    const response = await hfFile(new Request('https://site.example/'), { ...BASE, path, fetcher: fakeHf().fetcher });
    assert.equal(response.status, 400, path);
  }
  assert.deepEqual(cleanPath('/videos//a.mp4'), ['videos', 'a.mp4']);
});

test('passes on an error from Hugging Face, and says 502 when it cannot be reached', async () => {
  const missing = await hfFile(new Request('https://site.example/'), { ...BASE, fetcher: fakeHf({ hops: 0, status: 404 }).fetcher });
  assert.equal(missing.status, 404);
  const offline = await hfFile(new Request('https://site.example/'), {
    ...BASE,
    fetcher: (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch,
  });
  assert.equal(offline.status, 502);
});

test('builds the resolve URL for each kind of repository and a revision', () => {
  assert.equal(String(resolveUrl({ repo: 'o/m', kind: 'models' }, ['w.bin'])), 'https://huggingface.co/o/m/resolve/main/w.bin');
  assert.equal(String(resolveUrl({ repo: 'o/s', kind: 'spaces', revision: 'v1/x' }, ['a'])), 'https://huggingface.co/spaces/o/s/resolve/v1%2Fx/a');
});
