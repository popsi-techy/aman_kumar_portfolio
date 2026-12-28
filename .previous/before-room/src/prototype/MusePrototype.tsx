import { useEffect, useMemo, useRef, useState } from 'react';
import { createMuse, Muse } from '../muse/Muse';
import { MuseView } from '../muse/MuseView';
import { chapters, ROUTINE_SECONDS } from '../muse/routine';
import { invalidate, repaint } from '../muse/stage';

export function MusePrototype() {
  const set = useMemo(() => {
    const s = createMuse();
    s.rig.play(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'rest' : 'routine');
    invalidate(s);
    return s;
  }, []);
  const [playing, setPlaying] = useState(true);
  const track = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLOutputElement>(null);
  const list = useRef<HTMLOListElement>(null);

  // The playhead is written straight to the DOM so React stays out of the frame loop.
  useEffect(() => {
    let frame = 0, current = -1;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const t = set.rig.position;
      if (track.current && !track.current.matches(':active')) track.current.value = String(t);
      time.current!.value = `${t.toFixed(1)}s`;
      const index = chapters.findLastIndex((c) => t >= c.at);
      if (index !== current) {
        current = index;
        [...list.current!.children].forEach((li, i) => li.toggleAttribute('data-now', i === index));
      }
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [set]);

  const pause = (paused: boolean) => { set.rig.paused = paused; setPlaying(!paused); };
  const seek = (t: number) => { set.rig.play('routine'); set.rig.seek(t); repaint(set); };

  return (
    <main>
      <section className="hero" aria-labelledby="title">
        <h1 id="title">Waggle</h1>
        <MuseView set={set} framing="full" draggable className="large" label="Waggle, a round honey-gold plush bee in blue headphones, working through its routine on a stool with a sketchbook and laptop in side pockets." />
        <div className="player">
          <button onClick={() => pause(playing)}>{playing ? 'Pause' : 'Play'}</button>
          <div className="timeline">
            <input ref={track} type="range" min={0} max={ROUTINE_SECONDS} step={0.05} defaultValue={0} aria-label="Position in the routine, in seconds"
              onChange={(e) => { pause(true); seek(Number(e.target.value)); }} />
            <ol ref={list}>
              {chapters.map((c, i) => (
                <li key={c.name} style={{ flexGrow: (chapters[i + 1]?.at ?? ROUTINE_SECONDS) - c.at }}>
                  <button onClick={() => { seek(c.at); pause(false); }}>{c.name}</button>
                </li>
              ))}
            </ol>
          </div>
          <output ref={time}>0.0s</output>
        </div>
      </section>

      <section className="sizes" aria-labelledby="sizes">
        <h2 id="sizes">In the header box</h2>
        <p>Same character, same moment, at three sizes. The largest is what I suggest for desktop.</p>
        <div className="row">
          {[['280 × 184', 'box-l', 'box'], ['176 × 120', 'box-m', 'box'], ['64 × 64', 'box-s', 'bust']].map(([size, name, framing]) => (
            <figure key={name}>
              <MuseView set={set} framing={framing as 'box' | 'bust'} className={`box ${name}`} label={`Waggle at ${size} pixels`} />
              <figcaption>{size}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="places" aria-labelledby="places">
        <h2 id="places">Away from its desk</h2>
        <p>For later sections, it can leave the stool and sit on the edge of something. The blocks below are stand-ins, not card designs.</p>
        <div className="ledges">
          <div className="ledge"><Muse activity="look" framing="edge" className="perched" label="Waggle sitting on an edge, looking around" /><div className="block" /></div>
          <div className="ledge"><Muse activity="think" framing="edge" className="perched" label="Waggle sitting on an edge, thinking" /><div className="block" /></div>
        </div>
      </section>
    </main>
  );
}
