/* ───────────────────────── tipe dasar ───────────────────────── */

export type RifleId = "243" | "308" | "338" | "vss" | "lr05" | "mosin";
/** Kaliber untuk suara tembakan. */
export type SoundCaliber = "243" | "308" | "338";
export type MuzzleId = "none" | "suppressor" | "brake";
export type OpticId = "std" | "long" | "thermal";
export type UnderbarrelId = "none" | "bipod";
export type MagazineId = "std" | "ext";
export type AttachmentSlot = "muzzle" | "optic" | "underbarrel" | "magazine";

export interface RifleSpec {
  id: RifleId;
  name: string;
  caliber: string;
  price: number;
  muzzleV: number;
  dragK: number;
  dmgMult: number;
  magSize: number;
  totalAmmo: number;
  boltTime: number;
  recoilMult: number;
  swayMult: number;
  description: string;
  /** Moncong bawaan yang tidak bisa dilepas (mis. peredam menyatu pada VSS). */
  fixedMuzzle?: MuzzleId;
  /** Pola suara tembakan. */
  sound?: SoundCaliber;
  /** Model 3D GLB menggantikan rig prosedural. */
  glb?: boolean;
}

export interface AttachmentSpec<Id extends string = string> {
  id: Id;
  slot: AttachmentSlot;
  key: string;
  name: string;
  price: number;
  description: string;
  muzzleVMult?: number;
  recoilMult?: number;
  hearRadius?: number;
  suppressed?: boolean;
  zoomMax?: number;
  hasThermal?: boolean;
  proneSwayMult?: number;
  magBonus?: number;
  reserveBonus?: number;
}

export interface Loadout {
  rifle: RifleId;
  muzzle: MuzzleId;
  optic: OpticId;
  underbarrel: UnderbarrelId;
  magazine: MagazineId;
}

export interface ComputedLoadout {
  rifleId: RifleId;
  rifleLabel: string;
  muzzleV: number;
  dragK: number;
  dmgMult: number;
  magSize: number;
  totalAmmo: number;
  boltTime: number;
  recoilMult: number;
  swayMult: number;
  proneSwayMult: number;
  zoomMax: number;
  hasThermal: boolean;
  hearRadius: number;
  suppressed: boolean;
  /** Nilai terukur 0..100 untuk tampilan bar statistik UI */
  velocity: number;
  power: number;
  stability: number;
  stealth: number;
  capacity: number;
}

/* ───────────────────────── katalog senapan ───────────────────────── */

export const RIFLES: Record<RifleId, RifleSpec> = {
  "308": {
    id: "308",
    name: ".308 Classic",
    caliber: ".308 Win",
    price: 0,
    muzzleV: 830,
    dragK: 0.00075,
    dmgMult: 1.0,
    magSize: 5,
    totalAmmo: 15,
    boltTime: 1.3,
    recoilMult: 1.0,
    swayMult: 1.0,
    description: "Senapan buru klasik serba guna dengan balistik seimbang untuk segala jarak.",
  },
  "243": {
    id: "243",
    name: ".243 Scout",
    caliber: ".243 Win",
    price: 900,
    muzzleV: 910,
    dragK: 0.0009,
    dmgMult: 0.78,
    magSize: 6,
    totalAmmo: 18,
    boltTime: 0.95,
    recoilMult: 0.65,
    swayMult: 0.88,
    description: "Ringan, cepat dikokang, dan rekoil halus. Ideal untuk sasaran lincah dan tembakan beruntun.",
  },
  "338": {
    id: "338",
    name: ".338 Lapua Magnum",
    caliber: ".338 Lapua",
    price: 2400,
    muzzleV: 935,
    dragK: 0.00052,
    dmgMult: 1.45,
    magSize: 4,
    totalAmmo: 12,
    boltTime: 1.65,
    recoilMult: 1.45,
    swayMult: 1.12,
    description: "Kaliber berat jarak ekstrem dengan lintasan datar dan daya hancur tinggi untuk buruan besar.",
  },
  vss: {
    id: "vss",
    name: "VSS Vintorez",
    caliber: "9×39 mm",
    price: 1800,
    muzzleV: 290,
    dragK: 0.0016,
    dmgMult: 0.9,
    magSize: 10,
    totalAmmo: 30,
    boltTime: 0.55,
    recoilMult: 0.55,
    swayMult: 0.95,
    description: "Senapan subsonik dengan peredam menyatu. Nyaris tanpa suara, tetapi peluru lambat dan jatuh cepat di jarak jauh.",
    fixedMuzzle: "suppressor",
    sound: "243",
    glb: true,
  },
  lr05: {
    id: "lr05",
    name: "LR05 Sniper",
    caliber: ".338 Lapua",
    price: 3200,
    muzzleV: 940,
    dragK: 0.0005,
    dmgMult: 1.5,
    magSize: 5,
    totalAmmo: 15,
    boltTime: 1.5,
    recoilMult: 1.3,
    swayMult: 1.0,
    description: "Senapan runduk bolt-action jarak ekstrem dengan bipod dan teropong yang bisa dilepas.",
    sound: "338",
    glb: true,
  },
  mosin: {
    id: "mosin",
    name: "Mosin-Nagant",
    caliber: "7.62×54R",
    price: 1200,
    muzzleV: 810,
    dragK: 0.0008,
    dmgMult: 1.1,
    magSize: 5,
    totalAmmo: 20,
    boltTime: 1.45,
    recoilMult: 1.1,
    swayMult: 1.05,
    description: "Senapan bolt-action klasik yang tangguh. Dilengkapi teropong dan peredam yang bisa dilepas.",
    sound: "308",
    glb: true,
  },
};

