/**
 * Named text files with versions, over HTTP: topdo's sync protocol without topdo's file names.
 * A site gives the rules (which names exist) and a store (where the bytes live):
 *
 *     fileRoutes(request, { files: ['todo.txt'], folders: { 'journal/': /^\d{4}-\d{2}-\d{2}\.md$/ } }, r2Store(env.BUCKET))
 *
 * GET /<name> answers the file and its version as ETag. PUT /<name> writes only over the version
 * the writer last read (If-Match), or only a new file (If-None-Match: *); a write with neither is
 * refused, since it could overwrite another device's edit. GET /<folder>/ lists the folder, one
 * "<name> <version>" line per file. The merge happens on the devices.
 *
 * Web-standard Request and Response only, no imports, so a Worker carries just this file. The
 * login is the site's: put research-kit/gate in front. Design: docs/design/shared-parts.md.
 */

/** A file's version: the bare ETag, without quotes or W/. */
export type Version = string;

/** Where the files live. Only `put`'s condition has to be atomic. */
export interface Store {
  get(key: string): Promise<{ body: BodyInit; version: Version } | null>;
  head(key: string): Promise<{ version: Version } | null>;
  /** Writes if the condition holds and answers the new version; null if it does not hold. */
  put(key: string, bytes: Uint8Array, condition: { ifMatch: Version } | { ifNoneMatch: '*' }): Promise<{ version: Version } | null>;
  /** The files whose keys start with `prefix`, at any depth. */
  list(prefix: string): Promise<{ key: string; version: Version }[]>;
}

export type Rules = {
  /** Exact names, such as `todo.txt`. */
  files: string[];
  /** Listable folders, such as `journal/`, and the pattern each name inside must match. */
  folders?: Record<string, RegExp>;
  /** The largest file a PUT may write, in bytes. Default 1 MiB. */
  maxBytes?: number;
  /** The path the routes are mounted at, such as `/files/`. Default `/`. */
  base?: string;
};

const DEFAULT_MAX_BYTES = 1024 * 1024;

function answer(status: number, text: string, headers: Record<string, string> = {}): Response {
  return new Response(`${text}\n`, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', ...headers },
  });
}

/** The version in an ETag, quoted or weak (W/...): Cloudflare weakens the ETag of a compressed answer. */
export function bareVersion(etag: string): Version {
  return etag.trim().replace(/^W\//, '').replaceAll('"', '');
}

function etag(version: Version): string {
  return `"${version}"`;
}

/** Whether `key` is one of the rules' files, or a name inside one of its folders. */
export function allowedKey(key: string, rules: Rules): boolean {
  if (rules.files.includes(key)) return true;
  for (const [folder, pattern] of Object.entries(rules.folders ?? {})) {
    if (key.startsWith(folder) && pattern.test(key.slice(folder.length))) return true;
  }
  return false;
}

async function read(store: Store, key: string): Promise<Response> {
  const file = await store.get(key);
  if (file === null) return answer(404, `no ${key} yet`);
  return new Response(file.body, {
    headers: { 'content-type': 'text/plain; charset=utf-8', etag: etag(file.version) },
  });
}

/** Reads at most `limit` bytes; null if the body is longer. */
async function readLimited(request: Request, limit: number): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) return null;
  const bytes = new Uint8Array(await request.arrayBuffer());
  return bytes.byteLength > limit ? null : bytes;
}

async function write(request: Request, store: Store, key: string, maxBytes: number): Promise<Response> {
  const ifMatch = request.headers.get('if-match');
  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifMatch === null && ifNoneMatch?.trim() !== '*') {
    return answer(428, 'send If-Match with the version you read, or If-None-Match: *');
  }
  const bytes = await readLimited(request, maxBytes);
  if (bytes === null) return answer(413, `larger than ${maxBytes} bytes`);
  if (ifMatch === null && (await store.head(key)) !== null) {
    return answer(412, `${key} exists`);
  }
  // The head() above answers most creates clearly; only the put's own condition is atomic, so
  // two devices creating the file at once cannot both succeed.
  const condition = ifMatch === null ? { ifNoneMatch: '*' as const } : { ifMatch: bareVersion(ifMatch) };
  const written = await store.put(key, bytes, condition);
  if (written === null) {
    return answer(412, ifMatch === null ? `${key} exists` : `${key} has changed since that version`);
  }
  return answer(200, 'saved', { etag: etag(written.version) });
}

