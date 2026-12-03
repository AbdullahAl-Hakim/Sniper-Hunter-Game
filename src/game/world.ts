import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const WATER_LEVEL = -4.4;
export const WORLD_RADIUS = 400;
export const SUN_DIR = new THREE.Vector3(0.62, 0.36, 0.44).normalize();
export const HORIZON_COLOR = new THREE.Color("#ecd6b0");

/* ───────────────────────── noise ───────────────────────── */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iz: number, seed: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number, seed: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, z: number, oct: number, seed: number) {
  let amp = 0.5;
  let f = 1;
  let s = 0;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += amp * valueNoise(x * f, z * f, seed + i * 17);
    n += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return s / n;
}

/* ───────────────────────── bentuk medan ───────────────────────── */

export function heightAt(x: number, z: number): number {
  const r2 = x * x + z * z;
  let h = (fbm(x / 170 + 10.3, z / 170 + 4.7, 4, 1) - 0.5) * 26;
  h += (fbm(x / 42, z / 42, 2, 7) - 0.5) * 2.6;
  // bukit pengintai di tengah peta
  h += 25 * Math.exp(-r2 / (2 * 40 * 40));
  // cekungan danau
  const dx = x - 150;
  const dz = z + 160;
  h -= 9 * Math.exp(-(dx * dx + dz * dz) / (2 * 50 * 50));
  // cincin pegunungan
  if (r2 > 440 * 440) {
    const t = (Math.sqrt(r2) - 440) / 260;
    h += t * t * 130 * (0.55 + 0.9 * fbm(x / 130, z / 130, 3, 3));
  }
  return h;
}

export function forestAt(x: number, z: number) {
  return fbm(x / 120 + 31.7, z / 120 - 12.3, 3, 11);
}

export const STAND_Y = heightAt(0, 0);
export const EYE = new THREE.Vector3(0, STAND_Y + 1.65, 0);

/** Tajuk pohon yang bisa menutupi pandangan (diisi saat World dibangun). */
const VIEW_TREES: { x: number; z: number; top: number; rad: number }[] = [];

/** Apakah titik terlihat dari pos pengintai (medan + tajuk pohon). */
export function losFromStand(x: number, y: number, z: number) {
  const N = 28;
  for (let i = 2; i < N; i++) {
    const f = i / N;
    const px = EYE.x + (x - EYE.x) * f;
    const pz = EYE.z + (z - EYE.z) * f;
    const py = EYE.y + (y - EYE.y) * f;
    if (heightAt(px, pz) > py) return false;
  }
  const dx = x - EYE.x;
  const dz = z - EYE.z;
  const l2 = dx * dx + dz * dz || 1;
  for (const t of VIEW_TREES) {
    const f = ((t.x - EYE.x) * dx + (t.z - EYE.z) * dz) / l2;
    if (f < 0.03 || f > 0.985) continue;
    const ex = EYE.x + dx * f - t.x;
    const ez = EYE.z + dz * f - t.z;
    if (ex * ex + ez * ez > t.rad * t.rad) continue;
    if (EYE.y + (y - EYE.y) * f < t.top) return false;
  }
  return true;
}

/** Cari padang rumput yang kering, landai, dan (opsional) terlihat dari pos. */
export function findSpot(
  rng: () => number,
  rMin: number,
  rMax: number,
  needLos = true,
  nearAngle: number | null = null,
): { x: number; z: number } | null {
  for (let i = 0; i < 60; i++) {
    const ang = nearAngle === null ? rng() * Math.PI * 2 : nearAngle + (rng() - 0.5) * (0.5 + i * 0.05);
    const r = rMin + rng() * (rMax - rMin);
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const h = heightAt(x, z);
    if (h < WATER_LEVEL + 0.9) continue;
    if (forestAt(x, z) > 0.53 && i < 45) continue;
    if (Math.abs(heightAt(x + 4, z) - h) > 2.2 || Math.abs(heightAt(x, z + 4) - h) > 2.2) continue;
    if (needLos && i < 50 && !losFromStand(x, h + 0.9, z)) continue;
    return { x, z };
  }
  return null;
}

/* ───────────────────────── util geometri ───────────────────────── */

function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

function pineGeometry() {
  const parts = [
    paint(new THREE.CylinderGeometry(0.09, 0.2, 2.4, 5).translate(0, 1.2, 0), "#4b3524"),
    paint(new THREE.ConeGeometry(1.55, 2.7, 7).translate(0, 2.7, 0), "#2f4a2a"),
    paint(new THREE.ConeGeometry(1.2, 2.4, 7).translate(0, 4.2, 0), "#36552e"),
    paint(new THREE.ConeGeometry(0.78, 2.1, 7).translate(0, 5.6, 0), "#3f6034"),
  ];
  return mergeGeometries(parts)!;
}

