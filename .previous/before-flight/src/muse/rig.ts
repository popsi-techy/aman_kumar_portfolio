import * as THREE from 'three';
import { behaviours, restPose, type BehaviourName, type Pose } from './behaviours';
import { furMesh, taper, type FurOptions } from './fur';
import { Limb, type LimbOptions } from './shapes';
import { createChair, createDesk, createLaptop, createPencil, createPocket, createSketchbook, createStool } from './props';
import { ROUTINE_SECONDS } from './routine';

export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, dt: number, stiffness: number, damping = 1) {
    this.v += (stiffness * stiffness * (target - this.x) - 2 * damping * stiffness * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

export interface Eye {
  object: THREE.Object3D;
  /** gaze is -1..1 on each axis; lid is 0 open, 1 closed. */
  set(gazeX: number, gazeY: number, lid: number): void;
}

/** What drives ears, antennae and other parts that follow rather than lead. */
export interface Motion {
  pose: Pose;
  time: number;
  dt: number;
  /** Head angular velocity, including the chair. */
  headVX: number; headVY: number; headVZ: number;
}

export interface MuseParts {
  torso: THREE.Group;
  head: THREE.Group;
  eyes: Eye[];
  follow(motion: Motion): void;
  /** Filled in by the rig: where the arms are, so the coat can give way under them. */
  press?: { value: THREE.Vector4[] };
  /** Hold anything that would foul the chair's back clear of it. */
  sit?(): void;
}

export interface MuseSpec {
  id: string;
  /** Overall quickness. 1 is neutral. */
  tempo: number;
  /** Scales head movement, so a calm character moves less for the same behaviour. */
  expressiveness: number;
  blinkEvery: number;
  neck: [number, number, number];
  shoulder: [number, number, number];
  hand: [number, number, number];
  chin: [number, number, number];
  hip: [number, number, number];
  lap: [number, number];
  arm: LimbOptions & { fur: FurOptions };
  leg: LimbOptions & { fur: FurOptions };
  accent: string;
  pencilTint?: string;
  /** Rounded masses the arms must go round, not through. */
  solids?: { part: 'torso' | 'head'; at: [number, number, number]; r: [number, number, number] }[];
  /** A thumb, drawn for the left hand. */
  thumb?(): THREE.Object3D;
  /** Where the pencil is tucked, in head space. Characters with a home for it also get seat pockets. */
  pencilHome?: { at: [number, number, number]; turn: [number, number, number]; /** Straight out from the head there. */ out?: [number, number, number] };
  build(): MuseParts;
}

const lerp = THREE.MathUtils.lerp;
const FIXED = 1 / 120;
const clamp01 = (x: number) => THREE.MathUtils.clamp(x, 0, 1);
const POCKET_X = 0.572;
/** Where things lie on the desk, turned to face the character. */
const DESK_Y = 0.25;
const LAPTOP = { at: [0.2, DESK_Y + 0.02, 0.9], turn: 0.2, size: 1.42 } as const;
const BOOK = { at: [-0.58, DESK_Y + 0.016, 0.86], turn: -0.42, size: 1.05 } as const;
/** Standing on edge beside the seat, flat side out. */
const stowed = ([1, -1] as const).map((side) => ({
  at: new THREE.Vector3(side * POCKET_X, -0.03, 0.04),
  turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, side), new THREE.Vector3(side, 0, 0), new THREE.Vector3(0, 1, 0))),
}));

/** One skeleton for every direction. The spec supplies the body, the rig supplies the acting. */
export class MuseRig {
  readonly object = new THREE.Group();
  readonly spec: MuseSpec;
  private root = new THREE.Group();
  private parts: MuseParts;
  private stool = createStool();
  private arms: Limb[];
  private legs: Limb[];
  private thumbs: THREE.Object3D[] = [];
  private pencil: THREE.Group;
  private book: THREE.Group;
  private laptop = createLaptop();
  private pockets: THREE.Group[] = [];
  private springs = {} as Record<keyof Pose, Spring>;
  private pose: Pose = { ...restPose };
  private behaviour: BehaviourName = 'rest';
  private clock = 0;
  private time = 0;
  private backlog = 0;
  private onStool = true;
  private desk?: THREE.Group;
  private legMeshes: THREE.Object3D[] = [];
  private nextBlink = 1.5;
  private blink = 0;
  private blinks = 0;
  paused = false;
  /** User rotation, added on top of the chair. */
  drag = 0;
  private dragSpring = new Spring();

