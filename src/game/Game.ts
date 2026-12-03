import * as THREE from "three";
import { EYE, WATER_LEVEL, World, heightAt } from "./world";
import { AnimalManager, ZONE_INFO, type Animal, type Hit, type Zone } from "./animals";
import { MUZZLE_FWD, MUZZLE_V, SIGHT_H, ZERO_ANGLES, ZERO_DISTANCES, solve, stepBullet } from "./ballistics";
import { Particles, ShockRings, Trail, makeBullet, makeFlash, makeRifle } from "./effects";
import { Sfx } from "./audio";
import type { CamMode, GameCallbacks, GameOptions, HudState, Summary, Trophy } from "./types";

const HIP_FOV = 62;
const MAG_SIZE = 5;
const TOTAL_AMMO = 15;
const BOLT_TIME = 1.3;
const RELOAD_TIME = 2.9;
const ZOOM_MIN = 4;
const ZOOM_MAX = 24;
const SUBSTEP = 0.0005;
const BEST_KEY = "rimba-sniper-best";
const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const scopedFov = (zoom: number) => (2 * Math.atan(Math.tan((HIP_FOV * DEG) / 2) / zoom)) / DEG;

const C_BLOOD = new THREE.Color("#7d1010");
const C_DUST = new THREE.Color("#b9a27a");
const C_BARK = new THREE.Color("#6d4b2d");
const C_WATER = new THREE.Color("#eaf5f8");
const C_SMOKE = new THREE.Color("#d8d4cc");
const C_FUR = new THREE.Color("#a08a6a");

interface Bullet {
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  t: number;
  travelled: number;
  alive: boolean;
}

interface BulletCam {
  phase: "fly" | "kill" | "miss";
  t: number;
  cruise: number;
  approach: number;
  apB: number;
  animal: Animal | null;
  dur: number;
  look: THREE.Vector3;
  side: THREE.Vector3;
  dirH: THREE.Vector3;
  orbit: number;
  ringT: number;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();

export class Game {
  readonly isTouch: boolean;

  private container: HTMLElement;
  private reticle: HTMLCanvasElement;
  private rctx: CanvasRenderingContext2D;
  private cb: GameCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: World;
  private animals: AnimalManager;
  private particles = new Particles(800);
  private trail = new Trail();
  private rings = new ShockRings();
  private bulletVis = makeBullet();
  private rifle = makeRifle();
  private flash = makeFlash();
  private sfx = new Sfx();

  private raf = 0;
  private last = 0;
  private disposed = false;

  private mode: "menu" | "play" | "bulletcam" = "menu";
  private paused = false;
  private ended = false;
  private played = false;
  private timeScale = 1;
  private simTime = 0;
  private opts: GameOptions = { assist: true, camMode: "selalu" };

  // bidikan
  private yaw = 0;
  private pitch = -0.1;
  private scoped = false;
  private zoom = 8;
  private zeroIdx = 0;
  private swayT = 0;
  private swayP = 0;
  private swayY = 0;
  private holdF = 1;
  private breath = 1;
  private exhausted = false;
  private holding = false;
  private holdTouch = false;
  private heartT = 0;
  private recoil = 0;
  private recoilYaw = 0;

  // senjata
  private mag = MAG_SIZE;
  private reserve = TOTAL_AMMO - MAG_SIZE;
  private boltT = 0;
  private boltSound = false;
  private reloadT = 0;

  // statistik
  private score = 0;
  private kills = 0;
  private shots = 0;
  private hits = 0;
  private longest = 0;
  private trophies: Trophy[] = [];
  private idSeq = 1;
  private endT = 0;

  // angin
  private wind = new THREE.Vector3();
  private windAng = 0;
  private windSpd = 2;
  private windAngT = 0;
  private windSpdT = 2;
  private windTimer = 20;

  private bullet: Bullet | null = null;
  private bc: BulletCam | null = null;

  // pengukur jarak & solusi balistik
  private range: number | null = null;
  private targetName: string | null = null;
  private targetState: string | null = null;
  private sol: { up: number; right: number } | null = null;
  private rangeT = 0;
  private hudT = 0;

  // input
  private keys = new Set<string>();
  private locked = false;
  private freeLook = false;
  private mouseNX = 0;
  private mouseNY = 0;
  private touchId: number | null = null;
  private touchX = 0;
  private touchY = 0;
  private reticleShown = true;

