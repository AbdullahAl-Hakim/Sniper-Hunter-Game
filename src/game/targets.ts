import * as THREE from "three";
import { getStandY, heightAt } from "./world";

export interface TargetHit {
  label: string;
  dist: number;
  offset: number;
  ring: "bullseye" | "inner" | "outer";
  point: THREE.Vector3;
  moving: boolean;
}

interface RangeBoard {
  group: THREE.Group;
  pivot: THREE.Group;
  label: string;
  baseX: number;
  baseZ: number;
  y: number;
  radius: number;
  moving: boolean;
  phase: number;
  wobble: number;
  center: THREE.Vector3;
  normal: THREE.Vector3;
}

function makeTargetTexture(label: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ece5d0";
  g.fillRect(0, 0, 256, 256);

  const rings: [number, string][] = [
    [118, "#1b1f18"],
    [94, "#ece5d0"],
    [70, "#1b1f18"],
    [46, "#ece5d0"],
    [22, "#ff6a1f"],
  ];
  for (const [r, color] of rings) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(128, 128, r, 0, Math.PI * 2);
    g.fill();
  }
  // garis bidik silang tipis
  g.strokeStyle = "rgba(0,0,0,0.22)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(128, 12);
  g.lineTo(128, 244);
  g.moveTo(12, 128);
  g.lineTo(244, 128);
  g.stroke();

  // label jarak di atas
  g.fillStyle = "#11150e";
  g.font = "bold 24px monospace";
  g.textAlign = "center";
  g.fillText(label, 128, 28);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Lapangan tembak untuk Mode Latihan: sasaran statis 100–400 m + 1 sasaran bergerak 150 m. */
export class TargetRange {
  group = new THREE.Group();
  private boards: RangeBoard[] = [];
  private active = false;

  constructor(scene: THREE.Scene) {
    this.group.visible = false;
    scene.add(this.group);
    this.build();
  }

