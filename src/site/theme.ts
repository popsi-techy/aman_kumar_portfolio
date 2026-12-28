import { useSyncExternalStore } from 'react';
import { arrivalAt, span } from '../honeycomb/turn';

export type Theme = 'light' | 'dark';

/** index.html sets data-theme before the first paint: the saved choice, or else the system's. */
const root = document.documentElement, system = matchMedia('(prefers-color-scheme: dark)');
const read = (): Theme => (root.dataset.theme === 'dark' ? 'dark' : 'light');
let timer = 0;
const listeners = new Set<() => void>();
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };

function apply(theme: Theme, from: { x: number; y: number }) {
  if (theme === read()) return;
  // Text on the wall waits for the wave, so it never sits dark on dark or light on light.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && document.querySelector('.honeycomb canvas:not([hidden])')) {
    for (const el of document.querySelectorAll<HTMLElement>('.topbar a, .intro h1 > span, .about, .work > h2, .past :is(h2, h3, p, li), .footer h2, .footer a, .footer li span, .fine')) {
      const b = el.getBoundingClientRect();
      const far = Math.hypot(b.left + b.width / 2 - from.x, b.top + b.height / 2 - from.y);
      el.style.setProperty('--turn', `${arrivalAt(far, span(from.x, from.y)).toFixed(2)}s`);
    }
    root.classList.add('turning');
    clearTimeout(timer);
    timer = setTimeout(() => root.classList.remove('turning'), 1000);
  }
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a0a0b' : '#eef2f7');
  for (const told of listeners) told();
  dispatchEvent(new CustomEvent('themechange', { detail: from }));
}
system.addEventListener('change', () => { if (!saved()) apply(system.matches ? 'dark' : 'light', { x: innerWidth / 2, y: 0 }); });

/** Switches, remembers, and starts the change at the control that asked for it. */
export function toggleTheme(control: Element) {
  const next = read() === 'dark' ? 'light' : 'dark', b = control.getBoundingClientRect();
  try { localStorage.setItem('theme', next); } catch { /* Private windows: it lasts for this visit. */ }
  apply(next, { x: b.left + b.width / 2, y: b.top + b.height / 2 });
}

export const useTheme = () => useSyncExternalStore((told) => { listeners.add(told); return () => listeners.delete(told); }, read);
