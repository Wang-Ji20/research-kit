# research-kit

Reusable parts for research projects: what one project built and the next one should not build again.

| Part | Folder | Status |
|---|---|---|
| **site-kit**: a package that builds and hosts a gated docs site with progress and results dashboards, from a project's plain-Markdown `docs/` | [`ts/site-kit/`](ts/site-kit/README.md) | usable |
| **labkit**: Python utilities for evaluation pipelines | `python/labkit/` | planned |
| **docskit**: docs tooling (status diagrams, doc snapshots, paper downloads) | `python/docskit/` | planned |
| Project template | `template/` | planned |

The docs are in [`docs/`](docs/README.md). The rules for working here are in [`AGENTS.md`](AGENTS.md).

## Quick start

You need Node 22.18 or newer and pnpm 12 or newer, installed however you like; `ts/site-kit/package.json` states both under `engines`. The repository sets up no tools itself.

To give a project its own docs site, install site-kit in that project and follow [its README](ts/site-kit/README.md#use-it-in-a-project):

```bash
pnpm add -D https://github.com/Wang-Ji20/research-kit/releases/download/site-kit-v0.2.0/site-kit-0.2.0.tgz
pnpm exec site-kit check
```

To work on the kit itself:

```bash
cd ts/site-kit
pnpm install
pnpm test                    # compiles the TypeScript into lib/, then runs the unit tests
pnpm run check               # build both sites from this repository's docs/, compare them
AUTH_TOKEN=some-long-secret pnpm run serve    # http://localhost:8787
```
