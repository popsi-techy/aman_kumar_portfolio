import { work, type Project } from '../content';
import { Display } from './Display';
import { Waggle } from './Waggle';
import './work.css';

function Card({ project, size }: { project: Project; size: 'large' | 'small' }) {
  const { title, name, category, description, preview } = project;
  return (
    <article className={`card ${size}`}>
      <div className="shot">
        {preview
          ? <img src={preview.src} alt={preview.alt} loading="lazy" decoding="async" style={{ objectFit: preview.fit, objectPosition: preview.focus }} />
          : <p><strong>{title} screenshot goes here</strong><span>Placeholder, 2000 × 1250 px</span></p>}
      </div>
      <div className="about-project">
        <h3 aria-label={title === name ? title : `${title}, ${name}`}>
          <span className="card-title"><Display>{title}</Display></span>{' '}
          <span className="card-name">{name}</span>
        </h3>
        <p className="card-text">{description}</p>
        <p className="card-category">{category}</p>
      </div>
    </article>
  );
}

export function Work({ moving }: { moving: boolean }) {
  const [first, second, third] = work.projects;
  return (
    <section id="work" tabIndex={-1} className="work" aria-labelledby="work-title">
      <h2 id="work-title" data-calm="">{work.title}</h2>
      <Card project={first} size="large" />
      <div className="hanging">
        <Card project={second} size="small" />
        <div className="tail" data-comb="4" aria-hidden="true" />
      </div>
      <div className="ledge">
        <Waggle place="edge" activity="look" moving={moving} className="companion" label="Waggle sitting on the edge of a project card" />
        <Card project={third} size="small" />
      </div>
    </section>
  );
}
