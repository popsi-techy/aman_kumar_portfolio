import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/michroma';
import '@fontsource/syncopate/400.css';
import '@fontsource-variable/unbounded';
import '@fontsource/krona-one';
import '@fontsource/tenor-sans';
import '../styles/tokens.css';
import { Honeycomb } from '../honeycomb/Honeycomb';
import './fonts.css';

/** Review page: the real headline in each candidate typeface. */
const faces = [
  ['Archivo Expanded', 'archivo', 'Industrial and wide, like lettering stamped into metal'],
  ['Michroma', 'michroma', 'Squared and engineered, closest to machinery'],
  ['Syncopate', 'syncopate', 'Wide capitals with a film-title feel'],
  ['Unbounded', 'unbounded', 'Round and friendly, closest to Waggle'],
  ['Krona One', 'krona', 'Broad and warm, with some poster character'],
  ['Tenor Sans', 'tenor', 'Elegant and quiet, more editorial'],
];

createRoot(document.getElementById('root')!).render(
  <>
    <Honeycomb />
    <main className="faces" data-calm>
      {faces.map(([name, id, feel]) => (
        <section key={id} className={id}>
          <p className="set">Access, devices<br />&amp; markets</p>
          <p className="note"><strong>{name}</strong> {feel}</p>
        </section>
      ))}
    </main>
  </>,
);
