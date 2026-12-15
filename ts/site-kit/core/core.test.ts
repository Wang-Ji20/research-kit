import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruleIdProblems, ruleIdsOf, runnerProblems, withEvidence } from './evidence.js';
import type { EvidenceFile } from './evidence.js';
import { buildTermMatcher, entryForBold, firstUses, notLinkedIn, parseGlossary, splitTerms } from './glossary.js';
import { abstractPage, backlinksFrom, docRoute, docTitle, resolveLink } from './links.js';
import { cellValue, countBy, modulesFrom, ownersOf, parseTickets } from './board.js';
import { moduleMapSvg } from './modulemap.js';
import { barsFor, tableFromMarkdown } from './results.js';
import { breadcrumbsOf, readingOrder } from './sidebar.js';
import type { SidebarEntry } from './sidebar.js';

const FILES = new Set(['README.md', 'status.md', 'design/README.md', 'design/data.md']);

test('links resolve like on GitHub', () => {
  assert.deepEqual(resolveLink('design/data.md', '../status.md#frozen', FILES), { kind: 'doc', path: 'status.md', anchor: 'frozen' });
  assert.deepEqual(resolveLink('README.md', 'design/', FILES), { kind: 'doc', path: 'design/README.md', anchor: '' });
  assert.deepEqual(resolveLink('README.md', '../AGENTS.md', FILES), { kind: 'repo', path: 'AGENTS.md' });
  assert.deepEqual(resolveLink('papers/far.md', '../library/fig.webp', FILES), { kind: 'asset', path: 'library/fig.webp' });
  const rules = { unserved: ['research/library/'], papers: 'research/library/papers/' };
  assert.deepEqual(resolveLink('README.md', 'research/library/x.md', FILES, rules), { kind: 'repo', path: 'research/library/x.md' });
  assert.deepEqual(resolveLink('design/data.md', '../research/library/papers/2501.01234v2.pdf', FILES, rules), { kind: 'external', href: 'https://arxiv.org/abs/2501.01234v2' });
  assert.deepEqual(resolveLink('README.md', 'papers/2501.01234.pdf', FILES), { kind: 'repo', path: 'docs/papers/2501.01234.pdf' });
  assert.equal(abstractPage('https://arxiv.org/pdf/2501.01234v2'), 'https://arxiv.org/abs/2501.01234v2');
});

test('routes and titles', () => {
  assert.equal(docRoute('README.md'), '');
  assert.equal(docRoute('design/README.md'), 'design');
  assert.equal(docRoute('website/manual/BORDERS_EN.md'), 'website/manual/borders_en');
  assert.equal(docTitle('<!-- x -->\n# Status\n\ntext', 'status.md'), 'Status');
});

test('tickets and counts', () => {
  const markdown = '## Paper\n\n| ID | Ticket | Owner |\n|---|---|---|\n| T-1 | ☑ Done thing | U |\n| T-2 | ◐ Half | CC |\n';
  const tickets = parseTickets(markdown);
  assert.equal(tickets.length, 2);
  assert.equal(tickets[1].status, 'partial');
  assert.deepEqual(countBy(tickets, ['done', 'partial', 'open']).map((entry) => entry.count), [1, 1, 0]);
});

test('result tables keep their groups', () => {
  const markdown = '## Main\n\n| Model | A | Mean |\n|---|---|---|\n| *Online* |  |  |\n| M1 | 1.5 | 2.0 |\n| *Base* |  |  |\n| Chance | – | 3 |\n';
  const table = tableFromMarkdown(markdown);
  assert.equal(table.title, 'Main');
  assert.deepEqual(table.groups.map((group) => group.name), ['Online', 'Base']);
  assert.equal(table.groups[1].rows[0].values.A, null);
  assert.deepEqual(barsFor(table, 'A').map((bar) => bar.label), ['M1']);
});

