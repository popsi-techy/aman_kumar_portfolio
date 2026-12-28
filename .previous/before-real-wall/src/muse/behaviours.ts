import { routine } from './routine';

/** Everything the animator can say to any character. Angles in radians. */
export interface Pose {
  chair: number;
  leanX: number; leanZ: number;
  headX: number; headY: number; headZ: number;
  gazeX: number; gazeY: number;
  /** 0 relaxed, 1 alert: ears, antennae, tuft or snout, per character. */
  perk: number;
  /** Lets a hand leave the lap: 0 at its work position, 1 at the chin. */
  chin: number;
  leftX: number; leftY: number; leftZ: number;
  rightX: number; rightY: number; rightZ: number;
  /** 0 stowed beside the seat, 1 on the lap. */
  book: number; laptop: number;
  /** Laptop lid. */
  open: number;
  /** 0 tucked in the headphones, 1 in the hand. */
  pencil: number;
  /** Left hand holds the book, right hand holds the laptop, right hand goes to the pencil's home. */
  reachL: number; reachR: number; toHead: number;
  legs: number;
}

export const restPose: Pose = {
  chair: 0, leanX: 0, leanZ: 0, headX: 0, headY: 0, headZ: 0, gazeX: 0, gazeY: 0, perk: 0, chin: 0,
  leftX: 0, leftY: 0, leftZ: 0, rightX: 0, rightY: 0, rightZ: 0, book: 0, laptop: 0, open: 0, pencil: 0, reachL: 0, reachR: 0, toHead: 0, legs: 0,
};

export type BehaviourName = 'rest' | 'look' | 'think' | 'sketch' | 'type' | 'turn' | 'routine' | 'desk';
type Behaviour = (t: number) => Partial<Pose>;

const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * k * (k * (k * 6 - 15) + 10); };
/** 1 between a and b, with soft shoulders. */
const during = (t: number, a: number, b: number, s = 0.3) => ease((t - a) / s) * (1 - ease((t - b) / s));

/** Targets only. The rig's springs supply weight, overlap and all blending. */
export const behaviours: Record<BehaviourName, Behaviour> = {
  routine,
  desk: (t) => routine(t, true),
  rest: (t) => ({
    headY: 0.1 * Math.sin(t * 0.43) + 0.05 * Math.sin(t * 1.1),
    headZ: 0.04 * Math.sin(t * 0.37 + 1),
    gazeX: 0.5 * Math.sin(t * 0.43 + 0.5),
    legs: 0.35 * Math.sin(t * 1.3),
  }),
  look: (time) => {
    const t = time % 7.5;
    const left = during(t, 0.2, 2), right = during(t, 2.3, 4.2), viewer = during(t, 4.6, 6.8);
    return {
      gazeX: right - left, gazeY: 0.3 * right - 0.1 * viewer,
      headY: 0.6 * right - 0.55 * left, headX: 0.06 * left - 0.14 * right + 0.05 * viewer,
      headZ: 0.08 * left - 0.06 * right + 0.2 * viewer,
      leanX: 0.1 * viewer + 0.05 * right, leanZ: 0.05 * left - 0.06 * right, perk: 0.8 * right + 0.6 * viewer,
    };
  },
  think: (time) => {
    const t = time % 8, idea = during(t, 5.2, 7);
    return {
      chin: 1 - 0.15 * idea, headZ: 0.17 * (1 - idea), headX: -0.1 * (1 - idea) + 0.05 * Math.sin(idea * Math.PI * 2), headY: 0.2 - 0.2 * idea,
      gazeX: 0.8 * (1 - idea) + 0.12 * Math.sin(t * 1.4), gazeY: 0.9 * (1 - idea), leanZ: -0.05, perk: idea, legs: 0.3 * Math.sin(t * 1.6) * (1 - idea),
    };
  },
  sketch: (time) => {
    const t = time % 8, judge = during(t, 5, 7, 0.4), draw = 1 - judge;
    const stroke = t * 5.2;
    return {
      book: 1, pencil: 1, reachL: 1, leanX: 0.13 * draw - 0.04 * judge, headX: 0.3 * draw + 0.12 * judge, headY: 0.07 * Math.sin(t * 0.9) * draw, headZ: -0.08 * draw + 0.2 * judge,
      gazeY: -0.8, gazeX: 0.25 * Math.sin(stroke * 0.5) * draw,
      leftX: 0.1, leftY: 0.02,
      rightX: draw * (0.055 * Math.sin(stroke) + 0.05 * Math.sin(t * 0.8)) + 0.12 * judge, rightY: 0.12 + 0.05 * judge, rightZ: draw * 0.03 * Math.cos(stroke * 1.3),
      perk: 0.5 * judge,
    };
  },
  type: (time) => {
    const t = time % 8, read = during(t, 4.6, 6.6, 0.35), work = 1 - read;
    const tap = (p: number) => Math.max(0, Math.sin(t * 11 + p)) * (0.6 + 0.4 * Math.sin(t * 2.3 + p));
    return {
      laptop: 1, open: 1, leanX: 0.07 * work + 0.15 * read, headX: 0.17 + 0.04 * read, headY: 0.05 * Math.sin(t * 1.2), headZ: 0.1 * read,
      gazeY: -0.55, gazeX: 0.4 * Math.sin(t * 1.9) * read,
      leftX: -0.03 + 0.02 * Math.sin(t * 3), leftY: 0.05 + 0.035 * tap(0) * work,
      rightX: 0.03 + 0.02 * Math.sin(t * 2.6), rightY: 0.05 + 0.035 * tap(2.4) * work, perk: 0.4 * read,
    };
  },
  turn: (time) => {
    const cycle = 8.5, n = Math.floor(time / cycle), t = time % cycle;
    const spin = ease((t - 0.4) / 5.6), rate = during(t, 0.6, 4.6, 0.9);
    return {
      chair: Math.PI * 2 * (n + spin), headY: 0.3 * rate, headZ: -0.05 * rate, leanZ: 0.05 * rate, gazeX: 0.6 * rate,
      legs: 0.9 * rate, perk: 0.4 * rate,
    };
  },
};
