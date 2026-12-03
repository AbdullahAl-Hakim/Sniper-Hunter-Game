import * as THREE from "three";

/**
 * Model balistik eksternal sederhana tapi jujur secara fisika:
 *  - gravitasi
 *  - hambatan udara kuadratik relatif terhadap massa udara (jadi angin
 *    menggeser peluru lewat drag, bukan sekadar "dorongan samping")
 *  - garis bidik berada di atas laras, laras didongakkan sesuai jarak zero
 */
export const MUZZLE_V = 830; // m/s
export const DRAG_K = 0.00075; // 1/m  → ~660 m/s di 300 m
export const GRAVITY = 9.81;
export const SIGHT_H = 0.05; // tinggi teropong di atas laras (m)
export const MUZZLE_FWD = 0.78; // jarak moncong dari mata (m)
export const SOUND_SPEED = 343;

export const ZERO_DISTANCES = [100, 150, 200, 300, 400];

/** Satu langkah integrasi (semi-implicit Euler). Mengubah pos & vel di tempat. */
export function stepBullet(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  wind: THREE.Vector3,
  dt: number,
  dragK: number = DRAG_K,
) {
  const rx = vel.x - wind.x;
  const ry = vel.y - wind.y;
  const rz = vel.z - wind.z;
  const k = dragK * Math.sqrt(rx * rx + ry * ry + rz * rz);
  vel.x -= k * rx * dt;
  vel.y -= (k * ry + GRAVITY) * dt;
  vel.z -= k * rz * dt;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;
}

/** Sudut dongak laras supaya lintasan memotong garis bidik tepat di `dist`. */
export function zeroAngle(dist: number, muzzleV: number = MUZZLE_V, dragK: number = DRAG_K): number {
  let th = 0;
  const dt = 0.0005;
  for (let it = 0; it < 6; it++) {
    let x = MUZZLE_FWD;
    let y = -SIGHT_H;
    let vx = muzzleV * Math.cos(th);
    let vy = muzzleV * Math.sin(th);
    let px = x;
    let py = y;
    while (x < dist) {
      px = x;
      py = y;
      const k = dragK * Math.hypot(vx, vy);
      vx -= k * vx * dt;
      vy -= (k * vy + GRAVITY) * dt;
      x += vx * dt;
      y += vy * dt;
    }
    const f = (dist - px) / (x - px || 1);
    th -= (py + (y - py) * f) / dist;
  }
  return th;
}

export function computeZeroAngles(muzzleV: number = MUZZLE_V, dragK: number = DRAG_K): number[] {
  return ZERO_DISTANCES.map((d) => zeroAngle(d, muzzleV, dragK));
}

export const ZERO_ANGLES = computeZeroAngles(MUZZLE_V, DRAG_K);

const _p = new THREE.Vector3();
const _pp = new THREE.Vector3();
const _v = new THREE.Vector3();

export interface Solution {
  /** posisi peluru relatif garis bidik pada jarak tsb, dalam mil (+ = di atas) */
  upMil: number;
  /** + = di kanan garis bidik */
  rightMil: number;
  tof: number;
  speed: number;
}

/**
 * Kalkulator balistik: menembakkan peluru virtual dengan hukum yang sama
 * persis dengan peluru asli, lalu mengukur selisihnya dari garis bidik.
 */
export function solve(
  eye: THREE.Vector3,
  aim: THREE.Vector3,
  up: THREE.Vector3,
  right: THREE.Vector3,
  wind: THREE.Vector3,
  zeroAng: number,
  range: number,
  muzzleV: number = MUZZLE_V,
  dragK: number = DRAG_K,
): Solution {
  _v.copy(aim).multiplyScalar(Math.cos(zeroAng)).addScaledVector(up, Math.sin(zeroAng)).multiplyScalar(muzzleV);
  _p.copy(eye).addScaledVector(up, -SIGHT_H).addScaledVector(aim, MUZZLE_FWD);
  _pp.copy(_p);
  let t = 0;
  let along = MUZZLE_FWD;
  let prevAlong = along;
  const dt = 0.002;
  while (along < range && t < 3) {
    _pp.copy(_p);
    prevAlong = along;
    stepBullet(_p, _v, wind, dt, dragK);
    t += dt;
    along = (_p.x - eye.x) * aim.x + (_p.y - eye.y) * aim.y + (_p.z - eye.z) * aim.z;
  }
  const f = Math.min(1, Math.max(0, (range - prevAlong) / (along - prevAlong || 1)));
  _pp.lerp(_p, f);
  const ox = _pp.x - eye.x - aim.x * range;
  const oy = _pp.y - eye.y - aim.y * range;
  const oz = _pp.z - eye.z - aim.z * range;
  return {
    upMil: ((ox * up.x + oy * up.y + oz * up.z) / range) * 1000,
    rightMil: ((ox * right.x + oy * right.y + oz * right.z) / range) * 1000,
    tof: t,
    speed: _v.length(),
  };
}
