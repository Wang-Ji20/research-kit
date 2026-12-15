# site-kit

A documentation site with progress and results dashboards, built from a project's plain-Markdown `docs/`, gated or public. Why it is built this way: [`docs/design/site-kit.md`](../../docs/design/site-kit.md).

It is one part of the `research-kit` package ([`../README.md`](../README.md)): a project installs the package, keeps a site config in its own folder, and builds and hosts its own site with the `site-kit` command. The kit never reads one project from another's folder.

**Example:** research-kit's own `docs/`, built by site-kit as a public site: <https://research-kit-docs.jiwangdeutschland.workers.dev/>. Its config is [`../site.config.mjs`](../site.config.mjs).

It makes the same site two ways:

- **Starlight build** (`.site-kit/dist/`): search, navigation, a table of contents on every page, and math: `$…$` and `$$…$$` are rendered by KaTeX when the site is built.
- **Fallback build** (`.site-kit/dist-plain/`): plain HTML. Needs only Node: no package install, no network. Math stays as written.

Pictures a doc links to (png, svg, jpg, gif, webp, avif) are served with it.

Either one is served behind the **gate** ([`../gate/`](../gate/README.md)), a login that asks for a shared token, on any machine with Node or as a Cloudflare Worker. A site whose config says `gate: false` is public instead.

