import * as THREE from "three";
import { EYE, WATER_LEVEL, WORLD_RADIUS, findSpot, heightAt, mulberry32 } from "./world";
import { SOUND_SPEED } from "./ballistics";

/* ───────────────────────── zona tembak ───────────────────────── */

export type Zone = "head" | "vital" | "neck" | "body" | "leg";

export const ZONE_INFO: Record<
  Zone,
  { label: string; title: string; dmg: number; mult: number; bleed: number; prio: number }
> = {
  head: { label: "Kepala", title: "TEMBAKAN KEPALA", dmg: 1000, mult: 2.0, bleed: 0, prio: 5 },
  vital: { label: "Jantung–Paru", title: "JANTUNG–PARU", dmg: 220, mult: 1.6, bleed: 30, prio: 4 },
  neck: { label: "Leher", title: "TEMBAKAN LEHER", dmg: 130, mult: 1.3, bleed: 25, prio: 3 },
  body: { label: "Badan", title: "TEMBAKAN BADAN", dmg: 55, mult: 0.7, bleed: 9, prio: 2 },
  leg: { label: "Kaki", title: "TEMBAKAN KAKI", dmg: 25, mult: 0.4, bleed: 2.5, prio: 1 },
};

/* ───────────────────────── spesies ───────────────────────── */

export interface SpeciesSpec {
  id: string;
  name: string;
  points: number;
  hp: number;
  walk: number;
  run: number;
  bodyLen: number;
  bodyR: number;
  bodyW: number;
  legLen: number;
  legR: number;
  neckLen: number;
  neckR: number;
  neckIdle: number;
  neckAlert: number;
  neckGraze: number;
  headLen: number;
  headR: number;
  color: number;
  dark: number;
  light: number;
  ear: number;
  tail: "deer" | "boar" | "wolf" | "bear";
  antlers?: boolean;
  tusks?: boolean;
  hump?: boolean;
  scale: [number, number];
}

const DEER: SpeciesSpec = {
  id: "rusa_jantan",
  name: "Rusa Jantan",
  points: 320,
  hp: 100,
  walk: 1.3,
  run: 13,
  bodyLen: 1.3,
  bodyR: 0.27,
  bodyW: 0.82,
  legLen: 0.8,
  legR: 0.05,
  neckLen: 0.6,
  neckR: 0.1,
  neckIdle: 0.75,
  neckAlert: 0.35,
  neckGraze: 2.35,
  headLen: 0.3,
  headR: 0.115,
  color: 0x9a6a3c,
  dark: 0x4a3220,
  light: 0xe8dcc0,
  ear: 0.14,
  tail: "deer",
  antlers: true,
  scale: [1.02, 1.14],
};

export const SPECIES: Record<string, SpeciesSpec> = {
  rusa_jantan: DEER,
  rusa_betina: {
    ...DEER,
    id: "rusa_betina",
    name: "Rusa Betina",
    points: 220,
    hp: 90,
    color: 0xa97a4a,
    antlers: false,
    scale: [0.86, 0.96],
  },
  babi: {
    id: "babi",
    name: "Babi Hutan",
    points: 260,
    hp: 95,
    walk: 1.1,
    run: 10.5,
    bodyLen: 1.15,
    bodyR: 0.3,
    bodyW: 0.8,
    legLen: 0.4,
    legR: 0.055,
    neckLen: 0.16,
    neckR: 0.2,
    neckIdle: 1.25,
    neckAlert: 1.0,
    neckGraze: 1.75,
    headLen: 0.36,
    headR: 0.17,
    color: 0x3d3029,
    dark: 0x211a16,
    light: 0xd9d2c0,
    ear: 0.1,
    tail: "boar",
    tusks: true,
    scale: [0.9, 1.1],
  },
  serigala: {
    id: "serigala",
    name: "Serigala",
    points: 380,
    hp: 75,
    walk: 1.6,
    run: 14,
    bodyLen: 1.05,
    bodyR: 0.19,
    bodyW: 0.8,
    legLen: 0.52,
    legR: 0.04,
    neckLen: 0.28,
    neckR: 0.1,
    neckIdle: 1.0,
    neckAlert: 0.6,
    neckGraze: 1.9,
    headLen: 0.24,
    headR: 0.11,
    color: 0x8d8b85,
    dark: 0x45433f,
    light: 0xd8d5cc,
    ear: 0.11,
    tail: "wolf",
    scale: [0.95, 1.1],
  },
  beruang: {
    id: "beruang",
    name: "Beruang",
    points: 650,
    hp: 200,
    walk: 1.0,
    run: 9.5,
    bodyLen: 1.75,
    bodyR: 0.45,
    bodyW: 0.9,
    legLen: 0.55,
    legR: 0.11,
    neckLen: 0.25,
    neckR: 0.27,
    neckIdle: 1.2,
    neckAlert: 0.9,
    neckGraze: 1.8,
    headLen: 0.34,
    headR: 0.21,
    color: 0x4b3322,
    dark: 0x2a1c12,
    light: 0x7a5a3c,
    ear: 0.07,
    tail: "bear",
    hump: true,
    scale: [0.95, 1.12],
  },
};