  constructor(container: HTMLElement, reticle: HTMLCanvasElement, cb: GameCallbacks) {
    this.container = container;
    this.reticle = reticle;
    this.rctx = reticle.getContext("2d")!;
    this.cb = cb;
    this.isTouch = window.matchMedia("(pointer: coarse)").matches && "ontouchstart" in window;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.touchAction = "none";
    el.setAttribute("aria-label", "Pemandangan permainan 3D");
    container.appendChild(el);

    this.camera = new THREE.PerspectiveCamera(HIP_FOV, 1, 0.1, 2600);
    this.camera.rotation.order = "YXZ";
    this.camera.position.copy(EYE);

    this.world = new World(this.scene, this.renderer.capabilities.getMaxAnisotropy());
    this.animals = new AnimalManager(this.scene);
    this.animals.onBleedOut = (a) => this.onBleedOut(a);
    this.scene.add(this.particles.points, this.trail.line, this.rings.group, this.bulletVis.group, this.rifle, this.flash);
    this.rifle.visible = false;

    this.faceHerd();
    this.pickWind(true);
    this.resize();

    window.addEventListener("resize", this.resize);
    document.addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("pointerlockchange", this.onLockChange);
    document.addEventListener("pointerlockerror", this.onLockError);
    window.addEventListener("blur", this.onBlur);
    el.addEventListener("mousedown", this.onMouseDown);
    el.addEventListener("contextmenu", this.onContext);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    el.addEventListener("touchstart", this.onTouchStart, { passive: false });
    el.addEventListener("touchmove", this.onTouchMove, { passive: false });
    el.addEventListener("touchend", this.onTouchEnd);
    el.addEventListener("touchcancel", this.onTouchEnd);

    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ════════════════════════ API publik ════════════════════════ */

  start(opts: GameOptions) {
    this.opts = { ...opts };
    if (this.played) this.animals.reset();
    this.played = true;
    this.mode = "play";
    this.paused = false;
    this.ended = false;
    this.timeScale = 1;
    this.score = this.kills = this.shots = this.hits = this.longest = 0;
    this.trophies = [];
    this.mag = MAG_SIZE;
    this.reserve = TOTAL_AMMO - MAG_SIZE;
    this.boltT = this.reloadT = this.endT = 0;
    this.breath = 1;
    this.exhausted = false;
    this.scoped = false;
    this.zoom = 8;
    this.zeroIdx = 0;
    this.recoil = this.recoilYaw = 0;
    this.pitch = -0.1;
    this.bullet = null;
    this.bc = null;
    this.keys.clear();
    this.camera.near = 0.1;
    this.camera.fov = HIP_FOV;
    this.camera.updateProjectionMatrix();
    this.faceHerd();
    this.pickWind(true);
    this.sfx.init();
    this.sfx.suspend(false);
    this.requestLock();
    this.emitHud();
  }

  pause() {
    if (this.paused || this.mode === "menu" || this.ended) return;
    this.paused = true;
    this.keys.clear();
    this.sfx.suspend(true);
    if (document.pointerLockElement) document.exitPointerLock();
    this.cb.onPause();
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.last = performance.now();
    this.sfx.suspend(false);
    this.requestLock();
  }

  endSession() {
    this.paused = false;
    this.sfx.suspend(false);
    this.finish();
  }

  toMenu() {
    this.mode = "menu";
    this.ended = false;
    this.paused = false;
  }

  fire() {
    if (this.mode !== "play" || this.paused || this.ended) return;
    if (this.reloadT > 0 || this.boltT > 0) return;
    if (this.mag <= 0) {
      this.sfx.dry();
      if (this.reserve > 0) this.reload();
      else this.cb.onMessage("Amunisi habis");
      return;
    }
    this.mag--;
    this.shots++;
    const cam = this.camera;
    cam.updateMatrixWorld();
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const zang = ZERO_ANGLES[this.zeroIdx];
    const dir = fwd.clone().multiplyScalar(Math.cos(zang)).addScaledVector(up, Math.sin(zang));
    const origin = EYE.clone().addScaledVector(up, -SIGHT_H).addScaledVector(fwd, MUZZLE_FWD);
    this.bullet = {
      pos: origin.clone(),
      prev: origin.clone(),
      vel: dir.multiplyScalar(MUZZLE_V),
      t: 0,
      travelled: 0,
      alive: true,
    };
    this.animals.nearMiss.d = Infinity;
    this.trail.reset(origin);
    this.sfx.shot();
    this.animals.broadcastShot(this.simTime);
    this.boltT = BOLT_TIME;
    this.boltSound = true;
    this.particles.burst(origin, fwd, 12, 2.5, 0.5, 1.3, 0.1, C_SMOKE, 0.3, -0.5, 2.5);

    const pred = this.predict();
    const useCam = this.opts.camMode === "selalu" || (this.opts.camMode === "kena" && pred.animal);
    if (useCam) this.startBulletCam(pred.tof, fwd, up, origin);
    else {
      const fovRad = cam.fov * DEG;
      this.recoil += this.scoped ? fovRad * 0.2 : 0.045;
      this.recoilYaw += (Math.random() - 0.5) * (this.scoped ? fovRad * 0.08 : 0.02);
    }
  }

  toggleScope() {
    if (this.mode !== "play" || this.paused) return;
    this.scoped = !this.scoped;
    this.sfx.click();
    if (!this.scoped) {
      this.range = null;
      this.sol = null;
      this.targetName = null;
    }
    this.rangeT = 0;
  }

  zoomBy(f: number) {
    if (this.mode !== "play") return;
    this.zoom = clamp(this.zoom * f, ZOOM_MIN, ZOOM_MAX);
  }

  setHold(on: boolean) {
    this.holdTouch = on;
  }

  reload() {
    if (this.mode !== "play" || this.reloadT > 0 || this.mag >= MAG_SIZE) return;
    if (this.reserve <= 0) {
      this.cb.onMessage("Tidak ada peluru cadangan");
      return;
    }
    this.reloadT = RELOAD_TIME;
    this.boltT = 0;
    this.boltSound = false;
    this.sfx.reload();
  }

  cycleZero(d: number, wrap = false) {
    if (this.mode !== "play") return;
    const len = ZERO_DISTANCES.length;
    const n = wrap ? (this.zeroIdx + d + len) % len : clamp(this.zeroIdx + d, 0, len - 1);
    if (n !== this.zeroIdx) {
      this.zeroIdx = n;
      this.sfx.click();
      this.rangeT = 0;
    }
  }

  cycleCam() {
    const order: CamMode[] = ["selalu", "kena", "mati"];
    this.opts.camMode = order[(order.indexOf(this.opts.camMode) + 1) % 3];
    const label = { selalu: "selalu", kena: "saat kena sasaran", mati: "mati" }[this.opts.camMode];
    this.cb.onMessage(`Kamera peluru: ${label}`);
  }

  toggleMute() {
    this.sfx.setMuted(!this.sfx.muted);
    this.emitHud();
  }

  skipBulletCam() {
    if (this.mode !== "bulletcam" || !this.bc || this.paused) return;
    if (this.bc.phase === "fly" && this.bc.t < 0.25) return;
    let guard = 0;
    while (this.bullet?.alive && guard++ < 500) {
      this.simTime += 0.01;
      this.animals.update(0.01, this.simTime);
      this.updateBullet(0.01);
    }
    this.endBulletCam();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    const el = this.renderer.domElement;
    window.removeEventListener("resize", this.resize);
    document.removeEventListener("mousemove", this.onMouseMove);
    document.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    document.removeEventListener("pointerlockerror", this.onLockError);
    window.removeEventListener("blur", this.onBlur);
    if (document.pointerLockElement === el) document.exitPointerLock();
    this.sfx.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.renderer.dispose();
    el.remove();
  }

  /* ════════════════════════ loop utama ════════════════════════ */

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const realDt = clamp((now - this.last) / 1000, 0.001, 0.05);
    this.last = now;
    if (!this.paused) {
      const simDt = realDt * this.timeScale;
      this.simTime += simDt;
      this.updateWind(simDt);
      this.animals.update(simDt, this.simTime);
      this.updateBullet(simDt);
      if (this.mode === "menu") this.updateMenu(realDt);
      else if (this.mode === "play") this.updatePlay(realDt);
      else this.updateBulletCam(realDt);
      this.particles.update(simDt, this.camera, this.renderer.domElement.height);
      this.trail.update(realDt);
      this.rings.update(realDt);
      this.world.update(realDt, this.camera.position);
      this.drawReticle();
      this.hudT -= realDt;
      if (this.hudT <= 0) {
        this.hudT = 0.08;
        this.emitHud();
      }
    }
    this.renderer.render(this.scene, this.camera);
  };

