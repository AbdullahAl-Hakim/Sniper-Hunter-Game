import type { MapId } from "./world";

export type GameMode = "hunt" | "mission" | "practice" | "sandbox";

export interface MissionGroup {
  ids: string[];
  rMin: number;
  rMax: number;
}

export interface MissionObjective {
  kind: "species" | "vital_species" | "longshot" | "species_with_longshot";
  target: number;
  speciesId?: string;
  minDist?: number;
}

export interface MissionSpec {
  id: string;
  mapId: MapId;
  title: string;
  locationLabel: string;
  habitatLabel: string;
  description: string;
  objectiveText: string;
  reward: number;
  spawn: { x: number; z: number; yaw: number };
  groups: MissionGroup[];
  objective: MissionObjective;
}

export interface MissionProgress {
  id: string;
  mapId: MapId;
  title: string;
  locationLabel: string;
  objectiveText: string;
  progress: number;
  target: number;
  reward: number;
  done: boolean;
  secondaryMet: boolean;
  secondaryText?: string;
}

const MISSIONS_KEY = "rimba-sniper-missions";

export const MISSIONS: MissionSpec[] = [
  {
    id: "rusa_padang",
    mapId: "lembah",
    title: "Rusa Padang Rumput",
    locationLabel: "Bukit Pengintai Tengah",
    habitatLabel: "Kawanan Rusa Jantan & Betina",
    description: "Kawanan rusa sedang merumput di padang terbuka di bawah bukit tengah. Incar pejantan bertanduk besar.",
    objectiveText: "Tumbangkan 2 Rusa Jantan",
    reward: 750,
    spawn: { x: 0, z: 0, yaw: 0.4 },
    groups: [
      { ids: ["rusa_jantan", "rusa_betina", "rusa_betina"], rMin: 105, rMax: 210 },
      { ids: ["rusa_jantan", "rusa_betina", "rusa_betina"], rMin: 135, rMax: 260 },
      { ids: ["rusa_jantan", "rusa_betina"], rMin: 180, rMax: 300 },
    ],
    objective: { kind: "species", target: 2, speciesId: "rusa_jantan" },
  },
  {
    id: "babi_danau",
    mapId: "lembah",
    title: "Hama Tepi Danau",
    locationLabel: "Kabin Tepi Danau (Tenggara)",
    habitatLabel: "Kawanan Babi Hutan",
    description: "Sekelompok babi hutan merusak tepi danau di dekat kabin pemburu. Bersihkan area sebelum mereka kabur ke hutan.",
    objectiveText: "Tumbangkan 3 Babi Hutan",
    reward: 950,
    spawn: { x: 102, z: -112, yaw: -0.6 },
    groups: [
      { ids: ["babi", "babi", "babi"], rMin: 80, rMax: 180 },
      { ids: ["babi", "babi"], rMin: 120, rMax: 230 },
      { ids: ["rusa_betina", "rusa_betina"], rMin: 160, rMax: 270 },
    ],
    objective: { kind: "species", target: 3, speciesId: "babi" },
  },
  {
    id: "serigala_sungai",
    mapId: "salju",
    title: "Bayangan Kawanan Serigala",
    locationLabel: "Lereng Taiga Barat Laut",
    habitatLabel: "Kawanan Serigala Salju",
    description: "Kawanan serigala berkeliaran di lereng taiga bersalju yang berkabut. Mereka cepat dan peka terhadap angin kencang.",
    objectiveText: "Tumbangkan 2 Serigala (min. 1 dari >150 m)",
    reward: 1350,
    spawn: { x: -130, z: -110, yaw: -1.1 },
    groups: [
      { ids: ["serigala", "serigala"], rMin: 130, rMax: 240 },
      { ids: ["serigala", "serigala"], rMin: 165, rMax: 290 },
      { ids: ["rusa_betina"], rMin: 150, rMax: 260 },
    ],
    objective: { kind: "species_with_longshot", target: 2, speciesId: "serigala", minDist: 150 },
  },
  {
    id: "beruang_barat",
    mapId: "savana",
    title: "Penguasa Bukit Barat",
    locationLabel: "Bukit Batu Barat Sabana",
    habitatLabel: "Beruang Sabana Senja",
    description: "Beruang besar menguasai lereng bukit batu di sabana senja. Pastikan tembakan mengenai organ vital agar langsung tumbang.",
    objectiveText: "Tumbangkan 1 Beruang (Kepala / Jantung–Paru)",
    reward: 1600,
    spawn: { x: -200, z: 120, yaw: 2.2 },
    groups: [
      { ids: ["beruang"], rMin: 115, rMax: 220 },
      { ids: ["beruang"], rMin: 170, rMax: 280 },
      { ids: ["babi", "babi"], rMin: 140, rMax: 250 },
    ],
    objective: { kind: "vital_species", target: 1, speciesId: "beruang" },
  },
  {
    id: "jarak_ekstrem",
    mapId: "salju",
    title: "Tembakan Jarak Ekstrem",
    locationLabel: "Punggungan Salju Utara",
    habitatLabel: "Rusa Jantan & Serigala Jarak Jauh",
    description: "Uji perhitungan balistik dan angin kencang puncak salju dari punggungan utara terhadap sasaran di seberang lembah.",
    objectiveText: "Tumbangkan 2 sasaran dari jarak >250 m",
    reward: 2000,
    spawn: { x: 0, z: -280, yaw: Math.PI },
    groups: [
      { ids: ["rusa_jantan", "rusa_betina"], rMin: 255, rMax: 350 },
      { ids: ["rusa_jantan", "rusa_jantan"], rMin: 270, rMax: 390 },
      { ids: ["serigala", "serigala"], rMin: 260, rMax: 370 },
    ],
    objective: { kind: "longshot", target: 2, minDist: 250 },
  },
];

export function getMission(id?: string): MissionSpec {
  return MISSIONS.find((m) => m.id === id) ?? MISSIONS[0];
}

export function createMissionProgress(m: MissionSpec): MissionProgress {
  return {
    id: m.id,
    mapId: m.mapId,
    title: m.title,
    locationLabel: m.locationLabel,
    objectiveText: m.objectiveText,
    progress: 0,
    target: m.objective.target,
    reward: m.reward,
    done: false,
    secondaryMet: m.objective.kind !== "species_with_longshot",
    secondaryText: m.objective.kind === "species_with_longshot" ? `Tembakan >${m.objective.minDist} m` : undefined,
  };
}

export function loadCompletedMissions(): string[] {
  try {
    const raw = localStorage.getItem(MISSIONS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markMissionCompleted(id: string): string[] {
  const cur = loadCompletedMissions();
  if (!cur.includes(id)) {
    cur.push(id);
    try {
      localStorage.setItem(MISSIONS_KEY, JSON.stringify(cur));
    } catch {
      /* abaikan */
    }
  }
  return cur;
}
