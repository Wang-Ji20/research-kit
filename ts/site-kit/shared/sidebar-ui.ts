// The sidebar's show/hide button, in both renderers, when the site config says
// `sidebar: 'toggle'`. SIDEBAR_STATE_SCRIPT (shared/chrome.ts) runs in the page's head first: it
// marks the page as having the toggle and restores the last choice before the page is drawn, so
// a hidden sidebar does not flash. This script adds the button to the header and remembers each
// choice in localStorage. The CSS (adapter/sidebar-toggle.css, fallback/sidebar-toggle.css) does
// the hiding. Without this script, the sidebar stays as the head script left it.
// A module, so its names stay its own.
import { SIDEBAR_KEY } from './sidebar-state.js';

const root = document.documentElement;
// The head of Starlight's header, or the fallback's top bar.
const header = document.querySelector<HTMLElement>('.header .title-wrapper, header.topbar');
// Starlight's sidebar has an id the button can name; the fallback's has none.
const sidebar = document.querySelector<HTMLElement>('.sidebar-pane') ?? document.querySelector<HTMLElement>('nav.sidebar');

// A panel with its left column: the sidebar.
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16"/><line x1="9" y1="4" x2="9" y2="20"/></svg>';

function isHidden(): boolean {
  return root.dataset.kitSidebar === 'hidden';
}

function label(button: HTMLButtonElement): void {
  const text = isHidden() ? 'Show sidebar' : 'Hide sidebar';
  button.setAttribute('aria-label', text);
  button.setAttribute('aria-expanded', String(!isHidden()));
  button.title = text;
}

function toggle(button: HTMLButtonElement): void {
  if (isHidden()) delete root.dataset.kitSidebar;
  else root.dataset.kitSidebar = 'hidden';
  // Private browsing can refuse storage; the choice then lasts for this page only.
  try {
    localStorage.setItem(SIDEBAR_KEY, isHidden() ? 'hidden' : 'shown');
  } catch {}
  label(button);
}

if (root.hasAttribute('data-kit-sidebar-toggle') && header !== null) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'kit-sidebar-toggle';
  if (sidebar !== null && sidebar.id !== '') button.setAttribute('aria-controls', sidebar.id);
  button.innerHTML = ICON;
  label(button);
  button.addEventListener('click', () => toggle(button));
  header.prepend(button);
}
