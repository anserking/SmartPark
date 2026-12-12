export type UserMode = 'idle' | 'car' | 'bike' | 'walk';

// Lucide-style 24px glyphs. These strings are constants, never built from data.
const glyphs: Record<Exclude<UserMode, 'idle'>, string> = {
  car:
    '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/>' +
    '<circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  bike:
    '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/>' +
    '<path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  walk:
    '<circle cx="12" cy="5" r="1"/><path d="m9 20 3-6 3 6"/><path d="m6 8 6 2 6-2"/><path d="M12 10v4"/>',
};

const modeLabels: Record<UserMode, string> = {
  idle: 'Start',
  car: 'Driving',
  bike: 'Riding',
  walk: 'Walking',
};

/** Where the traveller is: a plain dot at the start, a vehicle while driving, a walker on foot. */
export function createUserPin(mode: UserMode): HTMLElement {
  const element = document.createElement('div');
  element.className = `sp-pin sp-pin--user sp-pin--${mode}`;
  if (mode === 'idle') {
    const dot = document.createElement('span');
    dot.className = 'sp-pin-dot';
    element.append(dot);
    return element;
  }
  const badge = document.createElement('span');
  badge.className = 'sp-pin-glyph';
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', modeLabels[mode]);
  badge.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[mode]}</svg>`;
  element.append(badge);
  return element;
}

const teardrop =
  '<svg width="40" height="47" viewBox="0 0 44 52" aria-hidden="true" focusable="false">' +
  '<path d="M22 2C11 2 3 10 3 21c0 14 19 29 19 29s19-15 19-29C41 10 33 2 22 2Z"/>' +
  '<text x="22" y="27" text-anchor="middle">D</text></svg>';

/** The destination: bold while walking, quiet grey while driving to parking. */
export function createDestinationPin(muted: boolean, pop = false): HTMLElement {
  const element = document.createElement('div');
  element.className = `sp-pin sp-pin--destination${muted ? ' is-muted' : ''}${pop ? ' is-pop' : ''}`;
  element.innerHTML = teardrop;
  return element;
}

type ParkingPinOptions = {
  /** Position in the result list, so the pin matches the card. */
  rank: number | null;
  distance: string | null;
  selected: boolean;
};

/** A parking option shown as a label pill: rank badge plus distance from the destination. */
export function createParkingPin({ rank, distance, selected }: ParkingPinOptions): HTMLElement {
  const element = document.createElement('div');
  element.className = `sp-pin sp-pin--parking${selected ? ' is-selected' : ''}`;
  const badge = document.createElement('span');
  badge.className = 'sp-pill-badge';
  badge.textContent = rank === null ? 'P' : String(rank);
  element.append(badge);
  if (distance) {
    const text = document.createElement('span');
    text.className = 'sp-pill-text';
    text.textContent = distance;
    element.append(text);
  }
  return element;
}

/** Where the saved car is parked. */
export function createCarPin(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'sp-pin sp-pin--car';
  const badge = document.createElement('span');
  badge.className = 'sp-pin-glyph';
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', 'Your parked car');
  badge.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs.car}</svg>`;
  element.append(badge);
  return element;
}
