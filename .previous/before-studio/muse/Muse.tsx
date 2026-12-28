import { useEffect, useMemo } from 'react';
import type { BehaviourName } from './behaviours';
import { waggle } from './characters/waggle';
import { MuseView } from './MuseView';
import { MuseRig } from './rig';
import { invalidate, MuseSet, type Framing } from './stage';

export const createMuse = () => new MuseSet(new MuseRig(waggle));

interface Props {
  activity?: BehaviourName;
  /** `box` is the header workspace; `edge` seats it on whatever is below the canvas. */
  framing?: Framing;
  label: string;
  className?: string;
}

/** The portfolio muse. Every placement on the site uses this. */
export function Muse({ activity = 'routine', framing = 'box', label, className }: Props) {
  const set = useMemo(createMuse, []);
  useEffect(() => {
    set.rig.seated = framing !== 'edge';
    set.rig.play(activity);
    invalidate(set);
  }, [set, activity, framing]);
  return <MuseView set={set} framing={framing} label={label} className={className} />;
}
