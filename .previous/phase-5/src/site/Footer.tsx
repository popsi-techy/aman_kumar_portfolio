import { closing, person } from '../content';
import './footer.css';

export function Footer() {
  return (
    <footer className="closing" data-calm="">
      <h2>{closing.title}</h2>
      <a className="email" href={`mailto:${person.email}`}>{person.email}</a>
      <a className="back" href="#top">Back to top</a>
    </footer>
  );
}
