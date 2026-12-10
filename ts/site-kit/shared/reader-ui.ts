// Reading aids on doc pages, in both renderers. Hovering a link to a place on the same page (a
// citation, a figure, a table, an equation, a footnote, a heading) shows that place in a popover;
// clicking a picture in the text opens it full size. Needs only the doc's HTML: shared/reader.css
// styles the popover and the zoom. Without this script, links jump and pictures stay as they are.
// A module, so its names stay its own.
export {};

const SHOW_DELAY_MS = 250;
const HIDE_DELAY_MS = 200;
const MARGIN_PX = 8;
const HEADING = 'h1, h2, h3, h4, h5, h6, .sl-heading-wrapper';

/** The doc's text: Starlight's Markdown content, or the fallback's article. */
const content = document.querySelector<HTMLElement>('.sl-markdown-content, .kit-prose');

/** The element a same-page link points to, or null for a link to another page or to nothing. */
function targetOf(link: HTMLAnchorElement): HTMLElement | null {
  const url = new URL(link.href, location.href);
  if (url.pathname !== location.pathname || url.hash === '') return null;
  const id = decodeURIComponent(url.hash.slice(1));
  return document.getElementById(id);
}

/** True for an element with nothing to show: an `<a id>` that only marks a place. */
function isMarker(element: Element): boolean {
  return element.textContent.trim() === '' && element.querySelector('img, svg, .katex') === null;
}

/** True for a paragraph that holds only a picture. */
function isPicture(element: Element): boolean {
  return element.querySelector('img') !== null && element.textContent.trim() === '';
}

/** True for a paragraph that is all emphasis, as a converted figure or table caption is. */
function isCaption(element: Element): boolean {
  const first = element.firstElementChild;
  return element.tagName === 'P' && first !== null && first.tagName === 'EM' && first.textContent.trim() === element.textContent.trim();
}

function isTable(element: Element): boolean {
  return element.tagName === 'TABLE' || element.querySelector(':scope > table') !== null;
}

/**
 * The blocks after a marker paragraph: the next block, plus the one after it when the two belong
 * together (a picture and its caption, a caption and its table, a heading and its first paragraph).
 */
function blocksAfter(marker: Element): Element[] {
  const first = marker.nextElementSibling;
  if (first === null) return [];
  const second = first.nextElementSibling;
  if (second === null) return [first];
  const together = (isPicture(first) && isCaption(second)) || (isCaption(first) && isTable(second)) || first.matches(HEADING);
  return together ? [first, second] : [first];
}

/** The blocks a preview of `target` shows. */
function blocksOf(target: HTMLElement): Element[] {
  if (isMarker(target)) {
    const holder = target.parentElement;
    if (holder === null) return [];
    if (holder.tagName === 'P' && isMarker(holder)) return blocksAfter(holder);
    const block = holder.closest('li, tr, p') ?? holder;
    return [block];
  }
  if (target.matches(HEADING)) {
    const heading = target.closest('.sl-heading-wrapper') ?? target;
    const next = heading.nextElementSibling;
    return next === null ? [heading] : [heading, next];
  }
  return [target];
}

/**
 * A copy of `blocks` for the popover: without ids (they stay unique), footnote back links, or
 * Starlight's heading anchor links.
 */
function previewOf(blocks: Element[]): DocumentFragment {
  const fragment = document.createDocumentFragment();
  for (const block of blocks) {
    const copy = block.cloneNode(true) as Element;
    for (const element of copy.querySelectorAll('[id]')) element.removeAttribute('id');
    copy.removeAttribute('id');
    for (const extra of copy.querySelectorAll('[data-footnote-backref], .sl-anchor-link')) extra.remove();
    fragment.append(copy);
  }
  return fragment;
}

const popover = document.createElement('div');
popover.className = 'kit-preview';
popover.hidden = true;
document.body.append(popover);

let showTimer = 0;
let hideTimer = 0;
let shownFor: HTMLAnchorElement | null = null;