function broadleafGeometry() {
  const parts = [
    // Icosahedron tidak ber-indeks, jadi batangnya disamakan dulu
    paint(new THREE.CylinderGeometry(0.11, 0.2, 2.6, 5).toNonIndexed().translate(0, 1.3, 0), "#3d2c20"),
    paint(new THREE.IcosahedronGeometry(1.5, 0).scale(1, 0.85, 1).translate(0, 3.5, 0), "#ffffff"),
    paint(new THREE.IcosahedronGeometry(1.05, 0).translate(0.8, 2.9, 0.3), "#e6e6e6"),
    paint(new THREE.IcosahedronGeometry(0.95, 0).translate(-0.7, 3.1, -0.4), "#d4d4d4"),
  ];
  return mergeGeometries(parts)!;
}

function detailTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#d8d8d8";
  g.fillRect(0, 0, 256, 256);
  const rng = mulberry32(99);
  for (let i = 0; i < 5200; i++) {
    const l = 165 + Math.floor(rng() * 90);
    g.strokeStyle = `rgb(${l},${l},${l})`;
    g.lineWidth = 1 + rng();
    const x = rng() * 256;
    const y = rng() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 5, y - 2 - rng() * 6);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ───────────────────────── World ───────────────────────── */

export interface TreeCol {
  x: number;
  z: number;
  r: number;
  base: number;
  top: number;
}

const CELL = 16;
const cellKey = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);

export class World {
  group = new THREE.Group();
  private grid = new Map<number, TreeCol[]>();
  private sky: THREE.Mesh;
  private clouds = new THREE.Group();

