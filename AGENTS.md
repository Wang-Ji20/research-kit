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
- **Write with clarity**, as the section [Writing](#writing) says.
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

# Interface text

Every word on a page the kit renders (the docs site, a dashboard, the gate) helps the reader act or understand what they see.

- Show labels, values, controls and the messages a reader needs: an error, an empty state that says what to do, a warning before something is lost.
- Leave out explanations of how the page works, who made it or where it runs ("designed by Claude", "served locally", "counts show unfinished work"). A control or a number that needs a caption to be understood needs a better label instead. Put lasting explanations in the docs.
- Leave out implementation names unless the reader works with them on that screen.

# Writing

Joseph Williams' *Style: Lessons in Clarity and Grace* is the standard. Its parts come in order of priority: clarity of sentences, then clarity of form, then grace. When two principles conflict, the earlier one wins. Concision that cuts the old information a reader needs to follow a sentence is not concision; keep the bridge and cut elsewhere.

## Clarity of sentences

1. **Characters as subjects, actions as verbs.** Find the main characters of a passage (a person, a part such as the gate or site-kit, a config file, or "we") and make them the subjects; make their important actions the verbs, not nouns. Test: underline the first seven or eight words of each sentence, and rewrite when the subject is an abstraction ("the use of", "validation") or the verb is empty ("is", "has", "occurs", "is performed").
2. **Get to the subject and verb quickly.** A subject longer than about five words, or one that carries a "that" or "which" clause, makes the reader wait for the verb. Move the modifier after the verb.
3. **Old information first, new information last.** Open a sentence with something the reader already knows, a term from the previous sentence; move new, unfamiliar information toward the end.
4. **Stress at the end.** The end of a sentence carries its emphasis. Put the word, number or claim that matters most there, and long units such as lists last.
5. **Consistent topic strings.** List the subjects of a paragraph's sentences in order. If they hop between unrelated nouns, choose the paragraph's characters and rewrite around them.

Passives are fine when they put old information first or keep a topic string consistent; otherwise prefer the active.

## Clarity of form

6. **Motivate, then make the point.** A doc or a section opens with what the reader shares (the context), then the problem: what goes wrong and what it costs if nobody acts. The opening ends with the point. Reference docs, such as a glossary, need only the point.
7. **Point early, key terms named.** Every doc and section states its point at the end of its short opening, and the point names the key terms the rest develops. Test: read only the first sentence of each section and paragraph; together they should read as a summary.

## Grace

8. **Concision, after clarity.** Delete words that mean little (basically, various, certain), redundant pairs (each and every), what readers can infer, and metadiscourse (this section describes). Turn negatives into affirmatives. Never cut the old information that links a sentence to the one before it.
9. **Shape long sentences.** Finish the main clause early and extend after it. Keep coordinated items parallel in form.
10. **No ornament.** No triplets for rhythm, no "not X, but Y" for effect, no closing flourish at the end of a paragraph. Rhythm comes from content: a table, a list of numbers.

## Ethics, folklore and revision

- **Name who acts and who decided.** A passive or a nominalization must not hide responsibility.
- **Claim what the evidence shows.** Hedges and intensifiers follow the evidence, in both directions.
- "Never begin a sentence with And or But" and "never use the first person" are folklore, not rules.
- Write the draft first, then revise for the reader. After revising a doc, run at least the first-words test (1) and the first-sentence test (7) on it.
- A table cell holds a value or a phrase, not a paragraph. Parallel items with paragraphs of their own become sections or a list.
