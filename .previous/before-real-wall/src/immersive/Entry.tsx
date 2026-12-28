import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { immersive } from '../content';
import street from './assets/entry-street.webp';
import helmet from './assets/entry-helmet.webp';
import './entry.css';

const load = () => import('./Immersive');
const Immersive = lazy(load);
const HASH = '#immersive';

/** The way in: a view out through the visor. The street and the helmet move apart as you look around. */
export function Entry() {
  const [open, setOpen] = useState(() => location.hash === HASH), card = useRef<HTMLElement>(null), button = useRef<HTMLButtonElement>(null), page = useRef(0), opened = useRef(false);

  const enter = () => { page.current = scrollY; opened.current = true; history.pushState({ immersive: true }, '', HASH); setOpen(true); };
  const leave = useCallback(() => {
    // Back in the browser and the Back button do the same thing.
    if (opened.current) history.back(); else { history.replaceState(null, '', location.pathname + location.search); setOpen(false); }
  }, []);
  useEffect(() => {
    const change = () => { const on = location.hash === HASH; opened.current = on; setOpen(on); };
    addEventListener('popstate', change); return () => removeEventListener('popstate', change);
  }, []);
  useEffect(() => {
    if (!open) return;
    document.documentElement.classList.add('immersed');
    return () => { document.documentElement.classList.remove('immersed'); scrollTo({ top: page.current, behavior: 'instant' }); button.current?.focus({ preventScroll: true }); };
  }, [open]);
  useEffect(() => {
    const el = card.current!;
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(); el.style.setProperty('--x', `${((e.clientX - b.left) / b.width) * 2 - 1}`); el.style.setProperty('--y', `${((e.clientY - b.top) / b.height) * 2 - 1}`); };
    const rest = () => { el.style.setProperty('--x', '0'); el.style.setProperty('--y', '0'); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', rest);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', rest); };
  }, []);

  return (
    <>
      <section className="entry" aria-labelledby="entry-title" ref={card}>
        <img className="entry-street" src={street} alt="" loading="lazy" decoding="async" />
        <img className="entry-helmet" src={helmet} alt="" loading="lazy" decoding="async" />
        <div className="entry-text">
          <h2 id="entry-title">{immersive.title}</h2>
          <p>{immersive.about}</p>
          <button ref={button} onClick={enter} onPointerEnter={load} onFocus={load}>{immersive.action}</button>
        </div>
      </section>
      {open && <Suspense fallback={<div className="immersive-wait" />}><Immersive onLeave={leave} /></Suspense>}
    </>
  );
}
