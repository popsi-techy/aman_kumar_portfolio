import { Honeycomb } from '../honeycomb/Honeycomb';
import { Muse } from '../muse/Muse';

export function HoneycombDemo() {
  return (
    <>
      <Honeycomb />
      <main>
        <section className="screen" aria-label="Honeycomb on its own">
          <div className="comb-spot tall" data-comb="9" />
        </section>
        <section className="screen" aria-label="Honeycomb with Waggle">
          <div className="comb-spot short" data-comb="6" data-occupied="">
            <Muse framing="edge" activity="look" className="perch" label="Waggle, a plush honeybee in blue headphones, sitting on a raised group of honeycomb panels and looking around." />
          </div>
          <Muse framing="box" activity="routine" className="desk" label="Waggle at work in its header box." />
        </section>
      </main>
    </>
  );
}
