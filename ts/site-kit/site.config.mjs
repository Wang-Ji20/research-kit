/**
 * The site config of research-kit's own docs, so the kit builds and checks its own site.
 * Another project keeps a file like this in its own folder; examples/example.config.mjs is a
 * full example with both dashboards.
 */

export default {
  title: 'research-kit',
  subtitle: 'Parts for research projects',
  // The Cloudflare Worker `site-kit deploy` deploys to.
  worker: 'research-kit-docs',
  // Paths below are relative to `root`; `root` is relative to this file.
  root: '../..',
  docsDir: 'docs',
  // The glossary doc, relative to docsDir: each term links to its entry at its first use on the site.
  glossary: 'glossary.md',
  progress: {
    // Relative to docsDir.
    modules: 'progress/modules.toml',
    tickets: 'progress/tickets.md',
  },
};
