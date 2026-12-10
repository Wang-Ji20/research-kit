# Shared parts: gate, serve, filestore and hf-proxy

*Status: Decided, 2026-12-10. Built: `ts/gate/`, `ts/serve/`, `ts/filestore/`, site-kit's `gate` field and the one package. Planned: `hf-proxy`. Extends [`site-kit.md`](site-kit.md).*

research-kit becomes the one place for parts that the project lead's sites share, research or not. It gains four parts under `ts/`, next to site-kit: **gate** (the login), **serve** (runs a site on plain Node), **filestore** (named text files with versions) and **hf-proxy** (a private Hugging Face repository, read through the server). site-kit can now build a site without the gate.

**Decision:** one package, `research-kit` on npm, with one entry point per part (`research-kit/gate`, `research-kit/filestore`, ...) and the `site-kit` command. One version, one tag.
**Main rejected option:** one package per part. Every project would track several versions that only make sense together; one person's projects do not need parts released apart.

**Registry decision (2026-12-10):** publish to npm, since the repository is public.
**Main rejected option:** `.tgz` files on GitHub releases, as site-kit 0.2 did. A project installs from a URL, so `pnpm update` sees no new release, and one of our packages could not depend on another.

**Gate decision:** site-kit's site config gets a `gate` field, `true` by default.
**Main rejected option:** off by default. A project that forgets the field would publish its docs.

## Why

On 2026-12-10, the project lead's repositories had written the same parts more than once:

| Part | Copies | Where |
|---|---|---|
| Login with a shared token | 3 | site-kit `gate/gate.ts` (93 lines), aidwalk `website/worker/auth.ts` (196 lines), topdo `worker/src/index.js` |
| Private Hugging Face proxy | 2 | buddy `site/worker.ts` (`/hf/`), aidwalk `website/worker/index.ts` (`/api/hf/video`) |
| Text files with versions, in R2 | 1, and inventory and a dashboard will need one | topdo `worker/src/index.js` |
| Serving a Web handler from Node | 1, inside site-kit | site-kit `gate/serve-node.ts` |

Each copy has its own bugs and its own fixes. For example, aidwalk's proxy passes Hugging Face's `cache-control` to the browser, while buddy's drops it. A part in the kit is fixed once.

## The parts

| Part | Holds | Imports | Fallback without Cloudflare |
|---|---|---|---|
| `ts/gate/` | `gate()`: the login, on Web `Request` and `Response` | nothing | is itself runtime-only |
| `ts/serve/` | `serveHandler()`: runs any `(Request) => Promise<Response>` on Node; `staticFiles()`: a folder as a handler | Node | is the fallback for the others |
| `ts/filestore/` | `fileRoutes()`: GET, PUT and folder lists over a `Store`; `r2Store()` and `folderStore()` | nothing; `folderStore()` imports Node | `folderStore()` |
| `ts/hf-proxy/` | `hfFile()`: one file of one repository, with Range and redirects | nothing | runs on Node's `fetch` as it is |
| `ts/site-kit/` | the docs site; `deploy/` writes the wrangler config and holds the gate Worker | `gate`, `serve` | `site-kit serve` |

A site puts them together in its own Worker:

```ts
// buddy's site/worker.ts, after the change
const hf = { repo: 'CoEgoGuide/CoEgoGuide1', kind: 'dataset', revision: 'main' };
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const route = (gated: Request) => {
      const path = new URL(gated.url).pathname;
      if (path.startsWith('/hf/')) return hfFile(gated, { ...hf, path: path.slice(4), token: env.HF_TOKEN });
      return env.ASSETS.fetch(gated);
    };
    return gate(request, { token: env.AUTH_TOKEN }, route);
  },
};
```

### gate

The rules of today's site-kit gate stay: one shared token, compared in constant time; an HttpOnly cookie for 30 days; `Authorization: Bearer` for scripts; `cache-control: private, no-cache` on every answer it lets through.

Three changes let it guard an app as well as a static site:

- **A refused request gets what it can use.** A request whose `Accept` header names `text/html` gets the login form, as now. Any other request (`fetch()` from a page, a script) gets `401` with a one-line plain-text body. So aidwalk's API needs no option of its own.
- **Login takes a form or JSON.** A form post redirects with `303`, as now. A JSON post (`{"token": "..."}`) gets `200` and the cookie, so a single-page app can show its own login screen.
- **Open paths.** `options.open` lists exact paths that pass without the token, such as `/api/health`. The login and logout paths are always open.

`gate(request, { token, open? }, serve)` is the whole interface. The secret's name in the environment (`AUTH_TOKEN`) is the site's choice, not the gate's.

