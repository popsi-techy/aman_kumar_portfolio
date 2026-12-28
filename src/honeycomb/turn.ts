/** How a change of theme crosses the wall. Shared, so text turns as the wave reaches it. */
const EASE = 1.2, WHOLE = 1 + EASE;

/** Pixels covered after `t` seconds: quick off the mark, `end` in 0.66s. */
export const reachAt = (t: number, end: number) => (end * WHOLE * (1 - Math.exp(-EASE * t))) / EASE;
/** Seconds until the wave has covered `distance`. */
export const arrivalAt = (distance: number, end: number) => -Math.log(1 - (EASE / WHOLE) * Math.min(1, distance / end)) / EASE;
/** From a point on screen to just past the furthest corner. */
export const span = (x: number, y: number) => Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 180;
