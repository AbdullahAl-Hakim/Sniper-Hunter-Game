import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GraphicsQuality, TimeOfDay, WeatherKind } from "./types";

/** Beban dunia per preset grafis (bukan cuma pixelRatio). */
export const QUALITY_PRESETS: Record<
  GraphicsQuality,
  { terrainSeg: number; vegetation: number; treeShadows: boolean; precip: number }
> = {
  low: { terrainSeg: 150, vegetation: 0.45, treeShadows: false, precip: 250 },
  medium: { terrainSeg: 200, vegetation: 0.75, treeShadows: true, precip: 450 },
  high: { terrainSeg: 300, vegetation: 1, treeShadows: true, precip: 900 },
};

type ChunkItem = { x: number; z: number; m: THREE.Matrix4; c?: THREE.Color };

export const WATER_LEVEL = -4.4;
export const WORLD_RADIUS = 760;
export const SUN_DIR = new THREE.Vector3(0.62, 0.36, 0.44).normalize();
export const HORIZON_COLOR = new THREE.Color("#ecd6b0");

export type MapId = "lembah" | "salju" | "savana";

export interface MapSpec {
  id: MapId;
  name: string;
  subtitle: string;
  climate: string;
  habitat: string;
  windMult: number;
}

export const MAP_ORDER: MapId[] = ["lembah", "salju", "savana"];

export const MAPS: Record<MapId, MapSpec> = {
  lembah: {
    id: "lembah",
    name: "Lembah Rimba",
    subtitle: "Pagi keemasan, hutan pinus & daun gugur, danau + sungai",
    climate: "Pagi Keemasan · Angin Sedang",
    habitat: "Hutan Pinus, Padang Rumput & Danau",
    windMult: 1.0,
  },
  salju: {
    id: "salju",
    name: "Puncak Salju",
    subtitle: "Taiga dingin berkabut, lereng bersalju & danau es, angin kencang",
    climate: "Taiga Berkabut · Angin Kencang",
    habitat: "Lereng Salju, Hutan Taiga & Danau Es",
    windMult: 1.45,
  },
  savana: {
    id: "savana",
    name: "Sabana Senja",
    subtitle: "Padang rumput keemasan luas, bukit batu, oasis & langit senja",
    climate: "Senja Hangat · Angin Ringan",
    habitat: "Padang Sabana, Bukit Batu & Oasis",
    windMult: 0.9,
  },
};

let currentMap: MapId = "lembah";

export function getActiveMap(): MapId {
  return currentMap;
}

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
  if (currentMap === "salju") {
    let h = 4 + (fbm(x / 175 + 21.4, z / 175 - 9.2, 4, 31) - 0.5) * 44;
    const ridge = 1 - Math.abs(fbm(x / 230 - 5.1, z / 230 + 13.7, 3, 37) * 2 - 1);
    h += ridge * ridge * 18;
    h += (fbm(x / 42, z / 42, 2, 41) - 0.5) * 3.2;
    // bukit pengintai di tengah peta (jauh di atas permukaan air/es)
    h += 24 * Math.exp(-r2 / (2 * 52 * 52));
    // cekungan danau es di sekitar (140, -170)
    const lx = x - 140;
    const lz = z + 170;
    const lakeW = Math.exp(-(lx * lx + lz * lz) / (2 * 62 * 62));
    h = h * (1 - lakeW * 0.85) + -7.5 * (lakeW * 0.85);
    // cincin puncak pegunungan salju tinggi
    if (r2 > 760 * 760) {
      const t = (Math.sqrt(r2) - 760) / 340;
      h += t * t * 230 * (0.6 + 0.9 * fbm(x / 140, z / 140, 3, 43));
    }
    return h;
  }

  if (currentMap === "savana") {
    let h = 2.5 + (fbm(x / 260 + 5.7, z / 260 - 18.3, 4, 61) - 0.5) * 16;
    h += (fbm(x / 65, z / 65, 2, 67) - 0.5) * 1.4;
    // bukit batu / mesa berpuncak datar di kejauhan
    const mesaN = fbm(x / 210 - 11.2, z / 210 + 8.4, 3, 71);
    const mesaRaw = Math.min(1, Math.max(0, (mesaN - 0.58) / 0.14));
    const mesa = mesaRaw * mesaRaw * (3 - 2 * mesaRaw);
    const centerClear = 1 - Math.exp(-r2 / (2 * 95 * 95));
    h += mesa * 28 * centerClear;
    // tanjakan landai di tengah peta
    h += 13 * Math.exp(-r2 / (2 * 60 * 60));
    // cekungan oasis kecil di sekitar (160, -140)
    const ox = x - 160;
    const oz = z + 140;
    const oasisW = Math.exp(-(ox * ox + oz * oz) / (2 * 44 * 44));
    h = h * (1 - oasisW * 0.9) + -6.8 * (oasisW * 0.9);
    // dinding mesa / tebing luar sabana
    if (r2 > 760 * 760) {
      const t = (Math.sqrt(r2) - 760) / 380;
      h += t * t * 140 * (0.5 + 0.85 * fbm(x / 180, z / 180, 3, 73));
    }
    return h;
  }

  // "lembah" (medan asli)
  let h = (fbm(x / 190 + 10.3, z / 190 + 4.7, 4, 1) - 0.5) * 32;
  h += (fbm(x / 46, z / 46, 2, 7) - 0.5) * 2.8;
  // bukit pengintai di tengah peta
  h += 22 * Math.exp(-r2 / (2 * 46 * 46));
  // cekungan danau utama
  const dx = x - 180;
  const dz = z + 190;
  h -= 11 * Math.exp(-(dx * dx + dz * dz) / (2 * 64 * 64));
  // lembah sungai berkelok dari barat-laut menuju danau
  const riverZ = -190 + (x - 180) * 0.42 + Math.sin(x * 0.011) * 55;
  const rDist = Math.abs(z - riverZ);
  if (x < 210 && x > -680 && rDist < 42) {
    const t = 1 - rDist / 42;
    h -= t * t * 7.2;
  }
  // cekungan rawa kecil di selatan-barat
  const dx2 = x + 310;
  const dz2 = z - 260;
  h -= 8.5 * Math.exp(-(dx2 * dx2 + dz2 * dz2) / (2 * 52 * 52));
  // cincin pegunungan alami mengelilingi lembah luas
  if (r2 > 760 * 760) {
    const t = (Math.sqrt(r2) - 760) / 360;
    h += t * t * 185 * (0.55 + 0.9 * fbm(x / 150, z / 150, 3, 3));
  }
  return h;
}

