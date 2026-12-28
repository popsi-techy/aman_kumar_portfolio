import { useEffect, useRef } from 'react';
import { HoneycombSurface } from './surface';
import './honeycomb.css';

/** Fixed behind the page. Decorative: ignores the pointer and assistive tech. */
export function Honeycomb() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    try {
      const surface = new HoneycombSurface(ref.current!);
      return () => surface.destroy();
    } catch (error) {
      // The flat colour behind the canvas stands in.
      console.warn('Honeycomb disabled:', error);
      ref.current!.hidden = true;
    }
  }, []);
  return <div className="honeycomb" aria-hidden="true"><canvas ref={ref} /></div>;
}