export const RIFLE_ORDER: RifleId[] = ["308", "243", "338", "mosin", "vss", "lr05"];

/* ───────────────────────── katalog aksesoris ───────────────────────── */

export function attachmentKey(slot: AttachmentSlot, id: string): string {
  return `${slot}:${id}`;
}

export const ATTACHMENT_SLOTS: { slot: AttachmentSlot; label: string }[] = [
  { slot: "muzzle", label: "Moncong" },
  { slot: "optic", label: "Teropong" },
  { slot: "underbarrel", label: "Bawah Laras" },
  { slot: "magazine", label: "Magasin" },
];

export const ATTACHMENTS: {
  muzzle: Record<MuzzleId, AttachmentSpec<MuzzleId>>;
  optic: Record<OpticId, AttachmentSpec<OpticId>>;
  underbarrel: Record<UnderbarrelId, AttachmentSpec<UnderbarrelId>>;
  magazine: Record<MagazineId, AttachmentSpec<MagazineId>>;
} = {
  muzzle: {
    none: {
      id: "none",
      slot: "muzzle",
      key: "muzzle:none",
      name: "Standar",
      price: 0,
      description: "Moncong laras bawaan pabrik tanpa modifikasi.",
      muzzleVMult: 1.0,
      recoilMult: 1.0,
      hearRadius: 330,
      suppressed: false,
    },
    suppressor: {
      id: "suppressor",
      slot: "muzzle",
      key: "muzzle:suppressor",
      name: "Peredam",
      price: 650,
      description: "Meredam suara letusan drastis (radius 130 m) dan mengurangi rekoil, sedikit menurunkan kecepatan peluru.",
      muzzleVMult: 0.92,
      recoilMult: 0.82,
      hearRadius: 130,
      suppressed: true,
    },
    brake: {
      id: "brake",
      slot: "muzzle",
      key: "muzzle:brake",
      name: "Muzzle Brake",
      price: 550,
      description: "Mengalihkan gas ke samping untuk menekan rekoil secara signifikan, namun suara letusan lebih keras.",
      muzzleVMult: 1.0,
      recoilMult: 0.65,
      hearRadius: 360,
      suppressed: false,
    },
  },
  optic: {
    std: {
      id: "std",
      slot: "optic",
      key: "optic:std",
      name: "Standar 4–16×",
      price: 0,
      description: "Teropong bidik 4–16× standar untuk perburuan jarak menengah hingga jauh.",
      zoomMax: 16,
    },
    long: {
      id: "long",
      slot: "optic",
      key: "optic:long",
      name: "Jarak Jauh 4–24×",
      price: 750,
      description: "Optik presisi tinggi hingga pembesaran 24× untuk bidikan jarak ekstrem.",
      zoomMax: 24,
    },
    thermal: {
      id: "thermal",
      slot: "optic",
      key: "optic:thermal",
      name: "Thermal 4–20×",
      price: 1150,
      description: "Sensor pencitraan panas [N] hingga 20× — hewan menyala terang di malam, hujan & kabut.",
      zoomMax: 20,
      hasThermal: true,
    },
  },
  underbarrel: {
    none: {
      id: "none",
      slot: "underbarrel",
      key: "underbarrel:none",
      name: "Standar",
      price: 0,
      description: "Tanpa penopang bawah laras.",
      proneSwayMult: 0.38,
    },
    bipod: {
      id: "bipod",
      slot: "underbarrel",
      key: "underbarrel:bipod",
      name: "Bipod Taktis",
      price: 500,
      description: "Menstabilkan laras secara drastis saat posisi tiarap.",
      proneSwayMult: 0.14,
    },
  },
  magazine: {
    std: {
      id: "std",
      slot: "magazine",
      key: "magazine:std",
      name: "Standar",
      price: 0,
      description: "Kapasitas magasin dan amunisi cadangan standar.",
      magBonus: 0,
      reserveBonus: 0,
    },
    ext: {
      id: "ext",
      slot: "magazine",
      key: "magazine:ext",
      name: "Magasin Diperpanjang",
      price: 600,
      description: "Menambah +2 peluru per magasin dan +6 amunisi cadangan.",
      magBonus: 2,
      reserveBonus: 6,
    },
  },
};

