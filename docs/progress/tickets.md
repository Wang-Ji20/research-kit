# Tickets

Every ticket and its status. **Status markers:** ☐ open, ◐ partly done, ☑ done.

## site-kit

| ID | Ticket | Owner | Due | Depends |
|---|---|---|---|---|
| K-1 | ☑ Starlight site, fallback build, parity check and gate, built from an earlier project's docs ([design](../design/site-kit.md)). | Claude Code | 2026-11-30 | — |
| K-2 | ☐ Test the site on the project lead's own machine, in a browser. | Project lead | — | K-1 |
| K-3 | ☑ Deploy research-kit's own docs as site-kit's public example (`gate: false`), at research-kit-docs.jiwangdeutschland.workers.dev. Until then the Worker answered 500: its gate had no `AUTH_TOKEN`. | Claude Code | 2026-12-10 | K-2 |
| K-9 | ☑ Both builds in one neubrutalist look, light only ([design](../design/site-kit.md#rules)); checked in screenshots of both builds. | Claude Code | 2026-11-30 | K-1 |
| K-4 | ☑ The kit is TypeScript, compiled into `lib/`; its pages are byte-for-byte the same as before, but for the two browser scripts. | Claude Code | 2026-12-01 | — |
| K-8 | ☐ Pass the link plugin through `unified({...})` from `@astrojs/markdown-remark`, as Astro 7 asks. | — | — | — |
| K-10 | ☑ Fixes after a browser review: dashboards keep the doc pages' layout, a smaller "On this page" label, `#` heading anchors, grey thin rules, dates as 2026-11-30, a `preview` command with search. | Claude Code | 2026-11-30 | K-9 |
| K-11 | ☑ Closer to that look: sidebar darker than the page, ruled sidebar groups with the caret first, a mark on external links. | Claude Code | 2026-11-30 | K-10 |
| K-12 | ☑ Breadcrumbs and the last-updated date above the title; a logo and subtitle from the site config. | Claude Code | 2026-11-30 | K-11 |
| K-13 | ☑ The progress page draws the module map from `modules.toml` and shows each ticket's dependencies. | Claude Code | 2026-11-30 | K-10 |
| K-14 | ☑ Tickets as a board: one column per status, filtered by owner; hovering a ticket marks the tickets it needs and that need it. | Claude Code | 2026-11-30 | K-13 |
| K-15 | ☑ Every doc lists the docs that link to it ("Linked from"). | Claude Code | 2026-11-30 | K-10 |
| K-16 | ☑ `check` fails when a Starlight class name the theme restyles is gone. | Claude Code | 2026-11-30 | K-10 |
| K-17 | ☑ "On this page" pinned to the right edge; wide tables, code and pictures grow past the text column in both builds. | Claude Code | 2026-11-30 | K-11 |
| K-18 | ☑ Code blocks no longer overflow the page; they drop Expressive Code's terminal frame and use a dark syntax theme. Sync clears Astro 7's second cache, `node_modules/.astro/`. | Claude Code | 2026-11-30 | K-17 |
| K-19 | ☑ Clicking an "On this page" entry marks that entry, not the one before; checked by clicking each entry in a browser. | Claude Code | 2026-11-30 | K-17 |
| K-20 | ☑ The folder of arXiv PDFs comes from the site config (`papers`), no longer from one project's layout in the kit. | Claude Code | 2026-11-30 | — |
| K-21 | ☑ Each project deploys to its own Cloudflare Worker, named by the site config (`worker`), through `site-kit deploy`. | Claude Code | 2026-11-30 | — |
| K-22 | ☑ The first use of each glossary term on the site links to its entry, with the definition as a tooltip (`glossary` in the site config). | Claude Code | 2026-12-01 | — |
| K-23 | ☑ site-kit is a package with a `site-kit` command: a project installs it, builds into its own `.site-kit/` and hosts the site itself (`serve` or `deploy`) ([design](../design/site-kit.md)). | Claude Code | 2026-12-01 | — |
| K-24 | ☑ Projects install site-kit from a release tarball that a GitHub Actions workflow builds for each `site-kit-v<version>` tag. | Claude Code | 2026-12-01 | K-23 |

## Next parts

| ID | Ticket | Owner | Due | Depends |
|---|---|---|---|---|
| K-5 | ☐ labkit: extract shared evaluation-pipeline utilities (common helpers, inference loop) into a Python package. | — | — | — |
| K-6 | ☐ docskit: extract the docs tools into a Python package with a command line. | — | — | — |
| K-25 | ☐ Decide the doc structure: past, present and future zones, spec rules with evidence from tests ([design](../design/doc-structure.md)). | Project lead | — | — |
| K-26 | ☑ site-kit sidebar: nested groups inside a folder group; checked in both builds' HTML. | Claude Code | 2026-12-01 | K-25 |
| K-27 | ◐ site-kit evidence: render a spec rule's test cases from an evidence JSON, and check rule IDs. Built and checked on buddy's site (9 rules, 46 cases, both builds); closes when K-25 is decided. | Claude Code | 2026-12-12 | K-25 |
| K-28 | ◐ site-kit runner: run a runnable spec rule's test cases in the browser through Pyodide, with an import check. Built; all 41 of buddy's runnable cases pass under Pyodide 314.0.8 in Node; not yet tried in a browser. Closes after K-27. | Claude Code | 2026-12-12 | K-27 |
| K-30 | ☑ site-kit reading aids: a link to a place on the same page previews it on hover, a picture opens full size on click, and `sidebar: 'toggle'` puts a header button that hides and shows the sidebar (remembered, no flash, the text recentres); checked in both builds' HTML with jsdom on the vault's FAR page (references, figures, tables, equations, footnotes, headings). | Claude Code | 2026-12-10 | — |
| K-31 | ☑ site-kit sidebar from the file tree: every doc once, in its own folder; each folder's README orders its docs and subfolders, unlinked ones follow sorted (0.10.0). A doc linked from docs/README.md no longer appears twice; buddy listed 8 pages and groups twice on 0.9.0. | Claude Code | 2026-12-14 | K-26 |
| K-32 | ☑ site-kit `dev` watches the original docs and site config. Checked edits to Markdown, images, navigation, tickets, modules and site title in Chromium. | Codex | 2026-12-14 | K-31 |
| K-33 | ☑ site-kit, from buddy (0.11.0): a folder's label in the sidebar opens its README instead of listing it as a page; `check` fails on a broken relative link or anchor (`core/link-check.ts`, ported from buddy's `tools/check_links.py`, same result on buddy's 180 docs); the `prepareDocs` hook buddy had patched in. | Claude Code | 2026-12-15 | K-31 |
| K-29 | ☐ site-kit experiments: facts from `experiments.toml` under each record, an experiments dashboard, and a check on cited IDs. | — | — | K-25 |
| K-7 | ☐ A copier template for new projects: `AGENTS.md`, `docs/`, site config. | — | — | K-5, K-6, K-25 |

## Shared parts

| ID | Ticket | Owner | Due | Depends |
|---|---|---|---|---|
| S-1 | ☑ One `research-kit` package with entry points; `gate` and `serve` out of site-kit; site-kit's `gate` field for public sites ([design](../design/shared-parts.md)). | Claude Code | 2026-12-10 | — |
| S-2 | ☑ Publish `research-kit` to npm by trusted publishing (0.3.0 with a token, 0.3.2 without; 0.3.1 was refused until the trusted publisher allowed direct publishing) and move buddy to it (`research-kit/gate`, new `gate()` options); buddy deployed on 0.3.2. | Project lead | 2026-12-10 | S-1 |
| S-3 | ☑ The dashboard Worker on `gate` (`~/Documents/website/dash`, dash.cimetiere-des-innocents.de). It reads topdo's bucket directly until `filestore` exists. | Claude Code | 2026-12-10 | S-2 |
| S-4 | ☑ `filestore` from topdo's sync server, with topdo's cases as its tests over three stores; the dashboard reads through it. R2's ETag of a file written in one `put` is its MD5: checked on the `dash` bucket, 0 B to 300 kB. | Claude Code | 2026-12-10 | S-3 |
| S-5 | ☑ aidwalk's `auth.ts` replaced by `gate`; its page keeps no token in `localStorage`, and its video proxy reads only its own two datasets (aidwalk d02177c). | Claude Code | 2026-12-10 | S-2 |
| S-6 | ☑ `hf-proxy` (0.5.0); buddy and aidwalk use it, each with its repositories fixed by the site. Videos seek in both viewers (checked by the project lead). | Claude Code | 2026-12-10 | S-2 |
