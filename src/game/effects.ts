import * as THREE from "three";
import { buildWorkbenchRifle } from "./workbenchRifle";
import type { RifleId } from "./armory";

/* ───────────────────────── partikel ───────────────────────── */

export class Particles {
  points: THREE.Points;
  private n: number;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private grav: Float32Array;
  private grow: Float32Array;
  private base: Float32Array;
  private alpha: Float32Array;
  private cursor = 0;
  private mat: THREE.ShaderMaterial;

  constructor(n = 700) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.base = new Float32Array(n);
    this.alpha = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("pcolor", new THREE.BufferAttribute(this.col, 4));
    geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute float size; attribute vec4 pcolor; varying vec4 vColor; uniform float uScale;
        void main() {
          vColor = pcolor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(512.0, size * uScale / max(0.05, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(vColor.rgb, vColor.a * smoothstep(0.5, 0.2, d));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  spawn(
    p: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    color: THREE.Color,
    alpha = 1,
    grav = 9.8,
    grow = 0,
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.n;
    this.pos[i * 3] = p.x;
    this.pos[i * 3 + 1] = p.y;
    this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = this.max[i] = life;
    this.base[i] = size;
    this.grav[i] = grav;
    this.grow[i] = grow;
    this.alpha[i] = alpha;
    this.col[i * 4] = color.r;
    this.col[i * 4 + 1] = color.g;
    this.col[i * 4 + 2] = color.b;
    this.col[i * 4 + 3] = alpha;
    this.size[i] = size;
  }

  /** Semburan acak dalam kerucut di sekitar arah `dir`. */
  burst(
    p: THREE.Vector3,
    dir: THREE.Vector3,
    count: number,
    speed: number,
    spread: number,
    life: number,
    size: number,
    color: THREE.Color,
    alpha = 1,
    grav = 9.8,
    grow = 0,
  ) {
    for (let i = 0; i < count; i++) {
      const sp = speed * (0.3 + Math.random() * 0.9);
      this.spawn(
        p,
        (dir.x + (Math.random() - 0.5) * spread) * sp,
        (dir.y + (Math.random() - 0.5) * spread) * sp,
        (dir.z + (Math.random() - 0.5) * spread) * sp,
        life * (0.5 + Math.random() * 0.8),
        size * (0.6 + Math.random() * 0.8),
        color,
        alpha,
        grav,
        grow,
      );
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera, viewportH: number) {
    this.mat.uniforms.uScale.value = viewportH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.size[i] = 0;
        this.col[i * 4 + 3] = 0;
        continue;
      }
      const dr = Math.exp(-1.6 * dt);
      this.vel[i * 3] *= dr;
      this.vel[i * 3 + 2] *= dr;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const k = this.life[i] / this.max[i];
      this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, k * 2);
      this.size[i] = this.base[i] * (1 + this.grow[i] * (1 - k));
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.pcolor.needsUpdate = true;
    g.attributes.size.needsUpdate = true;
  }
}

/* ───────────────────────── jejak uap peluru ───────────────────────── */

export class Trail {
  line: THREE.Line;
  private arr: Float32Array;
  private count = 0;
  private max: number;
  private mat: THREE.LineBasicMaterial;
  private fade = 0;
  private last = new THREE.Vector3();

  constructor(max = 900) {
    this.max = max;
    this.arr = new Float32Array(max * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.arr, 3));
    geo.setDrawRange(0, 0);
    this.mat = new THREE.LineBasicMaterial({ color: "#fff6e6", transparent: true, opacity: 0.7, depthWrite: false });
    this.line = new THREE.Line(geo, this.mat);
    this.line.frustumCulled = false;
    this.line.visible = false;
  }

  reset(p: THREE.Vector3) {
    this.count = 0;
    this.fade = 0;
    this.mat.opacity = 0.7;
    this.line.visible = true;
    this.force(p);
  }

  private force(p: THREE.Vector3) {
    if (this.count >= this.max) return;
    this.arr[this.count * 3] = p.x;
    this.arr[this.count * 3 + 1] = p.y;
    this.arr[this.count * 3 + 2] = p.z;
    this.count++;
    this.last.copy(p);
    this.line.geometry.setDrawRange(0, this.count);
    this.line.geometry.attributes.position.needsUpdate = true;
  }

  push(p: THREE.Vector3, minStep = 1.5) {
    if (this.last.distanceToSquared(p) >= minStep * minStep) this.force(p);
  }

  end(p: THREE.Vector3) {
    this.force(p);
    this.fade = 3.2;
  }

  update(realDt: number) {
    if (this.fade > 0) {
      this.fade -= realDt;
      this.mat.opacity = Math.max(0, (this.fade / 3.2) * 0.7);
      if (this.fade <= 0) this.line.visible = false;
    }
  }
}

/* ───────────────────────── cincin gelombang kejut ───────────────────────── */

/**
 * Riak udara di sekitar peluru. Cincin hidup di ruang lokal peluru (grup ini
 * diposisikan & diarahkan sama dengan peluru): lahir di ujung, lalu melebar
 * sambil tertinggal ke belakang melewati kamera — efek "terowongan" kecepatan.
 */
export class ShockRings {
  group = new THREE.Group();
  private rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number }[] = [];
  private cursor = 0;