  constructor(spec: MuseSpec) {
    this.spec = spec;
    this.parts = spec.build();
    for (const key of Object.keys(restPose) as (keyof Pose)[]) this.springs[key] = new Spring();

    this.parts.head.position.set(...spec.neck);
    this.parts.torso.add(this.parts.head);
    this.root.add(this.stool.seat, this.parts.torso);

    this.arms = [new Limb(spec.arm), new Limb(spec.arm)];
    this.legs = [new Limb(spec.leg), new Limb(spec.leg)];
    for (const limb of this.arms) this.root.add(furMesh(limb.geometry, spec.arm.fur));
    if (spec.thumb) for (let i = 0; i < 2; i++) { const t = spec.thumb(); this.thumbs.push(t); this.root.add(t); }
    this.legMeshes = this.legs.map((limb) => furMesh(limb.geometry, spec.leg.fur));
    this.root.add(...this.legMeshes);

    this.pencil = createPencil(spec.pencilTint ?? spec.accent);
    this.book = createSketchbook(spec.accent);
    this.root.add(this.pencil, this.book, this.laptop.group);
    if (spec.pencilHome) {
      for (const side of [1, -1]) {
        const pocket = createPocket();
        pocket.position.set(side * POCKET_X, -0.15, 0.04);
        if (side < 0) pocket.rotation.y = Math.PI;
        this.root.add(pocket);
        this.pockets.push(pocket);
      }
    }
    this.object.add(this.root, this.stool.foot);
    this.settle();
  }

  play(name: BehaviourName) {
    // Unwind whole turns so the chair never spins backwards to get home.
    const chair = this.springs.chair;
    chair.x -= Math.PI * 2 * Math.round(chair.x / (Math.PI * 2));
    this.behaviour = name;
    this.clock = 0;
  }

  /** Off when the character sits on something else, such as the edge of a card. */
  set seated(onStool: boolean) {
    this.onStool = onStool;
    for (const part of [this.stool.seat, this.stool.foot, ...this.pockets]) part.visible = onStool;
  }

  /** Behind a desk: legs out of sight, laptop always open in front, sketchbook beside it. */
  sitAtDesk() {
    if (this.desk) return;
    this.seated = false;
    for (const leg of this.legMeshes) leg.visible = false;
    this.desk = createDesk(DESK_Y);
    this.root.add(createChair());
    this.parts.sit?.();
    // Everything on the desk stays put when the chair turns.
    this.object.add(this.desk, this.book, this.laptop.group);
    ([[this.laptop.group, LAPTOP], [this.book, BOOK]] as const).forEach(([object, place]) => {
      object.visible = true;
      object.position.fromArray(place.at);
      object.rotation.set(0, place.turn, 0);
      object.scale.setScalar(place.size);
    });
  }