const POPULATION: Record<string, number> = { rusa_jantan: 3, rusa_betina: 4, babi: 3, serigala: 2, beruang: 1 };

/* ───────────────────────── model ───────────────────────── */

const matCache = new Map<number, THREE.MeshStandardMaterial>();
function mat(color: number) {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true });
    matCache.set(color, m);
  }
  return m;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

function limb(
  parent: THREE.Object3D,
  from: THREE.Vector3,
  dir: THREE.Vector3,
  len: number,
  r0: number,
  r1: number,
  material: THREE.Material,
) {
  const d = dir.clone().normalize();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 5), material);
  m.position.copy(from).addScaledVector(d, len / 2);
  m.quaternion.setFromUnitVectors(Y_AXIS, d);
  parent.add(m);
  return from.clone().addScaledVector(d, len);
}

interface ZoneShape {
  zone: Zone;
  a: THREE.Object3D;
  b: THREE.Object3D | null;
  r: number;
  wa: THREE.Vector3;
  wb: THREE.Vector3;
}

function marker(parent: THREE.Object3D, x: number, y: number, z: number) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function buildModel(s: SpeciesSpec) {
  const root = new THREE.Group();
  root.rotation.order = "YXZ";
  const M = mat(s.color);
  const D = mat(s.dark);
  const L = mat(s.light);
  const zones: ZoneShape[] = [];
  const addZone = (zone: Zone, a: THREE.Object3D, b: THREE.Object3D | null, r: number) =>
    zones.push({ zone, a, b, r, wa: new THREE.Vector3(), wb: new THREE.Vector3() });

  // ── badan
  const bodyY = s.legLen + s.bodyR * 0.85;
  const body = new THREE.Group();
  body.position.y = bodyY;
  root.add(body);
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(s.bodyR, Math.max(0.02, s.bodyLen - 2 * s.bodyR), 3, 8).rotateX(Math.PI / 2),
    M,
  );
  torso.scale.x = s.bodyW;
  body.add(torso);
  const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(s.bodyR * 1.1, 1), M);
  chest.position.set(0, -0.02, s.bodyLen * 0.24);
  chest.scale.x = s.bodyW;
  body.add(chest);
  const rump = new THREE.Mesh(new THREE.IcosahedronGeometry(s.bodyR * 1.04, 1), M);
  rump.position.set(0, 0.02, -s.bodyLen * 0.27);
  rump.scale.x = s.bodyW;
  body.add(rump);
  if (s.hump) {
    const hump = new THREE.Mesh(new THREE.IcosahedronGeometry(s.bodyR * 0.62, 1), M);
    hump.position.set(0, s.bodyR * 0.58, s.bodyLen * 0.2);
    body.add(hump);
  }
  if (s.tusks) {
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, s.bodyLen * 0.7), D);
    mane.position.set(0, s.bodyR * 0.96, 0.08);
    body.add(mane);
  }

  // ── ekor
  const tail = new THREE.Group();
  tail.position.set(0, s.bodyR * 0.45, -s.bodyLen / 2 + 0.02);
  body.add(tail);
  if (s.tail === "deer") {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 5), L);
    t.position.set(0, 0.02, -0.05);
    t.rotation.x = -2.3;
    tail.add(t);
    const patch = new THREE.Mesh(new THREE.IcosahedronGeometry(s.bodyR * 0.55, 0), L);
    patch.position.set(0, -s.bodyR * 0.35, 0.05);
    patch.scale.set(0.8, 1, 0.5);
    tail.add(patch);
  } else if (s.tail === "wolf") {
    limb(tail, new THREE.Vector3(), new THREE.Vector3(0, -0.75, -0.65), 0.46, 0.035, 0.065, M);
  } else if (s.tail === "boar") {
    limb(tail, new THREE.Vector3(), new THREE.Vector3(0, -0.6, -0.8), 0.16, 0.02, 0.012, D);
  } else {
    const t = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), M);
    tail.add(t);
  }

  // ── leher & kepala
  const neck = new THREE.Group();
  neck.position.set(0, s.bodyR * 0.35, s.bodyLen / 2 - s.bodyR * 0.55);
  body.add(neck);
  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(s.neckR * 0.82, s.neckR * 1.25, s.neckLen + s.neckR, 6).translate(0, s.neckLen / 2, 0),
    M,
  );
  neck.add(neckMesh);
  const head = new THREE.Group();
  head.position.y = s.neckLen;
  neck.add(head);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(s.headR, 1), M);
  skull.position.set(0, s.headR * 0.12, 0);
  head.add(skull);
  const snout = new THREE.Mesh(
    new THREE.CylinderGeometry(s.headR * 0.45, s.headR * 0.85, s.headLen, 6).rotateX(Math.PI / 2),
    M,
  );
  snout.position.set(0, -s.headR * 0.12, s.headR * 0.3 + s.headLen / 2);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.IcosahedronGeometry(s.headR * 0.42, 0), D);
  nose.position.set(0, -s.headR * 0.12, s.headR * 0.3 + s.headLen);
  head.add(nose);
  const ears: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(s.headR * 0.36, s.ear, 4), s.tail === "bear" ? M : D);
    ear.position.set(side * s.headR * 0.72, s.headR * 0.85, -s.headR * 0.25);
    ear.rotation.z = -side * 0.55;
    head.add(ear);
    ears.push(ear);
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(s.headR * 0.13, 0), mat(0x0c0a08));
    eye.position.set(side * s.headR * 0.74, s.headR * 0.32, s.headR * 0.42);
    head.add(eye);
    if (s.tusks) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 4), L);
      tusk.position.set(side * s.headR * 0.42, -s.headR * 0.05, s.headR * 0.3 + s.headLen * 0.72);
      tusk.rotation.z = -side * 0.4;
      head.add(tusk);
    }
    if (s.antlers) {
      const bone = mat(0xcdbb96);
      const base = new THREE.Vector3(side * s.headR * 0.45, s.headR * 0.85, -s.headR * 0.3);
      const p1 = limb(head, base, new THREE.Vector3(side * 0.42, 0.85, -0.32), 0.22, 0.022, 0.019, bone);
      limb(head, p1, new THREE.Vector3(side * 0.15, 0.55, 0.8), 0.2, 0.015, 0.006, bone);
      const p2 = limb(head, p1, new THREE.Vector3(side * 0.5, 0.82, -0.15), 0.22, 0.019, 0.016, bone);
      limb(head, p2, new THREE.Vector3(side * 0.3, 0.7, 0.6), 0.2, 0.013, 0.005, bone);
      const p3 = limb(head, p2, new THREE.Vector3(side * 0.35, 0.9, 0.1), 0.2, 0.016, 0.012, bone);
      limb(head, p3, new THREE.Vector3(side * 0.7, 0.6, -0.2), 0.17, 0.011, 0.004, bone);
      limb(head, p3, new THREE.Vector3(-side * 0.15, 0.95, 0.15), 0.19, 0.011, 0.004, bone);
    }
  }

  // ── kaki
  const legTop = s.legLen + s.bodyR * 0.35;
  const legs: THREE.Group[] = [];
  const zF = s.bodyLen * 0.34;
  const zB = -s.bodyLen * 0.36;
  const xo = s.bodyR * s.bodyW * 0.6;
  for (const [lx, lz] of [
    [-xo, zF],
    [xo, zF],
    [-xo, zB],
    [xo, zB],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(lx, legTop, lz);
    root.add(pivot);
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(s.legR * 2.1, s.legR * 1.15, legTop * 0.55, 6).translate(0, -legTop * 0.275, 0),
      M,
    );
    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(s.legR * 1.1, s.legR * 0.85, legTop * 0.42, 5).translate(0, -legTop * 0.75, 0),
      s.tail === "deer" || s.tail === "wolf" ? M : D,
    );
    const hoof = new THREE.Mesh(
      new THREE.CylinderGeometry(s.legR * 0.95, s.legR * 1.15, legTop * 0.07, 5).translate(0, -legTop * 0.965, 0),
      D,
    );
    pivot.add(thigh, shin, hoof);
    legs.push(pivot);
    addZone("leg", pivot, marker(pivot, 0, -legTop, 0), s.legR * 1.7);
  }

  // ── zona tembak (mengikuti animasi karena menempel pada tulangnya)
  addZone(
    "head",
    marker(head, 0, s.headR * 0.1, 0),
    marker(head, 0, -s.headR * 0.1, s.headR * 0.3 + s.headLen * 0.6),
    s.headR * 0.92,
  );
  addZone("neck", marker(neck, 0, s.neckR * 0.6, 0), marker(neck, 0, s.neckLen, 0), s.neckR * 1.1);
  addZone("vital", marker(body, 0, -s.bodyR * 0.2, s.bodyLen * 0.22), null, s.bodyR * 0.6);
  addZone(
    "body",
    marker(body, 0, 0, -(s.bodyLen / 2 - s.bodyR)),
    marker(body, 0, 0, s.bodyLen / 2 - s.bodyR),
    s.bodyR * 1.05,
  );

  return { root, body, neck, head, legs, tail, ears, zones, bodyY };
}