test('headings get GitHub anchors, repeats numbered', async () => {
  const { createSlugger } = await import('./slug.js');
  const slug = createSlugger();
  assert.equal(slug('Where we differ from the authors'), 'where-we-differ-from-the-authors');
  assert.equal(slug('Step 1: run `make`!'), 'step-1-run-make');
  assert.equal(slug('数据集 Dataset'), '数据集-dataset');
  assert.equal(slug('Step 1: run `make`!'), 'step-1-run-make-1');
});

test('the sidebar holds every doc once, in README order', async () => {
  const { sidebarFrom } = await import('./sidebar.js');
  const readme = '1. [b](status.md)\n2. [d](design/README.md)\n3. [again](status.md) and [data](design/data.md)';
  const sidebar = sidebarFrom({ 'README.md': readme }, FILES, { 'design/README.md': 'Design' });
  assert.deepEqual(sidebar, [
    { type: 'page', path: 'status.md' },
    { type: 'group', label: 'Design', folder: 'design/', entries: [{ type: 'page', path: 'design/README.md' }, { type: 'page', path: 'design/data.md' }] },
  ]);
});

test('a link into a subfolder places the subfolder; unlinked docs and folders follow, sorted', async () => {
  const { sidebarFrom } = await import('./sidebar.js');
  const docs = new Set(['README.md', 'a.md', 'b.md', 'present/README.md', 'present/glossary.md', 'present/intent.md', 'present/spec/README.md', 'present/spec/data.md', 'progress/tickets.md']);
  const readmes = { 'README.md': '[intent](present/intent.md), [b](b.md)', 'present/README.md': '[spec](spec/data.md), [intent](intent.md)' };
  const sidebar = sidebarFrom(readmes, docs, { 'present/README.md': 'Present' });
  const spec = { type: 'group', label: 'spec', folder: 'present/spec/', entries: [{ type: 'page', path: 'present/spec/README.md' }, { type: 'page', path: 'present/spec/data.md' }] };
  const present = { type: 'group', label: 'Present', folder: 'present/', entries: [{ type: 'page', path: 'present/README.md' }, spec, { type: 'page', path: 'present/intent.md' }, { type: 'page', path: 'present/glossary.md' }] };
  const progress = { type: 'group', label: 'progress', folder: 'progress/', entries: [{ type: 'page', path: 'progress/tickets.md' }] };
  assert.deepEqual(sidebar, [present, { type: 'page', path: 'b.md' }, { type: 'page', path: 'a.md' }, progress]);
});

const ZONES = new Set(['README.md', 'past/README.md', 'past/z.md', 'past/decisions/README.md', 'past/decisions/0001-a.md', 'past/devlog/2026-12-01.md']);
const ZONE_TITLES = { 'past/README.md': 'Past', 'past/decisions/README.md': 'Decisions' };

test('a subfolder is a nested group after the folder\'s own docs', async () => {
  const { sidebarFrom } = await import('./sidebar.js');
  const sidebar = sidebarFrom({ 'README.md': '[past](past/README.md)' }, ZONES, ZONE_TITLES);
  const decisions = { type: 'group', label: 'Decisions', folder: 'past/decisions/', entries: [{ type: 'page', path: 'past/decisions/README.md' }, { type: 'page', path: 'past/decisions/0001-a.md' }] };
  const devlog = { type: 'group', label: 'devlog', folder: 'past/devlog/', entries: [{ type: 'page', path: 'past/devlog/2026-12-01.md' }] };
  assert.deepEqual(sidebar, [
    { type: 'group', label: 'Past', folder: 'past/', entries: [{ type: 'page', path: 'past/README.md' }, { type: 'page', path: 'past/z.md' }, decisions, devlog] },
  ]);
  assert.deepEqual(readingOrder(sidebar, ZONES), ['README.md', 'past/README.md', 'past/z.md', 'past/decisions/README.md', 'past/decisions/0001-a.md', 'past/devlog/2026-12-01.md']);
});

