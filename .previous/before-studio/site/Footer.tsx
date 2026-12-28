import { closing, person, work } from '../content';
import './footer.css';

export function Footer() {
  return (
    <footer className="footer" data-calm="">
      <div className="footer-inner">
        <div className="reach">
          <h2>{closing.title}</h2>
          <a className="email" href={`mailto:${person.email}`}>{person.email}</a>
        </div>
        <nav aria-label="Footer">
          <ul>
            <li><a href="#work">{work.title}</a></li>
            {closing.links.map(({ label, href }) => <li key={label}>{href ? <a href={href}>{label}</a> : <span>{label}</span>}</li>)}
          </ul>
        </nav>
        <p className="fine">© {new Date().getFullYear()} {person.name}</p>
        <a className="back" href="#top">Back to top</a>
      </div>
    </footer>
  );
}