/* ───────────────────────── matematika ruas ───────────────────────── */

let _segS = 0;
/** Jarak kuadrat terdekat antara dua ruas garis; `_segS` = parameter di ruas pertama. */
function segSegD2(
  p1: THREE.Vector3,
  q1: THREE.Vector3,
  p2: THREE.Vector3,
  q2: THREE.Vector3,
): number {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  const EPS = 1e-10;
  let s = 0;
  let t = 0;
  if (a <= EPS && e <= EPS) {
    s = t = 0;
  } else if (a <= EPS) {
    t = Math.min(1, Math.max(0, f / e));
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= EPS) {
      s = Math.min(1, Math.max(0, -c / a));
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom > EPS ? Math.min(1, Math.max(0, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - c) / a));
      }
    }
  }
  const cx = rx + d1x * s - d2x * t;
  const cy = ry + d1y * s - d2y * t;
  const cz = rz + d1z * s - d2z * t;
  _segS = s;
  return cx * cx + cy * cy + cz * cz;
}

function pointSegD2(c: THREE.Vector3, p0: THREE.Vector3, p1: THREE.Vector3) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const l2 = dx * dx + dy * dy + dz * dz;
  let t = l2 > 0 ? ((c.x - p0.x) * dx + (c.y - p0.y) * dy + (c.z - p0.z) * dz) / l2 : 0;
  t = Math.min(1, Math.max(0, t));
  const x = p0.x + dx * t - c.x, y = p0.y + dy * t - c.y, z = p0.z + dz * t - c.z;
  return x * x + y * y + z * z;
}