test('breadcrumbs follow the sidebar', () => {
  const sidebar: SidebarEntry[] = [
    { type: 'page', path: 'status.md' },
    { type: 'group', label: 'Designs', folder: 'design/', entries: [{ type: 'page', path: 'design/README.md' }, { type: 'page', path: 'design/data.md' }] },
  ];
  const docs = { label: 'Docs', path: 'README.md' };
  assert.deepEqual(breadcrumbsOf(sidebar, 'README.md'), []);
  assert.deepEqual(breadcrumbsOf(sidebar, 'status.md'), [docs]);
  assert.deepEqual(breadcrumbsOf(sidebar, 'design/README.md'), [docs]);
  assert.deepEqual(breadcrumbsOf(sidebar, 'design/data.md'), [docs, { label: 'Designs', path: 'design/README.md' }]);
});

test('breadcrumbs pass through each nested group that has a README', async () => {
  const { sidebarFrom } = await import('./sidebar.js');
  const sidebar = sidebarFrom({ 'README.md': '[past](past/README.md)' }, ZONES, ZONE_TITLES);
  const docs = { label: 'Docs', path: 'README.md' };
  const past = { label: 'Past', path: 'past/README.md' };
  assert.deepEqual(breadcrumbsOf(sidebar, 'past/decisions/README.md'), [docs, past]);
  assert.deepEqual(breadcrumbsOf(sidebar, 'past/decisions/0001-a.md'), [docs, past, { label: 'Decisions', path: 'past/decisions/README.md' }]);
  assert.deepEqual(breadcrumbsOf(sidebar, 'past/devlog/2026-12-01.md'), [docs, past]);
});

test('ticket dependencies take any ID prefix', () => {
  const markdown = '## Kit\n\n| ID | Ticket | Depends |\n|---|---|---|\n| K-2 | ☐ Two | K-1, T-3 |\n';
  assert.deepEqual(parseTickets(markdown)[0].depends, ['K-1', 'T-3']);
});

