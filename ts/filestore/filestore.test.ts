// filestore's routes over each store, with topdo's sync-server cases (topdo worker/test).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bareVersion, fileRoutes, memoryStore, r2Store } from './filestore.js';
import { folderStore } from './folder.js';
import type { R2Like, Rules, Store } from './filestore.js';

const RULES: Rules = {
  files: ['todo.txt', 'ddl.txt'],
  folders: { 'journal/': /^\d{4}-\d{2}-\d{2}\.md$/ },
};
const URL_TODO = 'https://files.test/todo.txt';

/** A fake R2 bucket with R2's MD5 ETags and its atomic onlyIf. */
function fakeR2(): R2Like {
  const files = new Map<string, Uint8Array>();
  const md5 = (bytes: Uint8Array) => createHash('md5').update(bytes).digest('hex');
  return {
    async get(key) {
      const bytes = files.get(key);
      return bytes === undefined ? null : { body: new Response(bytes.slice()).body!, etag: md5(bytes) };
    },
    async head(key) {
      const bytes = files.get(key);
      return bytes === undefined ? null : { etag: md5(bytes) };
    },
    async put(key, value, { onlyIf }) {
      const current = files.get(key);
      const holds = 'etagMatches' in onlyIf ? current !== undefined && md5(current) === onlyIf.etagMatches : current === undefined;
      if (!holds) return null;
      files.set(key, value.slice());
      return { etag: md5(value) };
    },
    async list({ prefix, cursor }) {
      const keys = [...files.keys()].filter((key) => key.startsWith(prefix)).sort();
      const start = cursor === undefined ? 0 : Number(cursor);
      const page = keys.slice(start, start + 2); // small pages, so the cursor is used
      const truncated = start + 2 < keys.length;
      return {
        objects: page.map((key) => ({ key, etag: md5(files.get(key)!) })),
        truncated,
        cursor: truncated ? String(start + 2) : undefined,
      };
    },
  };
}

const STORES: [string, () => Store][] = [
  ['memoryStore', memoryStore],
  ['r2Store', () => r2Store(fakeR2())],
  ['folderStore', () => folderStore(mkdtempSync(join(tmpdir(), 'filestore-')))],
];