const angDiff = (to: number, from: number) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/* ───────────────────────── Animal ───────────────────────── */

export type AnimalState = "graze" | "walk" | "alert" | "flee";
const STATE_LABEL: Record<AnimalState, string> = {
  graze: "Merumput",
  walk: "Berjalan",
  alert: "Waspada",
  flee: "Kabur",
};

export interface Hit {
  animal: Animal;
  zone: Zone;
  point: THREE.Vector3;
}

let nextId = 1;
const _ext = new THREE.Vector3();

export class Animal {
  id = nextId++;
  spec: SpeciesSpec;
  root: THREE.Group;
  shadow: THREE.Mesh;
  scale: number;
  x: number;
  z: number;
  y = 0;
  yaw: number;
  speed = 0;
  state: AnimalState = "graze";
  stateT = 0;
  stateDur = 5;
  home: { x: number; z: number };
  target: { x: number; z: number };
  hp: number;
  bleed = 0;
  lame = false;
  dead = false;
  deadT = 0;
  removed = false;
  bledOut = false;
  awarded = false;
  hearAt: number | null = null;
  lastHit: { zone: Zone; dist: number } | null = null;
  center = new THREE.Vector3();
  boundR: number;

  private parts: ReturnType<typeof buildModel>;
  private rng: () => number;
  private phase = 0;
  private neckA: number;
  private headA = 0.25;
  private legAmp = 0;
  private pitch = 0;
  private rollDir = 1;
  private lookUp = 0;
  private nextLook = 5;
  private fleeAfter = false;
  private fleeYaw = 0;
  private walkMul = 1;
  private avoidT = 0;
  private side: number;
  private legFold = [0, 0, 0, 0];

  constructor(spec: SpeciesSpec, x: number, z: number, rng: () => number, shadowGeo: THREE.BufferGeometry, shadowMat: THREE.Material) {
    this.spec = spec;
    this.rng = rng;
    this.parts = buildModel(spec);
    this.root = this.parts.root;
    this.scale = spec.scale[0] + rng() * (spec.scale[1] - spec.scale[0]);
    this.root.scale.setScalar(this.scale);
    this.x = x;
    this.z = z;
    this.yaw = rng() * Math.PI * 2;
    this.home = { x, z };
    this.target = { x, z };
    this.hp = spec.hp;
    this.neckA = spec.neckIdle;
    this.side = rng() < 0.5 ? -1 : 1;
    this.stateDur = 3 + rng() * 12;
    this.phase = rng() * 6;
    this.boundR = (spec.bodyLen * 0.5 + spec.neckLen + spec.headLen + spec.headR + 0.25) * this.scale;
    this.shadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadow.scale.set(spec.bodyR * 2.6 * this.scale, 1, spec.bodyLen * 0.75 * this.scale);
    this.shadow.renderOrder = 1;
    this.legFold = [rng() * 0.8 - 0.4, rng() * 0.8 - 0.4, rng() * 0.8 - 0.4, rng() * 0.8 - 0.4];
    this.update(0);
  }

