This repository holds reusable parts for research projects: TypeScript under `ts/`, Python under `python/`, a project template under `template/`, and the docs in `docs/`.

# Philosophy

- **Projects own their content; the kit only reads it.** A project's docs stay plain Markdown that reads well on GitHub. A project tells a kit part what it has through one config file it keeps in its own repository. Nothing about a project is hard-coded in the kit.
- **Our code never imports a framework.** Rules, parsing and data shapes live in framework-free modules (`core/`). A framework appears only in a thin adapter that imports our code. When a framework changes, only its adapter changes.
- **Every outside service has a way out.** A part that depends on an outside framework or host keeps a fallback that needs only the language runtime, and a check that runs both and compares them. A fallback nobody runs breaks unnoticed.
- **Use frameworks for what everyone needs** (search, themes, navigation). Wrap them only where our own rules live.
- **Explicit over implicit.** Follow the zen of Python, in every language.
- **Less state.** Prefer pure functions. Pass collaborators in (a parser, a file server) rather than importing them deep inside.
- **No pink-elephant code.** Do not add defensive clauses for cases that cannot happen.
- **Flat calls.** Assign a call's result to a variable before passing it on: no `f(g(h()))`.
- **Dependency order.** Define a function before the code that calls it.
- **Small changes.** Each commit is at most 1000 lines, ideally 500. Split bigger work for human review. Vendored files do not count.
- **The repository never sets up the reader's machine.** No tool-version managers (mise, asdf, nvm files), no `packageManager` field that downloads a package manager, no global installs. State the tools a part needs, and their lowest versions, in its README and under `engines`; people install them however they like.
- **Vendored files** live in a `vendor/` folder with their license and a header that names the version and how to rebuild them. Never edit them by hand.

# Documentation agreement

Documentation is part of the code. A change is not done until its docs are.

- **Update docs in the same commit** as the behavior, command, config or format they describe.
- **Self-contained.** A reader with general computer knowledge, but none of our chats, must be able to follow every doc. Define a term on first use or link to `docs/glossary.md`. Spell out abbreviations.
- **Clear, concise, not dense.** Short sentences in plain English. One idea per paragraph. Prefer a list or a table. Lead with the point.
- **Write with clarity** (after Joseph Williams, *Style: Lessons in Clarity and Grace*): characters as subjects, actions as verbs; short subjects; familiar information first; cut empty words; active voice.
- **Facts carry their source**, with absolute dates (2026-11-30), never "today".
- **One home per fact.** Code docstrings own the exact rules of a module; docs explain why and how the pieces fit.
- **No update notes.** Git holds history; a doc says what is true now.

| Doc | Owns | Update when |
|---|---|---|
| `README.md` (root) | What is here, and a quick start | A part is added or its status changes |
| `<part>/README.md` | How to use and configure one part | Its commands, config or outputs change |
| `docs/README.md` | Index of the docs, reading order | A doc is added, moved or removed |
| `docs/glossary.md` | Every term and abbreviation | A new term appears anywhere |
| `docs/design/<topic>.md` | One design: status, decision, rules, rejected options, limits | Before building a part, and when its design changes |
| `docs/progress/modules.toml` | Status of each part | A part's status changes |
| `docs/progress/tickets.md` | Every ticket and its status | A ticket starts, finishes or changes |

Design docs start with a status line: `Draft`, `Decided` or `Superseded`, with the date. A decided design names the decision and the main rejected option in one line each.