for (const [name, makeStore] of STORES) {
  describe(`fileRoutes over ${name}`, () => {
    function client(store: Store, rules: Rules = RULES) {
      return (url: string, init: RequestInit = {}) => fileRoutes(new Request(url, init), rules, store);
    }
    const put = (call: ReturnType<typeof client>, body: string, headers: Record<string, string>, url = URL_TODO) =>
      call(url, { method: 'PUT', body, headers });

    test('has nothing before the first write', async () => {
      const call = client(makeStore());
      assert.equal((await call(URL_TODO)).status, 404);
    });

    test('creates the file once', async () => {
      const call = client(makeStore());
      const created = await put(call, 'Buy milk\n', { 'If-None-Match': '*' });
      assert.equal(created.status, 200);
      assert.equal((await put(call, 'Other\n', { 'If-None-Match': '*' })).status, 412);
      const read = await call(URL_TODO);
      assert.equal(await read.text(), 'Buy milk\n');
      assert.equal(read.headers.get('etag'), created.headers.get('etag'));
    });

    test('lets only one of two devices create the file at once', async () => {
      for (let i = 0; i < 25; i++) {
        const call = client(makeStore());
        const answers = await Promise.all([
          put(call, 'From the desktop\n', { 'If-None-Match': '*' }),
          put(call, 'From the phone\n', { 'If-None-Match': '*' }),
        ]);
        assert.deepEqual(answers.map((each) => each.status).sort(), [200, 412]);
      }
    });

    test('writes over the version the writer read, and only that one', async () => {
      const call = client(makeStore());
      const first = (await put(call, 'Buy milk\n', { 'If-None-Match': '*' })).headers.get('etag')!;
      assert.equal((await put(call, 'x Buy milk\n', { 'If-Match': first })).status, 200);
      assert.equal((await put(call, 'Buy milk +Shop\n', { 'If-Match': first })).status, 412);
      assert.equal(await (await call(URL_TODO)).text(), 'x Buy milk\n');
    });

    test('lets only one of two devices write over the same version', async () => {
      const call = client(makeStore());
      const first = (await put(call, 'Buy milk\n', { 'If-None-Match': '*' })).headers.get('etag')!;
      const answers = await Promise.all([
        put(call, 'From the desktop\n', { 'If-Match': first }),
        put(call, 'From the phone\n', { 'If-Match': first }),
      ]);
      assert.deepEqual(answers.map((each) => each.status).sort(), [200, 412]);
    });

    test('accepts the version Cloudflare weakened', async () => {
      const call = client(makeStore());
      const created = await put(call, 'Buy milk\n', { 'If-None-Match': '*' });
      const weak = `W/${created.headers.get('etag')}`;
      assert.equal((await put(call, 'x Buy milk\n', { 'If-Match': weak })).status, 200);
    });

    test('refuses a blind write, and a file far too large', async () => {
      const call = client(makeStore());
      assert.equal((await put(call, 'Buy milk\n', {})).status, 428);
      const huge = 'x'.repeat(2 * 1024 * 1024);
      assert.equal((await put(call, huge, { 'If-None-Match': '*' })).status, 413);
    });

    test('keeps each named file with its own version', async () => {
      const call = client(makeStore());
      const ddl = 'https://files.test/ddl.txt';
      assert.equal((await put(call, '2026-12-08 CVPR\n', { 'If-None-Match': '*' }, ddl)).status, 200);
      assert.equal((await call(URL_TODO)).status, 404);
      assert.equal(await (await call(ddl)).text(), '2026-12-08 CVPR\n');
    });

    test("keeps a folder's files and lists them with their versions", async () => {
      const call = client(makeStore());
      const days = ['2026-11-29.md', '2026-11-28.md', '2026-11-30.md'];
      const versions = new Map<string, string>();
      for (const day of days) {
        const written = await put(call, `# ${day}\n`, { 'If-None-Match': '*' }, `https://files.test/journal/${day}`);
        assert.equal(written.status, 200);
        versions.set(day, written.headers.get('etag')!);
      }
      const list = await call('https://files.test/journal/');
      const expected = [...days].sort().map((day) => `${day} ${versions.get(day)}\n`).join('');
      assert.equal(await list.text(), expected);
      assert.equal((await call('https://files.test/journal/', { method: 'PUT', body: 'x' })).status, 405);
    });

    test('refuses other names, and other methods', async () => {
      const call = client(makeStore());
      for (const path of ['other.txt', 'journal/notes.md', 'journal/2026-11-28.txt', 'journal/a/2026-11-28.md', '../todo.txt']) {
        assert.equal((await call(`https://files.test/${path}`)).status, 404, path);
      }
      assert.equal((await call(URL_TODO, { method: 'DELETE' })).status, 405);
    });

    test('serves under a base path', async () => {
      const call = client(makeStore(), { ...RULES, base: '/files/' });
      const url = 'https://files.test/files/todo.txt';
      assert.equal((await put(call, 'a\n', { 'If-None-Match': '*' }, url)).status, 200);
      assert.equal(await (await call(url)).text(), 'a\n');
      assert.equal((await call(URL_TODO)).status, 404);
    });
  });
}

test("folderStore's versions are the MD5 of the bytes, as R2's are", async () => {
  const root = mkdtempSync(join(tmpdir(), 'filestore-'));
  writeFileSync(join(root, 'todo.txt'), 'Buy milk\n');
  const store = folderStore(root);
  const md5 = createHash('md5').update('Buy milk\n').digest('hex');
  assert.deepEqual(await store.head('todo.txt'), { version: md5 });
  const written = await store.put('todo.txt', new TextEncoder().encode('x Buy milk\n'), { ifMatch: md5 });
  assert.ok(written);
  assert.equal(readFileSync(join(root, 'todo.txt'), 'utf8'), 'x Buy milk\n');
});

test('folderStore refuses keys that leave the folder', async () => {
  const store = folderStore(mkdtempSync(join(tmpdir(), 'filestore-')));
  await assert.rejects(store.get('../outside.txt'));
  await assert.rejects(store.get('.hidden'));
});

test('bareVersion strips quotes and W/', () => {
  assert.equal(bareVersion('W/"abc"'), 'abc');
  assert.equal(bareVersion('"abc"'), 'abc');
  assert.equal(bareVersion('abc'), 'abc');
});