  get name() {
    return this.spec.name;
  }
  get stateLabel() {
    if (this.dead) return "Tumbang";
    const base = STATE_LABEL[this.state];
    return this.bleed > 0 ? `${base} · terluka` : base;
  }

  /* ── perilaku ── */

  private startGraze() {
    this.state = "graze";
    this.stateT = 0;
    this.stateDur = 6 + this.rng() * 14;
    this.walkMul = 1;
  }

  private startWalk() {
    this.state = "walk";
    this.stateT = 0;
    this.stateDur = 30;
    for (let i = 0; i < 8; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = 6 + this.rng() * 24;
      const tx = this.home.x + Math.sin(a) * r;
      const tz = this.home.z + Math.cos(a) * r;
      const tr = Math.hypot(tx, tz);
      if (heightAt(tx, tz) > WATER_LEVEL + 0.9 && tr > 58 && tr < 350) {
        this.target = { x: tx, z: tz };
        return;
      }
    }
    this.target = { x: this.home.x, z: this.home.z };
  }

  /** Mulai berjalan menuju titik tertentu (dipakai saat hewan baru masuk peta). */
  walkTo(x: number, z: number, mul = 1.5) {
    this.home = { x, z };
    this.target = { x, z };
    this.state = "walk";
    this.stateT = 0;
    this.stateDur = 180;
    this.walkMul = mul;
  }

  private startFlee(dur?: number) {
    this.state = "flee";
    this.stateT = 0;
    this.stateDur = dur ?? 7 + this.rng() * 5;
    this.fleeYaw = Math.atan2(this.x - EYE.x, this.z - EYE.z) + (this.rng() - 0.5) * 1.3;
  }

  /** Bunyi letusan sampai ke telinga hewan ini. */
  private hear() {
    if (this.dead) return;
    if (this.state === "flee") {
      this.stateDur += 2;
      return;
    }
    const d = Math.hypot(this.x - EYE.x, this.z - EYE.z);
    const willFlee = d < 330 || this.rng() < 0.4;
    this.state = "alert";
    this.stateT = 0;
    this.stateDur = willFlee ? 0.25 + this.rng() * 0.5 : 3 + this.rng() * 3;
    this.fleeAfter = willFlee;
  }

  /** Peluru mendesing dekat sekali → langsung kabur. */
  scare() {
    if (!this.dead && this.state !== "flee") this.startFlee();
  }

  /** Terapkan luka. true bila langsung tumbang. */
  damage(zone: Zone, dist: number): boolean {
    const info = ZONE_INFO[zone];
    this.hp -= info.dmg;
    this.bleed += info.bleed;
    if (zone === "leg") this.lame = true;
    this.lastHit = { zone, dist };
    if (this.hp <= 0) {
      this.die();
      return true;
    }
    this.startFlee(12 + this.rng() * 5);
    return false;
  }

  private die() {
    this.dead = true;
    this.deadT = 0;
    this.rollDir = this.rng() < 0.5 ? -1 : 1;
  }

  /* ── simulasi per frame ── */