  constructor(n = 12) {
    const geo = new THREE.RingGeometry(0.9, 1, 32);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.rings.push({ mesh, mat, t: 1 });
    }
  }

  spawn() {
    const r = this.rings[this.cursor];
    this.cursor = (this.cursor + 1) % this.rings.length;
    r.t = 0;
    r.mesh.visible = true;
  }

  update(realDt: number) {
    for (const r of this.rings) {
      if (r.t >= 1) continue;
      r.t += realDt / 0.6;
      if (r.t >= 1) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.position.z = 0.02 - r.t * 1.5;
      r.mesh.scale.setScalar(0.025 + r.t * 0.3);
      r.mat.opacity = Math.sin(r.t * Math.PI) * 0.26;
    }
  }

  clear() {
    for (const r of this.rings) {
      r.t = 1;
      r.mesh.visible = false;
    }
  }
}

/* ───────────────────────── peluru ───────────────────────── */

export const BULLET_VISUAL_SCALE = 3.4;

export function makeBullet() {
  const g = new THREE.Group();
  const pts: THREE.Vector2[] = [];
  const R = 0.0039;
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(R * 0.86, 0));
  pts.push(new THREE.Vector2(R, 0.0018));
  pts.push(new THREE.Vector2(R, 0.016));
  for (let i = 1; i <= 7; i++) {
    const t = i / 7;
    pts.push(new THREE.Vector2(R * Math.cos((t * Math.PI) / 2) ** 0.75, 0.016 + t * 0.016));
  }
  const geo = new THREE.LatheGeometry(pts, 20).rotateX(Math.PI / 2).translate(0, 0, -0.016);
  const body = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: "#c9793a", metalness: 0.55, roughness: 0.28, emissive: "#3a1a06" }),
  );
  // alur rifling supaya putaran peluru terlihat
  const grooveMat = new THREE.MeshStandardMaterial({ color: "#7a431c", metalness: 0.4, roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.0009, 0.0006, 0.011), grooveMat);
    const a = (i / 4) * Math.PI * 2;
    groove.position.set(Math.cos(a) * R, Math.sin(a) * R, -0.006);
    groove.rotation.z = a + Math.PI / 2;
    body.add(groove);
  }
  const spin = new THREE.Group();
  spin.add(body);
  g.add(spin);
  // ekor panas
  const wake = new THREE.Mesh(
    new THREE.ConeGeometry(0.0045, 0.5, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.27),
    new THREE.MeshBasicMaterial({
      color: "#fff1d6",
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  g.add(wake);
  g.scale.setScalar(BULLET_VISUAL_SCALE);
  g.visible = false;
  return { group: g, spin, wake };
}

/* ───────────────────────── senapan ───────────────────────── */

export interface RifleVisual {
  rifleId?: RifleId;
  muzzle?: "none" | "suppressor" | "brake";
  optic?: "std" | "long" | "thermal";
  underbarrel?: "none" | "bipod";
  magazine?: "std" | "ext";
}

/** Senapan bolt-action berdetail tinggi (berbagi rig dengan Bengkel 3D). Sumbu laras = -Z lokal. */
export function makeRifle(vis: RifleVisual = {}) {
  const rig = buildWorkbenchRifle({
    rifle: vis.rifleId ?? "308",
    muzzle: vis.muzzle ?? "none",
    optic: vis.optic ?? "std",
    underbarrel: vis.underbarrel ?? "none",
    magazine: vis.magazine ?? "std",
  });
  const g = new THREE.Group();
  rig.root.position.set(0, -0.02, 0);
  rig.root.rotation.y = Math.PI / 2;
  rig.root.scale.setScalar(0.52);
  g.add(rig.root);
  g.userData.boltGroup = rig.boltGroup;
  g.userData.boltBaseX = rig.boltBaseX;
  g.userData.disposeRig = rig.dispose;
  return g;
}

/* ───────────────────────── kilatan moncong ───────────────────────── */

export function makeFlash() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,240,1)");
  grad.addColorStop(0.25, "rgba(255,214,130,0.9)");
  grad.addColorStop(0.6, "rgba(255,120,30,0.35)");
  grad.addColorStop(1, "rgba(255,80,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  sprite.visible = false;
  return sprite;
}
