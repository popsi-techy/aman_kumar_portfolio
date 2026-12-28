import { useEffect, useRef, useState } from 'react';
import { waggleSays } from '../content';
import { useCalm, Waggle, type Live } from './Waggle';

interface Props { moving: boolean; onToggle: () => void }

/** Waggle's workspace in the header, with a line saying what it is up to. */
export function WaggleBox({ moving, onToggle }: Props) {
  const calm = useCalm();
  const [live, setLive] = useState<Live>();
  const line = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!live || calm) { line.current!.textContent = calm ? 'Waggle is taking a break' : waggleSays['Look around']; return; }
    const { set: { rig }, muse: { chapters } } = live;
    const id = setInterval(() => {
      const now = [...chapters].reverse().find((c) => rig.position >= c.at) ?? chapters[0];
      const text = waggleSays[now.name];
      if (line.current!.textContent !== text) line.current!.textContent = text;
    }, 200);
    return () => clearInterval(id);
  }, [live, calm]);

  return (
    <div className="waggle-box">
      <Waggle place="box" activity={calm ? 'rest' : 'routine'} moving={moving} onLive={setLive} className="waggle-view" label="Waggle, a plush honeybee in blue headphones, busy at a small workspace with a sketchbook, a laptop and notes on the wall." />
      <div className="waggle-line">
        <p ref={line} aria-hidden="true" />
        {live && !calm && (
          <button aria-label={moving ? 'Pause Waggle’s animation' : 'Play Waggle’s animation'} onClick={onToggle}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d={moving ? 'M4 2.5h3v11H4zM9 2.5h3v11H9z' : 'M4 2.5v11l9-5.5z'} fill="currentColor" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}
