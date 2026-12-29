import { useEffect, useState } from 'react';
import { experience, person } from '../content';
import { toggleTheme, useTheme } from './theme';
import './topbar.css';

/** Stays at the top while the page scrolls. Clear over the wall at first, frosted glass once anything can pass under it. */
export function Topbar() {
  const dark = useTheme() === 'dark', [stuck, setStuck] = useState(false), [plain, setPlain] = useState(false);
  useEffect(() => {
    const check = () => setStuck(scrollY > 4);
    check(); addEventListener('scroll', check, { passive: true });
    return () => removeEventListener('scroll', check);
  }, []);
  // Glass is costly in some browsers. If scrolling under it stays below 24 frames a second, the header goes solid.
  useEffect(() => {
    if (!stuck || plain) return;
    let frame = 0, last = 0, moved = 0, n = 0, total = 0;
    const tick = (now: number) => {
      const gap = now - last; last = now;
      if (gap < 250) { n++; total += gap; }
      if (n === 45) { if (total / n > 1000 / 24) { setPlain(true); return; } n = total = 0; }
      frame = now - moved < 200 ? requestAnimationFrame(tick) : 0;
    };
    const scroll = () => { moved = performance.now(); if (!frame) { last = moved; frame = requestAnimationFrame(tick); } };
    addEventListener('scroll', scroll, { passive: true });
    return () => { removeEventListener('scroll', scroll); cancelAnimationFrame(frame); };
  }, [stuck, plain]);
  return (
    <header className="topbar" data-calm="" data-stuck={stuck || undefined} data-plain={plain || undefined}>
      <div className="topbar-inner">
        <a className="name" href="#top">{person.name}</a>
        <nav aria-label="Main">
          <a href="#work">Work</a>
          <a className="wide-only" href="#experience">{experience.title}</a>
          <a href={`mailto:${person.email}`}>Contact</a>
          <button className="theme" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={(e) => toggleTheme(e.currentTarget)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={dark ? 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v1.5M12 20.5V22M2 12h1.5M20.5 12H22M4.9 4.9 6 6M18 18l1.1 1.1M19.1 4.9 18 6M6 18l-1.1 1.1' : 'M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z'} />
            </svg>
          </button>
        </nav>
      </div>
    </header>
  );
}