  rebuild() {
    const disposedMats = new Set<THREE.Material>();
    const disposedTex = new Set<THREE.Texture>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || disposedMats.has(m)) continue;
        disposedMats.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map && !disposedTex.has(std.map)) {
          disposedTex.add(std.map);
          std.map.dispose();
        }
        m.dispose();
      }
    });
    this.group.clear();
    this.boards = [];
    this.build();
  }

  private build() {
    const wood = new THREE.MeshStandardMaterial({ color: "#5e4128", roughness: 0.92, flatShading: true });
    const metal = new THREE.MeshStandardMaterial({ color: "#34393e", roughness: 0.65, metalness: 0.25 });
    const eyeY = getStandY() + 1.65;

    // Arah pandang latihan: menghadap ke selatan-barat (-X, +Z) yang relatif terbuka, atau -Z langsung
    const configs: { dist: number; side: number; radius: number; moving: boolean; label: string }[] = [
      { dist: 100, side: -10, radius: 0.72, moving: false, label: "100m" },
      { dist: 150, side: 0, radius: 0.82, moving: true, label: "150m" },
      { dist: 200, side: 14, radius: 0.92, moving: false, label: "200m" },
      { dist: 300, side: -18, radius: 1.15, moving: false, label: "300m" },
      { dist: 400, side: 20, radius: 1.38, moving: false, label: "400m" },
    ];

    for (const cfg of configs) {
      const x = cfg.side;
      const z = -cfg.dist;
      const ground = heightAt(x, z);
      // Pastikan papan sasaran selalu terlihat jelas dari bukit pengintai
      const boardY = Math.max(ground + cfg.radius + 1.35, eyeY - cfg.dist * 0.055);
      const postH = Math.max(1.6, boardY - ground);

      const g = new THREE.Group();
      g.position.set(x, ground, z);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, postH, 0.16), cfg.moving ? metal : wood);
      post.position.y = postH * 0.5;
      g.add(post);

      const pivot = new THREE.Group();
      pivot.position.y = postH;
      g.add(pivot);

      const tex = makeTargetTexture(cfg.moving ? "GERAK" : cfg.label);
      const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
      const backMat = new THREE.MeshStandardMaterial({ color: "#3a332a", roughness: 0.9 });
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.radius * 2, cfg.radius * 2, 0.1),
        [backMat, backMat, backMat, backMat, boardMat, backMat],
      );
      pivot.add(board);

      this.group.add(g);
      this.boards.push({
        group: g,
        pivot,
        label: cfg.moving ? `Sasaran Bergerak ${cfg.label}` : `Sasaran ${cfg.label}`,
        baseX: x,
        baseZ: z,
        y: boardY,
        radius: cfg.radius,
        moving: cfg.moving,
        phase: 0,
        wobble: 0,
        center: new THREE.Vector3(x, boardY, z),
        normal: new THREE.Vector3(0, 0, 1),
      });
    }
  }

  setActive(on: boolean) {
    this.active = on;
    this.group.visible = on;
    for (const b of this.boards) {
      b.phase = 0;
      b.wobble = 0;
      b.pivot.rotation.x = 0;
    }
  }

  update(dt: number) {
    if (!this.active) return;
    for (const b of this.boards) {
      if (b.moving) {
        b.phase += dt * 0.55;
        const x = b.baseX + Math.sin(b.phase) * 18;
        const ground = heightAt(x, b.baseZ);
        b.group.position.set(x, ground, b.baseZ);
        b.center.set(x, ground + b.pivot.position.y, b.baseZ);
      } else {
        b.center.set(b.baseX, b.group.position.y + b.pivot.position.y, b.baseZ);
      }
      if (b.wobble > 0) {
        b.wobble = Math.max(0, b.wobble - dt * 2.4);
        b.pivot.rotation.x = -Math.sin(b.wobble * Math.PI * 3) * 0.28 * b.wobble;
      } else {
        b.pivot.rotation.x = 0;
      }
    }
  }

  hitTest(p0: THREE.Vector3, p1: THREE.Vector3, live: boolean): TargetHit | null {
    if (!this.active) return null;
    const dz = p1.z - p0.z;
    if (Math.abs(dz) < 1e-6) return null;
    for (const b of this.boards) {
      const planeZ = b.center.z;
      const t = (planeZ - p0.z) / dz;
      if (t < 0 || t > 1) continue;
      const hx = p0.x + (p1.x - p0.x) * t;
      const hy = p0.y + (p1.y - p0.y) * t;
      const dx = hx - b.center.x;
      const dy = hy - b.center.y;
      if (Math.abs(dx) > b.radius || Math.abs(dy) > b.radius) continue;
      const off = Math.hypot(dx, dy);
      if (off > b.radius * 1.05) continue;
      const ratio = off / b.radius;
      const ring: "bullseye" | "inner" | "outer" = ratio <= 0.24 ? "bullseye" : ratio <= 0.58 ? "inner" : "outer";
      if (live) b.wobble = 1;
      const eyeY = getStandY() + 1.65;
      return {
        label: b.label,
        dist: Math.hypot(hx, hy - eyeY, planeZ),
        offset: off,
        ring,
        point: new THREE.Vector3(hx, hy, planeZ),
        moving: b.moving,
      };
    }
    return null;
  }

  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { label: string; state: string; dist: number } | null {
    if (!this.active || Math.abs(dir.z) < 1e-6) return null;
    let best: { label: string; state: string; dist: number } | null = null;
    for (const b of this.boards) {
      const t = (b.center.z - origin.z) / dir.z;
      if (t < 2 || t > maxDist) continue;
      const hx = origin.x + dir.x * t;
      const hy = origin.y + dir.y * t;
      if (Math.abs(hx - b.center.x) > b.radius || Math.abs(hy - b.center.y) > b.radius) continue;
      if (!best || t < best.dist) {
        best = { label: b.label, state: b.moving ? "Bergerak" : "Latihan", dist: t };
      }
    }
    return best;
  }
}