export function getAttachmentSpec(slot: AttachmentSlot, id: string): AttachmentSpec | undefined {
  const group = ATTACHMENTS[slot] as Record<string, AttachmentSpec>;
  return group[id];
}

export function listSlotAttachments(slot: AttachmentSlot): AttachmentSpec[] {
  return Object.values(ATTACHMENTS[slot]);
}

/* ───────────────────────── kalkulasi loadout ───────────────────────── */

export const DEFAULT_LOADOUT: Loadout = {
  rifle: "308",
  muzzle: "none",
  optic: "std",
  underbarrel: "none",
  magazine: "std",
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeLoadout(l: Loadout): ComputedLoadout {
  const rifle = RIFLES[l.rifle] ?? RIFLES["308"];
  const muzzle = ATTACHMENTS.muzzle[rifle.fixedMuzzle ?? l.muzzle] ?? ATTACHMENTS.muzzle.none;
  const optic = ATTACHMENTS.optic[l.optic] ?? ATTACHMENTS.optic.std;
  const underbarrel = ATTACHMENTS.underbarrel[l.underbarrel] ?? ATTACHMENTS.underbarrel.none;
  const magazine = ATTACHMENTS.magazine[l.magazine] ?? ATTACHMENTS.magazine.std;

  const muzzleV = rifle.muzzleV * (muzzle.muzzleVMult ?? 1);
  const dragK = rifle.dragK;
  const dmgMult = rifle.dmgMult;
  const magSize = rifle.magSize + (magazine.magBonus ?? 0);
  const totalAmmo = rifle.totalAmmo + (magazine.reserveBonus ?? 0);
  const boltTime = rifle.boltTime;
  const recoilMult = rifle.recoilMult * (muzzle.recoilMult ?? 1);
  const swayMult = rifle.swayMult;
  const proneSwayMult = underbarrel.proneSwayMult ?? 0.38;
  const zoomMax = optic.zoomMax ?? 16;
  const hasThermal = Boolean(optic.hasThermal);
  const hearRadius = muzzle.hearRadius ?? 330;
  const suppressed = Boolean(muzzle.suppressed);

  const velocity = clamp(Math.round(((muzzleV - 650) / 320) * 100), 15, 100);
  const power = clamp(Math.round((dmgMult / 1.55) * 100), 15, 100);
  const recoilScore = clamp((1.65 - recoilMult) / 1.3, 0, 1);
  const swayScore = clamp((1.35 - swayMult) / 0.6, 0, 1);
  const bipodBonus = proneSwayMult < 0.25 ? 0.18 : 0;
  const stability = clamp(Math.round((recoilScore * 0.55 + swayScore * 0.35 + bipodBonus) * 100), 15, 100);
  const stealth = clamp(Math.round(((400 - hearRadius) / 290) * 100), 10, 100);
  const capacity = clamp(Math.round(((magSize / 8) * 0.6 + (totalAmmo / 24) * 0.4) * 100), 15, 100);

  return {
    rifleId: rifle.id,
    rifleLabel: rifle.name,
    muzzleV,
    dragK,
    dmgMult,
    magSize,
    totalAmmo,
    boltTime,
    recoilMult,
    swayMult,
    proneSwayMult,
    zoomMax,
    hasThermal,
    hearRadius,
    suppressed,
    velocity,
    power,
    stability,
    stealth,
    capacity,
  };
}

/* ───────────────────────── profil & penyimpanan ───────────────────────── */

export interface PlayerProfile {
  money: number;
  ownedRifles: RifleId[];
  ownedAttachments: string[];
  loadout: Loadout;
}

const PROFILE_KEY = "rimba-sniper-profile";
const DEFAULT_OWNED_ATTACHMENTS = ["muzzle:none", "optic:std", "underbarrel:none", "magazine:std"];

export function defaultProfile(): PlayerProfile {
  return {
    money: 0,
    ownedRifles: ["308"],
    ownedAttachments: [...DEFAULT_OWNED_ATTACHMENTS],
    loadout: { ...DEFAULT_LOADOUT },
  };
}

export function loadProfile(): PlayerProfile {
  const base = defaultProfile();
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const money = typeof parsed.money === "number" && Number.isFinite(parsed.money) ? Math.max(0, Math.floor(parsed.money)) : 0;
    const ownedRiflesSet = new Set<RifleId>(["308"]);
    if (Array.isArray(parsed.ownedRifles)) {
      for (const r of parsed.ownedRifles) {
        if (r in RIFLES) ownedRiflesSet.add(r as RifleId);
      }
    }
    const ownedAttachmentsSet = new Set<string>(DEFAULT_OWNED_ATTACHMENTS);
    if (Array.isArray(parsed.ownedAttachments)) {
      for (const a of parsed.ownedAttachments) {
        if (typeof a === "string") ownedAttachmentsSet.add(a);
      }
    }
    const rawLoadout = (parsed.loadout ?? {}) as Partial<Loadout>;
    const rifle: RifleId = rawLoadout.rifle && ownedRiflesSet.has(rawLoadout.rifle) ? rawLoadout.rifle : "308";
    const muzzle: MuzzleId =
      rawLoadout.muzzle && rawLoadout.muzzle in ATTACHMENTS.muzzle && ownedAttachmentsSet.has(attachmentKey("muzzle", rawLoadout.muzzle))
        ? rawLoadout.muzzle
        : "none";
    const optic: OpticId =
      rawLoadout.optic && rawLoadout.optic in ATTACHMENTS.optic && ownedAttachmentsSet.has(attachmentKey("optic", rawLoadout.optic))
        ? rawLoadout.optic
        : "std";
    const underbarrel: UnderbarrelId =
      rawLoadout.underbarrel &&
      rawLoadout.underbarrel in ATTACHMENTS.underbarrel &&
      ownedAttachmentsSet.has(attachmentKey("underbarrel", rawLoadout.underbarrel))
        ? rawLoadout.underbarrel
        : "none";
    const magazine: MagazineId =
      rawLoadout.magazine &&
      rawLoadout.magazine in ATTACHMENTS.magazine &&
      ownedAttachmentsSet.has(attachmentKey("magazine", rawLoadout.magazine))
        ? rawLoadout.magazine
        : "std";

    return {
      money,
      ownedRifles: Array.from(ownedRiflesSet),
      ownedAttachments: Array.from(ownedAttachmentsSet),
      loadout: { rifle, muzzle, optic, underbarrel, magazine },
    };
  } catch {
    return base;
  }
}

