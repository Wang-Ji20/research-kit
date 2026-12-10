/**
 * The sidebar toggle's stored choice, shared by the head script both builds put in each page
 * and by shared/sidebar-ui.ts. No imports, so the browser script can load it too.
 */

/** The localStorage key: 'hidden' or 'shown'. */
export const SIDEBAR_KEY = 'kit-sidebar';

/**
 * The inline script for the page's head when the site config says `sidebar: 'toggle'`. It marks
 * the page as having the toggle and hides the sidebar before the page is drawn if that was the
 * last choice.
 */
export const SIDEBAR_STATE_SCRIPT = `(() => { const root = document.documentElement; root.setAttribute('data-kit-sidebar-toggle', ''); try { if (localStorage.getItem('${SIDEBAR_KEY}') === 'hidden') root.dataset.kitSidebar = 'hidden'; } catch {} })();`;
