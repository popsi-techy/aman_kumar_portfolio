import { useState } from 'react';
import { useTheme } from './theme';
import { useCalm, Waggle } from './Waggle';

interface Props { moving: boolean; onToggle: () => void }

/** Waggle's workspace beside the introduction. */
export function WaggleBox({ moving, onToggle }: Props) {
  const calm = useCalm();
  const [live, setLive] = useState(false);
  return (
    <div className="waggle-box">
      <Waggle place="desk" evening={useTheme() === 'dark'} activity={calm ? 'type' : 'desk'} moving={moving} onLive={() => setLive(true)} className="waggle-view" label="Waggle, a plush honeybee in blue headphones, working at a desk behind an open laptop, with a sketchbook beside it, sketches pinned to the wall and a honeycomb shelf." />
      {live && !calm && (
        <button aria-label={moving ? 'Pause Waggle’s animation' : 'Play Waggle’s animation'} onClick={onToggle}>
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d={moving ? 'M4 2.5h3v11H4zM9 2.5h3v11H9z' : 'M4 2.5v11l9-5.5z'} fill="currentColor" /></svg>
        </button>
      )}
    </div>
  );
}
