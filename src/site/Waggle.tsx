import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { BehaviourName } from '../muse/behaviours';
import type { MuseSet } from '../muse/stage';
import day from '../assets/waggle-desk.webp';
import night from '../assets/waggle-desk-night.webp';
import edge from '../assets/waggle-edge.webp';
import { arrived } from './arrival';
import './waggle.css';

type Muse = typeof import('../muse/live');
export interface Live { muse: Muse; set: MuseSet }

const stills = { desk: { src: day, width: 1200, height: 960 }, edge: { src: edge, width: 324, height: 324 } };

const query = matchMedia('(prefers-reduced-motion: reduce)');
export const useCalm = () => useSyncExternalStore(
  (changed) => { query.addEventListener('change', changed); return () => query.removeEventListener('change', changed); },
  () => query.matches,
);

/** The 3D code waits until the page has loaded and has nothing better to do. */
let loading: Promise<Muse> | undefined;
const load = () => loading ??= new Promise<void>((ready) => {
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(() => ready(), { timeout: 800 }) : setTimeout(ready, 60));
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
}).then(() => arrived).then(() => import('../muse/live'));

interface Props {
  /** `desk` is the hero workspace; `edge` sits on whatever is below. */
  place: 'desk' | 'edge';
  activity: BehaviourName;
  moving: boolean;
  /** Lamps on instead of daylight. */
  evening?: boolean;
  label: string;
  className?: string;
  onLive?: (live: Live) => void;
}

/** A still of Waggle that comes to life. If 3D is unavailable the still remains. */
export function Waggle({ place, activity, moving, evening = false, label, className = '', onLive }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<Live>();

  useEffect(() => {
    let gone = false;
    const near = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      load().then((muse) => {
        if (gone) return;
        const made = { muse, set: muse.createMuse() };
        if (place === 'desk') made.set.rig.sitAtDesk(); else made.set.rig.seated = false;
        setLive(made);
        onLive?.(made);
      }).catch((error) => console.warn('Waggle stays still:', error));
    }, { rootMargin: '500px' });
    near.observe(ref.current!);
    return () => { gone = true; near.disconnect(); };
  }, [place]);

  useEffect(() => {
    if (!live) return;
    live.set.rig.play(activity);
    live.muse.invalidate(live.set);
  }, [live, activity]);
  useEffect(() => { live?.set.setEvening(evening); }, [live, evening]);
  useEffect(() => { if (live) live.set.rig.paused = !moving; }, [live, moving]);

  return (
    <div ref={ref} className={`waggle ${className}`} data-live={live ? '' : undefined}>
      <img {...stills[place]} {...(evening && { src: night })} alt={label} decoding="async" />
      {live && <live.muse.MuseView set={live.set} framing={place} />}
    </div>
  );
}
