import { arrivalAt, span } from '../honeycomb/turn';

/**
 * The opening. index.html adds `loading` before the first paint (never with
 * reduced motion), the wall fills nineteen cells, and then its shockwave
 * uncovers each part of the page as it passes.
 */
const root = document.documentElement;
/** How much slower than a change of theme the shockwave travels. */
export const BLAST = 1.6;
let settle: () => void;
/** Resolves once the opening is over. Heavy work waits for it so the opening stays smooth. */
export const arrived = new Promise<void>((done) => { settle = done; });

export const opening = () => root.classList.contains('loading');

/** What the opening waits for: the two typefaces and the first picture. */
export const pageReady = () => Promise.all([
  document.fonts.ready,
  document.querySelector<HTMLImageElement>('.waggle-box img')?.decode().catch(() => {}),
]);

export function reveal(from?: { x: number; y: number }) {
  if (from && opening()) {
    const end = span(from.x, from.y);
    for (const el of document.querySelectorAll<HTMLElement>('.topbar, .intro > *, .waggle-box, .work > *, .past > *, .entry, .footer')) {
      const b = el.getBoundingClientRect();
      const far = Math.hypot(Math.max(b.left - from.x, 0, from.x - b.right), Math.max(b.top - from.y, 0, from.y - b.bottom));
      el.style.setProperty('--turn', `${(arrivalAt(far, end) * BLAST).toFixed(2)}s`);
    }
    root.classList.add('arriving');
    setTimeout(() => { root.classList.remove('arriving'); settle(); }, 1900);
  } else settle();
  root.classList.remove('loading');
}
if (!opening()) settle!(); else setTimeout(() => { if (opening()) reveal(); }, 6000);