async function listFolder(store: Store, folder: string, pattern: RegExp): Promise<Response> {
  const files = await store.list(folder);
  const lines = files
    .map((file) => ({ name: file.key.slice(folder.length), version: file.version }))
    .filter((file) => pattern.test(file.name))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((file) => `${file.name} ${etag(file.version)}\n`);
  return new Response(lines.join(''), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

/**
 * Answers one request for the files. A path outside `rules.base` answers 404, so a site can try
 * fileRoutes first and route the rest itself by checking the path before calling.
 */
export async function fileRoutes(request: Request, rules: Rules, store: Store): Promise<Response> {
  const base = rules.base ?? '/';
  const path = decodeURIComponent(new URL(request.url).pathname);
  if (!path.startsWith(base)) return answer(404, 'not here');
  const key = path.slice(base.length);
  const folders = rules.folders ?? {};
  if (key in folders) {
    if (request.method !== 'GET') return answer(405, 'GET', { allow: 'GET' });
    return listFolder(store, key, folders[key]);
  }
  if (!allowedKey(key, rules)) {
    const names = [...rules.files, ...Object.keys(folders)].map((name) => `${base}${name}`);
    return answer(404, `the files here are ${names.join(', ')}`);
  }
  if (request.method === 'GET') return read(store, key);
  if (request.method === 'PUT') return write(request, store, key, rules.maxBytes ?? DEFAULT_MAX_BYTES);
  return answer(405, 'GET or PUT', { allow: 'GET, PUT' });
}

/** The parts of an R2 bucket binding that r2Store uses; a Worker's `env.BUCKET` has them. */
export interface R2Like {
  get(key: string): Promise<{ body: ReadableStream; etag: string } | null>;
  head(key: string): Promise<{ etag: string } | null>;
  put(
    key: string,
    value: Uint8Array,
    options: { onlyIf: { etagMatches: string } | { etagDoesNotMatch: string } },
  ): Promise<{ etag: string } | null>;
  list(options: { prefix: string; cursor?: string }): Promise<{
    objects: { key: string; etag: string }[];
    truncated: boolean;
    cursor?: string;
  }>;
}

/**
 * Files in an R2 bucket. R2's put condition is atomic. R2's ETag of a file written in one put is
 * the MD5 of its bytes, as folderStore's versions are (checked against a real bucket 2026-12-10).
 */
export function r2Store(bucket: R2Like): Store {
  return {
    async get(key) {
      const file = await bucket.get(key);
      return file === null ? null : { body: file.body, version: file.etag };
    },
    async head(key) {
      const file = await bucket.head(key);
      return file === null ? null : { version: file.etag };
    },
    async put(key, bytes, condition) {
      const onlyIf = 'ifMatch' in condition ? { etagMatches: condition.ifMatch } : { etagDoesNotMatch: '*' };
      const written = await bucket.put(key, bytes, { onlyIf });
      return written === null ? null : { version: written.etag };
    },
    async list(prefix) {
      const found: { key: string; version: Version }[] = [];
      let cursor: string | undefined;
      do {
        const page = await bucket.list({ prefix, cursor });
        for (const file of page.objects) found.push({ key: file.key, version: file.etag });
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
      return found;
    },
  };
}

/** A store in memory, for tests and examples. Versions are a counter, not MD5. */
export function memoryStore(): Store {
  const files = new Map<string, { bytes: Uint8Array; version: Version }>();
  let next = 1;
  return {
    async get(key) {
      const file = files.get(key);
      return file === undefined ? null : { body: file.bytes.slice(), version: file.version };
    },
    async head(key) {
      const file = files.get(key);
      return file === undefined ? null : { version: file.version };
    },
    async put(key, bytes, condition) {
      const current = files.get(key);
      const holds = 'ifMatch' in condition ? current?.version === condition.ifMatch : current === undefined;
      if (!holds) return null;
      const version = `m${next++}`;
      files.set(key, { bytes: bytes.slice(), version });
      return { version };
    },
    async list(prefix) {
      return [...files].filter(([key]) => key.startsWith(prefix)).map(([key, file]) => ({ key, version: file.version }));
    },
  };
}