  update(dt: number, time = 0) {
    if (this.removed) return;
    const s = this.spec;
    const P = this.parts;

    if (this.dead) {
      this.deadT += dt;
      const k = Math.min(1, this.deadT / 0.8);
      const e = 1 - (1 - k) * (1 - k);
      this.speed = damp(this.speed, 0, 4, dt);
      this.x += Math.sin(this.yaw) * this.speed * dt;
      this.z += Math.cos(this.yaw) * this.speed * dt;
      this.y = heightAt(this.x, this.z);
      let y = this.y + e * s.bodyR * s.bodyW * 0.75 * this.scale;
      if (this.deadT > 28) y -= (this.deadT - 28) * 0.3;
      if (this.deadT > 33) this.removed = true;
      this.root.position.set(this.x, y, this.z);
      this.root.rotation.set(this.pitch * (1 - e), this.yaw, this.rollDir * e * (Math.PI / 2 - 0.1));
      this.neckA = damp(this.neckA, 1.55, 5, dt);
      this.headA = damp(this.headA, 0.5, 5, dt);
      P.neck.rotation.x = this.neckA;
      P.head.rotation.x = this.headA - this.neckA;
      for (let i = 0; i < 4; i++) P.legs[i].rotation.x = damp(P.legs[i].rotation.x, this.legFold[i], 5, dt);
      P.body.position.y = P.bodyY;
      P.body.rotation.x = 0;
      this.finish();
      return;
    }

    if (this.bleed > 0) {
      this.hp -= this.bleed * dt;
      if (this.hp <= 0) {
        this.bledOut = true;
        this.die();
        return;
      }
    }
    if (this.hearAt !== null && time >= this.hearAt) {
      this.hearAt = null;
      this.hear();
    }

    this.stateT += dt;
    let targetSpeed = 0;
    let neckT = s.neckIdle;
    let headT = 0.25;
    let turnTo: number | null = null;
    let turnRate = 1.6;

    switch (this.state) {
      case "graze": {
        this.lookUp -= dt;
        if (this.lookUp < -this.nextLook) {
          this.lookUp = 1 + this.rng() * 2.2;
          this.nextLook = 4 + this.rng() * 9;
        }
        const up = this.lookUp > 0;
        neckT = up ? s.neckAlert + 0.15 : s.neckGraze;
        headT = up ? 0.15 : 1.15;
        if (this.stateT > this.stateDur) this.startWalk();
        break;
      }
      case "walk": {
        targetSpeed = s.walk * this.walkMul * (this.lame ? 0.6 : 1);
        const dx = this.target.x - this.x;
        const dz = this.target.z - this.z;
        turnTo = Math.atan2(dx, dz);
        if (dx * dx + dz * dz < 4 || this.stateT > this.stateDur) this.startGraze();
        break;
      }
      case "alert": {
        neckT = s.neckAlert;
        headT = 0.05;
        if (this.stateT > this.stateDur) {
          if (this.fleeAfter) this.startFlee();
          else this.startGraze();
        }
        break;
      }
      case "flee": {
        targetSpeed = s.run * (this.lame ? 0.45 : 1) * (this.bleed > 0 ? 0.85 : 1);
        neckT = s.neckIdle + 0.2;
        headT = 0.15;
        turnTo = this.fleeYaw;
        turnRate = 3.4;
        const r = Math.hypot(this.x, this.z);
        if (r > WORLD_RADIUS + 45) {
          this.removed = true;
          return;
        }
        if (this.stateT > this.stateDur) {
          const spot = findSpot(this.rng, 110, 330, true, Math.atan2(this.x, this.z));
          if (spot) this.walkTo(spot.x, spot.z, 1.5);
          else this.startGraze();
        }
        break;
      }
    }

    // hindari air
    if (targetSpeed > 0) {
      const px = this.x + Math.sin(this.yaw) * 6;
      const pz = this.z + Math.cos(this.yaw) * 6;
      if (heightAt(px, pz) < WATER_LEVEL + 0.4) {
        this.avoidT = 0.5;
        if (this.state === "walk" && this.stateDur < 100) this.startWalk();
      }
      if (this.avoidT > 0) {
        this.avoidT -= dt;
        this.yaw += this.side * 2.4 * dt;
        if (this.state === "flee") this.fleeYaw = this.yaw;
      } else if (turnTo !== null) {
        const d = angDiff(turnTo, this.yaw);
        const m = turnRate * dt;
        this.yaw += Math.min(m, Math.max(-m, d));
      }
    }

    this.speed = damp(this.speed, targetSpeed, this.state === "flee" ? 3.5 : 2.2, dt);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.x += fx * this.speed * dt;
    this.z += fz * this.speed * dt;
    this.y = heightAt(this.x, this.z);
    const slope = Math.atan2(heightAt(this.x + fx * 0.6, this.z + fz * 0.6) - heightAt(this.x - fx * 0.6, this.z - fz * 0.6), 1.2);
    this.pitch = damp(this.pitch, -slope, 8, dt);
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(this.pitch, this.yaw, 0);

    // ── animasi
    const moving = this.speed > 0.15;
    const gallop = this.speed > s.walk * 2.4;
    this.phase += dt * (moving ? 3.2 + this.speed * (gallop ? 1.05 : 2.4) : 0);
    this.legAmp = damp(this.legAmp, moving ? (gallop ? 0.85 : 0.38) : 0, 8, dt);
    const ph = this.phase;
    const A = this.legAmp;
    const limp = this.lame ? 0.35 : 1;
    if (gallop) {
      P.legs[0].rotation.x = Math.sin(ph) * A;
      P.legs[1].rotation.x = Math.sin(ph + 0.55) * A;
      P.legs[2].rotation.x = Math.sin(ph + Math.PI) * A * limp;
      P.legs[3].rotation.x = Math.sin(ph + Math.PI + 0.55) * A;
      P.body.position.y = P.bodyY + Math.abs(Math.sin(ph)) * 0.07;
      P.body.rotation.x = Math.sin(ph + 0.6) * 0.07;
    } else {
      P.legs[0].rotation.x = Math.sin(ph) * A;
      P.legs[1].rotation.x = Math.sin(ph + Math.PI) * A;
      P.legs[2].rotation.x = Math.sin(ph + Math.PI) * A * limp;
      P.legs[3].rotation.x = Math.sin(ph) * A;
      P.body.position.y = P.bodyY + Math.abs(Math.sin(ph * 2)) * 0.012 * (A / 0.38);
      P.body.rotation.x = 0;
    }
    this.neckA = damp(this.neckA, neckT + (moving ? Math.sin(ph * 2) * 0.04 : 0), this.state === "alert" ? 12 : 3.2, dt);
    this.headA = damp(this.headA, headT, 4, dt);
    P.neck.rotation.x = this.neckA;
    P.head.rotation.x = this.headA - this.neckA;
    P.tail.rotation.y = Math.sin(time * 6 + this.id) * 0.25;
    P.ears[0].rotation.x = Math.sin(time * 1.7 + this.id * 2) > 0.92 ? -0.5 : 0;

    this.finish();
  }