`X-Auth-Token`, which aidwalk's page sends now, is dropped. **A page in a browser keeps no token.** It signs in once and then relies on the HttpOnly cookie, which its own `fetch()` calls send. aidwalk's page now keeps the token in `localStorage` and sends it in two headers, so any script on the page can read it, and the cookie's `HttpOnly` protects nothing. `Authorization: Bearer` is for scripts and apps outside a browser.

### serve

It began as site-kit's Node server for the gate, cut in two:

- `serveHandler(handler, port)` turns Node's request into a Web `Request`, calls the handler and writes its `Response` back.
- `staticFiles(root)` is a handler that serves a folder, with `404.html` for a missing file.

It streams request and response bodies instead of reading them whole, because filestore's PUT and hf-proxy's videos pass through it. A handler that throws gets `500`, not a request left waiting.

### filestore

topdo's sync server, without topdo's file names. A site gives the rules and a store:

```ts
const rules = {
  files: ['todo.txt', 'ddl.txt'],                      // exact names
  folders: { 'journal/': /^\d{4}-\d{2}-\d{2}\.md$/ },  // listable folders and the names inside them
  maxBytes: 1024 * 1024,
};
fileRoutes(request, rules, r2Store(env.BUCKET));
```

The protocol is topdo's ([topdo `docs/design/sync.md`](https://github.com/Wang-Ji20/topdo/blob/main/docs/design/sync.md)), unchanged, so topdo's clients keep working:

| Request | Answer |
|---|---|
| `GET /<name>` | the file, its version as `ETag`; `404` if none yet |
| `PUT /<name>` with `If-Match: <version>` | `200` and the new `ETag`, or `412` if the file changed since that version |
| `PUT /<name>` with `If-None-Match: *` | creates the file; `412` if it exists |
| `PUT` with neither | `428`: a write that sees no version could overwrite another device's edit |
| `GET /<folder>/` | one line per file, `<name> <version>` |

Only the store's own conditional write is atomic. `r2Store` uses R2's `onlyIf`. `folderStore` serialises the writes to one file inside its one process; two processes on one folder are not supported.

**Versions match across stores.** R2's ETag of a file written in one `put` is the MD5 of its bytes. `folderStore` uses the same MD5, so files copied from the bucket to a folder keep their versions, and no device has to download again after a move. Checked 2026-12-10 against the `dash` bucket through `wrangler dev` with a remote binding: `put` and `head` gave the MD5 for files of 0 B, 9 B, 21 B (UTF-8) and 300 kB. A multipart upload gets another ETag; filestore never makes one.

filestore leaves the login to the site: put `gate()` in front. topdo's apps send `Authorization: Bearer`, which the gate accepts; its web page signs in once and keeps no token. `folderStore()` has its own entry point, `research-kit/filestore/folder`, so a Worker importing `research-kit/filestore` carries no Node imports.

### hf-proxy

`hfFile(request, { repo, kind, revision, path, token })` returns one file of a private repository:

- GET and HEAD only, with the `Range` header passed through, so a `<video>` can seek.
- Up to two redirects followed by hand. The token goes to `huggingface.co` only, never to the storage host it redirects to (buddy's rule; aidwalk follows one redirect and also drops the token).
- Only `content-type`, `content-length`, `content-range`, `accept-ranges`, `etag` and `last-modified` come back. Hugging Face's `cache-control` is dropped, so the gate's `private` holds.
- **The repository is fixed by the site, never by the request.** aidwalk now takes `repo` from the query string and adds the server's token to it, which lets a signed-in reader fetch any repository that token can read. After the move, aidwalk lists its repositories and maps a short name to each.

Listing a repository's files (aidwalk's `fetchAllDatasetTree`) stays in aidwalk until a second site needs it.

### site-kit without the gate

The site config gets `gate`:

| Field | Meaning | Default |
|---|---|---|
| `gate` | `true`: every page, picture and the search index need the token. `false`: the site is public. | `true` |

With `gate: false`:

- `site-kit deploy` writes a wrangler config with assets only: no `main`, no `run_worker_first`. Cloudflare serves the files without running a Worker, so requests cost nothing.
- `site-kit serve` serves the build with `staticFiles()` alone and does not ask for `AUTH_TOKEN`.
- `site-kit build` and `deploy` print `public site: no gate` once, so that turning the gate off is never silent.
- The build is the same. `unserved` folders are still left out, so a public site can share its `docs/` with a gated one and hide some folders.

`site-kit/deploy/deploy.test.ts` checks that the gated deploy config has `run_worker_first` and the public one has no `main`.

## Packaging

```
research-kit/
  ts/
    package.json        name "research-kit"; exports ./gate, ./serve, ./filestore, ./hf-proxy; bin site-kit
    gate/  serve/  filestore/  hf-proxy/
    site-kit/           core/, shared/, adapter/, fallback/, cli.ts, as now
    lib/                what tsc and tools/build.ts write; the package runs from here
    tools/parts.test.ts the import rule below
  .github/workflows/release.yml    tag v<version>: tests, check, npm publish
```

