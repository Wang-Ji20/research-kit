# filestore

Named text files with versions, over HTTP: topdo's sync protocol, with the file names given by the site. Several devices edit the same files; each write names the version it was based on, so no device overwrites another's edit unseen, and the merge happens on the devices. Design: [`docs/design/shared-parts.md`](../../docs/design/shared-parts.md#filestore).

```ts
import { gate } from 'research-kit/gate';
import { fileRoutes, r2Store } from 'research-kit/filestore';

const rules = {
  files: ['todo.txt', 'ddl.txt'],                      // exact names
  folders: { 'journal/': /^\d{4}-\d{2}-\d{2}\.md$/ },  // listable folders, and the names inside them
};

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return gate(request, { token: env.TOKEN }, (passed) => fileRoutes(passed, rules, r2Store(env.BUCKET)));
  },
};
```

filestore has no login of its own: put [`gate`](../gate/README.md) in front.

| Rule | Meaning |
|---|---|
| `files` | Exact names, such as `todo.txt` |
| `folders` | Folders that `GET /<folder>/` lists, each with the pattern a name inside must match |
| `maxBytes` | The largest file a `PUT` may write. Default 1 MiB |
| `base` | The path the files are served under, such as `/files/`. Default `/` |

| Request | Answer |
|---|---|
| `GET /<name>` | The file, its version as `ETag`; `404` if there is none yet |
| `PUT /<name>` with `If-Match: <version>` | `200` and the new `ETag`, or `412` if the file changed since that version |
| `PUT /<name>` with `If-None-Match: *` | Creates the file; `412` if it exists |
| `PUT` with neither | `428`: a write that names no version could overwrite another device's edit |
| `PUT` larger than `maxBytes` | `413` |
| `GET /<folder>/` | One line per file, `<name> <version>`, sorted by name |
| Any other name | `404` listing the names there are |

`If-Match` may be weak (`W/"..."`): Cloudflare weakens the ETag of a compressed answer, and clients send it back as they got it.

## Stores

| Store | Import | Where the files are | The atomic part |
|---|---|---|---|
| `r2Store(env.BUCKET)` | `research-kit/filestore` | A Cloudflare R2 bucket | R2's `onlyIf` on `put` |
| `folderStore('/srv/files')` | `research-kit/filestore/folder` | A folder on disk, for a site on Node ([`serve`](../serve/README.md)) | Writes to one file run one after another in the process. Two processes on one folder are not supported |
| `memoryStore()` | `research-kit/filestore` | Memory, for tests | |

**Versions are the same in R2 and in a folder:** the MD5 of the file's bytes. R2's ETag of a file written in one `put` is its MD5 (checked against a real bucket on 2026-12-10, from empty to 300 kB), and `folderStore` computes the same. So files copied from the bucket to a folder keep their versions, and no device has to download them again. A file R2 stored by multipart upload has another ETag; filestore never writes one that way.

A store is four methods (`get`, `head`, `put` with a condition, `list`); see `Store` in [`filestore.ts`](filestore.ts) to write another.
