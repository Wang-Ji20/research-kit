// The progress dashboard's ticket board in the browser: the owner filter, and on hover the
// tickets a ticket needs and the tickets that need it. Both renderers load this one file; it
// needs the HTML that shared/dashboards.ts writes. Without it, every ticket shows.
// A module, so its names stay its own.
export {};

const filter = document.querySelector<HTMLElement>('.owner-filter');
const tickets = [...document.querySelectorAll<HTMLElement>('.board .ticket')];

function showOwner(owners: HTMLElement, pressed: HTMLButtonElement): void {
  const owner = pressed.dataset.owner ?? '';
  for (const button of owners.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === pressed));
  }
  for (const ticket of tickets) {
    const ticketOwners = (ticket.dataset.owners ?? '').split('|');
    ticket.hidden = owner !== '' && !ticketOwners.includes(owner);
  }
}

function markRelated(hovered: HTMLElement): void {
  const needs = (hovered.dataset.depends ?? '').split(' ');
  for (const ticket of tickets) {
    const isNeeded = needs.includes(ticket.dataset.id ?? '');
    const needsHovered = (ticket.dataset.depends ?? '').split(' ').includes(hovered.dataset.id ?? '');
    ticket.classList.toggle('related', isNeeded || needsHovered);
    ticket.classList.toggle('dim', ticket !== hovered && !isNeeded && !needsHovered);
  }
}

function clearRelated(): void {
  for (const ticket of tickets) ticket.classList.remove('related', 'dim');
}

if (filter !== null) {
  filter.hidden = false;
  for (const button of filter.querySelectorAll('button')) {
    button.addEventListener('click', () => showOwner(filter, button));
  }
  for (const ticket of tickets) {
    ticket.addEventListener('pointerenter', () => markRelated(ticket));
    ticket.addEventListener('pointerleave', clearRelated);
  }
}
