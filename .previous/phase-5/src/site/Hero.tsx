import { intro, person } from '../content';
import { Display } from './Display';
import { WaggleBox } from './WaggleBox';
import './hero.css';

export function Hero({ moving, onToggle }: { moving: boolean; onToggle: () => void }) {
  return (
    <div className="hero">
      <header className="masthead">
        <a className="name" href="#top" aria-label={person.name}><Display>{person.name}</Display></a>
        <nav aria-label="Main">
          <a href="#work">Work</a>
          <a href={`mailto:${person.email}`}>Contact</a>
        </nav>
      </header>
      <WaggleBox moving={moving} onToggle={onToggle} />
      <section className="intro" id="intro" data-calm="">
        <h1 aria-label={`${person.name} ${intro.lead} ${intro.display.join(' ')}`}>
          <span className="lead">{person.name} {intro.lead} </span>
          {intro.display.map((line) => <span key={line} className="display"><Display>{line}</Display>{' '}</span>)}
        </h1>
        <p className="about">{intro.about}</p>
        <a className="action" href="#work">{intro.action}</a>
      </section>
      <div className="column" aria-hidden="true"><div data-comb="7" /></div>
    </div>
  );
}