/** Puts the popover below `link`, or above it when there is no room below, inside the window. */
function place(link: HTMLAnchorElement): void {
  const box = link.getBoundingClientRect();
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  const left = Math.min(Math.max(box.left, MARGIN_PX), window.innerWidth - width - MARGIN_PX);
  const below = box.bottom + MARGIN_PX;
  const fitsBelow = below + height <= window.innerHeight - MARGIN_PX;
  const top = fitsBelow ? below : Math.max(box.top - height - MARGIN_PX, MARGIN_PX);
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function hide(): void {
  popover.hidden = true;
  popover.replaceChildren();
  if (shownFor !== null && shownFor.dataset.kitTitle !== undefined) {
    // The link's own tooltip comes back once its preview is gone.
    shownFor.title = shownFor.dataset.kitTitle;
    delete shownFor.dataset.kitTitle;
  }
  shownFor = null;
}

function show(link: HTMLAnchorElement, target: HTMLElement): void {
  const blocks = blocksOf(target);
  if (blocks.length === 0) return;
  hide();
  const preview = previewOf(blocks);
  popover.replaceChildren(preview);
  popover.scrollTop = 0;
  popover.hidden = false;
  // The browser's tooltip would cover the preview: the link's title waits in a data attribute.
  if (link.title !== '') {
    link.dataset.kitTitle = link.title;
    link.removeAttribute('title');
  }
  shownFor = link;
  place(link);
}

function scheduleHide(): void {
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(hide, HIDE_DELAY_MS);
}

function linkIn(event: PointerEvent): HTMLAnchorElement | null {
  const element = event.target instanceof Element ? event.target : null;
  return element?.closest<HTMLAnchorElement>('a[href]') ?? null;
}

function onPointerOver(event: PointerEvent): void {
  if (event.pointerType !== 'mouse') return;
  const link = linkIn(event);
  if (link === null) return;
  const target = targetOf(link);
  if (target === null) return;
  window.clearTimeout(hideTimer);
  if (link === shownFor) return;
  window.clearTimeout(showTimer);
  showTimer = window.setTimeout(() => show(link, target), SHOW_DELAY_MS);
}

function onPointerOut(event: PointerEvent): void {
  const link = linkIn(event);
  if (link === null || (event.relatedTarget instanceof Node && link.contains(event.relatedTarget))) return;
  window.clearTimeout(showTimer);
  if (link === shownFor) scheduleHide();
}

const zoom = document.createElement('div');
zoom.className = 'kit-zoom';
zoom.hidden = true;
document.body.append(zoom);

function closeZoom(): void {
  zoom.hidden = true;
  zoom.replaceChildren();
}

function openZoom(picture: HTMLImageElement): void {
  const large = document.createElement('img');
  large.src = picture.currentSrc || picture.src;
  large.alt = picture.alt;
  zoom.replaceChildren(large);
  zoom.hidden = false;
}

/** A click on a picture in the text or in a preview, unless the picture is a link. */
function onClick(event: MouseEvent): void {
  const element = event.target instanceof Element ? event.target : null;
  if (element === null || element.tagName !== 'IMG' || element.closest('a') !== null) return;
  event.preventDefault();
  openZoom(element as HTMLImageElement);
}

if (content !== null) {
  content.classList.add('kit-reader');
  content.addEventListener('pointerover', onPointerOver);
  content.addEventListener('pointerout', onPointerOut);
  content.addEventListener('click', onClick);
  popover.addEventListener('pointerenter', () => window.clearTimeout(hideTimer));
  popover.addEventListener('pointerleave', scheduleHide);
  popover.addEventListener('click', onClick);
  zoom.addEventListener('click', closeZoom);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    closeZoom();
    hide();
  });
  // The popover is placed for the link where it was; after a scroll it would float elsewhere.
  window.addEventListener('scroll', hide, { passive: true });
}
