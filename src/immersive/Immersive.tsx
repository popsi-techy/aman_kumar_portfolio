import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { closing, education, experience, immersive, person, work } from '../content';
import type { Stop, World } from './world';
import { sidesOf } from './sides';
import './immersive.css';

const shelves = import.meta.glob<string>('../assets/shelves/*-night-lit.webp', { eager: true, query: '?url', import: 'default' });
const shelf = (name: string) => shelves[`../assets/shelves/${name}-night-lit.webp`];
const PAINT = ['#ee8a04', '#254a72', '#7c1d15'];

/** One stop on the flight. `side` is where the words go. */
interface Scene { id: string; jump?: string; stop?: Stop; picture?: string; side: 'left' | 'right' | 'middle'; words: ReactNode }

const oldestFirst = [...experience.roles].reverse();
const list: Omit<Scene, 'side'>[] = [
  ...work.projects.map((p, i) => ({
    id: `project-${i}`, jump: i ? undefined : 'Projects', picture: p.preview?.src, stop: { kind: 'screen', image: p.preview?.src, paint: PAINT[i] } as Stop,
    words: <><h3 className="big">{p.title}</h3><p className="strong">{p.name}</p><p>{p.description}</p>{p.preview?.note && <p className="small">{p.preview.note}</p>}</>,
  })),
  ...oldestFirst.map((r, i) => ({
    id: `role-${i}`, jump: i ? undefined : experience.title, picture: shelf(r.shelf), stop: { kind: 'office', company: r.company, shelf: r.shelf } as Stop,
    words: <><p className="when">{r.from} to {r.to}</p><h3>{r.title}</h3><p className="strong">{r.company}. {r.kind}.</p>{r.points.map((x) => <p key={x}>{x}</p>)}{experience.note && <p className="small">{experience.note}</p>}</>,
  })),
  { id: 'study', jump: education.title, picture: shelf('education'), stop: { kind: 'campus', name: education.school.split(',')[0] },
    words: <><p className="when">{education.from} to {education.to}</p><h3>{education.degree}</h3><p className="strong">{education.school}</p><p>{education.about}</p>{education.note && <p className="small">{education.note}</p>}</> },
];
// Things stand on one side and the words on the other.
const sides = sidesOf(list.flatMap((s) => (s.stop ? [s.stop] : [])));
const scenes: Scene[] = [
  { id: 'arrival', side: 'left', words: <><h2 className="big">{immersive.arrival}</h2><p>{immersive.hint}</p></> },
  ...list.map((s, i) => ({ ...s, side: sides[i] < 0 ? 'right' as const : 'left' as const })),
  { id: 'end', side: 'middle', stop: { kind: 'end' }, words: <><h2 className="big">{closing.title}</h2><p>{immersive.farewell}</p><p><a className="mail" href={`mailto:${person.email}`}>{person.email}</a></p></> },
];

export default function Immersive({ onLeave }: { onLeave: () => void }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), scroller = useRef<HTMLDivElement>(null), back = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<'starting' | 'ready' | 'flat'>('starting'), [loaded, setLoaded] = useState(0), [now, setNow] = useState(0);

  useEffect(() => {
    let gone = false, world: World | undefined;
    const root = box.current!, view = scroller.current!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, off = new AbortController(), { signal } = off;
    const page = document.getElementById('root')!; page.inert = true; back.current!.focus({ preventScroll: true });
    const parts = [...view.querySelectorAll<HTMLElement>('.stop')];
    const read = () => {
      // Stops differ in height, so a long leg of the flight gets a longer scroll.
      const y = view.scrollTop, on = Math.max(0, parts.findLastIndex((p) => p.offsetTop <= y + 0.5)), u = on + Math.max(0, y - parts[on].offsetTop) / parts[on].offsetHeight; world?.go(calm ? Math.round(u) : u); setNow(Math.round(u));
      parts.forEach((p, i) => { const d = u - i, k = d < 0 ? (d + 0.32) / 0.22 : (0.52 - d) / 0.2; (p.firstElementChild as HTMLElement).style.setProperty('--seen', `${i === 0 && d < 0 ? 1 : i === parts.length - 1 && d > 0 ? 1 : Math.min(1, Math.max(0, k))}`); });
    };
    view.addEventListener('scroll', read, { passive: true, signal }); addEventListener('resize', read, { signal });
    // The page underneath listens for the pointer on the window; keep it from waking up.
    root.addEventListener('pointermove', (e) => { e.stopPropagation(); if (e.pointerType === 'mouse') world?.point((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); }, { signal });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') onLeave(); }, { signal });
    document.addEventListener('visibilitychange', () => world?.run(!document.hidden), { signal });
    canvas.current!.addEventListener('webglcontextlost', () => { if (!gone) setState('flat'); }, { signal });
    read();
    import('./world').then(({ createWorld }) => createWorld(canvas.current!, scenes.flatMap((s) => (s.stop ? [s.stop] : [])), calm, (k) => { if (!gone) setLoaded(k); })).then((made) => {
      if (gone) return made.dispose();
      world = made; read(); world.run(true); world.open(true); setState('ready');
    }).catch((error) => { console.warn('Showing the flat version:', error); if (!gone) setState('flat'); });
    return () => { gone = true; off.abort(); page.inert = false; world?.dispose(); };
  }, [onLeave]);

  const jump = (i: number) => scroller.current!.scrollTo({ top: scroller.current!.querySelectorAll<HTMLElement>('.stop')[i].offsetTop, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  const jumps = scenes.flatMap((s, i) => (s.jump ? [{ label: s.jump, i }] : []));
  const current = [...jumps].reverse().find((j) => now >= j.i);

  return createPortal(
    <div className="immersive" ref={box} data-state={state} role="dialog" aria-modal="true" aria-label={immersive.title}>
      {state !== 'flat' && <canvas ref={canvas} aria-hidden="true" />}
      <div className="bar">
        <button ref={back} className="back-out" onClick={onLeave}>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 10H4.5M9.5 4.5 4 10l5.5 5.5" /></svg>
          Back<span className="more"> to portfolio</span>
        </button>
        <nav aria-label="Stops">{jumps.map((j) => <button key={j.label} aria-current={current === j && now < scenes.length - 1 ? 'true' : undefined} onClick={() => jump(j.i)}>{j.label}</button>)}</nav>
        <a className="contact" href={`mailto:${person.email}`}>Contact</a>
      </div>
      <div className="track" ref={scroller} tabIndex={0} aria-label="Journey">
        {scenes.map((s) => (
          <section key={s.id} className={`stop ${s.side}${s.id === 'study' ? ' far' : ''}`}>
            <div className="pane" style={{ '--seen': 0 } as CSSProperties}>
              {state === 'flat' && s.picture && <img src={s.picture} alt="" />}
              <div className="words">{s.words}</div>
            </div>
          </section>
        ))}
      </div>
      {state === 'starting' && <p className="starting" role="status"><span>Starting the visor</span><progress value={loaded} max={1} aria-label="Loading" /></p>}
    </div>,
    document.body,
  );
}