  private updateMenu(dt: number) {
    this.yaw += dt * 0.035;
    this.camera.fov = damp(this.camera.fov, 52, 3, dt);
    this.camera.near = 0.1;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(EYE);
    this.camera.rotation.set(-0.11 + Math.sin(this.simTime * 0.2) * 0.015, this.yaw, 0);
    this.rifle.visible = false;
  }

  private updateWind(dt: number) {
    this.windTimer -= dt;
    if (this.windTimer <= 0) this.pickWind(false);
    let d = (this.windAngT - this.windAng) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    this.windAng += d * (1 - Math.exp(-0.15 * dt));
    this.windSpd = damp(this.windSpd, this.windSpdT, 0.2, dt);
    const gust = 1 + Math.sin(this.simTime * 0.7) * 0.08 + Math.sin(this.simTime * 1.9 + 1) * 0.05;
    const sp = this.windSpd * gust;
    this.wind.set(Math.sin(this.windAng) * sp, 0, Math.cos(this.windAng) * sp);
  }

  private pickWind(init: boolean) {
    this.windAngT = init ? Math.random() * Math.PI * 2 : this.windAngT + (Math.random() - 0.5) * 1.4;
    this.windSpdT = 0.6 + Math.random() * Math.random() * 6.5;
    this.windTimer = 18 + Math.random() * 25;
    if (init) {
      this.windAng = this.windAngT;
      this.windSpd = this.windSpdT;
    }
  }

  private faceHerd() {
    const a = this.animals.animals[0];
    if (a) this.yaw = Math.atan2(-(a.x - EYE.x), -(a.z - EYE.z)) + 0.25;
  }

  /* ════════════════════════ mode bidik ════════════════════════ */

  private updatePlay(dt: number) {
    const cam = this.camera;
    const fovRad = cam.fov * DEG;

    // bidik halus dengan tombol panah
    const rate = fovRad * 0.3 * dt;
    if (this.keys.has("ArrowLeft")) this.yaw += rate;
    if (this.keys.has("ArrowRight")) this.yaw -= rate;
    if (this.keys.has("ArrowUp")) this.pitch += rate;
    if (this.keys.has("ArrowDown")) this.pitch -= rate;
    // tanpa pointer-lock: kursor di tepi layar memutar pandangan
    if (this.freeLook && !this.locked && !this.isTouch) {
      const edge = (v: number) => (Math.abs(v) > 0.8 ? (Math.sign(v) * (Math.abs(v) - 0.8)) / 0.2 : 0);
      this.yaw -= edge(this.mouseNX) * fovRad * 0.9 * dt;
      this.pitch -= edge(this.mouseNY) * fovRad * 0.6 * dt;
    }
    this.pitch = clamp(this.pitch, -1.15, 1.15);

    // kokang & isi ulang
    if (this.boltSound && this.reloadT <= 0) {
      this.boltSound = false;
      this.sfx.bolt(0.2);
    }
    if (this.boltT > 0) this.boltT -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const take = Math.min(MAG_SIZE - this.mag, this.reserve);
        this.mag += take;
        this.reserve -= take;
      }
    }