A project installs one package and imports what it needs:

```bash
pnpm add -D research-kit
```

```ts
import { gate } from 'research-kit/gate';
import { fileRoutes, r2Store } from 'research-kit/filestore';
```

- **The parts stay apart inside the package.** Each part's folder imports another only through that part's entry file, `<part>/<part>.ts`, never another file inside it; `gate`, `filestore` and `hf-proxy` import nothing outside themselves, and `serve` only Node. `tools/parts.test.ts` fails when an import crosses that line, so a part can still be moved into a package of its own later.
- **Type declarations only for what projects import.** `tsconfig.types.json` writes `.d.ts` files for `gate` and `serve`. site-kit is a command, and its Astro types cannot be written out portably (tsc error TS2883, 2026-12-10).
- **A Worker carries only what it imports.** Wrangler bundles from the Worker's imports, so a dashboard that imports `research-kit/gate` deploys the gate's few lines, not Astro.
- **Astro and Starlight are still installed with the package.** A project that only wants the gate gets them in `node_modules/` too: disk and install time on the developer's machine, nothing at runtime. Making them optional would mean every site-kit project installs them by hand; that is not worth it for one person's projects.
- **One version for everything.** A fix in the gate is a new `research-kit` release; projects that do not need it keep the old one. The release notes say which parts changed.
- **npm, published by trusted publishing, directly.** The workflow proves who it is to npm with GitHub's OIDC identity, so no token is stored; npm records which workflow run built each version. The trusted publisher allows direct `npm publish`. Rejected: staged publishing, where each version waits for approval on npmjs.com; safer against a hijacked workflow, but the project lead chose a release that needs no step after the tag. The first version needs a token, because only an existing package can name a trusted publisher. [`ts/README.md`](../../ts/README.md#release) has the steps.
- **MIT license**, as topdo and inventory.
- `site-kit-v*` tags and their tarballs stay where they are, so buddy keeps building until it moves to `research-kit`.

The repository keeps its name. Its README's first line becomes "Reusable parts for the project lead's projects".

## Migration order

Each step has one new user, so an interface is changed while it has only one user.

| Step | What | Done when |
|---|---|---|
| 1 ☑ | One package with entry points; `gate` and `serve` out of site-kit; site-kit's `gate` field | Done 2026-12-10: 30 tests and `check` pass; a copy of buddy built 34 pages from the packed package and passed `wrangler deploy --dry-run`. Moving buddy itself waits for `research-kit` 0.3.0 on npm |
| 2 | The dashboard (a new Worker) on `gate` | the project lead signs in on a phone and a laptop |
| 3 ☑ | `filestore` from topdo; the dashboard reads through it | topdo's worker tests pass against `fileRoutes()` |
| 4 ☑ | aidwalk's `auth.ts` replaced by `gate` | aidwalk's page signs in, and its API answers `401` without the token |
| 5 | `hf-proxy`; buddy and aidwalk use it | a video seeks in both viewers |
| 6 | topdo's worker on `filestore` | topdo's phone and desktop sync once each way |

topdo is a public repository with its own design docs. Step 6 happens only if topdo's maintainer (the project lead) wants it. Until then, topdo's protocol is the reference and filestore's tests use topdo's cases.

## Rejected options

| Option | Why not |
|---|---|
| One package per part | See the decision above. |
| A separate repository for non-research parts | The rules in [`AGENTS.md`](../../AGENTS.md) are not about research either; two repositories would have two sets of rules that drift apart. |
| Release tarballs on GitHub | See the registry decision above. |
| Installing from git | `lib/` is not in git, so every install compiles, and pnpm runs a git dependency's build only when the project allows it by exact commit ([`site-kit.md`](site-kit.md)). |
| JSR, a registry that publishes TypeScript as it is | Would drop the compile step. Not checked: whether it carries site-kit's `.astro`, CSS and vendored files. npm works with what we have. |
| Cloudflare Access instead of the gate | As in [`site-kit.md`](site-kit.md): ties the login to Cloudflare's dashboard, outside any repository. |
| A shared app framework (one React shell for every site) | The sites look different on purpose (topdo's paper, the XP desktop, buddy's aluminium viewer). What they share is below the look. |
| Hono middleware as the gate's interface | Only aidwalk uses Hono. A function on `Request` and `Response` works under Hono, a plain Worker and Node. |

## Limits

- One shared token per site. A lost phone means a new token for every device. Tokens per device, or passkeys, would go in `gate` and change no site.
- No rate limit on login attempts. Use a long random token.
- `folderStore` is for one process. Two servers on one folder can both win a write.

## Later

- A project template for a Vite, React, Tailwind and Hono app on Workers (`template/`), copied, not installed. Five sites have one now; it waits until the parts above settle.
- labkit and docskit, as planned in the root README.
