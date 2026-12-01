# site-kit

A gated documentation site with progress and results dashboards, built from a project's plain-Markdown `docs/`. Why it is built this way: [`docs/design/site-kit.md`](../../docs/design/site-kit.md).

It is a package: a project installs it, keeps a site config in its own folder, and builds and hosts its own site with the `site-kit` command. The kit never reads one project from another's folder.

It makes the same site two ways:

- **Starlight build** (`.site-kit/dist/`): search, navigation, a table of contents on every page.
- **Fallback build** (`.site-kit/dist-plain/`): plain HTML. Needs only Node: no package install, no network.

Either one is served behind the **gate**, a login that asks for a shared token, on any machine with Node or as a Cloudflare Worker.

Both builds have the same look: `shared/theme.css` holds its tokens (colours, borders, shadows, fonts) and doc text styles. To change the look, change the tokens there; [the design](../../docs/design/site-kit.md#rules) says which file does what.

## Use it in a project

You need Node 22.18 or newer. The examples use pnpm 12 or newer; npm works the same way.

1. Install a release of the kit. Each [GitHub release](https://github.com/Wang-Ji20/research-kit/releases) named `site-kit-v<version>` holds the compiled package as a `.tgz` file:

   ```bash
   pnpm add -D https://github.com/Wang-Ji20/research-kit/releases/download/site-kit-v0.2.1/site-kit-0.2.1.tgz
   ```

   To update, install the newer release's file the same way.

2. Write `site.config.mjs` in the project folder (see [The site config](#the-site-config)):

   ```js
   export default {
     title: 'My project',
     worker: 'my-project-docs', // only to deploy to Cloudflare
   };
   ```

3. Tell git to ignore `.site-kit/`: every file the kit writes goes there.

4. Build and look:

   ```bash
   pnpm exec site-kit check     # both builds, compared
   pnpm exec site-kit preview   # http://localhost:4321, no login
   ```

The project's `package.json` may name these commands as scripts, such as `"docs": "site-kit build"`.

## Commands

Run each as `site-kit <command>` in the project folder. Each reads `site.config.mjs` there; `--config <file>` names another file. Everything goes to `.site-kit/` next to the config file.

| Command | What it does |
|---|---|
| `build` | Starlight site into `.site-kit/dist/` |
| `build-plain` | Fallback site into `.site-kit/dist-plain/` |
| `check` | Both builds, then `fallback/parity.ts` (same pages at the same addresses, no broken links) and `adapter/theme-check.ts` (every Starlight class the theme restyles still exists) |
| `dev` | Starlight dev server with live reload, no gate. Search is empty here: Starlight's search index is made only by a build |
| `preview` | Starlight build, then serves it on port 4321, or the next free port, with search and without the gate. Stop it with Ctrl-C |
| `serve`, `serve-plain` | Either build behind the gate on port 8787 (`--port` for another); needs `AUTH_TOKEN` |
| `deploy`, `deploy-plain` | Either build to the Cloudflare Worker the config's `worker` field names; `--dry-run` checks without uploading |

`build-plain`, `serve` and `serve-plain` run on Node alone, without the kit's dependencies: `node node_modules/site-kit/lib/cli.js build-plain` works even where installing the kit's dependencies fails.

## The site config

A project keeps one config file in its own repository, `site.config.mjs` in its folder by default. [`examples/example.config.mjs`](examples/example.config.mjs) uses every field:

| Field | Meaning | Default |
|---|---|---|
| `title` | The site's name | required |
| `subtitle` | A line under the name in the header | none |
| `worker` | The name of the project's Cloudflare Worker, for `site-kit deploy` | none: no deploy |
| `logo` | A picture before the name in the header, relative to `root`; served at `/_kit/logo.<extension>` | none |
| `root` | The project folder, relative to the config file | the config file's folder |
| `docsDir` | The docs folder, relative to `root` | `docs` |
| `unserved` | Folders inside `docsDir` to leave out | none |
| `glossary` | The glossary doc, relative to `docsDir`. Each of its terms links to its entry at its first use on the site, in sidebar order, with the definition as a tooltip | none: no term links |
| `papers` | A folder inside `docsDir` of PDFs named by arXiv ID, such as `2501.01234.pdf`; a link to one opens the paper's arXiv page | none |
| `progress.modules`, `progress.tickets` | The module status file (TOML) and the ticket list (Markdown), relative to `docsDir` | no progress page |
| `results.file` | A Markdown table of results, relative to `root` | no results page |
| `results.columns` | The columns the chart offers, in order | every column |
| `results.referenceGroups` | Row groups drawn as reference lines, such as chance | none |
| `results.tableOnlyRows` | Rows shown in the table but not charted | none |
| `results.max` | The value at the right end of the axis | 100 |

The docs folder needs a `README.md`: the sidebar follows the order it links pages in, and a linked folder `README.md` becomes a sidebar group of that folder. Inside a group come the folder's README, its other docs sorted, then each subfolder as a nested group, sorted by name. A nested group takes its README's title, or the folder's name when it has none; breadcrumbs pass through every group that has a README.

The file formats the kit reads are documented in `core/board.ts` (tickets and modules), `core/results.ts` (result tables) and `core/glossary.ts` (glossary entries: a bold term starting a table row or a paragraph).

## Host the site

Pick one. Both serve every file, pictures and search index included, through the gate.

### On any machine with Node

`site-kit serve` is the gate as a plain Node server. Put it behind a proxy that adds HTTPS, such as Caddy or nginx:

```bash
pnpm exec site-kit build
AUTH_TOKEN=some-long-random-secret pnpm exec site-kit serve --port 8787
```

### On Cloudflare

Each project deploys to its own Worker, named by the site config's `worker` field. The project installs wrangler, Cloudflare's command line, itself: `pnpm add -D wrangler`. `site-kit deploy` writes `.site-kit/wrangler.json` and runs that wrangler with it.

```bash
pnpm exec site-kit build
pnpm exec site-kit deploy --dry-run    # writes .site-kit/wrangler.json, uploads nothing
pnpm exec wrangler secret put AUTH_TOKEN -c .site-kit/wrangler.json   # once per Worker
pnpm exec site-kit deploy
```

To try the Worker locally, put `AUTH_TOKEN=...` in `.site-kit/.dev.vars` and run `pnpm exec wrangler dev -c .site-kit/wrangler.json`.

## Work on the kit

The kit is written in TypeScript. Node runs TypeScript only outside `node_modules/`, so the package runs from `lib/`, which `tools/build.ts` writes: tsc compiles the `.ts` files, then the script copies the `.astro`, CSS and vendored files beside them. Every script below compiles first.

In this folder, `pnpm install`, then:

| Script | What it does |
|---|---|
| `pnpm run compile` | Writes `lib/` |
| `pnpm test` | Unit tests of `core/` and `gate/` |
| `pnpm run check` | `site-kit check` on research-kit's own docs (`site.config.mjs` here) |
| `pnpm run dev`, `preview`, `serve` | The same commands on research-kit's own docs |

To release, raise `version` in `package.json`, commit, and push the tag `site-kit-v<version>`. The workflow `.github/workflows/site-kit-release.yml` then tests and checks the kit, packs it with `pnpm pack` and attaches the `.tgz` to a new GitHub release.

## Known issues

- Astro 7 warns that `markdown.remarkPlugins` is deprecated. The link plugin still runs; moving it to `unified({...})` from `@astrojs/markdown-remark` is ticket K-8.
- The kit and the project must share a top folder, such as `/home`: Astro 7.4.13 treats an absolute path that shares no folder with the project as a path inside the project, and the build fails with "No cached compile metadata found". An install puts the kit in the project's `node_modules/`, so only a kit linked from elsewhere, such as from `/home` into a project in `/tmp`, meets this.
- Every build writes `.site-kit/astro/` again, Astro's caches included, because they do not notice a changed link plugin or changed code block options.
- Astro and Starlight look up some packages from the generated Starlight project, which a package manager hides from it. `.site-kit/node_modules/` links each of the kit's dependencies so they find them.
- `fallback/vendor/` holds `marked` and `smol-toml` bundled into single files. To update them, see the header of each file.