  /** Reflect whatever room this is in, metal included, and stand in front of it. */
  reflectRoom() {
    this.object.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m instanceof THREE.MeshStandardMaterial) m.envMap = null;
      if (m instanceof THREE.Material) taper(m);
    });
  }

  private dim = 0;
  /** How dark the room is: the laptop's screen takes over as the light. */
  evening(k: number) {
    this.dim = k;
    this.laptop.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
      if (m?.envMap) m.envMapIntensity = (m.userData.shine ??= m.envMapIntensity) * lerp(1, 0.2, k);
    });
  }

  /** A point on something lying on the desk, seen from the chair. */
  private onDesk(object: THREE.Object3D, x: number, y: number, z: number) {
    return this.root.worldToLocal(object.localToWorld(new THREE.Vector3(x, y, z)));
  }

  /** Seconds into the routine. */
  get position() { return this.clock % ROUTINE_SECONDS; }

  /** Move to a moment, arriving with the momentum it would really have. */
  seek(seconds: number) {
    const lead = 2.5;
    this.clock = seconds - lead + ROUTINE_SECONDS;
    this.springs.chair.x = behaviours[this.behaviour](this.clock).chair ?? 0;
    this.springs.chair.v = 0;
    for (let i = 0; i < lead / FIXED; i++) this.step(FIXED);
    this.blink = 0;
    this.apply(0);
  }

  /** Jump to a representative still, for reduced motion. */
  /** Paused, and any turn by hand has come to rest. */
  get frozen() { return this.paused && Math.abs(this.drag - this.dragSpring.x) < 0.001; }

  settle() {
    this.clock = 0;
    for (let i = 0; i < 200; i++) this.step(FIXED);
    this.apply(0);
  }

  update(dt: number) {
    if (this.paused) {
      this.dragSpring.step(this.drag, Math.min(dt, 0.03), 9, 0.85);
      this.apply(0);
      return;
    }
    this.backlog = Math.min(this.backlog + dt, 0.1);
    while (this.backlog >= FIXED) {
      this.step(FIXED);
      this.backlog -= FIXED;
    }
    this.apply(dt);
  }

  private step(dt: number) {
    const { tempo, expressiveness } = this.spec;
    this.clock += dt * (this.behaviour === 'routine' || this.behaviour === 'desk' ? 1 : tempo);
    this.time += dt;
    const target = { ...restPose, ...behaviours[this.behaviour](this.clock) };
    for (const key of Object.keys(this.springs) as (keyof Pose)[]) {
      let goal = target[key];
      let stiffness = 7;
      if (key.startsWith('head')) { goal *= expressiveness; stiffness = 7.5; }
      else if (key.startsWith('lean')) stiffness = 4.8;
      else if (key.startsWith('gaze')) stiffness = 20;
      else if (key.startsWith('left') || key.startsWith('right')) stiffness = 17;
      else if (key === 'chair') stiffness = 9;
      else if (key === 'reachL' || key === 'reachR' || key === 'toHead' || key === 'chin') stiffness = 13;
      else if (key === 'book' || key === 'laptop' || key === 'open') stiffness = 12;
      else if (key === 'pencil') stiffness = 22;
      this.pose[key] = this.springs[key].step(goal, dt, stiffness * tempo);
    }
    this.dragSpring.step(this.drag, dt, 9, 0.85);

    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 1;
      this.blinks++;
      // Uneven gaps with the odd double blink.
      this.nextBlink = this.blinks % 4 === 0 ? 0.32 : this.spec.blinkEvery * (0.7 + 0.6 * Math.abs(Math.sin(this.blinks * 12.9)));
    }
    this.blink = Math.max(0, this.blink - dt / 0.19);
  }

  /** Move a prop between its pocket and the lap along an arc that clears the knees. */
  private carry(object: THREE.Object3D, amount: number, pocket: 0 | 1, lap: THREE.Vector3, tilt: number) {
    const k = clamp01(amount), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
    if (!this.spec.pencilHome || !this.onStool) {
      object.visible = k > 0.05;
      object.scale.setScalar(Math.max(0.001, k));
      object.position.copy(lap);
      object.quaternion.copy(flat);
      return;
    }
    // Lift out first, turn once clear.
    object.visible = true;
    object.scale.setScalar(1);
    const home = stowed[pocket], turn = THREE.MathUtils.smoothstep(k, 0.2, 0.95), arc = Math.sin(Math.PI * k);
    object.position.copy(home.at).lerp(lap, THREE.MathUtils.smoothstep(k, 0.12, 1));
    object.position.y += arc * 0.2;
    object.position.z += arc * 0.16;
    object.position.x += Math.sign(home.at.x) * arc * 0.05;
    object.quaternion.copy(home.turn).slerp(flat, turn);
  }

  /** Where a hand holds a prop: by its top edge in the pocket, by its side on the lap. */
  private grip(object: THREE.Object3D, amount: number, side: number) {
    const k = clamp01(amount);
    return new THREE.Vector3(lerp(0.06, side * 0.28, k), side * 0.02 * (1 - k), lerp(0.2, 0.02, k)).applyQuaternion(object.quaternion).add(object.position);
  }

  /** Bend an arm round the body. Sixteen points along it are each pushed clear, and the bend is shared by the joints that shape them. */
  private goRound(points: THREE.Vector3[], keep: number) {
    const { spec, parts, root } = this; if (!spec.solids) return;
    const p = new THREE.Vector3(), q = new THREE.Vector3(), centre = new THREE.Vector3();
    for (let pass = 0; pass < 5; pass++) for (let i = 3; i <= 10; i++) {
      const t = i / 10, u = 1 - t, w = [0, 3 * u * u * t, 3 * u * t * t, t * t * t * keep], sum = w[1] ** 2 + w[2] ** 2 + w[3] ** 2; if (sum < 1e-4) continue;
      p.set(0, 0, 0).addScaledVector(points[0], u * u * u).addScaledVector(points[1], w[1]).addScaledVector(points[2], w[2]).addScaledVector(points[3], t * t * t);
      for (const { part, at, r } of spec.solids) {
        const room = (spec.arm.radius(t) + 0.026) * THREE.MathUtils.smoothstep(t, 0.15, 0.5), body = parts[part]; centre.set(...at);
        q.copy(p); root.localToWorld(q); body.worldToLocal(q); q.sub(centre); q.set(q.x / (r[0] + room), q.y / (r[1] + room), q.z / (r[2] + room));
        const l = q.length(); if (l >= 1 || l < 1e-3) continue;
        q.multiplyScalar(1 / l); q.set(q.x * (r[0] + room), q.y * (r[1] + room), q.z * (r[2] + room)).add(centre); body.localToWorld(q); root.worldToLocal(q); q.sub(p);
        for (let j = 1; j < 4; j++) points[j].addScaledVector(q, (w[j] / sum) * 0.8);
        p.addScaledVector(q, 0.8);
      }
    }
  }

  private apply(dt: number) {
    const { spec, pose: p, parts, root } = this;
    const { torso, head } = parts;
    root.rotation.y = p.chair + this.dragSpring.x;

    const breath = Math.sin(this.time * 1.75 * spec.tempo);
    torso.rotation.set(p.leanX, 0, p.leanZ);
    torso.scale.set(1 + breath * 0.007, 1 + breath * 0.012, 1 + breath * 0.012);
    head.rotation.set(p.headX - breath * 0.012, p.headY, p.headZ, 'YXZ');

    const lid = Math.sin(Math.min(1, this.blink) * Math.PI);
    for (const eye of parts.eyes) eye.set(p.gazeX, p.gazeY, lid);

    const [lapY, lapZ] = spec.lap;
    if (!this.desk) this.carry(this.book, p.book, 0, new THREE.Vector3(0.02, lapY + 0.02, lapZ + 0.02), -0.62);
    const { group: laptop, lid: screen, glow } = this.laptop;
    if (!this.desk) this.carry(laptop, p.laptop, 1, new THREE.Vector3(0, lapY, lapZ), 0);
    const lidOpen = this.desk ? 1 : clamp01(p.open);
    screen.rotation.x = lerp(-Math.PI / 2, 0.3, lidOpen);
    glow.intensity = lerp(0.2, 0.7, this.dim) * lidOpen;
    // Hands come off the desk once the chair turns away from it.
    const angle = root.rotation.y, away = THREE.MathUtils.smoothstep(Math.abs(angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))), 0.34, 0.8);

    root.updateWorldMatrix(true, true);
    const [hx, hy, hz] = spec.hand;
    const work = Math.max(p.book, p.laptop);
    [1, -1].forEach((side, i) => {
      const [q0, q1, q2, q3] = this.arms[i].points;
      const left = side === 1;
      torso.localToWorld(q0.set(spec.shoulder[0] * side, spec.shoulder[1], spec.shoulder[2]));
      root.worldToLocal(q0);
      q3.set(
        side * hx + (left ? p.leftX : p.rightX + 0.03 * p.book),
        lerp(hy, lapY + 0.05, work) + (left ? p.leftY : p.rightY),
        lerp(hz, lapZ - 0.03, work) + (left ? p.leftZ : p.rightZ),
      );
      if (this.desk) {
        q3.set(side * 0.24, 0.4, 0.5).lerp(this.onDesk(laptop, side * 0.13, 0.075, -0.09), 1 - away);
        if (!left) q3.lerp(this.onDesk(this.book, -0.1, 0.11, -0.08), clamp01(p.book) * (1 - away));
        q3.x += left ? p.leftX : p.rightX;
        q3.y += left ? p.leftY : p.rightY;
        q3.z += left ? p.leftZ : p.rightZ;
      } else if (left) q3.lerp(this.grip(this.book, p.book, 1), clamp01(p.reachL));
      else q3.lerp(this.grip(this.laptop.group, p.laptop, -1), clamp01(p.reachR));
      if (!left && spec.pencilHome && p.toHead > 0.001) {
        const [x, y, z] = spec.pencilHome.at, [ox, oy, oz] = spec.pencilHome.out ?? [0, 0, 0.5];
        q3.lerp(root.worldToLocal(head.localToWorld(new THREE.Vector3(x + ox * 0.1, y + oy * 0.1, z + oz * 0.1))), clamp01(p.toHead));
      }
      if (!left && p.chin > 0.001) {
        const chin = new THREE.Vector3(...spec.chin);
        root.worldToLocal(head.localToWorld(chin));
        q3.lerp(chin, p.chin);
      }
      // Slack in the arm goes to the elbow: out, down and slightly back.
      const slack = Math.sqrt(Math.max(0.0004, spec.arm.length ** 2 - q0.distanceToSquared(q3))) * 0.55;
      const elbow = new THREE.Vector3(side * 0.62, -0.75, 0.12).multiplyScalar(slack);
      q1.copy(q0).lerp(q3, 0.3).add(elbow);
      q2.copy(q0).lerp(q3, 0.72).addScaledVector(elbow, 0.75);
      this.goRound(this.arms[i].points, 1);
      this.arms[i].update();
      // The thumb sits on the inside of the paw and closes over whatever it holds.
      if (this.thumbs[i]) {
        const along = q3.clone().sub(q2).normalize(), inside = new THREE.Vector3(-side, 0.25, 0.75); inside.addScaledVector(along, -inside.dot(along)).normalize();
        const hold = left ? 0 : clamp01(p.pencil), thumb = this.thumbs[i];
        thumb.position.copy(q3).addScaledVector(along, -0.085).addScaledVector(inside, 0.082 + 0.012 * hold);
        thumb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().multiplyScalar(0.85).addScaledVector(inside, 0.55 - 0.35 * hold).normalize());
      }
      if (parts.press) for (let k = 0; k < 7; k++) {
        const t = 0.22 + k * 0.125, u = 1 - t, ball = parts.press.value[i * 7 + k], c = new THREE.Vector3().addScaledVector(q0, u * u * u).addScaledVector(q1, 3 * u * u * t).addScaledVector(q2, 3 * u * t * t).addScaledVector(q3, t * t * t);
        root.localToWorld(c); ball.set(c.x, c.y, c.z, spec.arm.radius(t));
      }

      const [l0, l1, l2, l3] = this.legs[i].points;
      const [px, py, pz] = spec.hip;
      const swing = p.legs * 0.1 * (0.6 + 0.4 * side), reach = spec.leg.length;
      l0.set(px * side, py, pz);
      l1.set(px * side * 1.15, py + 0.05, pz + reach * 0.42);
      l2.set(px * side * 1.3, py + 0.02, pz + reach * 0.62 + swing * 0.3);
      l3.set(px * side * 1.32, py - reach * 0.46, pz + reach * 0.58 + swing);
      this.legs[i].update();
    });

    const hand = this.arms[1].points[3], held = clamp01(p.pencil), { pencil } = this;
    // Laid against the front of the paw, under the thumb, with its point on the paper.
    pencil.position.set(hand.x + 0.005, hand.y + (this.desk ? 0.036 : 0.05), hand.z + 0.108);
    pencil.rotation.set(-0.3, 0, -0.5 + p.rightX * 1.2);
    pencil.scale.setScalar(0.72);
    if (spec.pencilHome) {
      const { at, turn } = spec.pencilHome;
      const home = root.worldToLocal(head.localToWorld(new THREE.Vector3(...at)));
      const facing = root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(head.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)));
      pencil.position.lerpVectors(home, pencil.position.clone(), held);
      pencil.quaternion.copy(facing.slerp(pencil.quaternion, held));
    } else {
      pencil.visible = held > 0.05;
      pencil.scale.setScalar(Math.max(0.001, held * 0.72));
    }

    parts.follow({
      pose: p, time: this.time, dt: Math.min(dt, 0.05),
      headVX: this.springs.headX.v + this.springs.leanX.v,
      headVY: this.springs.headY.v + this.springs.chair.v + this.dragSpring.v,
      headVZ: this.springs.headZ.v + this.springs.leanZ.v,
    });
  }
}
