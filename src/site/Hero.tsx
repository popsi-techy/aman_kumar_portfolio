import { intro, person } from '../content';
import { WaggleBox } from './WaggleBox';
import './hero.css';

export function Hero({ moving, onToggle }: { moving: boolean; onToggle: () => void }) {
  return (
    <div className="hero">
      <section className="intro" id="intro" data-calm="">
        <h1>
          <span className="lead">{person.name} {intro.lead} </span>
          {intro.display.map((line) => <span key={line} className="display">{line}{' '}</span>)}
        </h1>
        <p className="about">{intro.about}</p>
        <a className="action" href="#work">{intro.action}</a>
      </section>
      <WaggleBox moving={moving} onToggle={onToggle} />
    </div>
  );
}
