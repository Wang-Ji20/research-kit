# site-kit: a gated docs site with dashboards

*Status: Decided, 2026-11-30; packaging decided 2026-12-01. Code: `ts/site-kit/`. Check: `site-kit check`.*

site-kit turns a project's `docs/` folder into a website that only people with the access token can read. The site adds two dashboards: the project's progress, from its ticket and module files, and its results, from a Markdown table its pipeline writes.

**Decision:** build the site with Starlight, keep every rule of ours in framework-free code, and keep a plain-HTML fallback build that a check compares with the Starlight build on every run.
**Main rejected option:** a hand-written React docs viewer, as in an earlier project (about 2,100 lines). Search, navigation and themes are the same for everyone, and a framework does them better.

**Packaging decision:** site-kit is a package with a `site-kit` command. Each project installs it, builds its site in its own folder and hosts it itself.
**Main rejected option:** building every project's site from the kit's folder, pointed at the project's files. The kit's folder then fills with one project's pages, and the kit repository becomes the place where projects' sites are made.

**Language decision (2026-12-01):** TypeScript, compiled by tsc into `lib/`; a project installs the compiled package from a GitHub release.
**Main rejected option:** installing from git, which compiles on install. pnpm runs a git dependency's build script only when the project's `pnpm-workspace.yaml` allows it by its exact commit, so every update needs a new line; an install took about 30 seconds on 2026-12-01. Node itself does not run TypeScript inside `node_modules/` (checked with Node 26 on 2026-12-01).

## Rules

**The project owns its content.** Docs stay plain Markdown that reads well on GitHub: no frontmatter, no MDX. The title is the first `# ` heading. The project names its files in a site config it keeps (`site.config.mjs`); the kit reads it.

**The project builds and hosts its own site.** The `site-kit` command runs in the project's folder and writes only to `.site-kit/` there: the Starlight project it generates, both builds, and the wrangler config for a deploy. The kit's own folder stays as installed. Astro's config is a function of the site config (`adapter/astro-config.ts`), not a file, and names the kit's components and pages by absolute path. Astro and Starlight look up some packages from the generated project, where a package manager hides the kit's dependencies, so `.site-kit/node_modules/` links each of them.

**Live reload.** The dev adapter watches the source tree and the config directory so it also catches editors that replace files on save. It groups changes and finishes each refresh before starting the next. Body edits update only the generated pages that changed. Images and dashboard data also request a browser reload. Astro reads the site index and config at startup, so changes to either restart the server with a fresh project. Watching only Astro's generated files would miss edits to the originals.

**Layers point one way.** Each layer imports only layers above it.

| Layer | Holds | Imports |
|---|---|---|
| `core/` | Link rules and backlinks, sidebar order and breadcrumbs, ticket and result parsing, chart and module map SVG, heading anchors | nothing |
| `shared/` | Config loading, URL layout, reading docs, dashboard and page-frame HTML, chart CSS and script, the reading aids' and sidebar toggle's scripts and CSS | `core/`, Node |
| `deploy/` | `deploy.ts` deploys a build to the project's Worker; `worker.ts` is that Worker when the site is gated | `shared/`, the project's wrangler; `worker.ts` the package's `gate` |
| `fallback/` | The plain-HTML build | `core/`, `shared/`, `fallback/vendor/` |
| `adapter/` | The Starlight build | `core/`, `shared/`, Astro |
| `cli.ts` | The `site-kit` command | every layer, the package's `gate` and `serve`; Astro only for the Starlight commands |

**Both builds put every page at the same address.** A doc at `design/data.md` lives at `/design/data/`; a picture at `/_docs/<path>`; the site's own files (logo, fallback CSS) at `/_kit/`. Switching builds breaks no link or bookmark.

**Nothing about a project is in the kit.** The site config names everything project-specific: title, folders, the folder of arXiv PDFs, and the Cloudflare Worker a project deploys to.

