export type CamMode = "selalu" | "kena" | "mati";

export interface GameOptions {
  /** Pemandu balistik: tampilkan titik jatuh peluru di teropong */
  assist: boolean;
  camMode: CamMode;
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
}

export interface Trophy {
  id: number;
  species: string;
  zoneLabel: string;
  distance: number;
  points: number;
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
}

export interface GameCallbacks {
  onHud: (h: HudState) => void;
  onTrophy: (t: Trophy) => void;
  onResult: (r: ShotResult) => void;
  onMessage: (m: string) => void;
  onPause: () => void;
  onEnd: (s: Summary) => void;
  onFlash: () => void;
}
