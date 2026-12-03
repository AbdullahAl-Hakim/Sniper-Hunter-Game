import type { Contract, Loadout } from "./armory";
import type { GameMode, MissionProgress } from "./missions";
import type { MapId } from "./world";

export type {
  AttachmentSlot,
  AttachmentSpec,
  ComputedLoadout,
  Contract,
  ContractKind,
  GameSettings,
  GraphicsQuality,
  Loadout,
  MagazineId,
  MuzzleId,
  OpticId,
  PlayerProfile,
  RifleId,
  RifleSpec,
  UnderbarrelId,
} from "./armory";
export type { GameMode, MissionProgress, MissionSpec } from "./missions";
export type { MapId, MapSpec } from "./world";

export type CamMode = "selalu" | "kena" | "mati";
export type Posture = "stand" | "crouch" | "prone";
export type TimeOfDay = "pagi" | "siang" | "senja" | "malam";
export type WeatherKind = "cerah" | "kabut" | "hujan";

export interface SpottedMarker {
  id: number;
  name: string;
  dist: number;
  x: number; // 0..1 viewport X
  y: number; // 0..1 viewport Y
  wounded: boolean;
}

export interface GameOptions {
  /** Pemandu balistik: tampilkan titik jatuh peluru di teropong */
  assist: boolean;
  camMode: CamMode;
  loadout: Loadout;
  gameMode: GameMode;
  mapId: MapId;
  missionId?: string;
  timeOfDay?: TimeOfDay;
  weather?: WeatherKind;
}

export interface HudState {
  mode: "menu" | "play" | "bulletcam";
  score: number;
  kills: number;
  shots: number;
  mag: number;
  magSize: number;
  reserve: number;
  reloading: number; // 0..1 progres, 0 = tidak mengisi
  bolting: number; // 0..1 progres, 0 = siap
  scoped: boolean;
  zoom: number;
  zero: number;
  windSpeed: number;
  windCross: number; // m/s, + = mendorong peluru ke kanan
  windArrow: number; // radian, 0 = searah pandangan
  breath: number; // 0..1
  holding: boolean;
  exhausted: boolean;
  range: number | null;
  targetName: string | null;
  targetState: string | null;
  holdUp: number | null; // mil, + = bidik lebih tinggi
  holdRight: number | null; // mil, + = bidik lebih ke kanan
  heading: number;
  bulletDist: number;
  bulletSpeed: number;
  camMode: CamMode;
  assist: boolean;
  muted: boolean;
  freeLook: boolean;
  posture: Posture;
  sprinting: boolean;
  moving: boolean;
  noise: number; // 0..1
  inCover: boolean;
  rifleLabel: string;
  suppressed: boolean;
  money: number;
  earnedMoney: number;
  contracts: Contract[];
  zoomMax: number;
  gameMode: GameMode;
  mapLabel: string;
  mission: MissionProgress | null;
  windLocked: boolean;
  hasThermal: boolean;
  thermalOn: boolean;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  callCooldown: number; // 0..1 (0 = siap)
  spotted: SpottedMarker[];
}

export interface Trophy {
  id: number;
  species: string;
  zoneLabel: string;
  distance: number;
  points: number;
  cash: number;
  moving: boolean;
  bled: boolean;
}

export interface ShotResult {
  id: number;
  kind: "kill" | "wound" | "miss";
  title: string;
  detail: string;
  points: number;
}

export interface Summary {
  score: number;
  shots: number;
  hits: number;
  kills: number;
  longest: number;
  accuracy: number;
  trophies: Trophy[];
  best: number;
  newBest: boolean;
  assist: boolean;
  moneyEarned: number;
  contractBonus: number;
  totalMoney: number;
  contractsCompleted: number;
  gameMode: GameMode;
  missionTitle?: string;
  missionDone?: boolean;
  missionReward?: number;
}

export interface GameCallbacks {
  onHud: (h: HudState) => void;
  onTrophy: (t: Trophy) => void;
  onResult: (r: ShotResult) => void;
  onMessage: (m: string) => void;
  onPause: () => void;
  onAdminToggle?: () => void;
  onEnd: (s: Summary) => void;
  onFlash: () => void;
}
