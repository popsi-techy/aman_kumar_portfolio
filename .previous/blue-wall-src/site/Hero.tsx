import { intro, person } from '../content';
import { WaggleBox } from './WaggleBox';
import './hero.css';

export function Hero({ moving, onToggle }: { moving: boolean; onToggle: () => void }) {
  return (
    <>
      <header className="topbar" data-calm="">
        <div className="topbar-inner">
          <a className="name" href="#top">{person.name}</a>
          <nav aria-label="Main">
            <a href="#work">Work</a>
            <a href={`mailto:${person.email}`}>Contact</a>
          </nav>
        </div>
      </header>
      <div className="hero">
        <section className="intro" id="intro" data-calm="">
          <h1>
            <span className="lead">{person.name} {intro.lead} </span>
            {intro.display.map((line) => <span key={line} className="display">{line}{' '}</span>)}
          </h1>
          <p className="about">{intro.about}</p>
          <a className="action" href="#work">{intro.action}</a>
        </section>
        <div className="workspace">
          <WaggleBox moving={moving} onToggle={onToggle} />
          <div className="hang" data-comb="4" aria-hidden="true" />
        </div>
      </div>
    </>
  );
}
