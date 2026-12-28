import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { education, experience, type Role } from '../content';
import { useTheme } from './theme';
import './past.css';

const files = import.meta.glob<string>('../assets/shelves/*.webp', { eager: true, query: '?url', import: 'default' });
const shows = {
  education: 'A honeycomb shelf with a graduation cap on three books, and a rolled certificate underneath.',
  intern: 'A honeycomb shelf with an open sketchbook of page layouts and a cup of pencils. One rolled drawing is stored underneath.',
  fulltime: 'A honeycomb shelf with an open laptop and a mug of coffee. Three rolled drawings are stored underneath.',
  now: 'A honeycomb shelf with a large monitor, a plant and three blocks that fit together. Six rolled drawings are stored underneath.',
};

/** One cell. The lamp is a second picture of the same shelf, faded in over the first. */
function Shelf({ name }: { name: keyof typeof shows }) {
  const time = useTheme() === 'dark' ? 'night' : 'day', src = (kind: string) => files[`../assets/shelves/${name}-${kind}.webp`];
  return (
    <div className="shelf">
      <span className="shelf-shadow" />
      <img src={src(time)} alt={shows[name]} width="760" height="878" loading="lazy" decoding="async" />
      <img className="lamp" src={src(`${time}-lit`)} alt="" width="760" height="878" loading="lazy" decoding="async" />
    </div>
  );
}

/** The lamps come on, oldest first, when the shelves scroll into view. */
function useLamps() {
  const ref = useRef<HTMLDivElement>(null), [on, setOn] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setOn(true); seen.disconnect(); } }, { threshold: 0.2 });
    seen.observe(ref.current!.querySelector('.shelf')!);
    return () => seen.disconnect();
  }, []);
  return { ref, 'data-lamps': on ? 'on' : 'off' };
}

function Head({ id, title, note }: { id: string; title: string; note?: string }) {
  return (
    <div className="past-head" data-calm="">
      <h2 id={id}>{title}</h2>
      {note && <p>{note}</p>}
    </div>
  );
}

const Dates = ({ from, to }: { from: string; to: string }) => <p className="dates">{from} to {to}</p>;

/** Written newest first, which is also the order on a phone. On a wide screen time runs left to right. */
function Roles({ roles }: { roles: Role[] }) {
  const last = roles.length - 1, tracks: string[] = [], columns: number[] = [];
  for (let i = last; i >= 0; i--) {
    if (i < last && roles[i + 1].company !== roles[i].company) tracks.push('var(--gap)');
    columns[i] = tracks.push('minmax(0, 1fr)');
  }
  return (
    <div {...useLamps()}>
      <ol className="roles" reversed style={{ '--tracks': tracks.join(' ') } as CSSProperties}>
        {roles.map((role, i) => (
          <li key={role.from} className="stage" style={{ '--column': columns[i], '--wait': `${(last - i) * 0.35}s` } as CSSProperties}>
            <Shelf name={role.shelf} />
            <div className="stage-text" data-calm="">
              <Dates from={role.from} to={role.to} />
              <h3>{role.title}</h3>
              <p className="where">{role.company}</p>
              <p className="kind">{role.kind}</p>
              <ul>{role.points.map((point) => <li key={point}>{point}</li>)}</ul>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Past() {
  return (
    <>
      <section id="experience" tabIndex={-1} className="past" aria-labelledby="experience-title">
        <Head id="experience-title" title={experience.title} note={experience.note} />
        <Roles roles={experience.roles} />
      </section>
      <section id="education" tabIndex={-1} className="past" aria-labelledby="education-title">
        <Head id="education-title" title={education.title} note={education.note} />
        <div {...useLamps()}>
          <div className="stage study">
            <Shelf name="education" />
            <div className="stage-text" data-calm="">
              <Dates from={education.from} to={education.to} />
              <h3>{education.degree}</h3>
              <p className="where">{education.school}</p>
              <p className="study-about">{education.about}</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
