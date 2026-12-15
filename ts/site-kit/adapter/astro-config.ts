/**
 * The Starlight build's Astro config, for one site. Its root is the Starlight project that
 * adapter/sync-docs.ts writes into `.site-kit/astro/` in the project; the kit's own files
 * (components, pages, CSS) are named by absolute path, so they stay in the kit's folder.
 * The dashboards are added only when the site config has them.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import starlight from '@astrojs/starlight';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { dashboardsOf, workPaths } from '../shared/config.js';
import { SIDEBAR_STATE_SCRIPT } from '../shared/sidebar-state.js';

/**
 * Makes a sidebar group's label the link to its folder's README, as the fallback renders it:
 * the README item that sync-docs marks `data-kit-readme` moves into the group's summary.
 */
const FOLDER_LINK_SCRIPT = `document.addEventListener('DOMContentLoaded', () => { for (const item of document.querySelectorAll('.sidebar-content a[data-kit-readme]')) { const label = item.closest('details')?.querySelector(':scope > summary .group-label .large'); if (!label) continue; const link = document.createElement('a'); link.href = item.href; link.textContent = label.textContent; if (item.getAttribute('aria-current')) link.setAttribute('aria-current', 'page'); label.replaceChildren(link); item.closest('li')?.remove(); } });`;
import { remarkDocLinks } from './remark-doc-links.js';
import { remarkGlossary } from './remark-glossary.js';
import { remarkTableFrame } from './remark-table-frame.js';
import type { AstroInlineConfig, AstroIntegration } from 'astro';
import type { Dashboard, SiteConfig } from '../shared/config.js';
import type { DocsIndex, StarlightSidebarEntry } from './sync-docs.js';

const KIT = fileURLToPath(new URL('..', import.meta.url));
// KaTeX's stylesheet, found from the kit, so a project need not install KaTeX itself.
const STARLIGHT = import.meta.resolve('@astrojs/starlight');
const STARLIGHT_CSS = fileURLToPath(new URL('./style/', STARLIGHT));
const KATEX_CSS = createRequire(import.meta.url).resolve('katex/dist/katex.min.css');

function kitFile(path: string): string {
  return join(KIT, path);
}

function readJson<T>(path: string): T {
  const text = readFileSync(path, 'utf8');
  return JSON.parse(text);
}

/** Adds one page per dashboard the project has; adapter/pages/ holds their wrappers. */
function dashboardPages(dashboards: Dashboard[]): AstroIntegration {
  return {
    name: 'site-kit-dashboards',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        for (const page of dashboards) {
          const name = page.route.split('/').pop();
          injectRoute({ pattern: `/${page.route}`, entrypoint: kitFile(`adapter/pages/${name}.astro`) });
        }
      },
    },
  };
}

/** The inline Astro config for `config`'s site. Run adapter/sync-docs.ts first. */
export function astroConfigOf(config: SiteConfig): AstroInlineConfig {
  const paths = workPaths(config);
  const index = readJson<DocsIndex>(join(paths.generated, 'docs-index.json'));
  const docsSidebar = readJson<StarlightSidebarEntry[]>(join(paths.generated, 'sidebar.json'));
  const dashboards = dashboardsOf(config);

  const dashboardGroup = {
    label: 'Dashboards',
    items: dashboards.map((page) => ({ label: page.title, link: `/${page.route}/` })),
  };
  const sidebar = dashboards.length > 0 ? [dashboardGroup, ...docsSidebar] : docsSidebar;

  const contentDir = `${paths.content}/`;
  const linkPlugin = remarkDocLinks({ contentDir, files: index.files, byContent: index.byContent, rules: config.links });
  // remark-math reads $…$ and $$…$$ as math; rehype-katex renders it to HTML at build time, so
  // the page needs no script for it.
  const remarkPlugins = [remarkMath, linkPlugin, remarkTableFrame];
  // The site's look: shared tokens and doc text, then Starlight's own parts restyled, then the
  // reading aids (shared/reader-ui.ts) and, when the config asks, the sidebar's toggle.
  const customCss = [kitFile('shared/theme.css'), kitFile('adapter/theme-starlight.css'), KATEX_CSS, kitFile('shared/reader.css')];
  const hasToggle = config.sidebar === 'toggle';
  if (hasToggle) customCss.push(kitFile('adapter/sidebar-toggle.css'));
  // The toggle's last choice is restored in the head, before the page is drawn.
  const head = hasToggle ? [{ tag: 'script' as const, content: SIDEBAR_STATE_SCRIPT }] : [];
  head.push({ tag: 'script' as const, content: FOLDER_LINK_SCRIPT });
  if (config.glossary !== null) {
    // Runs after the link plugin, so the term links it adds are not resolved again.
    const glossaryOptions = { contentDir, byContent: index.byContent, glossaryPath: config.glossary, entries: index.glossary, termsByDoc: index.termsByDoc };
    const glossaryPlugin = remarkGlossary(glossaryOptions);
    remarkPlugins.push(glossaryPlugin);
  }

  return {
    root: paths.astro,
    outDir: paths.dist,
    // No astro.config file: this function is the whole config.
    configFile: false,
    markdown: { remarkPlugins, rehypePlugins: [rehypeKatex] },
    vite: {
      // The kit's components read the generated files through this name.
      resolve: { alias: { 'site-kit:generated': paths.generated } },
      // The dev server serves the kit's files, which sit outside the Starlight project.
      server: { fs: { allow: [KIT, paths.astro, STARLIGHT_CSS, dirname(KATEX_CSS)] } },
    },
    integrations: [
      starlight({
        title: config.title,
        sidebar,
        customCss,
        head,
        // Code blocks as in the fallback: a dark block with no editor or terminal frame. The dark
        // syntax theme keeps the colours readable on the dark background theme.css gives code.
        expressiveCode: { themes: ['github-dark'], defaultProps: { frame: 'none' } },
        // Light only. The site title, page title and "Linked from" list
        // are the kit's own, the same HTML as in the fallback (shared/chrome.ts).
        components: {
          ThemeProvider: kitFile('adapter/components/LightTheme.astro'),
          ThemeSelect: kitFile('adapter/components/NoThemeSelect.astro'),
          SiteTitle: kitFile('adapter/components/SiteTitle.astro'),
          PageTitle: kitFile('adapter/components/PageTitle.astro'),
          Footer: kitFile('adapter/components/Footer.astro'),
        },
      }),
      dashboardPages(dashboards),
    ],
  };
}
