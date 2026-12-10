/**
 * An example site config that uses every field: a project's docs, its project board and its
 * main results table. A project keeps a file like this as `site.config.mjs` in its root.
 */

export default {
  title: 'Example project',
  subtitle: 'Research docs',
  // The Cloudflare Worker `site-kit deploy` deploys to.
  worker: 'example-docs',
  // true (the default): every page needs the access token. false: the site is public.
  gate: true,
  // 'fixed' (the default): the sidebar always shows. 'auto-hide': it slides in from the left edge.
  sidebar: 'auto-hide',
  docsDir: 'docs',
  // The glossary doc, relative to docsDir: each term links to its entry at its first use on the site.
  glossary: 'glossary.md',
  // Folders inside docsDir the site leaves out (git ignores them).
  unserved: ['research/library/'],
  // PDFs named by arXiv ID; a link to one opens the paper's arXiv page. Relative to docsDir.
  papers: 'research/library/papers/',
  progress: {
    // Relative to docsDir.
    modules: 'progress/modules.toml',
    tickets: 'progress/tickets.md',
  },
  results: {
    // Relative to root.
    file: 'outputs/tables/main.md',
    // The columns the picker offers, in order; the first is shown first.
    columns: ['Mean', 'Task A', 'Task B', 'Task C'],
    // Groups drawn as reference lines instead of bars, such as chance.
    referenceGroups: ['Baselines'],
    // Rows shown in the table but not charted, such as item counts.
    tableOnlyRows: ['Items'],
    // The value at the right end of the axis.
    max: 100,
  },
};
