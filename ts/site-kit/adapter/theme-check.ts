/**
 * Checks that every Starlight class name and element that adapter/theme-starlight.css and
 * adapter/sidebar-auto-hide.css restyle still appears in the Starlight build. Starlight can
 * rename them in any release; the CSS would then silently stop applying. `site-kit check` runs this after the build.
 *
 * Class names starting with "kit-" are the kit's own and are skipped.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CSS_FILES = ['./theme-starlight.css', './sidebar-auto-hide.css'].map((name) => fileURLToPath(new URL(name, import.meta.url)));

/** The class names and custom element names the CSS's selectors name. */
function selectorNames(css: string): { classes: Set<string>; elements: Set<string> } {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [...withoutComments.matchAll(/(?<=^|[{}])([^{}]+)(?=\{)/g)].map((match) => match[1].trim());
  // An at-rule's prelude, such as "@media (min-width: 72rem)", is no selector.
  const selectors = blocks.filter((block) => !block.startsWith('@'));
  const text = selectors.join(' ').replace(/\[[^\]]*\]/g, '');
  const classes = [...text.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((match) => match[1]);
  const elements = [...text.matchAll(/(?<![\w.:#-])([a-z]+(?:-[a-z]+)+)\b/g)].map((match) => match[1]);
  const ownClasses = classes.filter((name) => !name.startsWith('kit-'));
  return { classes: new Set(ownClasses), elements: new Set(elements) };
}

/** Every class name and custom element name in the built HTML. */
function builtNames(dir: string): { classes: Set<string>; elements: Set<string> } {
  const entries = readdirSync(dir, { withFileTypes: true, recursive: true });
  const pages = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.html'));
  const classes = new Set<string>();
  const elements = new Set<string>();
  for (const page of pages) {
    const html = readFileSync(join(page.parentPath, page.name), 'utf8');
    for (const match of html.matchAll(/class="([^"]*)"/g)) {
      for (const name of match[1].split(/\s+/)) classes.add(name);
    }
    for (const match of html.matchAll(/<([a-z]+(?:-[a-z]+)+)[\s>]/g)) elements.add(match[1]);
  }
  return { classes, elements };
}

/** Checks the Starlight build in `dist`; returns the exit code, 0 when nothing is missing. */
export function checkTheme(dist: string): number {
  const css = CSS_FILES.map((file) => readFileSync(file, 'utf8')).join('\n');
  const wanted = selectorNames(css);
  const built = builtNames(dist);
  const missing = [
    ...[...wanted.classes].filter((name) => !built.classes.has(name)).map((name) => `.${name}`),
    ...[...wanted.elements].filter((name) => !built.elements.has(name)),
  ];
  for (const name of missing) console.error(`theme: ${name} is restyled in adapter/theme-starlight.css or adapter/sidebar-auto-hide.css but not in the build`);
  console.log(`theme: ${wanted.classes.size} classes and ${wanted.elements.size} elements restyled, ${missing.length} missing`);
  return missing.length === 0 ? 0 : 1;
}
