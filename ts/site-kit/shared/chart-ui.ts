// The results dashboard in the browser: the column picker and the hover tooltip.
// Both renderers load this one file; it needs the HTML that shared/dashboards.ts writes.
// A module, so its names stay its own.
export {};

const picker = document.querySelector<HTMLSelectElement>('#column-picker');
const tooltip = document.querySelector<HTMLElement>('#chart-tooltip');

function showColumn(select: HTMLSelectElement): void {
  for (const chart of document.querySelectorAll<HTMLElement>('.chart')) {
    chart.hidden = chart.dataset.column !== select.value;
  }
}

function showTip(tip: HTMLElement, row: SVGGElement, event: PointerEvent): void {
  tip.textContent = row.dataset.tip ?? '';
  tip.style.left = `${event.clientX + 12}px`;
  tip.style.top = `${event.clientY + 12}px`;
  tip.hidden = false;
}

if (picker !== null && tooltip !== null) {
  picker.addEventListener('change', () => showColumn(picker));
  for (const row of document.querySelectorAll<SVGGElement>('.chart .row')) {
    row.addEventListener('pointermove', (event) => showTip(tooltip, row, event));
    row.addEventListener('pointerleave', () => { tooltip.hidden = true; });
  }
}