Both builds have the same look: `shared/theme.css` holds its tokens (colours, borders, shadows, fonts) and doc text styles. To change the look, change the tokens there; [the design](../../docs/design/site-kit.md#rules) says which file does what.

## Use it in a project

You need Node 22.18 or newer. The examples use pnpm 12 or newer; npm works the same way.

1. Install a release of the `research-kit` package, as [`../README.md`](../README.md#install) says. It brings the `site-kit` command.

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
| `check` | Both builds, then `fallback/parity.ts` (same pages at the same addresses, no broken links), `adapter/theme-check.ts` (every Starlight class the theme restyles still exists) `core/link-check.ts` (every relative link in docs/ names an existing file, and every `#fragment` a heading or `id` in its doc) and, with `evidence`, the spec's rule IDs against the tests' and the runnable code's imports against `runner.packages` |
| `dev` | Starlight dev server with live reload, no gate. Search is empty here: Starlight's search index is made only by a build |
| `preview` | Starlight build, then serves it on port 4321, or the next free port, with search and without the gate. Stop it with Ctrl-C |
| `serve`, `serve-plain` | Either build on port 8787 (`--port` for another): behind the gate, which needs `AUTH_TOKEN`, or public with `gate: false` |
| `deploy`, `deploy-plain` | Either build to the Cloudflare Worker the config's `worker` field names; `--dry-run` checks without uploading |

During `dev`, edit the original files in `docsDir`. Saving Markdown, pictures or dashboard data refreshes the browser. Adding, renaming or deleting pages, changing the navigation or glossary links, and saving the site config restart the server automatically. The browser reconnects. Files outside `docsDir` other than the config and changes to git dates need a manual restart.

With `gate: false`, `build`, `serve` and `deploy` say `public site: no gate` once, so a public site is never one by accident.

`build-plain`, `serve` and `serve-plain` run on Node alone, without the kit's dependencies: `node node_modules/research-kit/lib/site-kit/cli.js build-plain` works even where installing the kit's dependencies fails.

## The site config

A project keeps one config file in its own repository, `site.config.mjs` in its folder by default. [`examples/example.config.mjs`](examples/example.config.mjs) uses every field:

| Field | Meaning | Default |
|---|---|---|
| `title` | The site's name | required |
| `subtitle` | A line under the name in the header | none |
| `worker` | The name of the project's Cloudflare Worker, for `site-kit deploy` | none: no deploy |
| `gate` | `true`: every page, picture and the search index need the token. `false`: the site is public | `true` |
| `logo` | A picture before the name in the header, relative to `root`; served at `/_kit/logo.<extension>` | none |
| `sidebar` | `'fixed'`: the sidebar always shows on wide screens. `'toggle'`: a button in the header hides and shows it, and the browser remembers the choice; hidden, the text centres in the whole window | `'fixed'` |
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
| `evidence` | The spec evidence JSON the project's test run writes, relative to `root`. Each line `Evidence: [RULE-1](test file)` in a doc becomes the code of the tests that mark that rule, with the outcome of each case; `check` fails on an Evidence line no test marks, or a rule a test marks that no doc's heading defines. Format in `core/evidence.ts` | none: Evidence lines stay links |
| `prepareDocs` | A function the kit calls once every doc is read, before anything is rendered. It receives the docs, the sidebar, the doc paths, the titles, `inline` (one line of Markdown to HTML with the site's links) and `createSlugger`, and may rewrite a doc's `body`, for example to render a board from the project's own format. Type in `shared/config.ts` | none |
| `runner.packages`, `runner.pyodide` | Lets the reader edit a runnable test's code and run it in the browser: the Pyodide packages to load (every outside package the runnable code imports must be one; `check` fails otherwise) and the Pyodide release's URL. Pyodide loads only when a reader presses Run | no runner; default release 314.0.8 from jsDelivr |

The docs folder needs a `README.md`, the site's index. The sidebar holds every doc once, in its own folder; each subfolder is a group, nested inside its parent. A folder's `README.md` orders it: the README comes first, then the folder's docs and subfolders in the order the README first links into them, then the ones it does not link (docs sorted, then subfolders sorted). A link to a doc inside a subfolder, such as `proposals/x.md`, places that subfolder. `docs/README.md` orders the top level in the same way. A group takes its README's title, or the folder's name when it has none. A group with a README shows no separate README entry: its label links to the README, so a click on a folder opens it. Breadcrumbs pass through every group that has a README.

The file formats the kit reads are documented in `core/board.ts` (tickets and modules), `core/results.ts` (result tables) `core/glossary.ts` (glossary entries: a bold term starting a table row or a paragraph) and `core/evidence.ts` (spec rule headings, Evidence lines and the evidence JSON).

## Host the site

Pick one. With the gate on, both serve every file, pictures and search index included, through it.

### On any machine with Node

`site-kit serve` is the gate as a plain Node server. Put it behind a proxy that adds HTTPS, such as Caddy or nginx:

```bash
pnpm exec site-kit build
AUTH_TOKEN=some-long-random-secret pnpm exec site-kit serve --port 8787
```

A public site (`gate: false`) needs no `AUTH_TOKEN`.

### On Cloudflare

Each project deploys to its own Worker, named by the site config's `worker` field. The project installs wrangler, Cloudflare's command line, itself: `pnpm add -D wrangler`. `site-kit deploy` writes `.site-kit/wrangler.json` and runs that wrangler with it.

```bash
pnpm exec site-kit build
pnpm exec site-kit deploy --dry-run    # writes .site-kit/wrangler.json, uploads nothing
pnpm exec wrangler secret put AUTH_TOKEN -c .site-kit/wrangler.json   # once per Worker
pnpm exec site-kit deploy
```

A public site deploys its files alone, with no Worker code and no secret to set: Cloudflare serves them without running anything.

To try the Worker locally, put `AUTH_TOKEN=...` in `.site-kit/.dev.vars` and run `pnpm exec wrangler dev -c .site-kit/wrangler.json`.

## Work on the kit

See [`../README.md`](../README.md#work-on-the-package): the package's scripts build, test and check every part. `pnpm run check` runs `site-kit check` on research-kit's own docs (`../site.config.mjs`).

## Known issues

- Astro 7 warns that `markdown.remarkPlugins` is deprecated. The link plugin still runs; moving it to `unified({...})` from `@astrojs/markdown-remark` is ticket K-8.
- The kit and the project must share a top folder, such as `/home`: Astro 7.4.13 treats an absolute path that shares no folder with the project as a path inside the project, and the build fails with "No cached compile metadata found". An install puts the kit in the project's `node_modules/`, so only a kit linked from elsewhere, such as from `/home` into a project in `/tmp`, meets this.
- Every build writes `.site-kit/astro/` again, Astro's caches included, because they do not notice a changed link plugin or changed code block options.
- Astro and Starlight look up some packages from the generated Starlight project, which a package manager hides from it. `.site-kit/node_modules/` links each of the kit's dependencies so they find them.
- `fallback/vendor/` holds `marked` and `smol-toml` bundled into single files. To update them, see the header of each file.