export function forestAt(x: number, z: number) {
  if (currentMap === "salju") {
    return fbm(x / 115 + 14.2, z / 115 + 27.9, 3, 47);
  }
  if (currentMap === "savana") {
    const base = fbm(x / 145 - 22.1, z / 145 + 19.4, 3, 79);
    const ox = x - 160;
    const oz = z + 140;
    const oasisRing = Math.exp(-Math.pow(Math.hypot(ox, oz) - 55, 2) / (2 * 24 * 24));
    return Math.min(1, base * 0.86 + oasisRing * 0.25);
  }
  return fbm(x / 120 + 31.7, z / 120 - 12.3, 3, 11);
}

export function getStandY(): number {
  return heightAt(0, 0);
}

export const STAND_Y = heightAt(0, 0);
export const EYE = new THREE.Vector3(0, STAND_Y + 1.65, 0);

export function setActiveMap(id: MapId) {
  currentMap = id;
  EYE.set(0, getStandY() + 1.65, 0);
}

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
  centerX = 0,
  centerZ = 0,
): { x: number; z: number } | null {
  for (let i = 0; i < 60; i++) {
    const ang = nearAngle === null ? rng() * Math.PI * 2 : nearAngle + (rng() - 0.5) * (0.5 + i * 0.05);
    const r = rMin + rng() * (rMax - rMin);
    const x = centerX + Math.sin(ang) * r;
    const z = centerZ + Math.cos(ang) * r;
    if (Math.hypot(x, z) > WORLD_RADIUS - 25) continue;
    const h = heightAt(x, z);
    if (h < WATER_LEVEL + 0.9) continue;
    if (forestAt(x, z) > 0.55 && i < 45) continue;
    if (Math.abs(heightAt(x + 4, z) - h) > 2.4 || Math.abs(heightAt(x, z + 4) - h) > 2.4) continue;
    if (needLos && centerX === 0 && centerZ === 0 && i < 50 && !losFromStand(x, h + 0.9, z)) continue;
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

function pineGeometry(snowy = false) {
  const parts = snowy
    ? [
        paint(new THREE.CylinderGeometry(0.09, 0.2, 2.4, 5).translate(0, 1.2, 0), "#3f322a"),
        paint(new THREE.ConeGeometry(1.55, 2.7, 7).translate(0, 2.7, 0), "#537073"),
        paint(new THREE.ConeGeometry(1.2, 2.4, 7).translate(0, 4.2, 0), "#8da8b0"),
        paint(new THREE.ConeGeometry(0.78, 2.1, 7).translate(0, 5.6, 0), "#d6e4ec"),
      ]
    : [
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

interface BiomeTheme {
  fogColor: string;
  fogDensity: number;
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  sunDir: [number, number, number];
  cloudColor: string;
  cloudOpacity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunLightColor: string;
  sunLightIntensity: number;
  waterColor: string;
  waterRoughness: number;
  waterMetalness: number;
  waterOpacity: number;
  shadowColor: string;
  shadowOpacity: number;
}

const BIOME_THEMES: Record<MapId, BiomeTheme> = {
  lembah: {
    fogColor: "#ecd6b0",
    fogDensity: 0.00072,
    skyTop: "#4f86c4",
    skyHorizon: "#ecd6b0",
    sunColor: "#fff0cf",
    sunDir: [0.62, 0.36, 0.44],
    cloudColor: "#fff3df",
    cloudOpacity: 0.93,
    hemiSky: "#d5e4f7",
    hemiGround: "#6d6038",
    hemiIntensity: 1.55,
    sunLightColor: "#ffdfb0",
    sunLightIntensity: 2.7,
    waterColor: "#4d8089",
    waterRoughness: 0.22,
    waterMetalness: 0.15,
    waterOpacity: 0.9,
    shadowColor: "#0d1408",
    shadowOpacity: 0.34,
  },
  salju: {
    fogColor: "#cfdce6",
    fogDensity: 0.00088,
    skyTop: "#5c7f9e",
    skyHorizon: "#cfdce6",
    sunColor: "#e8f2ff",
    sunDir: [0.48, 0.28, 0.58],
    cloudColor: "#e4eef6",
    cloudOpacity: 0.86,
    hemiSky: "#dce8f5",
    hemiGround: "#6b7a88",
    hemiIntensity: 1.65,
    sunLightColor: "#e8f2ff",
    sunLightIntensity: 2.35,
    waterColor: "#7ba6b8",
    waterRoughness: 0.12,
    waterMetalness: 0.22,
    waterOpacity: 0.94,
    shadowColor: "#1a2936",
    shadowOpacity: 0.26,
  },
  savana: {
    fogColor: "#e8a86e",
    fogDensity: 0.00058,
    skyTop: "#2f4770",
    skyHorizon: "#eb9b5b",
    sunColor: "#ffad5c",
    sunDir: [0.76, 0.2, 0.36],
    cloudColor: "#f6ba84",
    cloudOpacity: 0.88,
    hemiSky: "#f2b98a",
    hemiGround: "#785230",
    hemiIntensity: 1.45,
    sunLightColor: "#ffb56e",
    sunLightIntensity: 2.85,
    waterColor: "#3e7872",
    waterRoughness: 0.2,
    waterMetalness: 0.12,
    waterOpacity: 0.9,
    shadowColor: "#1f1408",
    shadowOpacity: 0.32,
  },
};

export class World {
  group = new THREE.Group();
  private scene: THREE.Scene;
  private detailTex: THREE.CanvasTexture;
  private grid = new Map<number, TreeCol[]>();
  private rockGrid = new Map<number, TreeCol[]>();
  private bushes: { x: number; z: number; r: number }[] = [];
  private sky: THREE.Mesh;
  private skyUniforms: {
    top: { value: THREE.Color };
    horizon: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
    sunColor: { value: THREE.Color };
    stars: { value: number };
  };
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private clouds = new THREE.Group();
  private cloudMat: THREE.MeshBasicMaterial;
  private precip: THREE.Points;
  private precipPos: Float32Array;
  private precipMat: THREE.PointsMaterial;
  private timeOfDay: TimeOfDay = "pagi";
  private weather: WeatherKind = "cerah";
  private quality: GraphicsQuality = "high";
  private mapId: MapId = "lembah";
  recommendedExposure = 1.05;

  constructor(scene: THREE.Scene, maxAniso: number, quality: GraphicsQuality = "high") {
    this.scene = scene;
    this.quality = quality;
    this.detailTex = detailTexture();
    this.detailTex.repeat.set(2400 / 9, 2400 / 9);
    this.detailTex.anisotropy = Math.min(8, maxAniso);

    scene.add(this.group);

    // ── cahaya persisten (diperbarui saat ganti peta / waktu / cuaca)
    this.hemiLight = new THREE.HemisphereLight("#d5e4f7", "#6d6038", 1.55);
    this.sunLight = new THREE.DirectionalLight("#ffdfb0", 2.7);
    scene.add(this.hemiLight, this.sunLight);

    // ── langit (persisten, uniform diperbarui saat ganti peta / waktu)
    this.skyUniforms = {
      top: { value: new THREE.Color("#4f86c4") },
      horizon: { value: HORIZON_COLOR.clone() },
      sunDir: { value: SUN_DIR.clone() },
      sunColor: { value: new THREE.Color("#fff0cf") },
      stars: { value: 0 },
    };
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(2200, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.skyUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform float stars;
          varying vec3 vDir;
          float hash3(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }
          void main() {
            vec3 d = normalize(vDir);
            float t = pow(clamp(d.y * 1.15, 0.0, 1.0), 0.5);
            vec3 col = mix(horizon, top, t);
            float s = max(dot(d, sunDir), 0.0);
            col += sunColor * (pow(s, 700.0) * 4.0 + pow(s, 28.0) * 0.4 + pow(s, 4.0) * 0.14);
            if (stars > 0.01 && d.y > 0.05) {
              vec3 cell = floor(d * 210.0);
              float h = hash3(cell);
              if (h > 0.996) {
                col += vec3(0.85, 0.92, 1.0) * stars * smoothstep(0.05, 0.35, d.y) * ((h - 0.996) / 0.004);
              }
            }
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // ── partikel hujan / salju 3D mengikuti kamera
    const pCount = 900;
    this.precipPos = new Float32Array(pCount * 3);
    const prng = mulberry32(777);
    for (let i = 0; i < pCount; i++) {
      this.precipPos[i * 3] = (prng() - 0.5) * 44;
      this.precipPos[i * 3 + 1] = prng() * 26 - 4;
      this.precipPos[i * 3 + 2] = (prng() - 0.5) * 44;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(this.precipPos, 3));
    this.precipMat = new THREE.PointsMaterial({
      color: "#d4e6f5",
      size: 0.11,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.precip = new THREE.Points(pGeo, this.precipMat);
    this.precip.frustumCulled = false;
    this.precip.visible = false;
    pGeo.setDrawRange(0, QUALITY_PRESETS[this.quality].precip);
    scene.add(this.precip);

    // ── awan (persisten, warna & opasitas diperbarui saat ganti peta)
    this.cloudMat = new THREE.MeshBasicMaterial({ color: "#fff3df", fog: false, transparent: true, opacity: 0.93 });
    const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
    const rng = mulberry32(4242);
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const n = 3 + Math.floor(rng() * 4);
      for (let j = 0; j < n; j++) {
        const m = new THREE.Mesh(cloudGeo, this.cloudMat);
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

    this.setMap("lembah");
  }

  private clearGroup() {
    const disposedGeo = new Set<THREE.BufferGeometry>();
    const disposedMat = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeo.has(mesh.geometry)) {
        disposedGeo.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !disposedMat.has(m)) {
            disposedMat.add(m);
            m.dispose();
          }
        }
      } else if (mat && !disposedMat.has(mat)) {
        disposedMat.add(mat);
        mat.dispose();
      }
    });
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
  }

  /** Ganti preset grafis; dunia dibangun ulang hanya bila beban geometri berubah. */
  setQuality(q: GraphicsQuality) {
    if (q === this.quality) return;
    this.quality = q;
    this.precip.geometry.setDrawRange(0, QUALITY_PRESETS[q].precip);
    this.setMap(this.mapId);
  }

  setMap(id: MapId) {
    this.mapId = id;
    setActiveMap(id);
    this.clearGroup();
    this.grid.clear();
    this.rockGrid.clear();
    this.bushes = [];
    VIEW_TREES.length = 0;

    const theme = BIOME_THEMES[id];
    this.buildTerrain(id);
    this.buildVegetation(id, theme);
    this.buildStand();
    this.buildLandmarks(id);
    this.applyEnvironment();

    // ── air / danau es / oasis
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: theme.waterColor,
        roughness: theme.waterRoughness,
        metalness: theme.waterMetalness,
        transparent: true,
        opacity: theme.waterOpacity,
      }),
    );
    water.position.y = WATER_LEVEL;
    water.frustumCulled = false;
    this.group.add(water);
  }

  private buildTerrain(mapId: MapId) {
    const SIZE = 2400;
    const SEG = QUALITY_PRESETS[this.quality].terrainSeg;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const nor = geo.attributes.normal as THREE.BufferAttribute;

    const c = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);
    const sm = (a: number, b: number, v: number) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    if (mapId === "salju") {
      const snowLight = new THREE.Color("#eef3f7");
      const snowBlue = new THREE.Color("#d5e2ec");
      const frost = new THREE.Color("#9fb1bd");
      const pineFloor = new THREE.Color("#7f949e");
      const slate = new THREE.Color("#5a6570");
      const shore = new THREE.Color("#6f8594");
      const peakSnow = new THREE.Color("#f7fafc");

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ny = nor.getY(i);
        const n = fbm(x / 55 + 13, z / 55 - 7, 3, 29);
        c.copy(snowLight).lerp(snowBlue, sm(0.35, 0.65, n)).lerp(frost, sm(0.65, 0.85, n) * 0.55);
        c.lerp(pineFloor, sm(0.54, 0.68, forestAt(x, z)) * 0.45);
        c.lerp(shore, 1 - sm(WATER_LEVEL + 0.1, WATER_LEVEL + 2.0, y));
        c.lerp(slate, Math.max(1 - sm(0.66, 0.85, ny), sm(65, 110, y) * (1 - sm(0.75, 0.92, ny))));
        c.lerp(peakSnow, sm(95, 150, y + n * 25));
        const shade = 0.94 + valueNoise(x * 0.31, z * 0.31, 5) * 0.12;
        colors[i * 3] = Math.min(1, c.r * shade);
        colors[i * 3 + 1] = Math.min(1, c.g * shade);
        colors[i * 3 + 2] = Math.min(1, c.b * shade);
      }
    } else if (mapId === "savana") {
      const golden = new THREE.Color("#c8a04b");
      const sunGrass = new THREE.Color("#b3833b");
      const ochre = new THREE.Color("#996635");
      const oasisLush = new THREE.Color("#5e7b36");
      const sand = new THREE.Color("#cfa96c");
      const terracotta = new THREE.Color("#8a4d30");
      const mesaTop = new THREE.Color("#ab7340");

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ny = nor.getY(i);
        const n = fbm(x / 60 - 8, z / 60 + 15, 3, 53);
        c.copy(golden).lerp(sunGrass, sm(0.3, 0.55, n)).lerp(ochre, sm(0.55, 0.78, n));
        const oasisD = Math.hypot(x - 160, z + 140);
        c.lerp(oasisLush, (1 - sm(38, 72, oasisD)) * sm(WATER_LEVEL + 0.3, WATER_LEVEL + 2.2, y) * 0.85);
        c.lerp(sand, 1 - sm(WATER_LEVEL + 0.2, WATER_LEVEL + 1.8, y));
        c.lerp(mesaTop, sm(20, 32, y) * 0.65);
        c.lerp(terracotta, Math.max(1 - sm(0.68, 0.88, ny), sm(55, 95, y) * 0.7));
        const shade = 0.92 + valueNoise(x * 0.31, z * 0.31, 5) * 0.16;
        colors[i * 3] = Math.min(1, c.r * shade);
        colors[i * 3 + 1] = Math.min(1, c.g * shade);
        colors[i * 3 + 2] = Math.min(1, c.b * shade);
      }
    } else {
      const lush = new THREE.Color("#5f7636");
      const mid = new THREE.Color("#808843");
      const dry = new THREE.Color("#a89d57");
      const floor = new THREE.Color("#46562c");
      const dirt = new THREE.Color("#7c6646");
      const rock = new THREE.Color("#7f7a70");
      const mud = new THREE.Color("#9b8d69");
      const snow = new THREE.Color("#efece6");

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
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshLambertMaterial({ vertexColors: true, map: this.detailTex }),
    );
    this.group.add(mesh);
  }

  private buildVegetation(mapId: MapId, theme: BiomeTheme) {
    const seed = mapId === "salju" ? 2459 : mapId === "savana" ? 3719 : 1337;
    const rng = mulberry32(seed);
    type T = { x: number; z: number; h: number; s: number; rot: number; tint: number };
    const pines: T[] = [];
    const broads: T[] = [];

    const samples = mapId === "savana" ? 19000 : mapId === "salju" ? 25000 : 28000;
    const pineRatio = mapId === "salju" ? 0.92 : mapId === "savana" ? 0.15 : 0.7;
    const forestThreshold = mapId === "savana" ? 0.6 : 0.55;
    const forestDensity = mapId === "savana" ? 4.8 : mapId === "salju" ? 8.2 : 9.5;
    const scatterP = mapId === "savana" ? 0.008 : 0.012;
    const maxTreeH = mapId === "salju" ? 88 : mapId === "savana" ? 42 : 95;

    for (let i = 0; i < samples; i++) {
      const x = (rng() - 0.5) * 2150;
      const z = (rng() - 0.5) * 2150;
      const r = Math.hypot(x, z);
      const roll = rng();
      const kind = rng();
      const s = mapId === "savana" ? 1.0 + rng() * 1.05 : 1.1 + rng() * 1.15;
      const rot = rng() * Math.PI * 2;
      const tint = rng();
      if (r < 24) continue;
      const h = heightAt(x, z);
      if (h < WATER_LEVEL + 0.9 || h > maxTreeH) continue;
      const f = forestAt(x, z);
      let p = f > forestThreshold ? (f - forestThreshold) * forestDensity : scatterP;
      if (r > 760) p = Math.max(p, mapId === "savana" ? 0.08 : 0.28);
      if (roll > p) continue;
      (kind < pineRatio ? pines : broads).push({ x, z, h, s, rot, tint });
    }

    // preset kualitas: pangkas vegetasi secara deterministik (posisi tetap sama antar preset)
    const Q = QUALITY_PRESETS[this.quality];
    const keep = (i: number) => Q.vegetation >= 1 || ((Math.imul(i + 1, 2654435761) >>> 0) / 4294967296) < Q.vegetation;
    const pinesK = pines.filter((_, i) => keep(i));
    const broadsK = broads.filter((_, i) => keep(i + 7919));

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

    VIEW_TREES.length = 0;
    const place = (list: T[], geo: THREE.BufferGeometry, palette: string[], trunkH: number, crownH: number) => {
      if (list.length === 0) {
        geo.dispose();
        return;
      }
      const items: ChunkItem[] = [];
      for (const t of list) {
        e.set(0, t.rot, 0);
        q.setFromEuler(e);
        v.set(t.x, t.h - 0.15, t.z);
        const wide = mapId === "savana" ? 1.25 : 1.0;
        sc.set(t.s * wide, t.s * (0.9 + t.tint * 0.25), t.s * wide);
        col.set(palette[Math.floor(t.tint * palette.length) % palette.length]);
        const k = 0.85 + ((t.tint * 7) % 1) * 0.3;
        col.multiplyScalar(k);
        items.push({ x: t.x, z: t.z, m: new THREE.Matrix4().compose(v, q, sc), c: col.clone() });
        if (Math.hypot(t.x, t.z) < 820) {
          VIEW_TREES.push({ x: t.x, z: t.z, top: t.h + crownH * t.s, rad: 1.5 * t.s * wide });
          const tc: TreeCol = { x: t.x, z: t.z, r: 0.24 * t.s, base: t.h - 0.3, top: t.h + trunkH * t.s };
          const key = cellKey(Math.floor(t.x / CELL), Math.floor(t.z / CELL));
          const arr = this.grid.get(key);
          if (arr) arr.push(tc);
          else this.grid.set(key, [tc]);
        }
      }
      this.addChunked(geo, treeMat, items);
    };

    const pinePalette =
      mapId === "salju"
        ? ["#dde8ef", "#cfe0ea", "#eef4f8", "#c5d8e4"]
        : mapId === "savana"
          ? ["#a6964e", "#87843e", "#ba9e56"]
          : ["#ffffff", "#e9f0e0", "#f4efd8", "#dfead6"];
    const broadPalette =
      mapId === "salju"
        ? ["#c2d4de", "#a8beca", "#dbe7ee"]
        : mapId === "savana"
          ? ["#6d7a32", "#888c38", "#b5842e", "#5b6b2c", "#9c722f"]
          : ["#c98a2c", "#b0562a", "#8e9a3c", "#d6a730", "#6c8a3a", "#c4702a"];

    place(pinesK, pineGeometry(mapId === "salju"), pinePalette, 4.6, 6.2);
    place(broadsK, broadleafGeometry(), broadPalette, 2.8, 4.6);

    // ── bayangan pohon (cakram tipis mengikuti kemiringan tanah); dimatikan di preset rendah
    const all = pinesK.concat(broadsK);
    if (all.length > 0 && Q.treeShadows) {
      const shGeo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
      const shMat = new THREE.MeshBasicMaterial({
        color: theme.shadowColor,
        transparent: true,
        opacity: theme.shadowOpacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const up = new THREE.Vector3(0, 1, 0);
      const nrm = new THREE.Vector3();
      const items: ChunkItem[] = [];
      for (const t of all) {
        const ox = -SUN_DIR.x * t.s * 1.5;
        const oz = -SUN_DIR.z * t.s * 1.5;
        const x = t.x + ox;
        const z = t.z + oz;
        const h = heightAt(x, z);
        nrm.set(heightAt(x - 1, z) - heightAt(x + 1, z), 2, heightAt(x, z - 1) - heightAt(x, z + 1)).normalize();
        q.setFromUnitVectors(up, nrm);
        v.set(x, h + 0.14, z);
        sc.set(t.s * 1.9, 1, t.s * 1.9);
        items.push({ x, z, m: new THREE.Matrix4().compose(v, q, sc) });
      }
      this.addChunked(shGeo, shMat, items, 1);
    }

    // ── batu
    const rockCount = Math.round((mapId === "savana" ? 640 : mapId === "salju" ? 580 : 520) * Q.vegetation);
    const rockBaseColor = mapId === "salju" ? "#5a636d" : mapId === "savana" ? "#9c6c4a" : "#8b867b";
    const rockItems: ChunkItem[] = [];
    for (let i = 0; i < rockCount; i++) {
      let x: number;
      let z: number;
      let big = 1;
      if (i < 18) {
        const a = rng() * Math.PI * 2;
        const r = 6 + rng() * 14;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
        big = 0.22;
      } else {
        x = (rng() - 0.5) * 1650;
        z = (rng() - 0.5) * 1650;
      }
      const h = heightAt(x, z);
      e.set(rng() * 3, rng() * 3, rng() * 3);
      q.setFromEuler(e);
      const s = (0.35 + rng() * rng() * 2.2) * big;
      const sx = s * (0.8 + rng() * 0.7);
      const sy = s * (0.5 + rng() * 0.5);
      const sz = s * (0.8 + rng() * 0.7);
      v.set(x, h + s * 0.15, z);
      sc.set(sx, sy, sz);
      m4.compose(v, q, sc);
      if (mapId === "salju") {
        col.setHSL(0.58, 0.08 + rng() * 0.06, 0.3 + rng() * 0.18);
      } else if (mapId === "savana") {
        col.setHSL(0.06, 0.25 + rng() * 0.12, 0.38 + rng() * 0.18);
      } else {
        col.setHSL(0.09, 0.06 + rng() * 0.06, 0.42 + rng() * 0.2);
      }
      rockItems.push({ x, z, m: m4.clone(), c: col.clone() });
      const rad = Math.max(sx, sz) * 0.85;
      if (rad > 0.3 && Math.hypot(x, z) < 820) {
        const rc: TreeCol = { x, z, r: rad, base: h - 0.5, top: h + s * 0.15 + sy * 0.85 };
        const key = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
        const arr = this.rockGrid.get(key);
        if (arr) arr.push(rc);
        else this.rockGrid.set(key, [rc]);
      }
    }
    this.addChunked(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshLambertMaterial({ color: rockBaseColor, flatShading: true }),
      rockItems,
    );

    // ── semak
    const bushCount = Math.round((mapId === "savana" ? 950 : mapId === "salju" ? 980 : 1250) * Q.vegetation);
    const bushPal =
      mapId === "salju"
        ? ["#b8cad4", "#7e95a0", "#d8e5ec", "#5e747c"]
        : mapId === "savana"
          ? ["#968438", "#757830", "#b5853b", "#64692c", "#a36a30"]
          : ["#5b6f33", "#6f7a36", "#9a7a34", "#4f6230", "#a8632e"];
    this.bushes = [];
    const bushItems: ChunkItem[] = [];
    for (let i = 0; i < bushCount; i++) {
      let x = 0;
      let z = 0;
      let h = 0;
      for (let k = 0; k < 6; k++) {
        x = (rng() - 0.5) * 1580;
        z = (rng() - 0.5) * 1580;
        h = heightAt(x, z);
        if (h > WATER_LEVEL + 0.5 && Math.hypot(x, z) > 10) break;
      }
      e.set(0, rng() * 6, 0);
      q.setFromEuler(e);
      const s = 0.55 + rng() * 1.05;
      v.set(x, h + s * 0.25, z);
      sc.set(s * 1.25, s * 0.75, s * 1.25);
      m4.compose(v, q, sc);
      col.set(bushPal[Math.floor(rng() * bushPal.length)]);
      bushItems.push({ x, z, m: m4.clone(), c: col.clone() });
      if (Math.hypot(x, z) < 780) this.bushes.push({ x, z, r: s * 1.35 });
    }
    this.addChunked(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshLambertMaterial({ color: "#ffffff", flatShading: true }),
      bushItems,
    );
  }

  /**
   * Bagi instance ke petak-petak 300 m agar frustum culling bisa membuang
   * petak di luar pandangan (sebelumnya satu InstancedMesh raksasa selalu dirender penuh).
   */
  private addChunked(geo: THREE.BufferGeometry, mat: THREE.Material, items: ChunkItem[], renderOrder = 0) {
    if (items.length === 0) {
      geo.dispose();
      mat.dispose();
      return;
    }
    const TILE = 300;
    const buckets = new Map<string, ChunkItem[]>();
    for (const it of items) {
      const key = `${Math.floor(it.x / TILE)},${Math.floor(it.z / TILE)}`;
      const b = buckets.get(key);
      if (b) b.push(it);
      else buckets.set(key, [it]);
    }
    for (const list of buckets.values()) {
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => {
        inst.setMatrixAt(i, it.m);
        if (it.c) inst.setColorAt(i, it.c);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = true;
      inst.renderOrder = renderOrder;
      this.group.add(inst);
    }
  }

  /** Dek kayu tempat pemburu mengintai. */
  private buildStand() {
    const wood = new THREE.MeshLambertMaterial({ color: "#6b4a2c", flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: "#3f2c1b", flatShading: true });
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
    g.position.set(0, getStandY(), 0);
    this.group.add(g);
  }

  /** Landmark bioma: kabin pemburu / pos pengintai di kejauhan sebagai orientasi navigasi. */
  private buildLandmarks(mapId: MapId) {
    const woodColor = mapId === "salju" ? "#5a493c" : mapId === "savana" ? "#8b633c" : "#68472b";
    const roofColor = mapId === "salju" ? "#dce6ee" : mapId === "savana" ? "#c28f52" : "#3c3127";
    const darkColor = mapId === "salju" ? "#2c3138" : mapId === "savana" ? "#4a3320" : "#2d2117";

    const wood = new THREE.MeshLambertMaterial({ color: woodColor, flatShading: true });
    const roof = new THREE.MeshLambertMaterial({ color: roofColor, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: darkColor, flatShading: true });

    const [cx, cz] = mapId === "salju" ? [88, -112] : mapId === "savana" ? [108, -98] : [115, -125];
    const cy = heightAt(cx, cz);
    if (cy > WATER_LEVEL + 1.2) {
      const cabin = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 4.2), wood);
      body.position.y = 1.4;
      const top = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.1, 4).rotateY(Math.PI / 4), roof);
      top.position.y = 3.85;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.0, 0.12), dark);
      door.position.set(0, 1.0, 2.12);
      cabin.add(body, top, door);
      cabin.position.set(cx, cy - 0.15, cz);
      cabin.rotation.y = 0.6;
      this.group.add(cabin);
    }

    const [tx, tz] = mapId === "salju" ? [-210, 120] : mapId === "savana" ? [-220, 130] : [-265, 140];
    const ty = heightAt(tx, tz);
    if (ty > WATER_LEVEL + 2) {
      const tower = new THREE.Group();
      for (const [px, pz] of [
        [-1.3, -1.3],
        [1.3, -1.3],
        [-1.3, 1.3],
        [1.3, 1.3],
      ]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.5, 6), dark);
        post.position.set(px, 3.6, pz);
        tower.add(post);
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 3.2), wood);
      deck.position.y = 5.4;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.4, 4).rotateY(Math.PI / 4), roof);
      cap.position.y = 8.0;
      tower.add(deck, cap);
      tower.position.set(tx, ty - 0.2, tz);
      this.group.add(tower);
    }
  }

  /** Cek apakah posisi (x, z) berada di dalam semak (untuk bonus sembunyi). */
  inBush(x: number, z: number): boolean {
    for (const b of this.bushes) {
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz < b.r * b.r) return true;
    }
    return false;
  }

  /** Tinggi pijakan efektif (tanah atau permukaan batu bila pemain melompat ke atasnya). */
  supportHeightAt(x: number, z: number, feetY: number, radius = 0.45): number {
    let ground = heightAt(x, z);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const arr = this.rockGrid.get(cellKey(cx + i, cz + j));
        if (!arr) continue;
        for (const r of arr) {
          const dx = x - r.x;
          const dz = z - r.z;
          const maxD = r.r + radius * 0.6;
          if (dx * dx + dz * dz < maxD * maxD && feetY >= r.top - 0.38) {
            if (r.top > ground) ground = r.top;
          }
        }
      }
    }
    return ground;
  }

  /** Dorong pemain keluar dari batang pohon & batu, serta jaga tetap di area lembah yang bisa dilalui. */
  resolvePlayerPos(
    curX: number,
    curZ: number,
    nextX: number,
    nextZ: number,
    feetY = -Infinity,
    radius = 0.55,
  ): { x: number; z: number; blocked: boolean } {
    let x = nextX;
    let z = nextZ;
    let blocked = false;

    // Batas alami pegunungan lembah
    const dist = Math.hypot(x, z);
    const maxR = WORLD_RADIUS - 18;
    if (dist > maxR) {
      const s = maxR / dist;
      x *= s;
      z *= s;
      blocked = true;
    }

    // Kolisi batang pohon & batu lewat spatial grid
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const key = cellKey(cx + i, cz + j);
        const trees = this.grid.get(key);
        if (trees) {
          for (const t of trees) {
            const dx = x - t.x;
            const dz = z - t.z;
            const minD = t.r + radius;
            const d2 = dx * dx + dz * dz;
            if (d2 < minD * minD) {
              const d = Math.sqrt(d2) || 0.001;
              x = t.x + (dx / d) * minD;
              z = t.z + (dz / d) * minD;
            }
          }
        }
        const rocks = this.rockGrid.get(key);
        if (rocks) {
          for (const r of rocks) {
            // Jika kaki pemain berada di atas permukaan batu, biarkan berdiri/melompat di atasnya
            if (feetY >= r.top - 0.35) continue;
            const dx = x - r.x;
            const dz = z - r.z;
            const minD = r.r + radius;
            const d2 = dx * dx + dz * dz;
            if (d2 < minD * minD) {
              const d = Math.sqrt(d2) || 0.001;
              x = r.x + (dx / d) * minD;
              z = r.z + (dz / d) * minD;
            }
          }
        }
      }
    }

    // Jangan masuk air dalam atau lereng terlalu curam
    const h = heightAt(x, z);
    const curH = heightAt(curX, curZ);
    const stepD = Math.hypot(x - curX, z - curZ);
    const slope = stepD > 0.001 ? (h - curH) / stepD : 0;
    if (h < WATER_LEVEL + 0.15 || slope > 0.85) {
      return { x: curX, z: curZ, blocked: true };
    }
    return { x, z, blocked };
  }

  /** Tabrakan ruas peluru dengan batang pohon & batu. Mengembalikan t (0..1) atau -1. */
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
    const checkList = (arr: TreeCol[] | undefined) => {
      if (!arr) return;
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
    };
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const key = cellKey(cx + i, cz + j);
        checkList(this.grid.get(key));
        checkList(this.rockGrid.get(key));
      }
    }
    return best;
  }

  setEnvironment(timeOfDay: TimeOfDay, weather: WeatherKind) {
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    this.applyEnvironment();
  }

  private applyEnvironment() {
    const theme = BIOME_THEMES[currentMap];
    const t = this.timeOfDay;
    const w = this.weather;

    const skyTop = new THREE.Color(theme.skyTop);
    const skyHor = new THREE.Color(theme.skyHorizon);
    const sunCol = new THREE.Color(theme.sunColor);
    const fogCol = new THREE.Color(theme.fogColor);
    const cloudCol = new THREE.Color(theme.cloudColor);
    let hemiInt = theme.hemiIntensity;
    let sunInt = theme.sunLightIntensity;
    let fogDens = theme.fogDensity;
    let envInt = 0.42;
    let exposure = 1.02;
    let stars = 0;

    if (t === "siang") {
      SUN_DIR.set(0.32, 0.82, 0.45).normalize();
      skyTop.set(currentMap === "salju" ? "#4d78a6" : "#2f74c9");
      skyHor.set(currentMap === "salju" ? "#d5e4ef" : "#cde1f2");
      fogCol.copy(skyHor);
      sunCol.set("#fffbe8");
      cloudCol.set("#ffffff");
      hemiInt *= 1.15;
      sunInt *= 1.12;
      envInt = 0.5;
      exposure = 1.08;
    } else if (t === "senja") {
      SUN_DIR.set(0.84, 0.14, 0.34).normalize();
      skyTop.set("#1f2b4a");
      skyHor.set("#de7a42");
      fogCol.set("#c77b4c");
      sunCol.set("#ff9340");
      cloudCol.set("#e59668");
      hemiInt *= 0.72;
      sunInt *= 0.85;
      envInt = 0.24;
      exposure = 0.92;
    } else if (t === "malam") {
      SUN_DIR.set(-0.45, 0.52, -0.62).normalize();
      skyTop.set("#02040a");
      skyHor.set("#070c18");
      fogCol.set("#050912");
      sunCol.set("#89aad9");
      cloudCol.set("#0c1322");
      hemiInt = 0.14;
      sunInt = 0.24;
      envInt = 0.05;
      exposure = 0.76;
      stars = w === "cerah" ? 1.0 : 0.2;
      fogDens *= 1.45;
    } else {
      // pagi (default bioma)
      SUN_DIR.set(theme.sunDir[0], theme.sunDir[1], theme.sunDir[2]).normalize();
    }

    if (w === "kabut") {
      fogDens *= 2.85;
      sunInt *= 0.6;
      envInt *= 0.8;
      cloudCol.lerp(fogCol, 0.45);
    } else if (w === "hujan") {
      fogDens *= 2.15;
      sunInt *= 0.48;
      hemiInt *= 0.78;
      envInt *= 0.72;
      exposure *= 0.94;
      if (t === "malam") {
        skyTop.lerp(new THREE.Color("#03050b"), 0.6);
        skyHor.lerp(new THREE.Color("#080d17"), 0.55);
        fogCol.lerp(new THREE.Color("#04070e"), 0.65);
        cloudCol.lerp(new THREE.Color("#080e18"), 0.6);
      } else if (t === "senja") {
        skyTop.lerp(new THREE.Color("#1c222d"), 0.55);
        skyHor.lerp(new THREE.Color("#4f4444"), 0.55);
        fogCol.lerp(new THREE.Color("#473f40"), 0.55);
        cloudCol.lerp(new THREE.Color("#332f34"), 0.55);
      } else {
        skyTop.lerp(new THREE.Color("#2b3440"), 0.55);
        skyHor.lerp(new THREE.Color("#5c6875"), 0.5);
        fogCol.lerp(new THREE.Color("#6c7885"), 0.55);
        cloudCol.lerp(new THREE.Color("#48525e"), 0.55);
      }
    }

    this.scene.fog = new THREE.FogExp2(fogCol, fogDens);
    this.scene.environmentIntensity = envInt;
    this.recommendedExposure = exposure;
    this.skyUniforms.top.value.copy(skyTop);
    this.skyUniforms.horizon.value.copy(skyHor);
    this.skyUniforms.sunDir.value.copy(SUN_DIR);
    this.skyUniforms.sunColor.value.copy(sunCol);
    this.skyUniforms.stars.value = stars;

    this.cloudMat.color.copy(cloudCol);
    this.cloudMat.opacity = t === "malam" ? 0.35 : theme.cloudOpacity;

    const hemiSkyCol =
      t === "malam"
        ? new THREE.Color("#1b2c4a")
        : t === "senja"
          ? new THREE.Color("#5c638a")
          : new THREE.Color(theme.hemiSky);
    const hemiGndCol =
      t === "malam"
        ? new THREE.Color("#05080f")
        : t === "senja"
          ? new THREE.Color("#332219")
          : new THREE.Color(theme.hemiGround);
    this.hemiLight.color.copy(hemiSkyCol);
    this.hemiLight.groundColor.copy(hemiGndCol);
    this.hemiLight.intensity = hemiInt;
    this.sunLight.color.copy(sunCol);
    this.sunLight.intensity = sunInt;
    this.sunLight.position.copy(SUN_DIR).multiplyScalar(100);

    // Partikel hujan / salju
    const isSnow = currentMap === "salju";
    this.precip.visible = w === "hujan";
    this.precipMat.color.set(isSnow ? (t === "malam" ? "#9ab0c7" : "#f2f8ff") : t === "malam" ? "#4e6680" : "#cfe2f2");
    this.precipMat.size = isSnow ? 0.19 : 0.095;
    this.precipMat.opacity = isSnow ? (t === "malam" ? 0.65 : 0.85) : t === "malam" ? 0.36 : 0.48;
  }

  update(dt: number, camPos: THREE.Vector3) {
    this.sky.position.copy(camPos);
    this.clouds.rotation.y += dt * 0.0025;
    if (this.precip.visible) {
      const isSnow = currentMap === "salju";
      const fallSpd = isSnow ? 3.2 : 20.0;
      const driftX = isSnow ? 1.4 : 1.8;
      const arr = this.precipPos;
      const n = Math.min(arr.length / 3, this.precip.geometry.drawRange.count);
      for (let i = 0; i < n; i++) {
        const ix = i * 3;
        arr[ix] += driftX * dt;
        arr[ix + 1] -= fallSpd * dt;
        // Wrap around camera volume (44 × 26 × 44)
        let dx = arr[ix] - camPos.x;
        let dy = arr[ix + 1] - camPos.y;
        let dz = arr[ix + 2] - camPos.z;
        if (dx > 22) arr[ix] -= 44;
        else if (dx < -22) arr[ix] += 44;
        if (dy < -8) arr[ix + 1] += 26;
        else if (dy > 18) arr[ix + 1] -= 26;
        if (dz > 22) arr[ix + 2] -= 44;
        else if (dz < -22) arr[ix + 2] += 44;
      }
      (this.precip.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