  private finish() {
    this.root.updateMatrixWorld(true);
    for (const z of this.parts.zones) {
      z.wa.setFromMatrixPosition(z.a.matrixWorld);
      if (z.b) z.wb.setFromMatrixPosition(z.b.matrixWorld);
      else z.wb.copy(z.wa);
    }
    const bz = this.parts.zones[this.parts.zones.length - 1];
    this.center.copy(bz.wa).add(bz.wb).multiplyScalar(0.5);
    this.shadow.position.set(this.x, this.y + 0.06, this.z);
    this.shadow.rotation.y = this.yaw;
    this.shadow.visible = !(this.dead && this.deadT > 28);
  }

  /** Uji ruas peluru terhadap seluruh zona tubuh. */
  testZones(p0: THREE.Vector3, p1: THREE.Vector3): { zone: Zone; point: THREE.Vector3 } | null {
    const zones = this.parts.zones;
    let touched = false;
    for (const z of zones) {
      const r = z.r * this.scale;
      if (segSegD2(p0, p1, z.wa, z.wb) <= r * r) {
        touched = true;
        break;
      }
    }
    if (!touched) return null;
    // Peluru menembus: perpanjang lintasan ke dalam tubuh, lalu pilih organ
    // paling vital yang dilewati.
    const len = p0.distanceTo(p1);
    const ext = this.spec.bodyR * 2.2 * this.scale + 0.25;
    _ext.copy(p1).sub(p0).multiplyScalar((len + ext) / (len || 1)).add(p0);
    let best: ZoneShape | null = null;
    let firstS = 1;
    for (const z of zones) {
      const r = z.r * this.scale;
      const d2 = segSegD2(p0, _ext, z.wa, z.wb);
      if (d2 > r * r) continue;
      const entry = Math.max(0, _segS - Math.sqrt(r * r - d2) / (len + ext));
      if (entry < firstS) firstS = entry;
      if (!best || ZONE_INFO[z.zone].prio > ZONE_INFO[best.zone].prio) best = z;
    }
    if (!best) return null;
    const point = new THREE.Vector3().copy(p0).lerp(_ext, firstS);
    return { zone: best.zone, point };
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
  }
}

/* ───────────────────────── pengelola populasi ───────────────────────── */

export class AnimalManager {
  animals: Animal[] = [];
  onBleedOut: ((a: Animal) => void) | null = null;
  /** jarak lewat terdekat peluru terakhir (untuk umpan balik "meleset") */
  nearMiss = { d: Infinity, name: "" };