export function saveProfile(p: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    // abaikan jika storage tidak tersedia
  }
}

export function hasRifle(p: PlayerProfile, id: RifleId): boolean {
  return p.ownedRifles.includes(id);
}

export function hasAttachment(p: PlayerProfile, slot: AttachmentSlot, id: string): boolean {
  return p.ownedAttachments.includes(attachmentKey(slot, id));
}

export function buyRifle(p: PlayerProfile, id: RifleId): PlayerProfile {
  const spec = RIFLES[id];
  if (!spec || hasRifle(p, id) || p.money < spec.price) return p;
  return {
    ...p,
    money: p.money - spec.price,
    ownedRifles: [...p.ownedRifles, id],
    loadout: { ...p.loadout, rifle: id },
  };
}

export function equipRifle(p: PlayerProfile, id: RifleId): PlayerProfile {
  if (!hasRifle(p, id) || p.loadout.rifle === id) return p;
  return {
    ...p,
    loadout: { ...p.loadout, rifle: id },
  };
}

export function buyAttachment(p: PlayerProfile, slot: AttachmentSlot, id: string): PlayerProfile {
  const spec = getAttachmentSpec(slot, id);
  if (!spec || hasAttachment(p, slot, id) || p.money < spec.price) return p;
  return {
    ...p,
    money: p.money - spec.price,
    ownedAttachments: [...p.ownedAttachments, spec.key],
    loadout: { ...p.loadout, [slot]: id } as Loadout,
  };
}

export function equipAttachment(p: PlayerProfile, slot: AttachmentSlot, id: string): PlayerProfile {
  if (!hasAttachment(p, slot, id) || p.loadout[slot] === id) return p;
  return {
    ...p,
    loadout: { ...p.loadout, [slot]: id } as Loadout,
  };
}

export function addMoney(p: PlayerProfile, amount: number): PlayerProfile {
  if (!Number.isFinite(amount) || amount <= 0) return p;
  return {
    ...p,
    money: p.money + Math.floor(amount),
  };
}

/* ───────────────────────── pengaturan permainan ───────────────────────── */

