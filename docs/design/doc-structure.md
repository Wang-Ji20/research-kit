# Doc structure: past, present and future

*Status: Draft, 2026-12-01. Code: none yet; see [What it needs](#what-it-needs).*

A project's `docs/` is split into three zones by time: what is true now (present), what happened (past), and what we plan (future). Each zone has its own rule for when a doc may change. The spec, the part of the present that says what the code must do, names each rule with an ID, and tests show the examples that check it. A reader can run those examples in the browser.

**Decision:** three zones with one edit rule each, and spec rules whose evidence comes from the tests.
**Main rejected option:** folders by kind (design, research, progress) with no edit rules, as in an earlier project.

## Why

With coding agents writing most of the code, the researcher can no longer read all of it. The docs become what the researcher reviews, so three things must hold:

- the intent (why we build it) matches the spec (what it must do);
- the spec matches the code;
- a reader can find what is true now without reading history.

An earlier project's docs, arranged by kind, broke all three. Its `design/` docs mixed the current rules with the reasons for past decisions, so each one drifted from the code. On 2026-12-01 its docs had two links to docs that did not exist and no `devlog/` folder, though its rules asked for one. Research notes held findings, experiment records and open questions in one folder. Nothing said which version a doc described.

The root cause: a doc that both records a decision and states a current rule must be frozen and must keep changing. It cannot do both.

## Rules

### Three zones

| Zone | Edit rule | Holds |
|---|---|---|
| `present/` | Edit in place. A doc that disagrees with the code is a bug. | What the project is and does now |
| `past/` | Append only. A doc is frozen once written; it may only gain a pointer to what replaced it. | What we decided, ran and saw, and when |
| `future/` | Edit or delete freely. | What we plan and want to know |

### What each zone holds

```
docs/
  README.md               start here: current version, what runs, what is next
  present/
    intent.md             L0: what the project is for, in one page
    spec/                 L1: the rules the code must follow, each with an ID
    architecture.md       L2: how the code meets the spec
    user-manual.md        how to install, run and read outputs
    getting-started.md    a first run in 20 minutes
    glossary.md           every term and abbreviation
    findings.md           what we currently believe, each claim citing an experiment
  past/
    releases/<version>.md one page per version: git tag, frozen files, known issues
    decisions/NNNN-*.md   decision records, numbered across versions
    experiments.toml      one entry per experiment: its facts, for the dashboard
    experiments/YYYY-MM-DD-*.md   one run or analysis: setup, numbers, meaning
    devlog/YYYY-MM-DD.md  one working day
  future/
    roadmap.md            the goal of the next version
    questions.md          research questions and hypotheses
    wishlist.md           wanted, not planned
    proposals/            draft designs, before a decision
  progress/               modules.toml and tickets.md, for the dashboard
```

Past docs are grouped by kind, not by version: a decision made for version 1 may still hold in version 2, and someone asking "why does it work this way?" should not need to know which version made the choice. Each `releases/<version>.md` links the decisions and experiments of that version.

### How docs move between zones

- **A design:** a proposal in `future/proposals/` is decided. It becomes a decision record in `past/decisions/` (the decision, the main rejected option, the reasons), and its rules move into `present/spec/`. Then the code follows. The proposal is deleted.
- **A finding:** a question in `future/questions.md` is run. The run gets a record in `past/experiments/`, and `present/findings.md` changes to cite it.
- **A version:** at a release, the project tags the commit in git and writes `past/releases/<version>.md`. The present docs are not copied: `git show <tag>:docs/present/...` gives them as they were.

Only one version is in use at a time, so there is one present: the newest version's. Older versions live in git tags and their release pages.

A decision record that a later decision overturns stays as it is, except for one line at its top: `Superseded by NNNN`.

### Layers of the present

The present reads from the top down. Each layer is shorter and more stable than the one below it.

| Layer | Doc | Answers | Who reviews it |
|---|---|---|---|
| L0 | `intent.md` | Why the project exists, and what success means | The researcher, every word |
| L1 | `spec/` | What the code must do, rule by rule | The researcher, every rule and its examples |
| L2 | `architecture.md` | How the modules meet the spec | The researcher, skimmed |
| L3 | docstrings and code | Exactly how | Agents and tests |

Every present doc starts with at most three lines that say what it holds, so a reader can stop there.

### Spec rules and their evidence

Each spec rule has an ID, a short name and one sentence of intent. The rule's examples live in the tests, never in the doc: the test is the one home of the example, and the doc shows it.

```markdown
### SCORE-2 · Timely reply
A reply counts only when it falls within 5 seconds after the trigger.

Evidence: [SCORE-2](../../../tests/test_timing.py)
```

```python
@spec("SCORE-2")
@pytest.mark.parametrize("triggers, replies, expected", [
    pytest.param([10.0], [9.0, 12.0, 13.0], Hits(tp=1, fp=2, fn=0),
                 id="an early reply misses; one trigger counts once"),
])
def test_timely_reply(triggers, replies, expected): ...
```

- The rule's sentence lives in the doc; it is the intent. The examples, their names and their expected values live in the test; they are the evidence.
- A pytest plugin collects every test marked `@spec`, with the test function's code, each case's `id`, parameters and result, and the commit, into one JSON file.
- The site replaces the evidence link with the code of each test that marks the rule, and under it each case with a pass or fail mark. The rule and the code that checks it sit together. On GitHub the link still opens the test.
- A check fails when a doc names a rule ID no test marks, or a test marks an ID no doc defines.
- A test's `id` is written for a reader: it says what the case checks.
- Examples should be small enough to work out by hand. A reviewer who must run the code to know the expected value cannot review it.

Only rules that can change a reported number need evidence: scoring, data formats, the core algorithm. Other rules may have none.

### Runnable examples

A reader can edit a test's code on the spec page, its cases or its assertions, and run it against the real functions in the browser, through Pyodide (CPython compiled to WebAssembly).

```python
@spec("SCORE-2", runnable=True)
```

- The browser runs the same source files the tests run: the pytest plugin stores them in the evidence JSON as they were when the tests ran, beside the commit. No second copy of the function exists.
- The test's code block becomes an editor with a Run button; each case's line then shows the browser's outcome, and a failure shows pytest's message.
- Only pure functions can be runnable: no files, no network, no GPU. Their imports must be the standard library or packages Pyodide ships, which the site config lists. The pytest plugin follows a runnable test's imports through the project's modules with Python's own parser and lists the outside packages; `site-kit check` fails on any the site config does not list.
- The page is complete without the runner. The code and its pass marks come from the evidence JSON; the runner only adds to them, as the dashboard scripts do.
- Pyodide loads only when a reader presses Run, so pages stay fast.

This puts a design pressure on the code: the logic a reader should be able to check by hand must sit in pure functions.

### Experiments

One file holds the facts of every experiment: `past/experiments.toml`. Each record doc holds the prose. The site joins them, and a dashboard lists every experiment.

```toml
[[experiment]]
id = "2026-12-03-cache"
question = "Does the cache keep accuracy within 1 point?"
commit = "7960d3b"
config = "configs/cache.toml"
run_dir = "outputs/2026-12-03-cache/"
date = 2026-12-03
outcome = "negative"           # a key of [outcomes]
doc = "experiments/2026-12-03-cache.md"
```

- The record doc starts with its question as its title and one line that names its entry in `experiments.toml`; the site shows the entry's facts as a table under the title. A fact lives once: in the TOML file.
- `outcome` is `positive`, `negative` or `inconclusive`. A negative result gets an entry too.
- Entries are only added. A finding in `present/findings.md` cites an experiment by its `id`; `site-kit check` fails on an `id` that has no entry.

## Rejected options

| Option | Why not |
|---|---|
| Folders by kind (`design/`, `research/`, `progress/`), as in an earlier project | No edit rule per folder, so decision records and current rules mix and drift. |
| `past/` grouped by version (`past/v1/design/...`) | A decision that still holds is buried under the version that made it. |
| One present per version, as PostgreSQL keeps one manual per major version | A research project runs one version at a time; a second present would only drift. |
| A facts table at the top of each experiment doc | No dashboard can list experiments without parsing prose, and a fact would live in two places once a dashboard copies it. |
| Copying the present docs into `past/` at each release | Git tags already keep them; a copy doubles every fact. |
| Examples written in the spec and run by a Markdown test collector | The example then lives outside the code. Refactors and agents miss it, and a misconfigured collector skips it silently. |

## What it needs

| Part | Change |
|---|---|
| `template/` | `AGENTS.md` with a general part (philosophy, this doc agreement) and a project part (module layers); empty zone folders; a site config. |
| site-kit sidebar | Done (K-26): each subfolder of a sidebar group is a nested group, so `past/` keeps decisions, experiments and dev logs apart. |
| site-kit evidence | Done (K-27): the `evidence` config field, a table in place of each Evidence line, the ID checks in `site-kit check` ([site-kit](site-kit.md#rules)). An Evidence line counts only for its rule, so a rule without one needs no test. |
| site-kit runner | Done (K-28): Pyodide loaded on demand, editable evidence rows, the runnable sources in the build, the import check ([site-kit](site-kit.md#rules)). |
| site-kit experiments | A site config field naming `experiments.toml`; the facts table under each record's title; an experiments dashboard; the check on cited `id`s. |
| pytest plugin | The `@spec` marker, with `runnable`, and the JSON writer. Built first in buddy (`tests/conftest.py`, 2026-12-12), to move into the kit. |

## Limitations

- The edit rules are conventions; nothing stops an agent from rewriting a past doc. A check could compare past docs against their first commit.
- Evidence shows that the code meets the examples, not that the examples are right. The reviewer still checks each example.
- Evidence covers only tests whose cases pytest can list; a test with a fixture-built input shows its name and result, not its data.
- Pyodide is a download of several megabytes from outside the site; a reader offline, or behind a network that blocks it, sees the table without the runner.
- A runnable function that is slow in CPython is slower in Pyodide. Runnable examples should be small.
- Pyodide is 32-bit WebAssembly: numpy's index type `intp` is 32 bits there. Code that passes 64-bit counts where numpy wants indices (`np.repeat`) fails only in the browser; buddy met this on 2026-12-12.
