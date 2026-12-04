import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MAPS, WATER_LEVEL, World, getStandY, heightAt, type MapId } from "./world";
import { AnimalManager, ZONE_INFO, type Animal, type Hit, type Zone } from "./animals";
import { isWolfModelReady } from "./animalModels";
import { MUZZLE_FWD, SIGHT_H, ZERO_DISTANCES, computeZeroAngles, solve, stepBullet } from "./ballistics";
import { Particles, ShockRings, Trail, makeBullet, makeFlash, makeRifle } from "./effects";
import { Sfx } from "./audio";
import {
  DEFAULT_LOADOUT,
  addMoney,
  computeLoadout,
  generateContracts,
  loadProfile,
  loadSettings,
  saveProfile,
  trophyCash,
} from "./armory";
import { createMissionProgress, getMission, markMissionCompleted } from "./missions";
import { TargetRange, type TargetHit } from "./targets";
import type {
  CamMode,
  ComputedLoadout,
  Contract,
  GameCallbacks,
  GameMode,
  GameOptions,
  GameSettings,
  HudState,
  MissionProgress,
  MissionSpec,
  Posture,
  SpottedMarker,
  Summary,
  TimeOfDay,
  Trophy,
  WeatherKind,
} from "./types";

const HIP_FOV = 62;
const RELOAD_TIME = 2.9;
const ZOOM_MIN = 4;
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
  private envRT: THREE.WebGLRenderTarget | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: World;
  private animals: AnimalManager;
  private rangeTargets: TargetRange;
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
  private adminOpen = false;
  private ended = false;
  private played = false;
  private timeScale = 1;
  private simTime = 0;
  private opts: GameOptions = {
    assist: true,
    camMode: "selalu",
    loadout: { ...DEFAULT_LOADOUT },
    gameMode: "hunt",
    mapId: "lembah",
    timeOfDay: "pagi",
    weather: "cerah",
  };
  private currentMap: MapId = "lembah";
  private gameMode: GameMode = "hunt";
  private timeOfDay: TimeOfDay = "pagi";
  private weather: WeatherKind = "cerah";
  private thermalOn = false;
  private callCd = 0;
  private spotted: { animal: Animal; until: number }[] = [];
  private aimedAnimal: Animal | null = null;
  private activeMission: MissionSpec | null = null;
  private missionProg: MissionProgress | null = null;
  private missionRewardEarned = 0;
  private missionFinishT = 0;
  private windLocked = false;
  private loadout: ComputedLoadout = computeLoadout(DEFAULT_LOADOUT);
  private zeroAngles: number[] = computeZeroAngles(this.loadout.muzzleV, this.loadout.dragK);
  private settings: GameSettings = loadSettings();
  private renderPR = 1;
  /** 0 = tanpa batas; selain itu jeda minimum antar frame (ms). */
  private frameInterval = 0;
  private lastRender = 0;
  /** true bila layar penuh lain (Workshop) menutupi game: render 3D dihentikan. */
  private suspended = false;
  private pausedFrameDrawn = false;
  private reticleDirty = true;
  private reticleKey = "";
  private vignetteCache: { key: string; canvas: HTMLCanvasElement } | null = null;

  // pemain & gerak bebas
  private playerX = 0;
  private playerZ = 0;
  private feetY = getStandY();
  private velY = 0;
  private grounded = true;
  private eyeHeight = 1.65;
  private eyePos = new THREE.Vector3(0, getStandY() + 1.65, 0);
  private posture: Posture = "stand";
  private sprinting = false;
  private moving = false;
  private noise = 0;
  private inCover = false;
  private bobT = 0;
  private stepDist = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;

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
  private magSize = this.loadout.magSize;
  private mag = this.loadout.magSize;
  private reserve = this.loadout.totalAmmo - this.loadout.magSize;
  private boltTime = this.loadout.boltTime;
  private zoomMax = this.loadout.zoomMax;
  private boltT = 0;
  private boltSound = false;
  private reloadT = 0;

  // statistik & ekonomi
  private score = 0;
  private kills = 0;
  private shots = 0;
  private hits = 0;
  private longest = 0;
  private trophies: Trophy[] = [];
  private contracts: Contract[] = [];
  private profileMoney = 0;
  private earnedMoney = 0;
  private contractBonus = 0;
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

    // MSAA menguras bandwidth GPU HP; hanya aktif di desktop preset tinggi
    const initialSettings = loadSettings();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isTouch && initialSettings.graphics === "high",
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    // Environment map ringan agar material logam PBR senapan berkilau realistis
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.45;
    roomEnv.dispose();
    pmrem.dispose();
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.touchAction = "none";
    el.setAttribute("aria-label", "Pemandangan permainan 3D");
    container.appendChild(el);

    this.camera = new THREE.PerspectiveCamera(HIP_FOV, 1, 0.1, 2600);
    this.camera.rotation.order = "YXZ";
    this.camera.position.set(0, getStandY() + 1.65, 0);

    this.world = new World(this.scene, this.renderer.capabilities.getMaxAnisotropy(), initialSettings.graphics);
    this.animals = new AnimalManager(this.scene, initialSettings.graphics === "low" ? 0.65 : 1);
    this.animals.onBleedOut = (a) => this.onBleedOut(a);
    this.rangeTargets = new TargetRange(this.scene);
    this.scene.add(this.particles.points, this.trail.line, this.rings.group, this.bulletVis.group, this.rifle, this.flash);
    this.rifle.visible = false;

    this.profileMoney = loadProfile().money;
    this.faceHerd();
    this.pickWind(true);
    this.applySettings(this.settings);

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

  applySettings(s: GameSettings) {
    this.settings = { ...s };
    this.sfx.setVolume(s.volume);
    const dpr = window.devicePixelRatio || 1;
    const pr = this.isTouch
      ? s.graphics === "low"
        ? 0.85
        : s.graphics === "medium"
          ? Math.min(dpr, 1.15)
          : Math.min(dpr, 1.4)
      : s.graphics === "low"
        ? 1
        : s.graphics === "medium"
          ? Math.min(dpr, 1.5)
          : Math.min(dpr, 2);
    this.renderPR = pr;
    this.renderer.setPixelRatio(pr);
    this.world.setQuality(s.graphics);
    this.animals.setDensity(s.graphics === "low" ? 0.65 : 1);
    // HP: batasi 30 FPS di preset rendah agar tidak cepat panas (thermal throttling)
    this.frameInterval = this.isTouch && s.graphics === "low" ? 1000 / 30 : 0;
    this.reticleDirty = true;
    this.camera.far = s.graphics === "low" ? 950 : s.graphics === "medium" ? 1500 : this.isTouch ? 1650 : 2600;
    this.scene.environmentIntensity = s.graphics === "low" ? 0.25 : s.graphics === "medium" ? 0.35 : 0.45;
    this.resize();
  }

  private rebuildRifle() {
    this.scene.remove(this.rifle);
    if (typeof this.rifle.userData.disposeRig === "function") {
      (this.rifle.userData.disposeRig as () => void)();
    } else {
      this.rifle.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry) m.geometry.dispose();
      });
    }
    const l = this.opts.loadout;
    this.rifle = makeRifle({
      rifleId: l.rifle,
      muzzle: l.muzzle,
      optic: l.optic,
      underbarrel: l.underbarrel,
      magazine: l.magazine,
    });
    this.rifle.visible = false;
    this.scene.add(this.rifle);
  }

  previewMap(mapId: MapId) {
    if (this.currentMap === mapId) return;
    this.currentMap = mapId;
    this.world.setMap(mapId);
    this.world.setEnvironment(this.timeOfDay, this.weather);
    this.renderer.toneMappingExposure = this.world.recommendedExposure;
    const eyeY = getStandY() + 1.65;
    this.eyePos.set(0, eyeY, 0);
    this.camera.position.set(0, eyeY, 0);
    this.animals.reset();
    this.pickWind(true);
    this.emitHud();
  }

  previewEnvironment(timeOfDay: TimeOfDay, weather: WeatherKind) {
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    this.world.setEnvironment(timeOfDay, weather);
    this.renderer.toneMappingExposure = this.world.recommendedExposure;
    this.emitHud();
  }

  start(opts: GameOptions) {
    const gameMode: GameMode = opts.gameMode ?? "hunt";
    const targetMap: MapId =
      gameMode === "mission"
        ? getMission(opts.missionId).mapId
        : gameMode === "practice"
          ? "lembah"
          : opts.mapId ?? "lembah";
    this.opts = {
      ...opts,
      gameMode,
      mapId: targetMap,
      loadout: { ...(opts.loadout ?? DEFAULT_LOADOUT) },
    };
    this.gameMode = this.opts.gameMode;
    this.loadout = computeLoadout(this.opts.loadout);
    this.zeroAngles = computeZeroAngles(this.loadout.muzzleV, this.loadout.dragK);
    this.rebuildRifle();
    this.windLocked = false;
    this.animals.frozen = false;
    this.activeMission = null;
    this.missionProg = null;
    this.missionRewardEarned = 0;
    this.missionFinishT = 0;

    let mapChanged = false;
    if (this.currentMap !== targetMap) {
      this.currentMap = targetMap;
      this.world.setMap(targetMap);
      mapChanged = true;
    }
    this.timeOfDay = opts.timeOfDay ?? "pagi";
    this.weather = opts.weather ?? "cerah";
    this.world.setEnvironment(this.timeOfDay, this.weather);
    this.renderer.toneMappingExposure = this.world.recommendedExposure;
    this.thermalOn = false;
    this.animals.setThermal(false);
    this.callCd = 0;
    this.spotted = [];
    this.aimedAnimal = null;

    if (this.gameMode === "practice") {
      this.animals.clear();
      this.rangeTargets.rebuild();
      this.rangeTargets.setActive(true);
      this.contracts = [];
    } else if (this.gameMode === "sandbox") {
      this.animals.clear();
      this.rangeTargets.setActive(false);
      this.contracts = [];
    } else if (this.gameMode === "mission") {
      this.rangeTargets.setActive(false);
      const m = getMission(this.opts.missionId);
      this.activeMission = m;
      this.missionProg = createMissionProgress(m);
      this.animals.populateForMission(m);
      this.contracts = [];
    } else {
      this.rangeTargets.setActive(false);
      if (this.played || mapChanged || this.animals.animals.length === 0) this.animals.reset();
      this.contracts = generateContracts();
    }

    this.played = true;
    this.mode = "play";
    this.paused = false;
    this.adminOpen = false;
    this.ended = false;
    this.timeScale = 1;
    this.score = this.kills = this.shots = this.hits = this.longest = 0;
    this.trophies = [];
    this.earnedMoney = 0;
    this.contractBonus = 0;
    this.profileMoney = loadProfile().money;
    this.magSize = this.loadout.magSize;
    this.mag = this.magSize;
    this.reserve =
      this.gameMode === "practice" || this.gameMode === "sandbox"
        ? 999
        : Math.max(0, this.loadout.totalAmmo - this.magSize);
    this.boltTime = this.loadout.boltTime;
    this.zoomMax = this.loadout.zoomMax;
    this.boltT = this.reloadT = this.endT = 0;
    this.breath = 1;
    this.exhausted = false;
    this.scoped = false;
    this.zoom = clamp(8, ZOOM_MIN, this.zoomMax);
    this.zeroIdx = 0;
    this.recoil = this.recoilYaw = 0;
    this.pitch = this.gameMode === "practice" ? -0.04 : -0.1;

    let sx = this.activeMission ? this.activeMission.spawn.x : 0;
    let sz = this.activeMission ? this.activeMission.spawn.z : 0;
    if (this.activeMission && heightAt(sx, sz) < WATER_LEVEL + 0.5) {
      sx = 0;
      sz = 0;
    }
    const onStartDeck = Math.abs(sx) < 1.75 && Math.abs(sz) < 1.75;
    this.playerX = sx;
    this.playerZ = sz;
    this.feetY = onStartDeck ? getStandY() + 0.08 : heightAt(sx, sz);
    this.velY = 0;
    this.grounded = true;
    this.posture = "stand";
    this.eyeHeight = 1.65;
    this.eyePos.set(sx, this.feetY + this.eyeHeight, sz);
    this.sprinting = false;
    this.moving = false;
    this.noise = 0;
    this.inCover = false;
    this.bobT = 0;
    this.stepDist = 0;
    this.touchMoveX = this.touchMoveY = 0;
    this.touchSprint = false;
    this.bullet = null;
    this.bc = null;
    this.keys.clear();
    this.camera.near = 0.1;
    this.camera.fov = HIP_FOV;
    this.camera.updateProjectionMatrix();

    if (this.gameMode === "practice") {
      this.yaw = 0;
    } else if (this.gameMode === "sandbox") {
      this.yaw = 0;
      // Spawn 1 Serigala 3D langsung di depan agar bisa langsung dicek
      this.animals.spawnSpeciesAt("serigala", 0, -30, Math.PI * 0.5);
    } else if (this.activeMission) {
      this.yaw = this.activeMission.spawn.yaw;
    } else {
      this.faceHerd();
    }
    this.pickWind(true);
    this.sfx.init();
    this.sfx.suspend(false);
    this.sfx.setRain(this.weather === "hujan" && this.currentMap !== "salju" ? 1 : 0);
    this.requestLock();
    this.emitHud();
  }

  /** Hentikan render 3D sementara (mis. Workshop layar penuh terbuka). */
  setSuspended(on: boolean) {
    if (this.suspended === on) return;
    this.suspended = on;
    this.last = performance.now();
  }

  pause() {
    if (this.paused || this.mode === "menu" || this.ended) return;
    this.paused = true;
    this.pausedFrameDrawn = false;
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
    this.adminOpen = false;
    this.thermalOn = false;
    this.animals.setThermal(false);
    this.spotted = [];
    this.aimedAnimal = null;
    this.sfx.setRain(0);
    this.rangeTargets.setActive(false);
    if (this.animals.animals.length === 0) this.animals.reset();
  }

  togglePracticeWind() {
    if (this.mode !== "play" || this.gameMode !== "practice" || this.paused) return;
    this.adminToggleWind();
  }

  /* ── API Panel Admin / Percobaan ── */

  setAdminOpen(open: boolean) {
    this.adminOpen = open;
    if (open) {
      this.keys.clear();
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (this.mode === "play" && !this.ended) {
      this.paused = false;
      this.last = performance.now();
      this.sfx.suspend(false);
      this.requestLock();
    }
  }

  adminSpawn(speciesId: string, dist: number, count = 1) {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    for (let i = 0; i < count; i++) {
      const side = (i - (count - 1) / 2) * 3.8;
      const sx = this.playerX + fx * dist + rx * side;
      const sz = this.playerZ + fz * dist + rz * side;
      this.animals.spawnSpeciesAt(speciesId, sx, sz, this.yaw + Math.PI * 0.5);
    }
    this.cb.onMessage(`Spawn ${count}× ${speciesId.replace("_", " ")} (${dist} m)`);
    this.emitHud();
  }

  adminClearAnimals() {
    this.animals.clear();
    this.cb.onMessage("Semua hewan dihapus");
    this.emitHud();
  }

  adminToggleFreeze(): boolean {
    this.animals.frozen = !this.animals.frozen;
    this.cb.onMessage(this.animals.frozen ? "AI Hewan dibekukan" : "AI Hewan berjalan normal");
    return this.animals.frozen;
  }

  adminToggleWind(): boolean {
    this.windLocked = !this.windLocked;
    if (this.windLocked) {
      this.wind.set(0, 0, 0);
      this.windSpd = this.windSpdT = 0;
      this.cb.onMessage("Angin dimatikan (0 m/dtk)");
    } else {
      this.pickWind(true);
      this.cb.onMessage(`Angin aktif (${this.windSpd.toFixed(1)} m/dtk)`);
    }
    this.rangeT = 0;
    this.emitHud();
    return this.windLocked;
  }

  adminRefillAmmo() {
    this.mag = this.magSize;
    this.reserve = 999;
    this.reloadT = 0;
    this.boltT = 0;
    this.cb.onMessage("Amunisi diisi penuh");
    this.emitHud();
  }

  adminGetState() {
    return {
      frozen: this.animals.frozen,
      windLocked: this.windLocked,
      animalCount: this.animals.animals.length,
      wolf3dReady: isWolfModelReady(),
    };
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
    const zang = this.zeroAngles[this.zeroIdx];
    const dir = fwd.clone().multiplyScalar(Math.cos(zang)).addScaledVector(up, Math.sin(zang));
    const origin = this.eyePos.clone().addScaledVector(up, -SIGHT_H).addScaledVector(fwd, MUZZLE_FWD);
    this.bullet = {
      pos: origin.clone(),
      prev: origin.clone(),
      vel: dir.multiplyScalar(this.loadout.muzzleV),
      t: 0,
      travelled: 0,
      alive: true,
    };
    this.animals.nearMiss.d = Infinity;
    this.trail.reset(origin);
    this.sfx.shot(this.loadout.suppressed, this.loadout.rifleId);
    this.animals.broadcastShot(this.simTime, this.eyePos, this.loadout.hearRadius);
    this.boltT = this.boltTime;
    this.boltSound = true;
    this.particles.burst(
      origin,
      fwd,
      this.loadout.suppressed ? 5 : 12,
      this.loadout.suppressed ? 1.6 : 2.5,
      0.5,
      this.loadout.suppressed ? 0.8 : 1.3,
      this.loadout.suppressed ? 0.06 : 0.1,
      C_SMOKE,
      this.loadout.suppressed ? 0.16 : 0.3,
      -0.5,
      2.5,
    );

    const pred = this.predict();
    const useCam = this.opts.camMode === "selalu" || (this.opts.camMode === "kena" && pred.animal);
    if (useCam) this.startBulletCam(pred.tof, fwd, up, origin);
    else {
      const fovRad = cam.fov * DEG;
      const rm = this.loadout.recoilMult;
      this.recoil += (this.scoped ? fovRad * 0.2 : 0.045) * rm;
      this.recoilYaw += (Math.random() - 0.5) * (this.scoped ? fovRad * 0.08 : 0.02) * rm;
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
      this.aimedAnimal = null;
    }
    this.animals.setThermal(this.scoped && this.thermalOn && this.loadout.hasThermal);
    this.rangeT = 0;
  }

  toggleThermal() {
    if (this.mode !== "play" || this.paused) return;
    if (!this.loadout.hasThermal) {
      this.cb.onMessage("Teropong Thermal belum terpasang — beli di Bengkel");
      return;
    }
    this.thermalOn = !this.thermalOn;
    this.sfx.click();
    this.animals.setThermal(this.scoped && this.thermalOn);
    this.cb.onMessage(this.thermalOn ? "Mode Thermal AKTIF" : "Mode Thermal mati");
    this.emitHud();
  }

  spotTarget() {
    if (this.mode !== "play" || this.paused) return;
    if (!this.scoped) {
      this.cb.onMessage("Bidik lewat teropong untuk menandai target");
      return;
    }
    this.updateRange();
    const target = this.aimedAnimal;
    if (!target || target.dead) {
      this.cb.onMessage("Arahkan bidikan ke hewan untuk menandai");
      return;
    }
    const existing = this.spotted.find((s) => s.animal === target);
    if (existing) {
      existing.until = this.simTime + 25;
    } else {
      if (this.spotted.length >= 3) this.spotted.shift();
      this.spotted.push({ animal: target, until: this.simTime + 25 });
    }
    this.sfx.click();
    this.cb.onMessage(`Target ditandai: ${target.name}`);
    this.emitHud();
  }

  triggerAnimalCall() {
    if (this.mode !== "play" || this.paused) return;
    if (this.callCd > 0) {
      this.cb.onMessage(`Panggilan siap dalam ${Math.ceil(this.callCd)} dtk`);
      return;
    }
    this.callCd = 10;
    this.sfx.animalCall();
    const count = this.animals.callAnimals(this.eyePos, 190);
    this.cb.onMessage(count > 0 ? `Memanggil satwa — ${count} hewan merespons!` : "Memanggil satwa — tidak ada respons di dekat sini");
    this.emitHud();
  }

  zoomBy(f: number) {
    if (this.mode !== "play") return;
    this.zoom = clamp(this.zoom * f, ZOOM_MIN, this.zoomMax);
  }

  setHold(on: boolean) {
    this.holdTouch = on;
  }

  setMoveInput(x: number, y: number, sprint = false) {
    this.touchMoveX = clamp(x, -1, 1);
    this.touchMoveY = clamp(y, -1, 1);
    this.touchSprint = sprint;
  }

  toggleCrouch() {
    if (this.mode !== "play" || this.paused) return;
    this.posture = this.posture === "crouch" ? "stand" : "crouch";
    this.sfx.click();
  }

  toggleProne() {
    if (this.mode !== "play" || this.paused) return;
    this.posture = this.posture === "prone" ? "stand" : "prone";
    this.sfx.click();
  }

  cyclePosture() {
    if (this.mode !== "play" || this.paused) return;
    const order: Posture[] = ["stand", "crouch", "prone"];
    this.posture = order[(order.indexOf(this.posture) + 1) % 3];
    this.sfx.click();
  }

  jump() {
    if (this.mode !== "play" || this.paused || this.ended) return;
    if (this.posture !== "stand") {
      this.posture = "stand";
    }
    if (!this.grounded) return;
    this.velY = 5.6;
    this.grounded = false;
    this.noise = Math.max(this.noise, 0.72);
    const onDeck = Math.abs(this.playerX) < 1.8 && Math.abs(this.playerZ) < 1.8;
    const gh = heightAt(this.playerX, this.playerZ);
    const surf = onDeck ? "wood" : gh < WATER_LEVEL + 0.65 ? "water" : "grass";
    this.sfx.footstep(surf, 0.75);
  }

  reload() {
    if (this.mode !== "play" || this.reloadT > 0 || this.mag >= this.magSize) return;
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
    this.envRT?.dispose();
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
    // Workshop terbuka (punya WebGL sendiri) atau tab tersembunyi: jangan render sama sekali
    if (this.suspended || document.hidden) {
      this.last = now;
      return;
    }
    // saat jeda, cukup gambar satu frame lalu diam (overlay menutupi layar)
    if (this.paused) {
      this.last = now;
      if (!this.pausedFrameDrawn) {
        this.pausedFrameDrawn = true;
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }
    this.pausedFrameDrawn = false;
    if (this.frameInterval > 0 && now - this.lastRender < this.frameInterval - 1.5) return;
    this.lastRender = now;
    const realDt = clamp((now - this.last) / 1000, 0.001, 0.05);
    this.last = now;
    {
      const simDt = realDt * this.timeScale;
      this.simTime += simDt;
      this.updateWind(simDt);
      this.rangeTargets.update(simDt);
      this.animals.setView(this.camera);
      if (this.mode === "menu") {
        this.animals.update(simDt, this.simTime);
      } else {
        this.animals.update(simDt, this.simTime, this.eyePos, this.noise, this.posture, this.inCover, this.wind);
      }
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
    this.camera.position.set(0, getStandY() + 1.65, 0);
    this.camera.rotation.set(-0.11 + Math.sin(this.simTime * 0.2) * 0.015, this.yaw, 0);
    this.rifle.visible = false;
  }

  private updateWind(dt: number) {
    if (this.windLocked) {
      this.wind.set(0, 0, 0);
      return;
    }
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
    this.windSpdT = (0.6 + Math.random() * Math.random() * 6.5) * MAPS[this.currentMap].windMult;
    this.windTimer = 18 + Math.random() * 25;
    if (init) {
      this.windAng = this.windAngT;
      this.windSpd = this.windSpdT;
    }
  }

  private faceHerd() {
    const a = this.animals.animals[0];
    if (a) this.yaw = Math.atan2(-(a.x - this.eyePos.x), -(a.z - this.eyePos.z)) + 0.25;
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

    // ── gerak bebas (WASD + sentuh)
    let moveFwd = (this.keys.has("KeyW") ? 1 : 0) - (this.keys.has("KeyS") ? 1 : 0) + this.touchMoveY;
    let moveRight = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0) + this.touchMoveX;
    const magIn = Math.hypot(moveFwd, moveRight);
    if (magIn > 1) {
      moveFwd /= magIn;
      moveRight /= magIn;
    }
    const shiftHeld = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const wantSprint = (shiftHeld || this.touchSprint) && !this.scoped && moveFwd > 0.2 && !this.exhausted;
    if (wantSprint && this.posture !== "stand") this.posture = "stand";
    this.sprinting = wantSprint && this.breath > 0.02;

    const baseSpd = this.sprinting ? 6.8 : this.posture === "stand" ? 3.8 : this.posture === "crouch" ? 2.1 : 0.95;
    const speed = baseSpd * (this.scoped ? 0.52 : 1);
    const prevX = this.playerX;
    const prevZ = this.playerZ;
    if (magIn > 0.05) {
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      const nx = this.playerX + (fx * moveFwd + rx * moveRight) * speed * dt;
      const nz = this.playerZ + (fz * moveFwd + rz * moveRight) * speed * dt;
      const res = this.world.resolvePlayerPos(this.playerX, this.playerZ, nx, nz, this.feetY);
      this.playerX = res.x;
      this.playerZ = res.z;
    }
    const moved = Math.hypot(this.playerX - prevX, this.playerZ - prevZ);
    const actualSpd = moved / Math.max(dt, 0.001);
    this.moving = actualSpd > 0.25;
    if (!this.moving) this.sprinting = false;

    // fisika lompat & ketinggian pijakan (termasuk dek & atas batu)
    const onDeck = Math.abs(this.playerX) < 1.75 && Math.abs(this.playerZ) < 1.75;
    const supportY = Math.max(
      this.world.supportHeightAt(this.playerX, this.playerZ, this.feetY),
      onDeck ? getStandY() + 0.08 : -Infinity,
    );
    const wasGrounded = this.grounded;
    if (!this.grounded || this.feetY > supportY + 0.05) {
      this.velY -= 15.0 * dt;
      this.feetY += this.velY * dt;
      if (this.feetY <= supportY) {
        this.feetY = supportY;
        if (!wasGrounded && this.velY < -2.2) {
          const surf = onDeck ? "wood" : supportY < WATER_LEVEL + 0.65 ? "water" : "grass";
          this.sfx.footstep(surf, 0.9);
          this.noise = Math.max(this.noise, 0.85);
        }
        this.velY = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    } else {
      this.feetY = supportY;
      this.velY = 0;
      this.grounded = true;
    }

    const targetNoise = !this.moving
      ? 0
      : this.sprinting
        ? 1
        : this.posture === "stand"
          ? 0.62
          : this.posture === "crouch"
            ? 0.32
            : 0.16;
    this.noise = damp(this.noise, targetNoise, 8, dt);
    this.inCover = this.grounded && this.posture !== "stand" && this.world.inBush(this.playerX, this.playerZ);

    // langkah kaki & head-bob
    if (this.moving && this.grounded) {
      this.bobT += dt * (this.sprinting ? 11.5 : this.posture === "stand" ? 7.8 : this.posture === "crouch" ? 5.6 : 3.6);
      this.stepDist += moved;
      const stride = this.sprinting ? 2.1 : this.posture === "stand" ? 1.75 : this.posture === "crouch" ? 1.45 : 1.1;
      if (this.stepDist >= stride) {
        this.stepDist = 0;
        const gh = heightAt(this.playerX, this.playerZ);
        const surf = onDeck ? "wood" : gh < WATER_LEVEL + 0.65 ? "water" : "grass";
        this.sfx.footstep(surf, 0.25 + this.noise * 0.75);
      }
    } else {
      this.stepDist = 0.7;
    }

    const targetEyeH = this.posture === "stand" ? 1.65 : this.posture === "crouch" ? 1.02 : 0.42;
    this.eyeHeight = damp(this.eyeHeight, targetEyeH, 9, dt);
    const bobAmp = this.moving && this.grounded && !this.scoped ? (this.sprinting ? 0.055 : this.posture === "prone" ? 0.012 : 0.03) : 0;
    this.eyePos.set(this.playerX, this.feetY + this.eyeHeight + Math.sin(this.bobT) * bobAmp, this.playerZ);

    // kokang & isi ulang
    if (this.boltSound && this.reloadT <= 0) {
      this.boltSound = false;
      this.sfx.bolt(0.2);
    }
    if (this.boltT > 0) this.boltT -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const take = Math.min(this.magSize - this.mag, this.reserve);
        this.mag += take;
        this.reserve = this.gameMode === "practice" || this.gameMode === "sandbox" ? 999 : this.reserve - take;
      }
    }

    // napas & stamina lari
    const wantHold = (shiftHeld || this.holdTouch) && this.scoped && !this.exhausted;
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
    } else if (this.sprinting && this.breath > 0) {
      this.holding = false;
      this.heartT = 0.15;
      this.breath -= dt / 11;
      if (this.breath <= 0) {
        this.breath = 0;
        this.exhausted = true;
        this.sprinting = false;
        this.cb.onMessage("Terengah-engah — istirahat sejenak");
      }
    } else {
      this.holding = false;
      this.heartT = 0.15;
      this.breath = Math.min(1, this.breath + dt / (this.exhausted ? 5.5 : 6.5));
      if (this.exhausted && this.breath > 0.45) this.exhausted = false;
    }

    // goyangan: komponen napas (lambat, besar) + tremor otot (cepat, kecil) + pengaruh postur & gerak
    const postureSway = this.posture === "prone" ? this.loadout.proneSwayMult : this.posture === "crouch" ? 0.68 : 1;
    const moveSway = this.moving ? (this.scoped ? 1.85 : 1.4) : 1;
    this.holdF = damp(this.holdF, this.holding ? 0.06 : this.exhausted ? 2.6 : 1, this.holding ? 5 : 2, dt);
    this.swayT += dt * (this.exhausted ? 1.7 : 1);
    const t = this.swayT;
    const A = (this.scoped ? 0.00075 : 0.0022) * this.holdF * postureSway * moveSway * this.loadout.swayMult;
    const T = 0.00016 * (0.4 + 0.6 * Math.min(1, this.holdF)) * postureSway * this.loadout.swayMult;
    this.swayP = Math.sin(t * 1.55) * A + (Math.sin(t * 7.3) + Math.sin(t * 11.7 + 1.3) * 0.6) * T;
    this.swayY = Math.sin(t * 0.78 + 0.6) * A * 0.6 + (Math.sin(t * 6.1 + 2) + Math.sin(t * 13.3) * 0.5) * T;

    this.recoil = damp(this.recoil, 0, 5.5, dt);
    this.recoilYaw = damp(this.recoilYaw, 0, 5.5, dt);

    const targetFov = this.scoped ? scopedFov(this.zoom) : this.sprinting ? HIP_FOV + 4 : HIP_FOV;
    cam.fov = damp(cam.fov, targetFov, 16, dt);
    if (Math.abs(cam.fov - targetFov) < 0.01) cam.fov = targetFov;
    cam.updateProjectionMatrix();
    cam.position.copy(this.eyePos);
    cam.rotation.set(this.pitch + this.swayP + this.recoil, this.yaw + this.swayY + this.recoilYaw, 0);

    // senapan di tangan
    const k = clamp((HIP_FOV - cam.fov) / 16, 0, 1);
    this.rifle.visible = k < 0.85;
    if (this.rifle.visible) {
      const re = this.reloadT > 0 ? Math.sin((1 - this.reloadT / RELOAD_TIME) * Math.PI) : 0;
      const bo = this.boltT > 0 ? Math.sin((1 - this.boltT / this.boltTime) * Math.PI) : 0;
      const walkBobX = this.moving ? Math.cos(this.bobT * 0.5) * (this.sprinting ? 0.014 : 0.006) : 0;
      const walkBobY = this.moving ? Math.abs(Math.sin(this.bobT * 0.5)) * (this.sprinting ? -0.012 : -0.005) : 0;
      _a.set(
        lerp(0.115, 0, k) + bo * 0.012 + walkBobX,
        lerp(-0.135, -SIGHT_H, k) - re * 0.09 + Math.sin(t * 1.55) * 0.002 + walkBobY,
        lerp(-0.2, -0.05, k) + this.recoil * 1.2,
      );
      this.rifle.quaternion.copy(cam.quaternion);
      _q.setFromAxisAngle(_xAxis, re * 0.45 + this.recoil * 0.8 - (this.sprinting ? 0.14 : 0));
      this.rifle.quaternion.multiply(_q);
      _q.setFromAxisAngle(_zAxis, bo * 0.12 - re * 0.25 + (this.sprinting ? 0.18 : 0));
      this.rifle.quaternion.multiply(_q);
      this.rifle.position.copy(this.eyePos).add(_a.applyQuaternion(cam.quaternion));
      // Animasi tuas bolt krom ikut bergerak saat mengokang di tampilan first-person
      const bg = this.rifle.userData.boltGroup as THREE.Group | undefined;
      const bBase = this.rifle.userData.boltBaseX as number | undefined;
      if (bg && bBase !== undefined) {
        if (this.boltT > 0 && this.reloadT <= 0) {
          const p = 1 - this.boltT / this.boltTime;
          const lift = p < 0.2 ? p / 0.2 : p > 0.85 ? (1 - p) / 0.15 : 1;
          const pull = p < 0.2 ? 0 : p < 0.55 ? (p - 0.2) / 0.35 : p < 0.85 ? 1 - (p - 0.55) / 0.3 : 0;
          bg.rotation.x = -lift * 1.1;
          bg.position.x = bBase - pull * 0.16;
        } else {
          bg.rotation.x = 0;
          bg.position.x = bBase;
        }
      }
    }

    this.rangeT -= dt;
    if (this.rangeT <= 0) {
      this.rangeT = 0.1;
      this.updateRange();
    }
    if (this.callCd > 0) this.callCd = Math.max(0, this.callCd - dt);
    if (this.spotted.length > 0) {
      this.spotted = this.spotted.filter((s) => s.until > this.simTime && !s.animal.dead);
    }

    // auto-finish saat misi selesai (berjalan setelah kamera peluru berakhir)
    if (this.missionFinishT > 0) {
      this.missionFinishT -= dt;
      if (this.missionFinishT <= 0) {
        this.missionFinishT = 0;
        this.finish();
        return;
      }
    }

    // sesi berakhir saat peluru terakhir sudah mendarat
    if (this.mag === 0 && this.reserve === 0 && !this.bullet?.alive) {
      this.endT += dt;
      if (this.endT > 3) this.finish();
    }
  }

  private look(dx: number, dy: number) {
    const sensMult = this.scoped ? this.settings.scopedSens : this.settings.hipSens;
    const sens = 0.0022 * sensMult * (Math.tan((this.camera.fov * DEG) / 2) / Math.tan((HIP_FOV * DEG) / 2));
    const ySign = this.settings.invertY ? -1 : 1;
    this.yaw -= clamp(dx, -300, 300) * sens;
    this.pitch = clamp(this.pitch - clamp(dy, -300, 300) * sens * ySign, -1.15, 1.15);
  }

  /** Pengukur jarak laser + kalkulator holdover. */
  private updateRange() {
    if (!this.scoped) {
      this.range = null;
      this.sol = null;
      this.targetName = this.targetState = null;
      this.aimedAnimal = null;
      return;
    }
    const cam = this.camera;
    cam.updateMatrixWorld();
    const fwd = cam.getWorldDirection(_d);
    const hit = this.animals.raycast(this.eyePos, fwd, 900);
    const tHit = this.gameMode === "practice" ? this.rangeTargets.raycast(this.eyePos, fwd, 900) : null;
    let ground = -1;
    let d = 3;
    let step = 1.2;
    while (d < 1100) {
      _a.copy(this.eyePos).addScaledVector(fwd, d);
      if (_a.y < Math.max(heightAt(_a.x, _a.z), WATER_LEVEL)) {
        let lo = d - step;
        let hi = d;
        for (let i = 0; i < 5; i++) {
          const mid = (lo + hi) / 2;
          _a.copy(this.eyePos).addScaledVector(fwd, mid);
          if (_a.y < Math.max(heightAt(_a.x, _a.z), WATER_LEVEL)) hi = mid;
          else lo = mid;
        }
        ground = hi;
        break;
      }
      step = Math.max(1.2, d * 0.012);
      d += step;
    }
    if (tHit && (ground < 0 || tHit.dist < ground + 1.5)) {
      this.range = tHit.dist;
      this.targetName = tHit.label;
      this.targetState = tHit.state;
      this.aimedAnimal = null;
    } else if (hit && (ground < 0 || hit.dist < ground + 1.5)) {
      this.range = hit.dist;
      this.targetName = hit.animal.name;
      this.targetState = hit.animal.stateLabel;
      this.aimedAnimal = hit.animal;
    } else {
      this.range = ground > 0 ? ground : null;
      this.targetName = this.targetState = null;
      this.aimedAnimal = null;
    }
    if (this.range && this.range > 15) {
      _u.setFromMatrixColumn(cam.matrixWorld, 1);
      _r.setFromMatrixColumn(cam.matrixWorld, 0);
      const s = solve(
        this.eyePos,
        fwd,
        _u,
        _r,
        this.wind,
        this.zeroAngles[this.zeroIdx],
        this.range,
        this.loadout.muzzleV,
        this.loadout.dragK,
      );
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
      stepBullet(p, v, this.wind, dt, this.loadout.dragK);
      t += dt;
      if (this.animals.hitTest(prev, p, false)) return { tof: t, animal: true };
      if (this.gameMode === "practice" && this.rangeTargets.hitTest(prev, p, false)) return { tof: t, animal: true };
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
      stepBullet(b.pos, b.vel, this.wind, h, this.loadout.dragK);
      b.t += h;
      b.travelled += b.prev.distanceTo(b.pos);

      const hit = this.animals.hitTest(b.prev, b.pos, true);
      if (hit) {
        this.onAnimalHit(hit);
        break;
      }
      if (this.gameMode === "practice") {
        const th = this.rangeTargets.hitTest(b.prev, b.pos, true);
        if (th) {
          this.onTargetHit(th);
          break;
        }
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
    const dist = this.eyePos.distanceTo(hit.point);
    const moving = an.speed > 2.5;
    this.hits++;

    const dir = _d.copy(b.vel).normalize();
    this.particles.burst(hit.point, dir, 26, 5.5, 0.9, 0.8, 0.07, C_BLOOD, 0.95, 7);
    _c.copy(dir).multiplyScalar(-1);
    this.particles.burst(hit.point, _c, 10, 2.5, 1.2, 0.5, 0.06, C_BLOOD, 0.9, 7);
    this.particles.burst(hit.point, UP, 8, 1.2, 1.5, 0.9, 0.14, C_FUR, 0.4, 1, 1.5);
    this.sfx.flesh();

    const killed = an.damage(hit.zone, dist, this.loadout.dmgMult);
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
    const dist = this.eyePos.distanceTo(b.pos);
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
    const cash = trophyCash(pts);
    this.score += pts;
    this.earnedMoney += cash;
    this.kills++;
    this.longest = Math.max(this.longest, dist);
    const tr: Trophy = {
      id: this.idSeq++,
      species: an.name,
      zoneLabel: bled ? `${info.label} · kehabisan darah` : info.label,
      distance: Math.round(dist),
      points: pts,
      cash,
      moving,
      bled,
    };
    this.trophies.push(tr);
    this.evaluateContracts(an.spec.id, zone, dist, moving);
    this.evaluateMission(an.spec.id, zone, dist);
    this.cb.onTrophy(tr);
    return tr;
  }

  private onTargetHit(th: TargetHit) {
    const b = this.bullet!;
    b.alive = false;
    b.pos.copy(th.point);
    this.trail.end(th.point);
    this.hits++;
    this.longest = Math.max(this.longest, th.dist);

    _c.copy(b.vel).normalize().multiplyScalar(-1);
    this.particles.burst(th.point, _c, 16, 4, 1.1, 0.55, 0.08, C_DUST, 0.85, 6);
    this.sfx.steelPing(th.ring === "bullseye");

    const pts = th.ring === "bullseye" ? 100 : th.ring === "inner" ? 60 : 30;
    this.score += pts;
    const title = th.ring === "bullseye" ? "BULLSEYE!" : th.ring === "inner" ? "CINCIN DALAM" : "KENA SASARAN";
    const cm = Math.round(th.offset * 100);
    this.cb.onResult({
      id: this.idSeq++,
      kind: th.ring === "bullseye" ? "kill" : "wound",
      title,
      detail: `${th.label} · ${Math.round(th.dist)} m · meleset ${cm} cm dari pusat`,
      points: pts,
    });
    if (this.mode === "bulletcam" && this.bc) {
      this.bc.phase = "miss";
      this.bc.t = 0;
      this.bc.look.copy(th.point);
      this.bulletVis.group.visible = false;
      this.rings.clear();
      this.sfx.whoosh(0);
    }
  }

  private evaluateMission(speciesId: string, zone: Zone, dist: number) {
    const m = this.activeMission;
    const mp = this.missionProg;
    if (!m || !mp || mp.done) return;
    const obj = m.objective;
    let inc = false;
    switch (obj.kind) {
      case "species":
        inc = speciesId === obj.speciesId;
        break;
      case "vital_species":
        inc = speciesId === obj.speciesId && (zone === "head" || zone === "vital");
        break;
      case "longshot":
        inc = dist >= (obj.minDist ?? 250);
        break;
      case "species_with_longshot":
        if (speciesId === obj.speciesId) {
          inc = true;
          if (dist >= (obj.minDist ?? 150)) mp.secondaryMet = true;
        }
        break;
    }
    if (!inc) return;
    mp.progress = Math.min(mp.target, mp.progress + 1);
    if (mp.progress >= mp.target && mp.secondaryMet) {
      mp.done = true;
      this.missionRewardEarned = mp.reward;
      this.missionFinishT = 1.8;
      markMissionCompleted(mp.id);
      this.sfx.cash();
      this.cb.onMessage(`MISI SELESAI: ${mp.title} (+$${mp.reward})`);
    }
  }

  private evaluateContracts(speciesId: string, zone: Zone, dist: number, moving: boolean) {
    for (const c of this.contracts) {
      if (c.done) continue;
      let match = false;
      switch (c.kind) {
        case "kills":
          match = true;
          break;
        case "species":
          match = c.speciesId === speciesId;
          break;
        case "vital":
          match = zone === "head" || zone === "vital";
          break;
        case "longshot":
          match = dist >= (c.minDist ?? 150);
          break;
        case "moving":
          match = moving;
          break;
      }
      if (!match) continue;
      c.progress = Math.min(c.target, c.progress + 1);
      if (c.progress >= c.target) {
        c.done = true;
        this.contractBonus += c.reward;
        this.sfx.cash();
        this.cb.onMessage(`Kontrak selesai: ${c.title} (+$${c.reward})`);
      }
    }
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
    this.animals.setThermal(false);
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
    this.rifle.position.copy(this.eyePos).addScaledVector(up, -SIGHT_H);
    cam.near = 0.04;
    cam.fov = 36;
    cam.updateProjectionMatrix();
    this.bulletVis.group.visible = true;
    this.flash.visible = true;
    this.flash.position.copy(origin).addScaledVector(fwd, 0.1);
    this.flash.scale.setScalar(this.loadout.suppressed ? 0.1 : 0.25);
    (this.flash.material as THREE.SpriteMaterial).opacity = this.loadout.suppressed ? 0.35 : 1;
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
        const sup = this.loadout.suppressed;
        this.flash.scale.setScalar(sup ? 0.1 + k * 0.18 : 0.25 + k * 0.5);
        (this.flash.material as THREE.SpriteMaterial).opacity = Math.max(0, (sup ? 0.35 : 1) * (1 - k));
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
    this.animals.setThermal(this.scoped && this.thermalOn && this.loadout.hasThermal);
    this.recoil = (this.scoped ? cam.fov * DEG * 0.14 : 0.03) * this.loadout.recoilMult;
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
    this.thermalOn = false;
    this.animals.setThermal(false);
    this.spotted = [];
    this.aimedAnimal = null;
    this.sfx.setRain(0);
    if (document.pointerLockElement) document.exitPointerLock();
    let best = 0;
    try {
      best = Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      /* penyimpanan tidak tersedia */
    }
    const isNonCompetitive = this.gameMode === "practice" || this.gameMode === "sandbox";
    const newBest = !isNonCompetitive && this.score > best;
    if (newBest) {
      try {
        localStorage.setItem(BEST_KEY, String(this.score));
      } catch {
        /* abaikan */
      }
    }
    const sessionCash = isNonCompetitive ? 0 : this.earnedMoney + this.contractBonus + this.missionRewardEarned;
    const profile = loadProfile();
    const updatedProfile = addMoney(profile, sessionCash);
    if (sessionCash > 0) saveProfile(updatedProfile);
    this.profileMoney = updatedProfile.money;
    const contractsCompleted = this.contracts.filter((c) => c.done).length;
    const s: Summary = {
      score: this.score,
      shots: this.shots,
      hits: this.hits,
      kills: this.kills,
      longest: Math.round(this.longest),
      accuracy: this.shots ? Math.round((this.hits / this.shots) * 100) : 0,
      trophies: [...this.trophies],
      best: Math.max(best, isNonCompetitive ? 0 : this.score),
      newBest: newBest && this.score > 0,
      assist: this.opts.assist,
      moneyEarned: isNonCompetitive ? 0 : this.earnedMoney,
      contractBonus: isNonCompetitive ? 0 : this.contractBonus,
      totalMoney: updatedProfile.money,
      contractsCompleted,
      gameMode: this.gameMode,
      missionTitle: this.activeMission?.title,
      missionDone: this.missionProg?.done ?? false,
      missionReward: this.missionRewardEarned,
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
    const spottedMarkers: SpottedMarker[] = [];
    if (this.mode === "play" && this.spotted.length > 0) {
      this.camera.updateMatrixWorld();
      for (let i = 0; i < this.spotted.length; i++) {
        const s = this.spotted[i];
        if (s.animal.dead) continue;
        _a.copy(s.animal.center);
        _a.y += s.animal.boundR * 0.85;
        const dist = this.eyePos.distanceTo(_a);
        _b.copy(_a).project(this.camera);
        if (_b.z > -1 && _b.z < 1 && _b.x >= -1.05 && _b.x <= 1.05 && _b.y >= -1.05 && _b.y <= 1.05) {
          spottedMarkers.push({
            id: s.animal.id,
            name: s.animal.name,
            dist: Math.round(dist),
            x: (_b.x + 1) * 0.5,
            y: (1 - _b.y) * 0.5,
            wounded: s.animal.bleed > 0,
          });
        }
      }
    }
    const h: HudState = {
      mode: this.mode,
      score: this.score,
      kills: this.kills,
      shots: this.shots,
      mag: this.mag,
      magSize: this.magSize,
      reserve: this.reserve,
      reloading: this.reloadT > 0 ? 1 - this.reloadT / RELOAD_TIME : 0,
      bolting: this.boltT > 0 && this.reloadT <= 0 ? 1 - this.boltT / this.boltTime : 0,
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
      posture: this.posture,
      sprinting: this.sprinting,
      moving: this.moving,
      noise: this.noise,
      inCover: this.inCover,
      rifleLabel: this.loadout.rifleLabel,
      suppressed: this.loadout.suppressed,
      money: this.ended ? this.profileMoney : this.profileMoney + this.earnedMoney + this.contractBonus + this.missionRewardEarned,
      earnedMoney: this.earnedMoney + this.contractBonus + this.missionRewardEarned,
      contracts: this.contracts.map((c) => ({ ...c })),
      zoomMax: this.zoomMax,
      gameMode: this.gameMode,
      mapLabel: MAPS[this.currentMap].name,
      mission: this.missionProg ? { ...this.missionProg } : null,
      windLocked: this.windLocked,
      hasThermal: this.loadout.hasThermal,
      thermalOn: this.thermalOn && this.loadout.hasThermal,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      callCooldown: this.callCd,
      spotted: spottedMarkers,
    };
    this.cb.onHud(h);
  }

  private drawReticle() {
    const ctx = this.rctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // sembunyikan kanvasnya sekalian, supaya sisa gambar teropong tak pernah
    // tertinggal di atas kamera peluru / menu
    const show = this.mode === "play";
    if (show !== this.reticleShown) {
      this.reticleShown = show;
      this.reticle.style.visibility = show ? "visible" : "hidden";
      this.reticleDirty = true;
    }
    if (!show) return;
    const cx = w / 2;
    const cy = h / 2;
    const fov = this.camera.fov;
    const hip = HIP_FOV - fov < 13.6;

    // bidik pinggul: gambar statis, cukup digambar ulang bila ukuran/mode berubah
    const key = hip ? `hip:${w}x${h}` : "scope";
    if (hip && !this.reticleDirty && key === this.reticleKey) return;
    this.reticleDirty = false;
    this.reticleKey = key;
    ctx.clearRect(0, 0, w, h);

    if (hip) {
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
    const thermal = this.thermalOn && this.loadout.hasThermal;
    if (thermal) {
      ctx.fillStyle = "rgba(8, 26, 62, 0.44)";
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    // vinyet di-cache ke kanvas offscreen; tiap frame cukup drawImage bergeser
    const pad = R * 0.35;
    const half = Math.ceil(R * 1.04 + pad);
    const vKey = `${Math.round(R)}:${thermal ? 1 : 0}`;
    if (!this.vignetteCache || this.vignetteCache.key !== vKey) {
      const off = this.vignetteCache?.canvas ?? document.createElement("canvas");
      off.width = off.height = half * 2;
      const octx = off.getContext("2d")!;
      const g = octx.createRadialGradient(half, half, R * 0.6, half, half, R * 1.04);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.72, thermal ? "rgba(4,12,32,0.38)" : "rgba(0,0,0,0.3)");
      g.addColorStop(1, "rgba(0,0,0,0.97)");
      octx.clearRect(0, 0, off.width, off.height);
      octx.fillStyle = g;
      octx.fillRect(0, 0, off.width, off.height);
      this.vignetteCache = { key: vKey, canvas: off };
    }
    const ox = clamp(sx - cx, -pad, pad);
    const oy = clamp(sy - cy, -pad, pad);
    ctx.drawImage(this.vignetteCache.canvas, cx + ox - half, cy + oy - half);

    // ── reticle first-focal-plane: 1 mil selalu 1 mil pada zoom berapa pun
    const ppm = ppr * 0.001;
    const ink = thermal ? "rgba(186,238,255,0.88)" : "rgba(6,8,5,0.92)";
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
    ctx.strokeStyle = this.thermalOn && this.loadout.hasThermal ? "rgba(56,189,248,0.6)" : "rgba(40,44,36,0.9)";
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
    const dpr = Math.max(1, this.renderPR);
    this.reticle.width = Math.round(window.innerWidth * dpr);
    this.reticle.height = Math.round(window.innerHeight * dpr);
    this.rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.reticleDirty = true;
    this.vignetteCache = null;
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
    else if (was && !this.paused && !this.adminOpen && this.mode !== "menu" && !this.ended) this.pause();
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
    if (code === "F2" && this.gameMode === "sandbox") {
      e.preventDefault();
      this.cb.onAdminToggle?.();
      return;
    }
    if (code === "Escape" || code === "KeyP") {
      if (!this.paused) this.pause();
      return;
    }
    if (this.paused) return;
    switch (code) {
      case "Space":
        if (this.mode === "bulletcam") this.skipBulletCam();
        else this.jump();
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
      case "ControlLeft":
        this.toggleCrouch();
        break;
      case "KeyZ":
        this.toggleProne();
        break;
      case "KeyV":
        this.cycleCam();
        break;
      case "KeyG":
        this.togglePracticeWind();
        break;
      case "KeyN":
        this.toggleThermal();
        break;
      case "KeyT":
        this.spotTarget();
        break;
      case "KeyH":
        this.triggerAnimalCall();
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
