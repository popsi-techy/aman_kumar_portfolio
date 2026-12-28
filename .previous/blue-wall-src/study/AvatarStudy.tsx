import { useMemo, useState } from 'react';
import type { BehaviourName } from '../muse/behaviours';
import { MuseView } from '../muse/MuseView';
import { MuseRig } from '../muse/rig';
import { invalidate, MuseSet } from '../muse/stage';
import { tuft } from '../muse/characters/tuft';
import { miller } from '../muse/characters/miller';
import { soot } from '../muse/characters/soot';
import { waggle } from '../muse/characters/waggle';

const directions = [
  {
    spec: tuft, letter: 'A', name: 'Tuft', line: 'A shaggy studio hermit who thinks better with music on.',
    alt: 'Tuft: a long-haired cream plush with a peach face, a side-swept fringe and clay-red headphones, on a stool.',
    personality: 'Warm, absorbed, a little dreamy. Looks up from work as if you just walked in.',
    proportions: 'One gumdrop, no neck. Head is half the height, face set low, limbs short and thick.',
    movement: 'Slow and weighty. The fringe swings late and settles after the head stops.',
    tradeoff: 'Closest to your moodboard, so the easiest to like and the least surprising.',
    palette: [['Oat', '#efdcbd'], ['Honey', '#d9b98e'], ['Peach', '#f7d3b4'], ['Clay', '#c8583a']],
  },
  {
    spec: miller, letter: 'B', name: 'Miller', line: 'A plush moth, drawn to whatever is lit up.',
    alt: 'Miller: an ivory plush moth with large dark eyes, feathered ochre antennae, a fluffy ruff and blue wings worn like a cape, on a stool.',
    personality: 'Curious, quick, easily delighted. A night owl who is always first to notice something.',
    proportions: 'Big head and eyes over a small body. Antennae and wings make a wide, unmistakable outline.',
    movement: 'Light and darting. Antennae point at what it is looking at; wings lift when it has an idea.',
    tradeoff: 'The most original outline, and it can plausibly live on a honeycomb. Needs a wider box.',
    palette: [['Ivory', '#f6f1e7'], ['Ash', '#cdd2d8'], ['Dusk', '#2c4a73'], ['Ochre', '#d99a3a']],
  },
  {
    spec: soot, letter: 'C', name: 'Soot', line: 'A velvet tapir who has seen your deadline and is not worried.',
    alt: 'Soot: a navy velvet tapir with a cream blanket marking, heavy eyelids, a drooping snout and an orange pencil behind one ear, on a stool.',
    personality: 'Calm, dry, methodical. The humour comes from how little it reacts.',
    proportions: 'Small head on a heavy pear body. The snout leads every pose and reads in profile.',
    movement: 'Unhurried, with slow blinks. The nose sniffs, points and curls; ears flick.',
    tradeoff: 'The driest and most grown-up of the three. Less instantly cuddly.',
    palette: [['Navy', '#2f3d58'], ['Slate', '#465777'], ['Cream', '#f3e9d8'], ['Pencil', '#e8833a']],
  },
  {
    spec: waggle, letter: 'D', name: 'Waggle', line: 'A honeybee on a studio job, humming along to its own music.',
    alt: 'Waggle: a round honey-gold plush bee with cocoa stripes, a cream face, stubby antennae, small cream wings and blue headphones, on a stool.',
    personality: 'Cheerful, industrious, a bit proud of its work. Named after the dance bees use to share a find.',
    proportions: 'Two stacked spheres, the body wider than the head. Stubby limbs, short antennae, wings too small for it.',
    movement: 'Busy, then very still. When an idea lands, its wings buzz and it does a small waggle.',
    tradeoff: 'The clearest link to the honeycomb, so it explains itself. Also the most expected animal to find there.',
    palette: [['Honey', '#eeb03f'], ['Cocoa', '#4a3026'], ['Cream', '#fbeccb'], ['Headphones', '#2f5f96']],
  },
] as const;

const actions: [BehaviourName, string][] = [['rest', 'Rest'], ['look', 'Look around'], ['think', 'Think'], ['sketch', 'Sketch'], ['type', 'Laptop'], ['turn', 'Turn chair']];

export function AvatarStudy() {
  const sets = useMemo(() => directions.map((d) => new MuseSet(new MuseRig(d.spec))), []);
  const [action, setAction] = useState<BehaviourName>('rest');
  const [ground, setGround] = useState<'blue' | 'white'>('blue');
  const play = (name: BehaviourName) => {
    setAction(name);
    for (const set of sets) { set.rig.play(name); invalidate(set); }
  };

  return (
    <main data-ground={ground}>
      <section className="stage" aria-labelledby="title">
        <header className="bar">
          <h1 id="title">Portfolio muse: four directions</h1>
          <div className="controls">
            <div className="group" role="group" aria-label="Play a behaviour on all four">
              {actions.map(([name, label]) => <button key={name} aria-pressed={action === name} onClick={() => play(name)}>{label}</button>)}
            </div>
            <div className="group" role="group" aria-label="Background">
              {(['blue', 'white'] as const).map((g) => <button key={g} aria-pressed={ground === g} onClick={() => setGround(g)}>On {g}</button>)}
            </div>
          </div>
        </header>
        <div className="cast">
          {directions.map((d, i) => (
            <figure key={d.name}>
              <MuseView set={sets[i]} label={d.alt} draggable className="figure" />
              <figcaption>{d.letter}. {d.name}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="notes" aria-label="About each direction">
        {directions.map((d, i) => (
          <article key={d.name}>
            <div className="head">
              <div>
                <h2>{d.letter}. {d.name}</h2>
                <p className="line">{d.line}</p>
              </div>
              <MuseView set={sets[i]} label={`${d.name} at header size`} framing="bust" className="box" />
            </div>
            <dl>
              <dt>Personality</dt><dd>{d.personality}</dd>
              <dt>Proportions</dt><dd>{d.proportions}</dd>
              <dt>Movement</dt><dd>{d.movement}</dd>
              <dt>Trade-off</dt><dd>{d.tradeoff}</dd>
            </dl>
            <ul className="palette" aria-label={`${d.name} palette`}>
              {d.palette.map(([name, hex]) => <li key={hex}><i style={{ background: hex }} />{name}</li>)}
            </ul>
          </article>
        ))}
      </section>
    </main>
  );
}
