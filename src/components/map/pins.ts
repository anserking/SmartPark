export type PinKind = 'user' | 'destination' | 'parking';

type PinOptions = {
  kind: PinKind;
  label?: string;
  selected?: boolean;
  muted?: boolean;
};

const teardrop =
  '<svg width="40" height="47" viewBox="0 0 44 52" aria-hidden="true" focusable="false">' +
  '<path d="M22 2C11 2 3 10 3 21c0 14 19 29 19 29s19-15 19-29C41 10 33 2 22 2Z"/>' +
  '<text x="22" y="27" text-anchor="middle"></text></svg>';

/**
 * Builds the DOM content for an advanced marker. Colours come from the
 * `--sp-pin-*` tokens, so pins follow the light/dark theme without redrawing.
 */
export function createPin({ kind, label = '', selected = false, muted = false }: PinOptions): HTMLElement {
  const element = document.createElement('div');
  element.className = `sp-pin sp-pin--${kind}`;
  if (selected) element.classList.add('is-selected');
  if (muted) element.classList.add('is-muted');

  if (kind === 'user') {
    const dot = document.createElement('span');
    dot.className = 'sp-pin-dot';
    element.append(dot);
    return element;
  }

  element.innerHTML = teardrop;
  const text = element.querySelector('text');
  if (text) text.textContent = label;
  return element;
}
