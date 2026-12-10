# The research-kit package

One package, `research-kit`, holds every TypeScript part. A project installs it once and imports the parts it needs; a Worker's bundle carries only what it imports. Why one package: [`docs/design/shared-parts.md`](../docs/design/shared-parts.md#packaging).

| Part | Use it as | What it does |
|---|---|---|
| [gate](gate/README.md) | `import { gate } from 'research-kit/gate'` | The login in front of a site or an app: one shared token, a cookie for browsers, `Authorization: Bearer` for scripts |
| [serve](serve/README.md) | `import { serveHandler, staticFiles } from 'research-kit/serve'` | Runs any Web handler, such as a Worker's `fetch`, as a plain Node server |
| [hf-proxy](hf-proxy/README.md) | `import { hfFile } from 'research-kit/hf-proxy'` | One file of a private Hugging Face repository through the server, with Range for video, the token kept on the server |
| [filestore](filestore/README.md) | `import { fileRoutes, r2Store } from 'research-kit/filestore'` | Named text files with versions, synced between devices without overwriting each other's edits; in R2 or, with `research-kit/filestore/folder`, a folder |
| [site-kit](site-kit/README.md) | the `site-kit` command | A docs site with dashboards from a project's `docs/`, gated or public |

## Install

You need Node 22.18 or newer. The examples use pnpm 12 or newer; npm works the same way.

The package is on npm as [`research-kit`](https://www.npmjs.com/package/research-kit):

```bash
pnpm add -D research-kit
```

To update, `pnpm update research-kit`. Releases before 0.3.0 were site-kit alone, as `.tgz` files on GitHub releases named `site-kit-v<version>`; they stay where they are.

The package installs Astro and Starlight for site-kit even when a project uses only the gate. That costs disk space on the developer's machine, nothing in a deployed Worker.

## Work on the package

Node runs TypeScript only outside `node_modules/`, so the package runs from `lib/`, which `tools/build.ts` writes: tsc compiles the `.ts` files (and writes `.d.ts` files for `gate`, `serve`, `filestore` and `hf-proxy`, see `tsconfig.types.json`), then the script copies the `.astro`, CSS and vendored files beside them, one folder per part. Every script below compiles first.

In this folder, `pnpm install`, then:

| Script | What it does |
|---|---|
| `pnpm run compile` | Writes `lib/` |
| `pnpm test` | Unit tests of every part, and `tools/parts.test.ts`, which fails when a part imports another part other than through its entry file |
| `pnpm run check` | `site-kit check` on research-kit's own docs (`site.config.mjs` here) |
| `pnpm run dev`, `preview`, `serve` | The same site-kit commands on research-kit's own docs |

**The parts stay apart.** A part imports another only through that part's entry file, `<part>/<part>.ts`; `gate` imports nothing, `serve` only Node, `filestore` only Node in its folder store (`folder.ts`), `hf-proxy` nothing. `tools/parts.test.ts` checks this, so a part can still move into a package of its own.

## Release

Raise `version` in `package.json`, commit, and push the tag `v<version>`. The workflow `.github/workflows/release.yml` then tests and checks the package, publishes it to npm with `npm publish`, and makes a GitHub release that links to it.

**How the workflow proves it may publish.** npm's trusted publishing: GitHub gives the workflow a short-lived signed identity (OIDC), and npm accepts it because the package's settings name this repository and workflow file. No token is stored anywhere, and npm adds a provenance record to each version. The trusted publisher is set on npmjs.com: the package → Settings → Trusted Publisher → GitHub Actions, with user `Wang-Ji20`, repository `research-kit`, workflow filename `release.yml` and no environment. Renaming the workflow file or the repository breaks publishing until that setting is changed to match.

The setting must allow **direct publishing** (`npm publish`). npm's default for a new trusted publisher allows only staged publishing (`npm stage publish`, then approval on npmjs.com), and refuses `npm publish` with `403 OIDC permission denied for this action`; that refused 0.3.1 on 2026-12-10.

A package must exist before it can name a trusted publisher, so 0.3.0 went out with an npm token; 0.3.2 was the first version without one. Changing the setting on npmjs.com asks for the account's second factor, a passkey.

Trusted publishing needs npm 11.5.1 or newer, which is why the workflow uses Node 24, and GitHub's own runners, not self-hosted ones.

## License

MIT ([`LICENSE`](LICENSE)).
