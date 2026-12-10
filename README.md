# research-kit

Reusable parts for the project lead's projects, research or not: what one project built and the next one should not build again.

| Part | Folder | Status |
|---|---|---|
| **site-kit**: builds and hosts a docs site with progress and results dashboards, gated or public, from a project's plain-Markdown `docs/`. Example: [these docs, built by it](https://research-kit-docs.jiwangdeutschland.workers.dev/) | [`ts/site-kit/`](ts/site-kit/README.md) | usable |
| **gate**: the login in front of a site or an app, in a Worker or on Node | [`ts/gate/`](ts/gate/README.md) | usable |
| **serve**: runs a Worker-style handler as a plain Node server | [`ts/serve/`](ts/serve/README.md) | usable |
| **filestore**: named text files with versions, synced between devices, in R2 or a folder | [`ts/filestore/`](ts/filestore/README.md) | usable |
| **hf-proxy**: one file of a private Hugging Face repository through the server, seekable video included | [`ts/hf-proxy/`](ts/hf-proxy/README.md) | usable |
| **labkit**: Python utilities for evaluation pipelines | `python/labkit/` | planned |
| **docskit**: docs tooling (status diagrams, doc snapshots, paper downloads) | `python/docskit/` | planned |
| Project template | `template/` | planned |

The TypeScript parts are one package, `research-kit` ([`ts/README.md`](ts/README.md)). The docs are in [`docs/`](docs/README.md). The rules for working here are in [`AGENTS.md`](AGENTS.md).

## Quick start

You need Node 22.18 or newer and pnpm 12 or newer, installed however you like; `ts/package.json` states both under `engines`. The repository sets up no tools itself.

To give a project its own docs site, install the package in that project and follow [site-kit's README](ts/site-kit/README.md#use-it-in-a-project):

```bash
pnpm add -D research-kit
pnpm exec site-kit check
```

To work on the kit itself:

```bash
cd ts
pnpm install
pnpm test                    # compiles the TypeScript into lib/, then runs the unit tests
pnpm run check               # build both sites from this repository's docs/, compare them
AUTH_TOKEN=some-long-secret pnpm run serve    # http://localhost:8787
```

License: MIT.
