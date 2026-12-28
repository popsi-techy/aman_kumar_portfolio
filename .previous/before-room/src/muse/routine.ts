import type { Pose } from './behaviours';

export const ROUTINE_SECONDS = 15;

/** Chapters of the routine, for labels and tests. */
export const chapters = [
  { name: 'Look around', at: 0 },
  { name: 'Think', at: 2.1 },
  { name: 'Sketch', at: 4.4 },
  { name: 'Laptop', at: 7.8 },
  { name: 'Turn', at: 11.2 },
] as const;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const soft = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** 1 between a and b with soft shoulders of s seconds, centred on a and b. */
const on = (t: number, a: number, b: number, s = 0.3) => soft((t - a) / s + 0.5) * (1 - soft((t - b) / s + 0.5));

/**
 * At a desk the props are already in reach: nothing is fetched, and the chair turns a little towards each.
 *
 * One small story: it notices things, wonders, has an idea, sketches it,
 * builds it, and takes a turn on the chair because it went well.
 * Every value is 0 at both ends, so the end is the beginning.
 */
export function routine(time: number, desk = false): Partial<Pose> {
  const turns = Math.floor(time / ROUTINE_SECONDS);
  const t = time - turns * ROUTINE_SECONDS;

  // Eyes move first, the head follows, the body barely joins in.
  const eyesL = on(t, 0.35, 1.0), headL = on(t, 0.5, 1.1);
  const eyesR = on(t, 1.1, 1.95), headR = on(t, 1.25, 2.05);

  const wonder = on(t, 2.2, 3.75, 0.45);
  const idea = on(t, 3.75, 4.55, 0.2);

  const pencilReach = on(t, 4.35, 4.95, 0.22) + on(t, 7.2, 7.75, 0.22);
  const pencil = on(t, 4.7, 7.5, 0.12);
  const bookReach = on(t, 4.45, 7.75, 0.25);
  const book = on(t, 4.9, 7.3, 0.3);
  const judge = on(t, 6.35, 7.0, 0.3);
  const draw = on(t, 5.35, 6.35, 0.3);

  const laptopReach = on(t, 7.95, 8.75, 0.25) + on(t, 10.5, 11.25, 0.25);
  const laptop = on(t, 8.35, 10.8, 0.3);
  const open = on(t, 8.75, 10.45, 0.3);
  const type = on(t, 9.0, 10.35, 0.25);
  const fetch = desk ? 0 : on(t, 7.95, 8.5) + on(t, 10.75, 11.15);
  const key = (p: number) => type * Math.max(0, Math.sin(t * 13 + p)) * (0.65 + 0.35 * Math.sin(t * 2.9 + p));

  const spin = soft((t - 11.35) / 3.3);
  const turning = on(t, 11.55, 14.0, 0.8);

  return {
    chair: Math.PI * 2 * (turns + spin) + (desk ? 0.14 * laptop - 0.26 * book : 0),
    gazeX: -eyesL + eyesR + 0.7 * wonder - 0.7 * fetch + 0.55 * turning + 0.3 * Math.sin(t * 5) * type,
    gazeY: 0.25 * eyesR + 0.85 * wonder - 0.8 * (draw + 0.6 * judge) - 0.55 * open - 0.4 * fetch,
    headX: 0.05 * headL - 0.12 * headR - 0.1 * wonder - 0.06 * idea + 0.25 * draw + 0.1 * judge + 0.13 * open + 0.1 * fetch,
    headY: (desk ? -0.12 * draw : 0) - 0.5 * headL + 0.52 * headR + 0.18 * wonder - 0.26 * fetch + 0.12 * on(t, 4.6, 5.0) + 0.24 * turning,
    headZ: 0.07 * headL - 0.05 * headR + 0.15 * wonder - 0.06 * draw + 0.19 * judge - 0.05 * turning,
    leanX: 0.02 * wonder + 0.1 * draw - 0.04 * judge + 0.06 * type,
    leanZ: 0.03 * headL - 0.04 * headR - 0.045 * wonder + 0.05 * fetch - 0.06 * on(t, 4.55, 4.95) + 0.03 * turning,
    perk: 0.45 * headR + idea + 0.45 * judge + 0.55 * turning,
    chin: wonder,
    legs: 0.4 * Math.sin(t * 2.6) * wonder + 0.8 * turning,
    book, pencil, laptop, open,
    reachL: bookReach, reachR: laptopReach, toHead: pencilReach,
    rightX: draw * (0.05 * Math.sin(t * 7.5) + 0.03 * Math.sin(t * 2.1)) + 0.04 * judge + (desk ? 0 : 0.03 * open),
    rightY: (desk ? 0 : 0.12 * book + 0.05 * open) + 0.05 * judge + 0.035 * key(2.4),
    rightZ: draw * 0.025 * Math.cos(t * 9.7),
    leftX: desk ? 0 : -0.03 * open,
    leftY: (desk ? 0 : 0.05 * open) + 0.035 * key(0),
  };
}