test('module map draws one box per module and one arrow per feed', () => {
  const parsed = {
    title: 'Parts',
    statuses: { done: 'done', todo: 'to build' },
    module: [
      { id: 'a', name: 'A', status: 'done', row: 0, col: 0, feeds: ['b'], doc: 'a.md' },
      { id: 'b', name: 'B', status: 'todo', row: 1, col: 0, span: 2 },
    ],
  };
  const graph = modulesFrom(parsed);
  const svg = moduleMapSvg(graph, (module) => (module.doc === '' ? null : `/${module.id}/`));
  assert.equal(svg.match(/class="box /g)?.length, 2);
  assert.equal(svg.match(/class="edge"/g)?.length, 1);
  assert.match(svg, /<a href="\/a\/" class="node">/);
});

test('owners and empty cells', () => {
  assert.deepEqual(ownersOf({ owner: 'Ana + Claude Code' }), ['Ana', 'Claude Code']);
  assert.deepEqual(ownersOf({ owner: '—' }), []);
  assert.equal(cellValue(' — '), '');
  assert.equal(cellValue('2026-11-30'), '2026-11-30');
});

test('backlinks list each linking doc once', () => {
  const markdown = {
    'README.md': '[a](status.md) [b](status.md#x) [d](design/)',
    'design/data.md': '[s](../status.md) [self](data.md) [pic](x.png)',
  };
  const backlinks = backlinksFrom(markdown, FILES);
  assert.deepEqual(backlinks['status.md'], ['README.md', 'design/data.md']);
  assert.deepEqual(backlinks['design/README.md'], ['README.md']);
  assert.equal(backlinks['design/data.md'], undefined);
});

test('glossary terms link on first use', () => {
  const markdown = '# Glossary\n\n**AFK (away from keyboard).** No input\nfor a while; see [x](x.md).\n\n**Tag.** A `+word`.\n\n| Term | Meaning |\n|---|---|\n| **Todo file** | The list. |\n';
  const entries = parseGlossary(markdown);
  assert.deepEqual(entries.map((entry) => entry.id), ['term-afk-away-from-keyboard', 'term-tag', 'term-todo-file']);
  assert.equal(entries[0].definition, 'No input for a while; see x.');
  assert.equal(entryForBold(entries, 'Tag.')?.id, 'term-tag');
  const matcher = buildTermMatcher(entries);
  const linked = new Set<string>();
  assert.equal(splitTerms('Don’t-care zones', buildTermMatcher(parseGlossary("**Don't-care zone.** x")), new Set<string>())[0].text, 'Don’t-care zones');
  const parts = splitTerms('Tags in the todo file, afk and AFK; tag again, my-tag.', matcher, linked);
  const terms = parts.filter((part) => part.entry !== undefined).map((part) => part.text);
  assert.deepEqual(terms, ['Tags', 'todo file', 'AFK']);
  assert.equal(parts.map((part) => part.text).join(''), 'Tags in the todo file, afk and AFK; tag again, my-tag.');
  assert.deepEqual(splitTerms('away from keyboard', matcher, linked), [{ text: 'away from keyboard' }]);
});

test('a term is linked once on the whole site, where reading order meets it first', () => {
  const entries = parseGlossary('**Bucket.** A store.\n\n**Tag.** A word.\n');
  const matcher = buildTermMatcher(entries);
  const sidebar: SidebarEntry[] = [{ type: 'page', path: 'b.md' }, { type: 'group', label: 'D', folder: 'd/', entries: [{ type: 'page', path: 'd/README.md' }, { type: 'page', path: 'd/x.md' }] }];
  const order = readingOrder(sidebar, new Set(['a.md', 'b.md', 'd/x.md', 'd/README.md', 'README.md']));
  assert.deepEqual(order, ['README.md', 'b.md', 'd/README.md', 'd/x.md', 'a.md']);
  const uses = firstUses([['README.md', ['no terms']], ['b.md', ['a bucket', 'buckets']], ['d/x.md', ['bucket and tag']]], matcher);
  assert.deepEqual(uses, { 'README.md': [], 'b.md': ['term-bucket'], 'd/x.md': ['term-tag'] });
  assert.deepEqual([...notLinkedIn(entries, uses['d/x.md'])], ['term-bucket']);
});

const TIMELY_SOURCE = '@spec("SCORE-2")\n@pytest.mark.parametrize("replies, expected", [...])\ndef test_timely(replies, expected):\n    assert hits(replies) == expected\n';

const EVIDENCE: EvidenceFile = {
  commit: 'abcdef0123456789',
  cases: [
    { rule: 'SCORE-2', runnable: false, test: 'tests/test_timing.py::test_timely', node: 'tests/test_timing.py::test_timely[early]', id: 'an early reply misses', params: {}, outcome: 'passed' },
    { rule: 'SCORE-2', runnable: false, test: 'tests/test_timing.py::test_timely', node: 'tests/test_timing.py::test_timely[late]', id: 'a <late> reply', params: {}, outcome: 'failed' },
    { rule: 'SCORE-9', runnable: false, test: 'tests/test_other.py::test_x', node: 'tests/test_other.py::test_x', id: 'x', params: {}, outcome: 'passed' },
  ],
  tests: {
    'tests/test_timing.py::test_timely': { file: 'tests/test_timing.py', function: 'test_timely', source: TIMELY_SOURCE },
    'tests/test_other.py::test_x': { file: 'tests/test_other.py', function: 'test_x', source: 'def test_x():\n    assert True\n' },
  },
};

test('evidence lines become the code of their rule\'s tests and the outcome of each case', () => {
  const body = '## SCORE-2 · Timely reply\n\nA reply counts.\n\nEvidence: [SCORE-2](../../tests/test_timing.py)\n';
  const out = withEvidence(body, EVIDENCE);
  assert.ok(!out.includes('Evidence: ['));
  assert.ok(out.includes('<div class="evidence" data-rule="SCORE-2" data-test="tests/test_timing.py::test_timely">\n\n```python\n@spec("SCORE-2")'));
  assert.ok(out.includes('    assert hits(replies) == expected\n```\n\n<ul class="evidence-results">'));
  assert.ok(out.includes('<li class="evidence-pass" data-node="tests/test_timing.py::test_timely[early]"><span class="evidence-mark">✓</span> an early reply misses</li>'));
  assert.ok(out.includes('<li class="evidence-fail" data-node="tests/test_timing.py::test_timely[late]"><span class="evidence-mark">✗ failed:</span> a &lt;late&gt; reply</li>'));
  assert.ok(out.includes('<code>tests/test_timing.py</code> at <code>abcdef012345</code></p>\n</div>'));
  assert.ok(!out.includes('<table'));
});

test('a test whose code holds a fence gets a longer fence', () => {
  const tests = { 't.py::f': { file: 't.py', function: 'f', source: 'def f():\n    s = "```"\n' } };
  const cases = [{ rule: 'A-1', runnable: false, test: 't.py::f', node: 't.py::f', id: 'f', params: {}, outcome: 'passed' }];
  const out = withEvidence('Evidence: [A-1](t.py)', { commit: 'c', cases, tests });
  assert.ok(out.includes('````python\ndef f():'));
});

test('an evidence line for a rule without cases says so', () => {
  const out = withEvidence('Evidence: [SCORE-3](x.py)', EVIDENCE);
  assert.equal(out, '<p class="evidence-missing" data-rule="SCORE-3">No test marks SCORE-3.</p>');
});

test('rule IDs: evidence lines need tests, marked rules need a heading', () => {
  assert.deepEqual(ruleIdsOf('## SCORE-2 · Timely\n### SCORE-3 · Other\n## Not a rule'), ['SCORE-2', 'SCORE-3']);
  const bodies = {
    'present/spec/score.md': '## SCORE-2 · Timely\nEvidence: [SCORE-2](t.py)\n## SCORE-3 · Untested\nEvidence: [SCORE-3](t.py)\n## SCORE-4 · No evidence needed\n',
  };
  assert.deepEqual(ruleIdProblems(bodies, EVIDENCE), [
    'present/spec/score.md: no test marks SCORE-3',
    'tests/test_other.py::test_x: marks SCORE-9, which no doc defines',
  ]);
});

test('a runnable test is marked; the runner loads what it imports', () => {
  const runnable: EvidenceFile = {
    commit: 'abc',
    cases: [{ rule: 'SCORE-2', runnable: true, test: 't.py::f', node: 't.py::f[a]', id: 'a', params: {}, outcome: 'passed' }],
    tests: { 't.py::f': { file: 't.py', function: 'f', source: 'def f(): pass\n' } },
    runner: { files: { 't.py': '' }, imports: ['numpy', 'pytest'] },
  };
  const out = withEvidence('Evidence: [SCORE-2](t.py)', runnable);
  assert.ok(out.includes('<div class="evidence" data-rule="SCORE-2" data-test="t.py::f" data-runnable>'));
  assert.deepEqual(runnerProblems(runnable, ['numpy', 'pytest', 'scipy']), []);
  assert.deepEqual(runnerProblems(runnable, ['pytest']), ['runnable code imports numpy, which the runner does not load']);
  assert.deepEqual(runnerProblems(runnable, null), ['runnable cases, but the site config has no runner']);
  assert.deepEqual(runnerProblems(EVIDENCE, null), []);
});

test('broken links: a missing file and an anchor no heading makes', async () => {
  const { brokenLinks, anchorsOf } = await import('./link-check.js');
  const texts = {
    'a.md': '# A\n\n[ok](b.md#two-words) [gone](c.md) [bad](b.md#nope) [site](https://x.org) [self](#a)\n\n```\n[code](z.md)\n```\n',
    'b.md': '# B\n\n## Two words\n\n## [Linked](a.md) head\n',
  };
  const exists = (path: string) => path in texts;
  assert.deepEqual(brokenLinks(texts, exists), ['a.md: missing c.md', 'a.md: no anchor b.md#nope']);
  assert.ok(anchorsOf(texts['b.md']).has('linked-head'));
});