  constructor(scene: THREE.Scene, maxAniso: number) {
    scene.add(this.group);
    scene.fog = new THREE.Fog(HORIZON_COLOR, 240, 1350);

    // ── cahaya: pagi keemasan
    const hemi = new THREE.HemisphereLight("#d5e4f7", "#6d6038", 1.55);
    const sun = new THREE.DirectionalLight("#ffdfb0", 2.7);
    sun.position.copy(SUN_DIR).multiplyScalar(100);
    this.group.add(hemi, sun);

    this.buildTerrain(maxAniso);
    this.buildVegetation();
    this.buildStand();

    // ── air
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: "#4d8089",
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 0.9,
      }),
    );
    water.position.y = WATER_LEVEL;
    this.group.add(water);

    // ── langit
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1700, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color("#4f86c4") },
          horizon: { value: HORIZON_COLOR.clone() },
          sunDir: { value: SUN_DIR.clone() },
          sunColor: { value: new THREE.Color("#fff0cf") },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float t = pow(clamp(d.y * 1.15, 0.0, 1.0), 0.5);
            vec3 col = mix(horizon, top, t);
            float s = max(dot(d, sunDir), 0.0);
            col += sunColor * (pow(s, 700.0) * 4.0 + pow(s, 28.0) * 0.4 + pow(s, 4.0) * 0.14);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // ── awan
    const cloudMat = new THREE.MeshBasicMaterial({ color: "#fff3df", fog: false, transparent: true, opacity: 0.93 });
    const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
    const rng = mulberry32(4242);
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const n = 3 + Math.floor(rng() * 4);
      for (let j = 0; j < n; j++) {
        const m = new THREE.Mesh(cloudGeo, cloudMat);
        m.scale.set(50 + rng() * 70, 13 + rng() * 14, 34 + rng() * 40);
        m.position.set((j - n / 2) * 55 + rng() * 20, rng() * 10, (rng() - 0.5) * 40);
        g.add(m);
      }
      const a = rng() * Math.PI * 2;
      const r = 750 + rng() * 550;
      g.position.set(Math.cos(a) * r, 230 + rng() * 200, Math.sin(a) * r);
      g.rotation.y = rng() * Math.PI;
      this.clouds.add(g);
    }
    scene.add(this.clouds);
  }

  private buildTerrain(maxAniso: number) {
    const SIZE = 1500;
    const SEG = 250;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const nor = geo.attributes.normal as THREE.BufferAttribute;

    const lush = new THREE.Color("#5f7636");
    const mid = new THREE.Color("#808843");
    const dry = new THREE.Color("#a89d57");
    const floor = new THREE.Color("#46562c");
    const dirt = new THREE.Color("#7c6646");
    const rock = new THREE.Color("#7f7a70");
    const mud = new THREE.Color("#9b8d69");
    const snow = new THREE.Color("#efece6");
    const c = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);
    const sm = (a: number, b: number, v: number) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = nor.getY(i);
      const n = fbm(x / 55 + 3, z / 55 + 9, 3, 23);
      c.copy(lush).lerp(mid, sm(0.32, 0.5, n)).lerp(dry, sm(0.5, 0.72, n));
      c.lerp(floor, sm(0.53, 0.64, forestAt(x, z)) * 0.8);
      c.lerp(mud, 1 - sm(WATER_LEVEL + 0.2, WATER_LEVEL + 1.8, y));
      c.lerp(dirt, 1 - sm(0.8, 0.93, ny));
      c.lerp(rock, Math.max(1 - sm(0.62, 0.8, ny), sm(55, 95, y)));
      c.lerp(snow, sm(120, 165, y + n * 30));
      const shade = 0.92 + valueNoise(x * 0.31, z * 0.31, 5) * 0.16;
      colors[i * 3] = c.r * shade;
      colors[i * 3 + 1] = c.g * shade;
      colors[i * 3 + 2] = c.b * shade;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const tex = detailTexture();
    tex.repeat.set(SIZE / 9, SIZE / 9);
    tex.anisotropy = Math.min(8, maxAniso);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 1, metalness: 0 }),
    );
    this.group.add(mesh);
  }

  private buildVegetation() {
    const rng = mulberry32(1337);
    type T = { x: number; z: number; h: number; s: number; rot: number; tint: number };
    const pines: T[] = [];
    const broads: T[] = [];
    for (let i = 0; i < 15000; i++) {
      const x = (rng() - 0.5) * 1320;
      const z = (rng() - 0.5) * 1320;
      const r = Math.hypot(x, z);
      const roll = rng();
      const kind = rng();
      const s = 1.1 + rng() * 1.05;
      const rot = rng() * Math.PI * 2;
      const tint = rng();
      if (r < 95) continue;
      const h = heightAt(x, z);
      if (h < WATER_LEVEL + 0.9 || h > 80) continue;
      const f = forestAt(x, z);
      let p = f > 0.56 ? (f - 0.56) * 10 : 0.008;
      if (r > 440) p = Math.max(p, 0.3);
      if (roll > p) continue;
      (kind < 0.7 ? pines : broads).push({ x, z, h, s, rot, tint });
    }

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });

    VIEW_TREES.length = 0;
    const place = (list: T[], geo: THREE.BufferGeometry, palette: string[], trunkH: number, crownH: number) => {
      const inst = new THREE.InstancedMesh(geo, treeMat, list.length);
      list.forEach((t, i) => {
        e.set(0, t.rot, 0);
        q.setFromEuler(e);
        v.set(t.x, t.h - 0.15, t.z);
        sc.set(t.s, t.s * (0.9 + t.tint * 0.25), t.s);
        m4.compose(v, q, sc);
        inst.setMatrixAt(i, m4);
        col.set(palette[Math.floor(t.tint * palette.length) % palette.length]);
        const k = 0.85 + ((t.tint * 7) % 1) * 0.3;
        col.multiplyScalar(k);
        inst.setColorAt(i, col);
        if (Math.hypot(t.x, t.z) < 470) {
          VIEW_TREES.push({ x: t.x, z: t.z, top: t.h + crownH * t.s, rad: 1.5 * t.s });
          const tc: TreeCol = { x: t.x, z: t.z, r: 0.2 * t.s, base: t.h - 0.3, top: t.h + trunkH * t.s };
          const key = cellKey(Math.floor(t.x / CELL), Math.floor(t.z / CELL));
          const arr = this.grid.get(key);
          if (arr) arr.push(tc);
          else this.grid.set(key, [tc]);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false;
      this.group.add(inst);
    };
    place(pines, pineGeometry(), ["#ffffff", "#e9f0e0", "#f4efd8", "#dfead6"], 4.6, 6.2);
    place(broads, broadleafGeometry(), ["#c98a2c", "#b0562a", "#8e9a3c", "#d6a730", "#6c8a3a", "#c4702a"], 2.8, 4.6);

    // ── bayangan pohon (cakram tipis mengikuti kemiringan tanah)
    const all = pines.concat(broads);
    const shGeo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      color: "#0d1408",
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const shadows = new THREE.InstancedMesh(shGeo, shMat, all.length);
    const up = new THREE.Vector3(0, 1, 0);
    const nrm = new THREE.Vector3();
    all.forEach((t, i) => {
      const ox = -SUN_DIR.x * t.s * 1.5;
      const oz = -SUN_DIR.z * t.s * 1.5;
      const x = t.x + ox;
      const z = t.z + oz;
      const h = heightAt(x, z);
      nrm.set(heightAt(x - 1, z) - heightAt(x + 1, z), 2, heightAt(x, z - 1) - heightAt(x, z + 1)).normalize();
      q.setFromUnitVectors(up, nrm);
      v.set(x, h + 0.14, z);
      sc.set(t.s * 1.9, 1, t.s * 1.9);
      m4.compose(v, q, sc);
      shadows.setMatrixAt(i, m4);
    });
    shadows.frustumCulled = false;
    shadows.renderOrder = 1;
    this.group.add(shadows);

    // ── batu
    const rockInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: "#8b867b", roughness: 0.95, flatShading: true }),
      300,
    );
    for (let i = 0; i < 300; i++) {
      let x: number;
      let z: number;
      let big = 1;
      if (i < 16) {
        const a = rng() * Math.PI * 2;
        const r = 4 + rng() * 12;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
        big = 0.2;
      } else {
        x = (rng() - 0.5) * 900;
        z = (rng() - 0.5) * 900;
      }
      const h = heightAt(x, z);
      e.set(rng() * 3, rng() * 3, rng() * 3);
      q.setFromEuler(e);
      const s = (0.35 + rng() * rng() * 2.2) * big;
      v.set(x, h + s * 0.15, z);
      sc.set(s * (0.8 + rng() * 0.7), s * (0.5 + rng() * 0.5), s * (0.8 + rng() * 0.7));
      m4.compose(v, q, sc);
      rockInst.setMatrixAt(i, m4);
      col.setHSL(0.09, 0.06 + rng() * 0.06, 0.42 + rng() * 0.2);
      rockInst.setColorAt(i, col);
    }
    rockInst.frustumCulled = false;
    this.group.add(rockInst);

    // ── semak
    const bushCount = 620;
    const bushInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, flatShading: true }),
      bushCount,
    );
    const bushPal = ["#5b6f33", "#6f7a36", "#9a7a34", "#4f6230", "#a8632e"];
    for (let i = 0; i < bushCount; i++) {
      let x = 0;
      let z = 0;
      let h = 0;
      for (let k = 0; k < 6; k++) {
        x = (rng() - 0.5) * 880;
        z = (rng() - 0.5) * 880;
        h = heightAt(x, z);
        if (h > WATER_LEVEL + 0.5 && Math.hypot(x, z) > 14) break;
      }
      e.set(0, rng() * 6, 0);
      q.setFromEuler(e);
      const s = 0.45 + rng() * 0.9;
      v.set(x, h + s * 0.25, z);
      sc.set(s * 1.25, s * 0.7, s * 1.25);
      m4.compose(v, q, sc);
      bushInst.setMatrixAt(i, m4);
      col.set(bushPal[Math.floor(rng() * bushPal.length)]);
      bushInst.setColorAt(i, col);
    }
    bushInst.frustumCulled = false;
    this.group.add(bushInst);
  }

  /** Dek kayu tempat pemburu mengintai. */
  private buildStand() {
    const wood = new THREE.MeshStandardMaterial({ color: "#6b4a2c", roughness: 0.9, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: "#3f2c1b", roughness: 0.95, flatShading: true });
    const g = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 3.3), i % 2 ? wood : dark);
      plank.position.set(-1.48 + i * 0.37, 0.06, 0);
      g.add(plank);
    }
    for (const [x, z] of [
      [-1.5, -1.5],
      [1.5, -1.5],
      [-1.5, 1.5],
      [1.5, 1.5],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.6, 6), dark);
      post.position.set(x, -0.72, z);
      g.add(post);
    }
    g.position.set(0, STAND_Y, 0);
    this.group.add(g);
  }

  /** Tabrakan ruas peluru dengan batang pohon. Mengembalikan t (0..1) atau -1. */
  treeHit(p0: THREE.Vector3, p1: THREE.Vector3): number {
    const mx = (p0.x + p1.x) * 0.5;
    const mz = (p0.z + p1.z) * 0.5;
    const cx = Math.floor(mx / CELL);
    const cz = Math.floor(mz / CELL);
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const a = dx * dx + dz * dz;
    if (a < 1e-10) return -1;
    let best = -1;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const arr = this.grid.get(cellKey(cx + i, cz + j));
        if (!arr) continue;
        for (const t of arr) {
          const fx = p0.x - t.x;
          const fz = p0.z - t.z;
          const b = 2 * (fx * dx + fz * dz);
          const c = fx * fx + fz * fz - t.r * t.r;
          const disc = b * b - 4 * a * c;
          if (disc < 0) continue;
          let tt = (-b - Math.sqrt(disc)) / (2 * a);
          if (c < 0) tt = 0;
          if (tt < 0 || tt > 1) continue;
          const y = p0.y + (p1.y - p0.y) * tt;
          if (y < t.base || y > t.top) continue;
          if (best < 0 || tt < best) best = tt;
        }
      }
    }
    return best;
  }

  update(dt: number, camPos: THREE.Vector3) {
    this.sky.position.copy(camPos);
    this.clouds.rotation.y += dt * 0.0025;
  }
}
