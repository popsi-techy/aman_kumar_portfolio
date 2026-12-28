import { useEffect, useRef } from 'react';
import { mount, type Framing, type MuseSet } from './stage';

interface Props { set: MuseSet; label?: string; framing?: Framing; draggable?: boolean; className?: string }

/** Shows a mascot. Animation runs outside React; this only places the canvas. */
export function MuseView({ set, label, framing = 'full', draggable = false, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mount(ref.current!, set, framing), [set, framing]);
  useEffect(() => {
    const canvas = ref.current!;
    if (!draggable) return;
    let from: number | null = null;
    const down = (e: PointerEvent) => { from = e.clientX; canvas.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (from !== null) { set.rig.drag += (e.clientX - from) * 0.011; from = e.clientX; } };
    const up = () => { from = null; };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
  }, [set, draggable]);
  return <canvas ref={ref} className={className} role={label && 'img'} aria-label={label} aria-hidden={!label || undefined} style={draggable ? { touchAction: 'pan-y', cursor: 'grab' } : undefined} />;
}