    // napas
    const wantHold =
      (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.holdTouch) && this.scoped && !this.exhausted;
    if (wantHold && this.breath > 0) {
      this.holding = true;
      this.breath -= dt / 6.5;
      if (this.breath <= 0) {
        this.breath = 0;
        this.exhausted = true;
        this.cb.onMessage("Kehabisan napas — bidikan goyah");
      }
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.sfx.heartbeat();
        this.heartT = 0.6 + this.breath * 0.4;
      }
    } else {
      this.holding = false;
      this.heartT = 0.15;
      this.breath = Math.min(1, this.breath + dt / (this.exhausted ? 5 : 7));
      if (this.exhausted && this.breath > 0.45) this.exhausted = false;
    }

    // goyangan: komponen napas (lambat, besar) + tremor otot (cepat, kecil)
    this.holdF = damp(this.holdF, this.holding ? 0.06 : this.exhausted ? 2.6 : 1, this.holding ? 5 : 2, dt);
    this.swayT += dt * (this.exhausted ? 1.7 : 1);
    const t = this.swayT;
    const A = (this.scoped ? 0.00075 : 0.0022) * this.holdF;
    const T = 0.00016 * (0.4 + 0.6 * Math.min(1, this.holdF));
    this.swayP = Math.sin(t * 1.55) * A + (Math.sin(t * 7.3) + Math.sin(t * 11.7 + 1.3) * 0.6) * T;
    this.swayY = Math.sin(t * 0.78 + 0.6) * A * 0.6 + (Math.sin(t * 6.1 + 2) + Math.sin(t * 13.3) * 0.5) * T;

    this.recoil = damp(this.recoil, 0, 5.5, dt);
    this.recoilYaw = damp(this.recoilYaw, 0, 5.5, dt);

    const targetFov = this.scoped ? scopedFov(this.zoom) : HIP_FOV;
    cam.fov = damp(cam.fov, targetFov, 16, dt);
    if (Math.abs(cam.fov - targetFov) < 0.01) cam.fov = targetFov;
    cam.updateProjectionMatrix();
    cam.position.copy(EYE);
    cam.rotation.set(this.pitch + this.swayP + this.recoil, this.yaw + this.swayY + this.recoilYaw, 0);

    // senapan di tangan
    const k = clamp((HIP_FOV - cam.fov) / 16, 0, 1);
    this.rifle.visible = k < 0.85;
    if (this.rifle.visible) {
      const re = this.reloadT > 0 ? Math.sin((1 - this.reloadT / RELOAD_TIME) * Math.PI) : 0;
      const bo = this.boltT > 0 ? Math.sin((1 - this.boltT / BOLT_TIME) * Math.PI) : 0;
      _a.set(
        lerp(0.115, 0, k) + bo * 0.012,
        lerp(-0.135, -SIGHT_H, k) - re * 0.09 + Math.sin(t * 1.55) * 0.002,
        lerp(-0.2, -0.05, k) + this.recoil * 1.2,
      );
      this.rifle.quaternion.copy(cam.quaternion);
      _q.setFromAxisAngle(_xAxis, re * 0.45 + this.recoil * 0.8);
      this.rifle.quaternion.multiply(_q);
      _q.setFromAxisAngle(_zAxis, bo * 0.12 - re * 0.25);
      this.rifle.quaternion.multiply(_q);
      this.rifle.position.copy(EYE).add(_a.applyQuaternion(cam.quaternion));
    }

    this.rangeT -= dt;
    if (this.rangeT <= 0) {
      this.rangeT = 0.1;
      this.updateRange();
    }

    // sesi berakhir saat peluru terakhir sudah mendarat
    if (this.mag === 0 && this.reserve === 0 && !this.bullet?.alive) {
      this.endT += dt;
      if (this.endT > 3) this.finish();
    }
  }

  private look(dx: number, dy: number) {
    const sens = 0.0022 * (Math.tan((this.camera.fov * DEG) / 2) / Math.tan((HIP_FOV * DEG) / 2));
    this.yaw -= clamp(dx, -300, 300) * sens;
    this.pitch = clamp(this.pitch - clamp(dy, -300, 300) * sens, -1.15, 1.15);
  }

  /** Pengukur jarak laser + kalkulator holdover. */
  private updateRange() {
    if (!this.scoped) {
      this.range = null;
      this.sol = null;
      this.targetName = this.targetState = null;
      return;
    }
    const cam = this.camera;
    cam.updateMatrixWorld();
    const fwd = cam.getWorldDirection(_d);
    const hit = this.animals.raycast(EYE, fwd, 900);
    let ground = -1;
    let d = 3;
    let step = 1.2;
    while (d < 1100) {
      _a.copy(EYE).addScaledVector(fwd, d);
      if (_a.y < Math.max(heightAt(_a.x, _a.z), WATER_LEVEL)) {
        let lo = d - step;
        let hi = d;
        for (let i = 0; i < 5; i++) {
          const mid = (lo + hi) / 2;
          _a.copy(EYE).addScaledVector(fwd, mid);
          if (_a.y < Math.max(heightAt(_a.x, _a.z), WATER_LEVEL)) hi = mid;
          else lo = mid;
        }
        ground = hi;
        break;
      }
      step = Math.max(1.2, d * 0.012);
      d += step;
    }
    if (hit && (ground < 0 || hit.dist < ground + 1.5)) {
      this.range = hit.dist;
      this.targetName = hit.animal.name;
      this.targetState = hit.animal.stateLabel;
    } else {
      this.range = ground > 0 ? ground : null;
      this.targetName = this.targetState = null;
    }
    if (this.range && this.range > 15) {
      _u.setFromMatrixColumn(cam.matrixWorld, 1);
      _r.setFromMatrixColumn(cam.matrixWorld, 0);
      const s = solve(EYE, fwd, _u, _r, this.wind, ZERO_ANGLES[this.zeroIdx], this.range);
      this.sol = { up: s.upMil, right: s.rightMil };
    } else this.sol = null;
  }

  /* ════════════════════════ peluru ════════════════════════ */

  /** Simulasi awal untuk memperkirakan waktu terbang & apakah akan mengenai hewan. */
  private predict() {
    const b = this.bullet!;
    const p = b.pos.clone();
    const v = b.vel.clone();
    const prev = new THREE.Vector3();
    const dt = 0.001;
    let t = 0;
    while (t < 3.2) {
      prev.copy(p);
      stepBullet(p, v, this.wind, dt);
      t += dt;
      if (this.animals.hitTest(prev, p, false)) return { tof: t, animal: true };
      if (p.y < Math.max(heightAt(p.x, p.z), WATER_LEVEL) || this.world.treeHit(prev, p) >= 0)
        return { tof: t, animal: false };
    }
    return { tof: 3.2, animal: false };
  }

  private updateBullet(simDt: number) {
    const b = this.bullet;
    if (!b || !b.alive) return;
    let rem = simDt;
    while (rem > 1e-12 && b.alive) {
      const h = Math.min(SUBSTEP, rem);
      rem -= h;
      b.prev.copy(b.pos);
      stepBullet(b.pos, b.vel, this.wind, h);
      b.t += h;
      b.travelled += b.prev.distanceTo(b.pos);

      const hit = this.animals.hitTest(b.prev, b.pos, true);
      if (hit) {
        this.onAnimalHit(hit);
        break;
      }
      const tt = this.world.treeHit(b.prev, b.pos);
      if (tt >= 0) {
        b.pos.lerpVectors(b.prev, b.pos, tt);
        this.onWorldHit("tree");
        break;
      }
      if (b.pos.y <= Math.max(heightAt(b.pos.x, b.pos.z), WATER_LEVEL)) {
        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 6; i++) {
          const mid = (lo + hi) / 2;
          _c.lerpVectors(b.prev, b.pos, mid);
          if (_c.y <= Math.max(heightAt(_c.x, _c.z), WATER_LEVEL)) hi = mid;
          else lo = mid;
        }
        b.pos.lerpVectors(b.prev, b.pos, hi);
        this.onWorldHit(heightAt(b.pos.x, b.pos.z) < WATER_LEVEL ? "water" : "ground");
        break;
      }
      if (b.travelled > 1500 || b.t > 4) {
        this.onWorldHit("gone");
        break;
      }
    }
    if (b.alive) this.trail.push(b.pos);
  }

  private onAnimalHit(hit: Hit) {
    const b = this.bullet!;
    b.alive = false;
    b.pos.copy(hit.point);
    this.trail.end(hit.point);
    const an = hit.animal;
    const info = ZONE_INFO[hit.zone];
    const dist = EYE.distanceTo(hit.point);
    const moving = an.speed > 2.5;
    this.hits++;

    const dir = _d.copy(b.vel).normalize();
    this.particles.burst(hit.point, dir, 26, 5.5, 0.9, 0.8, 0.07, C_BLOOD, 0.95, 7);
    _c.copy(dir).multiplyScalar(-1);
    this.particles.burst(hit.point, _c, 10, 2.5, 1.2, 0.5, 0.06, C_BLOOD, 0.9, 7);
    this.particles.burst(hit.point, UP, 8, 1.2, 1.5, 0.9, 0.14, C_FUR, 0.4, 1, 1.5);
    this.sfx.flesh();

    const killed = an.damage(hit.zone, dist);
    if (killed) {
      an.awarded = true;
      const tr = this.award(an, hit.zone, dist, moving, false);
      this.cb.onResult({
        id: this.idSeq++,
        kind: "kill",
        title: info.title,
        detail: `${an.name} · ${Math.round(dist)} m${moving ? " · sasaran bergerak" : ""}`,
        points: tr.points,
      });
    } else {
      this.cb.onResult({
        id: this.idSeq++,
        kind: "wound",
        title: "TERLUKA",
        detail: `${an.name} kena ${info.label.toLowerCase()} · ${Math.round(dist)} m — belum tumbang`,
        points: 0,
      });
    }

    if (this.mode === "bulletcam" && this.bc) {
      const bc = this.bc;
      bc.phase = "kill";
      bc.t = 0;
      bc.animal = an;
      bc.dur = killed ? 3.4 : 2.3;
      bc.look.copy(hit.point);
      bc.dirH.set(b.vel.x, 0, b.vel.z).normalize();
      bc.side.crossVectors(bc.dirH, UP).normalize();
      bc.orbit = 0;
      this.timeScale = 0.06;
      this.bulletVis.group.visible = false;
      this.rings.clear();
      this.sfx.boom();
      this.sfx.whoosh(0);
    }
  }

  private onWorldHit(kind: "ground" | "water" | "tree" | "gone") {
    const b = this.bullet!;
    b.alive = false;
    this.trail.end(b.pos);
    const dist = EYE.distanceTo(b.pos);
    if (kind === "ground") {
      this.particles.burst(b.pos, UP, 26, 4.5, 1.1, 1.1, 0.22, C_DUST, 0.6, 5, 2.2);
      this.sfx.ground();
    } else if (kind === "water") {
      this.particles.burst(b.pos, UP, 30, 6, 0.7, 0.9, 0.12, C_WATER, 0.8, 9, 1);
      this.sfx.splash();
    } else if (kind === "tree") {
      _c.copy(b.vel).normalize().multiplyScalar(-1);
      this.particles.burst(b.pos, _c, 18, 3.5, 1.3, 0.8, 0.09, C_BARK, 0.9, 7, 0.5);
      this.sfx.ground();
    }
    const where =
      kind === "ground"
        ? "Mengenai tanah"
        : kind === "water"
          ? "Jatuh ke air"
          : kind === "tree"
            ? "Tertahan batang pohon"
            : "Peluru hilang di kejauhan";
    const nm = this.animals.nearMiss;
    const near = nm.d < 6 ? ` · lewat ${nm.d.toFixed(1)} m dari ${nm.name}` : "";
    this.cb.onResult({
      id: this.idSeq++,
      kind: "miss",
      title: "MELESET",
      detail: `${where}${kind === "gone" ? "" : ` · ${Math.round(dist)} m`}${near}`,
      points: 0,
    });
    if (this.mode === "bulletcam" && this.bc) {
      if (kind === "gone") {
        this.endBulletCam();
        return;
      }
      this.bc.phase = "miss";
      this.bc.t = 0;
      this.bc.look.copy(b.pos);
      this.bulletVis.group.visible = false;
      this.rings.clear();
      this.sfx.whoosh(0);
    }
  }

  private award(an: Animal, zone: Zone, dist: number, moving: boolean, bled: boolean): Trophy {
    const info = ZONE_INFO[zone];
    let pts = bled ? an.spec.points * 0.5 + dist * 0.5 : an.spec.points * info.mult + dist + (moving ? 100 : 0);
    if (!this.opts.assist) pts *= 1.5;
    pts = Math.round(pts / 5) * 5;
    this.score += pts;
    this.kills++;
    this.longest = Math.max(this.longest, dist);
    const tr: Trophy = {
      id: this.idSeq++,
      species: an.name,
      zoneLabel: bled ? `${info.label} · kehabisan darah` : info.label,
      distance: Math.round(dist),
      points: pts,
      moving,
      bled,
    };
    this.trophies.push(tr);
    this.cb.onTrophy(tr);
    return tr;
  }

  private onBleedOut(a: Animal) {
    if (this.mode === "menu" || !a.lastHit) return;
    this.award(a, a.lastHit.zone, a.lastHit.dist, false, true);
    this.cb.onMessage(`${a.name} yang terluka akhirnya tumbang`);
  }

  /* ════════════════════════ kamera peluru ════════════════════════ */

  private startBulletCam(tof: number, fwd: THREE.Vector3, up: THREE.Vector3, origin: THREE.Vector3) {
    const cam = this.camera;
    this.mode = "bulletcam";
    this.timeScale = 0.006;
    this.bc = {
      phase: "fly",
      t: 0,
      cruise: clamp(tof / 1.6, 0.035, 0.35),
      approach: 0,
      apB: 0,
      animal: null,
      dur: 0,
      look: origin.clone(),
      side: new THREE.Vector3(),
      dirH: new THREE.Vector3(),
      orbit: 0,
      ringT: 0.1,
    };
    // senapan ditinggal pada pose membidik supaya terlihat saat peluru keluar laras
    this.rifle.visible = true;
    this.rifle.quaternion.copy(cam.quaternion);
    this.rifle.position.copy(EYE).addScaledVector(up, -SIGHT_H);
    cam.near = 0.04;
    cam.fov = 36;
    cam.updateProjectionMatrix();
    this.bulletVis.group.visible = true;
    this.flash.visible = true;
    this.flash.position.copy(origin).addScaledVector(fwd, 0.1);
    this.flash.scale.setScalar(0.25);
    this.sfx.whoosh(0.25, 0.1);
    this.emitHud();
  }

  /** 0 = bebas, 1 = medan/pohon di depan, 2 = hewan di depan */
  private probeAhead(pos: THREE.Vector3, dir: THREE.Vector3, len: number): number {
    _a.copy(pos).addScaledVector(dir, len);
    if (this.animals.hitTest(pos, _a, false)) return 2;
    for (let i = 1; i <= 6; i++) {
      _b.copy(pos).addScaledVector(dir, (len * i) / 6);
      if (_b.y < Math.max(heightAt(_b.x, _b.z), WATER_LEVEL)) return 1;
    }
    if (this.world.treeHit(pos, _a) >= 0) return 1;
    return 0;
  }

  private updateBulletCam(dt: number) {
    const bc = this.bc;
    const b = this.bullet;
    if (!bc || !b) {
      this.endBulletCam();
      return;
    }
    const cam = this.camera;
    bc.t += dt;

    if (bc.phase === "fly") {
      const dir = _d.copy(b.vel).normalize();
      const speed = b.vel.length();

      // ── kelola slow-motion: super lambat di moncong, melaju di tengah,
      //    melambat lagi tepat sebelum tumbukan
      if (bc.t < 0.4) {
        this.timeScale = 0.006;
      } else {
        const look = Math.max(8, speed * this.timeScale * dt * 2.5);
        const ahead = this.probeAhead(b.pos, dir, look);
        if (ahead === 2) {
          bc.approach = 2;
          this.timeScale = Math.min(this.timeScale, 0.014);
        } else if (ahead === 1) {
          bc.approach = Math.max(bc.approach, 1);
          this.timeScale = Math.min(this.timeScale, 0.035);
        } else {
          bc.approach = 0;
          this.timeScale = damp(this.timeScale, bc.cruise, 3.5, dt);
        }
      }

      // ── basis mengikuti arah terbang
      _r.crossVectors(dir, UP).normalize();
      _u.crossVectors(_r, dir).normalize();
      const a = smooth(bc.t / 1.0);
      bc.apB = damp(bc.apB, bc.approach ? 1 : 0, 7, dt);
      const phi = bc.t * 0.45;
      // awal: di samping moncong → lalu berayun ke belakang peluru → menjauh saat mendekati sasaran
      let ox = lerp(0.5, 0.05 + 0.13 * Math.sin(phi), a);
      let oy = lerp(0.1, 0.09 + 0.03 * Math.cos(phi), a);
      let oz = lerp(-0.2, -0.55, a);
      ox = lerp(ox, 0.75, bc.apB);
      oy = lerp(oy, 0.32, bc.apB);
      oz = lerp(oz, -1.5, bc.apB);
      const shake = 0.0035 * a * (1 - bc.apB) * Math.min(1, this.timeScale / 0.2);
      cam.position
        .copy(b.pos)
        .addScaledVector(_r, ox + (Math.random() - 0.5) * shake)
        .addScaledVector(_u, oy + (Math.random() - 0.5) * shake)
        .addScaledVector(dir, oz);
      const minY = heightAt(cam.position.x, cam.position.z) + 0.25;
      if (cam.position.y < minY) cam.position.y = minY;
      const lead = lerp(lerp(0, 4, a), 1.2, bc.apB);
      bc.look.copy(b.pos).addScaledVector(dir, lead);
      cam.up.set(0, 1, 0);
      cam.lookAt(bc.look);
      cam.fov = damp(cam.fov, bc.approach ? 46 : lerp(36, 64, a), 5, dt);
      cam.updateProjectionMatrix();

      // ── visual peluru
      const vis = this.bulletVis;
      vis.group.position.copy(b.pos);
      _a.copy(b.pos).add(dir);
      vis.group.lookAt(_a);
      vis.spin.rotation.z -= dt * 22;
      this.rings.group.position.copy(b.pos);
      this.rings.group.quaternion.copy(vis.group.quaternion);
      bc.ringT -= dt;
      if (bc.ringT <= 0) {
        bc.ringT = 0.085;
        this.rings.spawn();
      }

      // ── kilatan moncong & senapan
      if (this.flash.visible) {
        const k = bc.t / 0.16;
        this.flash.scale.setScalar(0.25 + k * 0.5);
        (this.flash.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - k);
        if (k >= 1) this.flash.visible = false;
      }
      if (bc.t > 1.4) this.rifle.visible = false;

      this.sfx.whoosh(0.25 + a * 0.6, clamp(this.timeScale / 0.3, 0.05, 1));
      if (bc.t > 7) this.endBulletCam();
    } else if (bc.phase === "kill") {
      const an = bc.animal!;
      this.timeScale = bc.t < 0.7 ? 0.06 : damp(this.timeScale, 0.55, 2.5, dt);
      bc.orbit += dt * 0.22;
      const dist = 3.2 + an.boundR * 1.3;
      _a.copy(bc.side).applyAxisAngle(UP, bc.orbit);
      _b.copy(an.center).addScaledVector(_a, dist).addScaledVector(bc.dirH, -1.1);
      _b.y += 0.7;
      const minY = heightAt(_b.x, _b.z) + 0.45;
      if (_b.y < minY) _b.y = minY;
      cam.position.lerp(_b, 1 - Math.exp(-3.2 * dt));
      bc.look.lerp(an.center, 1 - Math.exp(-6 * dt));
      cam.up.set(0, 1, 0);
      cam.lookAt(bc.look);
      cam.fov = damp(cam.fov, 42, 3, dt);
      cam.updateProjectionMatrix();
      this.rifle.visible = false;
      this.flash.visible = false;
      if (bc.t > bc.dur) this.endBulletCam();
    } else {
      this.timeScale = damp(this.timeScale, 0.5, 4, dt);
      cam.up.set(0, 1, 0);
      cam.lookAt(bc.look);
      cam.fov = damp(cam.fov, 50, 3, dt);
      cam.updateProjectionMatrix();
      this.rifle.visible = false;
      this.flash.visible = false;
      if (bc.t > 1.0) this.endBulletCam();
    }
  }

  private endBulletCam() {
    const cam = this.camera;
    this.mode = "play";
    this.bc = null;
    this.timeScale = 1;
    cam.near = 0.1;
    cam.fov = this.scoped ? scopedFov(this.zoom) : HIP_FOV;
    cam.up.set(0, 1, 0);
    cam.updateProjectionMatrix();
    this.bulletVis.group.visible = false;
    this.flash.visible = false;
    this.rings.clear();
    this.sfx.whoosh(0);
    this.recoil = this.scoped ? cam.fov * DEG * 0.14 : 0.03;
    this.rangeT = 0;
    this.cb.onFlash();
    this.emitHud();
  }

  /* ════════════════════════ akhir sesi ════════════════════════ */

  private finish() {
    if (this.ended) return;
    this.ended = true;
    if (this.mode === "bulletcam") this.endBulletCam();
    this.mode = "menu";
    this.scoped = false;
    if (document.pointerLockElement) document.exitPointerLock();
    let best = 0;
    try {
      best = Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      /* penyimpanan tidak tersedia */
    }
    const newBest = this.score > best;
    if (newBest) {
      try {
        localStorage.setItem(BEST_KEY, String(this.score));
      } catch {
        /* abaikan */
      }
    }
    const s: Summary = {
      score: this.score,
      shots: this.shots,
      hits: this.hits,
      kills: this.kills,
      longest: Math.round(this.longest),
      accuracy: this.shots ? Math.round((this.hits / this.shots) * 100) : 0,
      trophies: [...this.trophies],
      best: Math.max(best, this.score),
      newBest: newBest && this.score > 0,
      assist: this.opts.assist,
    };
    this.emitHud();
    this.cb.onEnd(s);
  }

  static bestScore(): number {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  /* ════════════════════════ HUD & reticle ════════════════════════ */

  private emitHud() {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    const cross = this.wind.x * rx + this.wind.z * rz;
    const head = this.wind.x * fx + this.wind.z * fz;
    const b = this.bullet;
    const h: HudState = {
      mode: this.mode,
      score: this.score,
      kills: this.kills,
      shots: this.shots,
      mag: this.mag,
      magSize: MAG_SIZE,
      reserve: this.reserve,
      reloading: this.reloadT > 0 ? 1 - this.reloadT / RELOAD_TIME : 0,
      bolting: this.boltT > 0 && this.reloadT <= 0 ? 1 - this.boltT / BOLT_TIME : 0,
      scoped: this.scoped,
      zoom: this.zoom,
      zero: ZERO_DISTANCES[this.zeroIdx],
      windSpeed: this.wind.length(),
      windCross: cross,
      windArrow: Math.atan2(cross, head),
      breath: this.breath,
      holding: this.holding,
      exhausted: this.exhausted,
      range: this.range,
      targetName: this.targetName,
      targetState: this.targetState,
      holdUp: this.sol ? -this.sol.up : null,
      holdRight: this.sol ? -this.sol.right : null,
      heading: ((((-this.yaw / DEG) % 360) + 360) % 360) | 0,
      bulletDist: b ? b.travelled : 0,
      bulletSpeed: b ? b.vel.length() : 0,
      camMode: this.opts.camMode,
      assist: this.opts.assist,
      muted: this.sfx.muted,
      freeLook: this.freeLook && !this.locked,
    };
    this.cb.onHud(h);
  }

  private drawReticle() {
    const ctx = this.rctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    // sembunyikan kanvasnya sekalian, supaya sisa gambar teropong tak pernah
    // tertinggal di atas kamera peluru / menu
    const show = this.mode === "play";
    if (show !== this.reticleShown) {
      this.reticleShown = show;
      this.reticle.style.visibility = show ? "visible" : "hidden";
    }
    if (!show) return;
    const cx = w / 2;
    const cy = h / 2;
    const fov = this.camera.fov;

    if (HIP_FOV - fov < 13.6) {
      // bidik pinggul: empat garis kecil
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          ctx.moveTo(cx + dx * 8, cy + dy * 8);
          ctx.lineTo(cx + dx * 16, cy + dy * 16);
        }
        ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(236,229,208,0.95)";
      }
      return;
    }

    const R = Math.min(w, h) * 0.47;
    // bayangan teropong sedikit bergeser mengikuti goyangan & hentakan
    const ppr = h / 2 / Math.tan((fov * DEG) / 2);
    const sx = cx - this.swayY * ppr * 0.35;
    const sy = cy + (this.swayP + this.recoil) * ppr * 0.35;

    ctx.fillStyle = "#040503";
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(cx, cy, R, 0, Math.PI * 2, true);
    ctx.fill("evenodd");

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    const g = ctx.createRadialGradient(sx, sy, R * 0.6, sx, sy, R * 1.04);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.72, "rgba(0,0,0,0.3)");
    g.addColorStop(1, "rgba(0,0,0,0.97)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    // ── reticle first-focal-plane: 1 mil selalu 1 mil pada zoom berapa pun
    const ppm = ppr * 0.001;
    const ink = "rgba(6,8,5,0.92)";
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    const gap = Math.max(4, 0.35 * ppm);
    const post = Math.min(R * 0.66, Math.max(10 * ppm + 6, R * 0.34));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - post, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + post, cy);
    ctx.moveTo(cx, cy - post);
    ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap);
    ctx.lineTo(cx, cy + R);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - R, cy);
    ctx.lineTo(cx - post, cy);
    ctx.moveTo(cx + post, cy);
    ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R);
    ctx.lineTo(cx, cy - post);
    ctx.stroke();

    const every = ppm < 4.5 ? 5 : 1;
    const maxH = Math.floor((post - 2) / ppm);
    const maxV = Math.floor((R * 0.9) / ppm);
    ctx.lineWidth = 1;
    ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textBaseline = "middle";
    ctx.beginPath();
    for (let i = every; i <= Math.max(maxH, maxV); i += every) {
      const major = i % 5 === 0;
      const len = clamp((major ? 0.5 : 0.28) * ppm, major ? 4 : 2.5, 12);
      const o = i * ppm;
      if (i <= maxH) {
        ctx.moveTo(cx - o, cy - len);
        ctx.lineTo(cx - o, cy + len);
        ctx.moveTo(cx + o, cy - len);
        ctx.lineTo(cx + o, cy + len);
        ctx.moveTo(cx - len, cy - o);
        ctx.lineTo(cx + len, cy - o);
      }
      if (i <= maxV) {
        ctx.moveTo(cx - len, cy + o);
        ctx.lineTo(cx + len, cy + o);
        if (ppm > 8 ? i % 2 === 0 : major) ctx.fillText(String(i), cx + len + 5, cy + o);
      }
    }
    ctx.stroke();
    if (ppm > 15) {
      for (let i = 0.5; i <= Math.min(maxV, 12); i += 1) {
        ctx.beginPath();
        ctx.arc(cx, cy + i * ppm, 1.1, 0, Math.PI * 2);
        ctx.fill();
        if (i <= maxH) {
          ctx.beginPath();
          ctx.arc(cx - i * ppm, cy, 1.1, 0, Math.PI * 2);
          ctx.arc(cx + i * ppm, cy, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // titik tengah menyala
    ctx.fillStyle = "#ff6a1f";
    ctx.beginPath();
    ctx.arc(cx, cy, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // ── pemandu balistik: perkiraan titik jatuh peluru
    if (this.opts.assist && this.sol && this.reloadT <= 0) {
      const mx = cx + this.sol.right * ppm;
      const my = cy - this.sol.up * ppm;
      if (Math.hypot(mx - cx, my - cy) < R * 0.92) {
        ctx.strokeStyle = "rgba(255,106,31,0.4)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(mx, my);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = "#ff6a1f";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, 5, 0, Math.PI * 2);
        ctx.moveTo(mx - 9, my);
        ctx.lineTo(mx - 5, my);
        ctx.moveTo(mx + 5, my);
        ctx.lineTo(mx + 9, my);
        ctx.stroke();
      }
    }
    ctx.restore();

    // cincin tabung teropong
    ctx.strokeStyle = "rgba(40,44,36,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, R + 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* ════════════════════════ input ════════════════════════ */

  private resize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.reticle.width = Math.round(window.innerWidth * dpr);
    this.reticle.height = Math.round(window.innerHeight * dpr);
    this.rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private requestLock() {
    if (this.isTouch) return;
    const el = this.renderer.domElement;
    try {
      const p = el.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === "function") p.catch(() => this.enableFreeLook());
    } catch {
      this.enableFreeLook();
    }
  }

  private enableFreeLook() {
    if (this.locked || this.freeLook) return;
    this.freeLook = true;
    if (this.mode !== "menu") this.cb.onMessage("Mode kursor bebas — dorong kursor ke tepi layar untuk memutar");
  }

  private onLockChange = () => {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.renderer.domElement;
    if (this.locked) this.freeLook = false;
    else if (was && !this.paused && this.mode !== "menu" && !this.ended) this.pause();
  };

  private onLockError = () => this.enableFreeLook();

  private onBlur = () => {
    this.keys.clear();
    if (this.mode !== "menu" && !this.ended) this.pause();
  };

  private onMouseMove = (e: MouseEvent) => {
    this.mouseNX = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouseNY = (e.clientY / window.innerHeight) * 2 - 1;
    if (this.mode !== "play" || this.paused) return;
    if (!this.locked && !this.freeLook) return;
    this.look(e.movementX || 0, e.movementY || 0);
  };

  private onMouseDown = (e: MouseEvent) => {
    e.preventDefault();
    this.sfx.init();
    if (this.paused || this.ended) return;
    if (this.mode === "bulletcam") {
      if (e.button === 0) this.skipBulletCam();
      return;
    }
    if (this.mode !== "play") return;
    // bila sempat jatuh ke mode kursor bebas, coba kunci lagi secara diam-diam
    if (!this.locked && !this.isTouch) {
      try {
        const p = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (p && typeof p.catch === "function") p.catch(() => (this.freeLook = true));
      } catch {
        this.freeLook = true;
      }
    }
    if (e.button === 0) this.fire();
    else if (e.button === 2) this.toggleScope();
  };

  private onContext = (e: Event) => e.preventDefault();

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.mode === "play" && this.scoped && !this.paused) this.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (this.mode !== "menu" && (code === "Space" || code.startsWith("Arrow") || code === "Tab")) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(code);
    if (this.mode === "menu" || this.ended) return;
    if (code === "Escape" || code === "KeyP") {
      if (!this.paused) this.pause();
      return;
    }
    if (this.paused) return;
    switch (code) {
      case "Space":
        if (this.mode === "bulletcam") this.skipBulletCam();
        else this.fire();
        break;
      case "KeyR":
        this.reload();
        break;
      case "KeyF":
        this.toggleScope();
        break;
      case "KeyQ":
        this.cycleZero(-1);
        break;
      case "KeyE":
        this.cycleZero(1);
        break;
      case "KeyC":
        this.cycleCam();
        break;
      case "KeyM":
        this.toggleMute();
        break;
      case "Equal":
      case "NumpadAdd":
        this.zoomBy(1.25);
        break;
      case "Minus":
      case "NumpadSubtract":
        this.zoomBy(1 / 1.25);
        break;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onTouchStart = (e: TouchEvent) => {
    e.preventDefault();
    this.sfx.init();
    if (this.touchId === null) {
      const t = e.changedTouches[0];
      this.touchId = t.identifier;
      this.touchX = t.clientX;
      this.touchY = t.clientY;
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== this.touchId) continue;
      if (this.mode === "play" && !this.paused) this.look((t.clientX - this.touchX) * 1.5, (t.clientY - this.touchY) * 1.5);
      this.touchX = t.clientX;
      this.touchY = t.clientY;
    }
  };

  private onTouchEnd = (e: TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.touchId) this.touchId = null;
    }
  };
}

const _q = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
