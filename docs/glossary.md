# Glossary

| Term | Meaning |
|---|---|
| **adapter** | The thin layer that connects our code to one framework, such as `ts/site-kit/adapter/` for Starlight. Only the adapter imports the framework. |
| **Astro** | A static site generator in TypeScript. Maintained by the Astro team, which Cloudflare acquired on 2026-01-16 ([press release](https://www.cloudflare.com/press/press-releases/2026/cloudflare-acquires-astro-to-accelerate-the-future-of-high-performance-web-development/)); it stays MIT-licensed. |
| **backlink** | A link to a doc, seen from that doc. Each doc on the site lists its backlinks under "Linked from". |
| **core** | Framework-free modules: pure functions with no imports outside `core/`. |
| **dashboard** | A site page built from a project's data files at build time: the progress page and the results page. |
| **decision record** | A frozen doc in `past/decisions/` that records one decision, the main rejected option and why. A later decision may supersede it, but nobody rewrites it. See [`design/doc-structure.md`](design/doc-structure.md). |
| **entry file** | The one file of a part that other parts and projects import: `<part>/<part>.ts`, published as `research-kit/<part>`. `ts/tools/parts.test.ts` keeps imports to it. |
| **evidence** | The test cases that check a spec rule, collected by a pytest plugin into a JSON file and shown beside the rule. |
| **experiment registry** | `past/experiments.toml` in a project's docs: one entry per experiment, with its question, commit, config, run directory, date and outcome. |
| **fallback build** | The site built as plain HTML with only Node and vendored files, for when the Starlight build cannot run. |
| **gate** | The login in front of a site or an app: every request needs a shared secret token. `ts/gate/`; a docs site can turn it off with `gate: false`. |
| **handler** | A function from a Web `Request` to a `Promise<Response>`, as a Cloudflare Worker's `fetch` is. `ts/serve/` runs one on Node. |
| **glossary term** | A bold term at the start of a row or paragraph of a project's glossary doc. The site links its first use on the site to its entry. |
| **lib/** | The folder the `research-kit` package runs from once installed, `ts/lib/`: its TypeScript compiled to JavaScript, one folder per part, with the `.astro`, CSS and vendored files beside it. Built by `pnpm run compile`; git ignores it. |
| **module map** | The diagram on the progress page: each part of a project as a box coloured by status, with an arrow to each part that uses it. Drawn from `progress/modules.toml` by `ts/site-kit/core/modulemap.ts`. |
| **part** | One reusable piece of the `research-kit` package, in its own folder under `ts/`: gate, serve, site-kit. See [`design/shared-parts.md`](design/shared-parts.md). |
| **parity check** | `fallback/parity.ts`: checks that the fallback has every page the Starlight site has, and no broken links. |
| **pnpm** | The package manager for the package's JavaScript dependencies; version 12 or newer. |
| **public site** | A docs site whose config says `gate: false`: deployed as files alone, readable by anyone. |
| **Pyodide** | CPython compiled to WebAssembly, so Python runs in a browser. The site loads it to run spec examples. |
| **release tarball** | How site-kit was installed up to 0.2.1: the compiled package as a `.tgz` file on a GitHub release named `site-kit-v<version>`. Since 0.3.0, projects install `research-kit` from npm. |
| **site config** | The file a project keeps to tell site-kit where its docs, tickets and results are: `site.config.mjs` in the project folder. |
| **spec rule** | One rule the code must follow, with an ID such as `SCORE-2`, in a project's `present/spec/`. |
| **Starlight** | The documentation theme of Astro. Version 0.x: its API still changes between minor versions. |
| **theme** | The site's look: colours, borders, fonts. Its values are CSS custom properties (tokens) in `ts/site-kit/shared/theme.css`, which both builds use. |
| **ticket** | One row of `progress/tickets.md`, with a status marker: ☐ open, ◐ partly done, ☑ done. |
| **tsc** | The TypeScript compiler. It checks the types and writes JavaScript. |
| **vendored** | Copied into the repository from a package, so building needs no package registry. |
| **work folder** | `.site-kit/` next to a project's site config: everything site-kit writes for that project, both builds included. Git ignores it. |
| **zone** | One of the three top folders of a project's docs, `past/`, `present/` and `future/`, each with its own rule for when a doc may change. |
