import { useState } from 'react';
import { Honeycomb } from '../honeycomb/Honeycomb';
import { Footer } from './Footer';
import { Hero } from './Hero';
import { Entry } from '../immersive/Entry';
import { Past } from './Past';
import { Topbar } from './Topbar';
import { Work } from './Work';
import './site.css';

export function Site() {
  /** One switch for every Waggle on the page. */
  const [moving, setMoving] = useState(true);
  return (
    <>
      <a className="skip" href="#work">Skip to work</a>
      <Honeycomb />
      <Topbar />
      <main id="top" tabIndex={-1}>
        <Hero moving={moving} onToggle={() => setMoving(!moving)} />
        <Entry />
        <Work moving={moving} />
        <Past />
      </main>
      <Footer />
    </>
  );
}
