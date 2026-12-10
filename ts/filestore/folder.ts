/**
 * filestore's store in a folder on disk, for a site run on Node (research-kit/serve) instead of
 * Cloudflare. A file's version is the MD5 of its bytes, as R2's ETag is for a file written in one
 * put, so files copied between a bucket and a folder keep their versions.
 *
 * Writes to one key are serialised inside this process; two processes on one folder are not
 * supported. A write goes to a temporary file first and is renamed over the old one, so a reader
 * never sees half a file. Its own entry point, research-kit/filestore/folder, so that a Worker
 * importing research-kit/filestore carries no Node imports.
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { Store, Version } from './filestore.js';

function md5(bytes: Uint8Array): Version {
  return createHash('md5').update(bytes).digest('hex');
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

export function folderStore(root: string): Store {
  const top = resolve(root);
  // The last write to each key, so writes to one key run one after another.
  const queues = new Map<string, Promise<unknown>>();

  /** The file of `key`, refusing a key that would leave the folder. */
  function pathOf(key: string): string {
    const path = resolve(top, key);
    if (path !== top && !path.startsWith(top + sep)) throw new Error(`key outside the folder: ${key}`);
    if (key.split('/').some((part) => part.startsWith('.'))) throw new Error(`hidden name in key: ${key}`);
    return path;
  }

  async function readBytes(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
    try {
      return new Uint8Array(await readFile(pathOf(key)));
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  function serialised<T>(key: string, work: () => Promise<T>): Promise<T> {
    const before = queues.get(key) ?? Promise.resolve();
    const result = before.then(work, work);
    const settled = result.catch(() => undefined);
    queues.set(key, settled);
    settled.then(() => {
      if (queues.get(key) === settled) queues.delete(key);
    });
    return result;
  }

  async function walk(folder: string): Promise<string[]> {
    let entries;
    try {
      entries = await readdir(folder, { withFileTypes: true });
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
    const found: string[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) found.push(...(await walk(path)));
      else if (entry.isFile()) found.push(path);
    }
    return found;
  }

  return {
    async get(key) {
      const bytes = await readBytes(key);
      return bytes === null ? null : { body: bytes, version: md5(bytes) };
    },
    async head(key) {
      const bytes = await readBytes(key);
      return bytes === null ? null : { version: md5(bytes) };
    },
    put(key, bytes, condition) {
      return serialised(key, async () => {
        const current = await readBytes(key);
        const holds = 'ifMatch' in condition ? current !== null && md5(current) === condition.ifMatch : current === null;
        if (!holds) return null;
        const path = pathOf(key);
        await mkdir(dirname(path), { recursive: true });
        const temporary = join(dirname(path), `.${process.pid}.${Date.now()}.tmp`);
        await writeFile(temporary, bytes);
        await rename(temporary, path);
        return { version: md5(bytes) };
      });
    },
    async list(prefix) {
      // The folder holding every key that starts with `prefix`.
      const folder = prefix.endsWith('/') ? pathOf(prefix.slice(0, -1) || '.') : dirname(pathOf(prefix));
      const files = await walk(folder);
      const found = [];
      for (const path of files) {
        const key = relative(top, path).split(sep).join('/');
        if (!key.startsWith(prefix)) continue;
        const bytes = new Uint8Array(await readFile(path));
        found.push({ key, version: md5(bytes) });
      }
      return found;
    },
  };
}