  private scene: THREE.Scene;
  private rng = mulberry32(Math.floor(Math.random() * 1e9));
  private respawns: { id: string; at: number }[] = [];
  private time = 0;
  private shadowGeo = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
  private shadowMat = new THREE.MeshBasicMaterial({
    color: "#0d1408",
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.populate();
  }

  private add(id: string, x: number, z: number) {
    const a = new Animal(SPECIES[id], x, z, this.rng, this.shadowGeo, this.shadowMat);
    this.scene.add(a.root, a.shadow);
    this.animals.push(a);
    return a;
  }

  private populate() {
    const groups: string[][] = [
      ["rusa_jantan", "rusa_betina", "rusa_betina"],
      ["rusa_jantan", "rusa_betina", "rusa_betina"],
      ["rusa_jantan"],
      ["babi", "babi", "babi"],
      ["serigala", "serigala"],
      ["beruang"],
    ];
    groups.forEach((g, gi) => {
      const spot = findSpot(this.rng, gi === 2 ? 220 : 85, gi === 5 ? 260 : 310, true) ?? { x: 120 + gi * 20, z: 60 };
      g.forEach((id, i) => {
        const a = (i / g.length) * Math.PI * 2 + this.rng();
        const r = i === 0 ? 0 : 4 + this.rng() * 7;
        this.add(id, spot.x + Math.sin(a) * r, spot.z + Math.cos(a) * r);
      });
    });
  }

  reset() {
    for (const a of this.animals) this.remove(a);
    this.animals = [];
    this.respawns = [];
    this.populate();
  }

  private remove(a: Animal) {
    this.scene.remove(a.root, a.shadow);
    a.dispose();
  }

  /** Semua hewan akan mendengar letusan setelah bunyi merambat sampai ke mereka. */
  broadcastShot(time: number) {
    for (const a of this.animals) {
      if (a.dead) continue;
      const d = a.center.distanceTo(EYE);
      const at = time + d / SOUND_SPEED;
      a.hearAt = a.hearAt === null ? at : Math.min(a.hearAt, at);
    }
  }

  update(dt: number, time: number) {
    this.time = time;
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      a.update(dt, time);
      if (a.dead && a.bledOut && !a.awarded) {
        a.awarded = true;
        this.onBleedOut?.(a);
      }
      if (a.removed) {
        this.remove(a);
        this.animals.splice(i, 1);
        this.respawns.push({ id: a.spec.id, at: time + 6 + this.rng() * 12 });
      }
    }
    // jaga populasi: hewan baru masuk dari tepi peta lalu berjalan ke padang
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      const r = this.respawns[i];
      if (time < r.at) continue;
      this.respawns.splice(i, 1);
      const alive = this.animals.filter((a) => a.spec.id === r.id && !a.dead).length;
      if (alive >= POPULATION[r.id]) continue;
      const home = findSpot(this.rng, 110, 310, true);
      if (!home) continue;
      const ang = Math.atan2(home.x, home.z) + (this.rng() - 0.5) * 0.5;
      const edge = findSpot(this.rng, WORLD_RADIUS - 30, WORLD_RADIUS - 5, false, ang) ?? home;
      const a = this.add(r.id, edge.x, edge.z);
      a.yaw = Math.atan2(home.x - edge.x, home.z - edge.z);
      a.walkTo(home.x, home.z, 1.7);
    }
  }

  hitTest(p0: THREE.Vector3, p1: THREE.Vector3, live: boolean): Hit | null {
    for (const a of this.animals) {
      if (a.dead || a.removed) continue;
      const d2 = pointSegD2(a.center, p0, p1);
      if (live && d2 < 36) {
        const d = Math.sqrt(d2);
        if (d < this.nearMiss.d) {
          this.nearMiss.d = d;
          this.nearMiss.name = a.name;
        }
      }
      if (d2 > a.boundR * a.boundR) {
        if (live && d2 < 20) a.scare();
        continue;
      }
      const h = a.testZones(p0, p1);
      if (h) return { animal: a, zone: h.zone, point: h.point };
      if (live) a.scare();
    }
    return null;
  }

  /** Untuk pengukur jarak: hewan terdekat yang tersentuh garis bidik. */
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { animal: Animal; dist: number } | null {
    let best: { animal: Animal; dist: number } | null = null;
    const a0 = new THREE.Vector3();
    const a1 = new THREE.Vector3();
    for (const a of this.animals) {
      if (a.removed) continue;
      const cx = a.center.x - origin.x, cy = a.center.y - origin.y, cz = a.center.z - origin.z;
      const t = cx * dir.x + cy * dir.y + cz * dir.z;
      if (t < 2 || t > maxDist) continue;
      const d2 = cx * cx + cy * cy + cz * cz - t * t;
      if (d2 > a.boundR * a.boundR) continue;
      a0.copy(origin).addScaledVector(dir, t - a.boundR);
      a1.copy(origin).addScaledVector(dir, t + a.boundR);
      if (!a.testZones(a0, a1)) continue;
      if (!best || t < best.dist) best = { animal: a, dist: t };
    }
    return best;
  }

  get clock() {
    return this.time;
  }
}
