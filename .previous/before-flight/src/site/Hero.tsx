import { experience, intro, person } from '../content';
import { toggleTheme, useTheme } from './theme';
import { WaggleBox } from './WaggleBox';
import './hero.css';

export function Hero({ moving, onToggle }: { moving: boolean; onToggle: () => void }) {
  const dark = useTheme() === 'dark';
  return (
    <>
      <header className="topbar" data-calm="">
        <div className="topbar-inner">
          <a className="name" href="#top">{person.name}</a>
          <nav aria-label="Main">
            <a href="#work">Work</a>
            <a className="wide-only" href="#experience">{experience.title}</a>
            <a href={`mailto:${person.email}`}>Contact</a>
            <button className="theme" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={(e) => toggleTheme(e.currentTarget)}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={dark ? 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v1.5M12 20.5V22M2 12h1.5M20.5 12H22M4.9 4.9 6 6M18 18l1.1 1.1M19.1 4.9 18 6M6 18l-1.1 1.1' : 'M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z'} />
              </svg>
            </button>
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
        <WaggleBox moving={moving} onToggle={onToggle} />
      </div>
    </>
  );
}