export type GraphicsQuality = "low" | "medium" | "high";

export interface GameSettings {
  hipSens: number;
  scopedSens: number;
  invertY: boolean;
  volume: number;
  graphics: GraphicsQuality;
}

const SETTINGS_KEY = "rimba-sniper-settings";

export const DEFAULT_SETTINGS: GameSettings = {
  hipSens: 1.0,
  scopedSens: 1.0,
  invertY: false,
  volume: 0.9,
  graphics: "high",
};

export function loadSettings(): GameSettings {
  const isTouch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const fallback: GameSettings = { ...DEFAULT_SETTINGS, graphics: isTouch ? "medium" : DEFAULT_SETTINGS.graphics };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const hipSens =
      typeof parsed.hipSens === "number" && Number.isFinite(parsed.hipSens)
        ? clamp(parsed.hipSens, 0.2, 3.0)
        : DEFAULT_SETTINGS.hipSens;
    const scopedSens =
      typeof parsed.scopedSens === "number" && Number.isFinite(parsed.scopedSens)
        ? clamp(parsed.scopedSens, 0.2, 3.0)
        : DEFAULT_SETTINGS.scopedSens;
    const invertY = typeof parsed.invertY === "boolean" ? parsed.invertY : DEFAULT_SETTINGS.invertY;
    const volume =
      typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
        ? clamp(parsed.volume, 0, 1)
        : DEFAULT_SETTINGS.volume;
    const graphics: GraphicsQuality =
      parsed.graphics === "low" || parsed.graphics === "medium" || parsed.graphics === "high"
        ? parsed.graphics
        : DEFAULT_SETTINGS.graphics;
    return { hipSens, scopedSens, invertY, volume, graphics };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // abaikan jika storage tidak tersedia
  }
}

/* ───────────────────────── kontrak sesi & hadiah ───────────────────────── */

export type ContractKind = "kills" | "species" | "vital" | "longshot" | "moving";

export interface Contract {
  id: string;
  title: string;
  reward: number;
  target: number;
  progress: number;
  done: boolean;
  kind: ContractKind;
  speciesId?: string;
  minDist?: number;
}

type ContractTemplate = Omit<Contract, "id" | "progress" | "done">;

const CONTRACT_POOL: Record<ContractKind, ContractTemplate[]> = {
  kills: [
    { title: "Tumbangkan 3 satwa buruan", reward: 400, target: 3, kind: "kills" },
    { title: "Tumbangkan 4 satwa buruan", reward: 550, target: 4, kind: "kills" },
  ],
  species: [
    { title: "Buru 2 Rusa Jantan", reward: 500, target: 2, kind: "species", speciesId: "rusa_jantan" },
    { title: "Buru 2 Babi Hutan", reward: 450, target: 2, kind: "species", speciesId: "babi" },
    { title: "Buru 2 Serigala", reward: 650, target: 2, kind: "species", speciesId: "serigala" },
    { title: "Buru 1 Beruang", reward: 700, target: 1, kind: "species", speciesId: "beruang" },
  ],
  vital: [
    { title: "2 tembakan vital (Kepala / Jantung–Paru)", reward: 550, target: 2, kind: "vital" },
    { title: "3 tembakan vital (Kepala / Jantung–Paru)", reward: 750, target: 3, kind: "vital" },
  ],
  longshot: [
    { title: "1 tembakan jitu dari jarak ≥ 180 m", reward: 450, target: 1, kind: "longshot", minDist: 180 },
    { title: "2 tembakan jitu dari jarak ≥ 150 m", reward: 600, target: 2, kind: "longshot", minDist: 150 },
    { title: "1 tembakan jarak ekstrem ≥ 240 m", reward: 850, target: 1, kind: "longshot", minDist: 240 },
  ],
  moving: [
    { title: "Tumbangkan 1 sasaran bergerak", reward: 350, target: 1, kind: "moving" },
    { title: "Tumbangkan 2 sasaran bergerak", reward: 750, target: 2, kind: "moving" },
  ],
};

export function generateContracts(): Contract[] {
  const kinds: ContractKind[] = ["kills", "species", "vital", "longshot", "moving"];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  return kinds.slice(0, 3).map((kind, idx) => {
    const options = CONTRACT_POOL[kind];
    const tpl = options[Math.floor(Math.random() * options.length)];
    return {
      ...tpl,
      id: `contract-${idx}-${kind}`,
      progress: 0,
      done: false,
    };
  });
}

export function trophyCash(points: number): number {
  if (!Number.isFinite(points) || points <= 0) return 0;
  return Math.max(40, Math.round(points * 0.4));
}