**Links work as on GitHub.** A link to another doc opens it; a link to a folder opens its `README.md`. A link to a file outside `docs/` keeps its text but is not clickable. A link to a paper's PDF opens its abstract page. Headings get GitHub's anchors, so `#section` links work on GitHub and on both builds.

**Glossary terms link to their entry, once per site.** When the site config names a glossary doc, each of its terms links to its entry at its first use on the site, in reading order (the sidebar's order); the link's tooltip holds the definition. Once per site, not once per page, because a common word often means something else elsewhere, such as "bucket" in "R2 bucket". A project fixes a wrong first use by naming the term more exactly in its glossary, such as "ActivityWatch bucket". Terms inside headings, links and code stay plain. A term with a bracketed part, such as "AFK (away from keyboard)", is found under both names. Acronyms match only in their own case. `core/glossary.ts` holds these rules. Starlight renders pages in no fixed order, so `shared/glossary-uses.ts` decides before either build which doc links each term; a remark plugin (Starlight) and the fallback's renderer apply that, so both builds link the same words on the same pages.

**The gate guards everything**, including pictures and the search index. It checks a shared token, kept 30 days in an HttpOnly cookie. It runs as a Cloudflare Worker or as a plain Node server. The gate is its own part of the package ([`shared-parts.md`](shared-parts.md)). A site config with `gate: false` makes a public site: the same build, deployed as files alone.

**Both builds share one look**: a neubrutalist style. Cream page with a darker sidebar, white panels, 2-3px black borders, hard offset shadows, yellow for the current page and for hover, monospace uppercase labels. Light only. `shared/theme.css` holds the tokens and the doc text styles for both builds. `adapter/theme-starlight.css` maps Starlight's own variables onto those tokens and restyles its header, sidebar and search; small components in `adapter/components/` turn off Starlight's dark theme and put in the kit's own site title and page title. The header shows the config's logo and subtitle; above each title sit breadcrumbs (from the sidebar) and the last commit date, as 2026-11-30. Code blocks are dark blocks without an editor or terminal frame, with a dark syntax theme; a long line scrolls inside its block. Below each doc, a "Linked from" panel lists its backlinks. The text column is 48rem; wide tables, code and pictures may grow 12rem past it on each side. Each table sits in a framed panel at least as wide as the text; its rows fill the panel, and a table too wide for the screen scrolls inside it. Both builds wrap the table in that panel, since a table that scrolls by itself keeps its rows at their content's width. A table written as HTML in a doc gets no wrapper (in Starlight, raw HTML becomes elements only after every plugin has run), so it is its own panel: as wide as its content, at most as wide as the screen allows, scrolling sideways inside itself beyond that; the page itself never scrolls sideways. A long display equation scrolls inside its own line. In Starlight, "On this page" is a narrow column at the right edge, so that space is free on wide screens. Both builds take this HTML from `shared/chrome.ts`. Dashboard pages hand their headings to Starlight, so they get a table of contents and the same layout as a doc page. `fallback/site.css` lays out the fallback page. Dashboards add `shared/viz.css`.

**Dashboard scripts are extras.** The progress page shows the module map and a board of tickets, one column per status; the results page shows a chart per column. `shared/board-ui.js` (owner filter, related tickets on hover) and `shared/chart-ui.js` (column picker, tooltips) only add to a page that is complete without them.

**Reading aids are extras, too.** On every doc page, `shared/reader-ui.ts` (styled by `shared/reader.css`) previews a place on the same page when the pointer rests on a link to it: a footnote, a heading and its first paragraph, a list item such as a reference, or the block after an empty `<a id>` marker, with its caption when the block is a picture or a table. The preview is a copy of the page's own HTML, so it adds no content. A click on a picture in the text shows it full size. Touch screens get neither, since a tap follows the link. A link's own tooltip (`title`) waits while its preview shows. Without the script, links jump and pictures stay as they are. With `sidebar: 'toggle'` in the site config, a button at the left of the header hides and shows the sidebar on wide screens; the sidebar stays as the reader left it, never hiding by itself. Hidden, it takes no width, so the doc centres in the whole window. The choice is kept in the browser's localStorage, and a small script in the page's head (`shared/sidebar-state.ts`) restores it before the page is drawn, so a hidden sidebar does not flash. `shared/sidebar-ui.ts` adds the button; one CSS file per build does the hiding (`adapter/sidebar-toggle.css`, `fallback/sidebar-toggle.css`). Narrow screens keep the menu (Starlight) or the sidebar above the text (fallback).

**Spec rules show their tests.** With `evidence` in the site config, each line `Evidence: [RULE-1](test file)` in a doc becomes the code of each test that marks the rule, from the project's evidence JSON, as a Python code block; under it, one line per case with its outcome (✓, or ✗ and the outcome) and its description, then the test file and commit. A rule's text and the code that checks it sit together, and the reader reads the examples as the test states them, parameters and assertions alike. `core/evidence.ts` holds the format and the rules; `shared/docs-source.ts` replaces the lines while reading the docs, so both builds render the same Markdown, the code highlighted like any other code block, styled in `shared/theme.css`. A rule without tests shows that no test marks it. `site-kit check` fails on an Evidence line no test marks, and on a rule a test marks that no doc's heading (`## RULE-1 · Name`) defines; a rule without an Evidence line needs no test. Why: [doc structure](doc-structure.md#spec-rules-and-their-evidence).

**Runnable tests run in the browser, edited.** With `runner` in the site config, a runnable test's code block gets an "Edit and run" button (`shared/runner-ui.ts`, loaded on every doc page in both builds). It turns the code into an editor with Run and Reset. The first Run loads Pyodide from the configured release and the configured packages, writes the project's sources from the evidence file (`_kit/spec-runner.json`, written by `shared/runner-files.ts`) into Pyodide's file system, and runs `shared/spec-runner.py`. That file puts the edited function in place of the original in a fresh copy of its test file and runs the test through pytest itself, so each case's line shows the browser's outcome and a failure reads as in a terminal (`assert [0, 0, 1, 1] == [0, 0, 0, 1]`); a case the reader added gets a line of its own. The page stays complete without the runner. `site-kit check` fails when runnable code imports a package the runner does not load.

**The website adds no content.** Every word on a page comes from the project's files, except generic headings (Dashboards, Tickets, Table).

## Rejected options

| Option | Why not |
|---|---|
| Hugo with the OINK theme | Our rules are TypeScript; on Hugo they become Go templates. OINK has one main maintainer. |
| Cloudflare Access instead of the gate | Ties the login to Cloudflare. The gate also runs on any machine with Node. |
| Starlight's default look, or a community theme | We wanted one look of our own across projects. Starlight's CSS variables and cascade layers let one CSS file restyle it, without forking a theme. |
| Starlight plugins for our rules | Starlight 0.x and Astro 7 changed plugin and sidebar APIs twice while building the prototype on 2026-11-30. |

## Limitations

- The fallback has no search.
- Neither build has a dark theme. Adding one means a second set of values for the tokens in `shared/theme.css`.
- The Starlight restyling targets Starlight's own class names (`.sidebar-content`, `.sl-heading-wrapper`, `site-search`). A Starlight upgrade can rename them. `adapter/theme-check.ts`, part of `site-kit check`, fails when a restyled name is gone from the build; it cannot see a name that stays but changes meaning, so still look at the site in a browser after each upgrade.
- The gate has one shared token for everyone, and no rate limit on login attempts. Use a long random token.
- Every build renders all docs again: Astro's caches do not notice a changed link plugin or changed code block options, so each build writes `.site-kit/astro/` anew, caches included. A build of 56 docs took about 6 seconds on 2026-11-30.
- Up to 0.2.1, the kit installed from a GitHub release's `.tgz` file. Since 0.3.0 it is part of the `research-kit` package on npm ([`shared-parts.md`](shared-parts.md#packaging)), and `pnpm update` sees new releases.
