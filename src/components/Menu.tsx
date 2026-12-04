import { useState } from "react";
import latihanImg from "../assets/cards/latihan.jpg";
import lembahImg from "../assets/cards/lembah.jpg";
import saljuImg from "../assets/cards/salju.jpg";
import savanaImg from "../assets/cards/savana.jpg";
import { computeLoadout } from "../game/armory";
import { MISSIONS, getMission } from "../game/missions";
import type { CamMode, GameMode, GameOptions, MapId, PlayerProfile, TimeOfDay, WeatherKind } from "../game/types";
import { MAPS, MAP_ORDER } from "../game/world";

export type MenuOptions = Omit<GameOptions, "loadout">;

interface Props {
  opts: MenuOptions;
  onChange: (o: MenuOptions) => void;
  onStart: (override?: Partial<MenuOptions>) => void;
  onPreviewMap: (id: MapId) => void;
  onPreviewEnvironment: (t: TimeOfDay, w: WeatherKind) => void;
  onOpenWorkshop: () => void;
  onOpenSettings: () => void;
  profile: PlayerProfile;
  completedMissions: string[];
  best: number;
  touch: boolean;
}

const MAP_IMG: Record<MapId, string> = {
  lembah: lembahImg,
  salju: saljuImg,
  savana: savanaImg,
};

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      <div className="mb-1 text-[10px] font-semibold tracking-[0.28em] text-reed uppercase">{label}</div>
      <div className="inline-flex flex-wrap border border-bone/20 bg-ink/70 p-0.5">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={`px-3 py-1.5 text-sm font-medium tracking-wide transition-colors ${
                active ? "bg-bone text-ink" : "text-bone/75 hover:bg-bone/10 hover:text-bone"
              }`}
            >
              {o.label}
              {o.hint && (
                <span className={`ml-1.5 font-data text-[11px] ${active ? "text-ink/65" : "text-blaze"}`}>
                  {o.hint}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-[3px] border border-bone/30 bg-ink/60 px-1.5 py-px font-data text-[11px] leading-4 whitespace-nowrap text-bone/90">
      {children}
    </span>
  );
}

const KEYS: [string, string[]][] = [
  ["Jalan · Lari", ["WASD", "Shift"]],
  ["Lompat · Jongkok · Tiarap", ["Spasi", "C", "Z"]],
  ["Bidik", ["Mouse", "← ↑ ↓ →"]],
  ["Tembak", ["Klik kiri"]],
  ["Teropong", ["Klik kanan", "F"]],
  ["Zoom 4–24×", ["Scroll", "+ −"]],
  ["Tahan napas (teropong)", ["Shift"]],
  ["Mode Thermal (teropong)", ["N"]],
  ["Tandai target (teropong)", ["T"]],
  ["Panggil satwa", ["H"]],
  ["Zero teropong", ["Q", "E"]],
  ["Isi ulang", ["R"]],
  ["Mode kamera peluru", ["V"]],
  ["Ubah angin (latihan)", ["G"]],
  ["Suara · Jeda", ["M", "Esc"]],
];

const STEPS: [string, string][] = [
  ["Ukur", "Buka teropong. Pengukur jarak membaca apa pun yang ada di garis bidik."],
  ["Koreksi", "Peluru jatuh dan terdorong angin. Geser bidikan sampai penanda oranye — atau tanda mil yang sesuai — menutup sasaran."],
  ["Lepaskan", "Tahan napas agar bidikan diam, lalu tembak. Bunyi letusan tiba belakangan; kawanan baru kabur setelah mendengarnya."],
];

function windLabel(mult: number): string {
  if (mult >= 1.3) return `Angin Kencang (×${mult.toFixed(2).replace(".", ",")})`;
  if (mult <= 0.95) return `Angin Ringan (×${mult.toFixed(1).replace(".", ",")})`;
  return `Angin Sedang (×${mult.toFixed(1).replace(".", ",")})`;
}

export default function Menu({
  opts,
  onChange,
  onStart,
  onPreviewMap,
  onPreviewEnvironment,
  onOpenWorkshop,
  onOpenSettings,
  profile,
  completedMissions,
  best,
  touch,
}: Props) {
  const [step, setStep] = useState<"hub" | GameMode>("hub");

  const computed = computeLoadout(profile.loadout);
  const selectedMission = getMission(opts.missionId);
  const keysList: [string, string[]][] = KEYS.map(([label, keys]) =>
    label.startsWith("Zoom") ? [`Zoom 4–${computed.zoomMax}×`, keys] : [label, keys]
  );

  const curTime: TimeOfDay = opts.timeOfDay ?? "pagi";
  const curWeather: WeatherKind = opts.weather ?? "cerah";

  const openHunt = () => {
    onChange({ ...opts, gameMode: "hunt" });
    onPreviewMap(opts.mapId);
    onPreviewEnvironment(curTime, curWeather);
    setStep("hunt");
  };

  const openMission = () => {
    const m = getMission(opts.missionId);
    onChange({ ...opts, gameMode: "mission", missionId: m.id });
    onPreviewMap(m.mapId);
    onPreviewEnvironment("pagi", "cerah");
    setStep("mission");
  };

  const openPractice = () => {
    onChange({ ...opts, gameMode: "practice" });
    onPreviewMap("lembah");
    onPreviewEnvironment("pagi", "cerah");
    setStep("practice");
  };

  const openSandbox = () => {
    onChange({ ...opts, gameMode: "sandbox" });
    onPreviewMap(opts.mapId);
    onPreviewEnvironment(curTime, curWeather);
    setStep("sandbox");
  };

  return (
    <div className="scroll-thin absolute inset-0 overflow-y-auto font-hud">
      {/* Vignette gelap halus agar kartu vertikal menyala kontras */}
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(180deg,rgba(8,11,7,0.84)_0%,rgba(8,11,7,0.42)_45%,rgba(8,11,7,0.88)_100%)]" />

      <div className="relative mx-auto flex min-h-full max-w-[1440px] flex-col justify-between gap-5 px-4 py-5 sm:px-8 sm:py-6 lg:px-10 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2.5">
        {/* ─────────── Top Header Bar ─────────── */}
        <header className="anim-rise flex flex-wrap items-center justify-between gap-4 border-b border-bone/15 pb-3.5 [@media(max-height:520px)]:flex-nowrap [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:pb-2">
          <div className="flex shrink-0 flex-col">
            <div className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.34em] text-reed [@media(max-height:520px)]:text-[9px] [@media(max-height:520px)]:tracking-[0.24em]">
              <span>SNIPER HUNTER</span>
              <span className="rule-ticks h-1.5 w-16 opacity-70 [@media(max-height:520px)]:hidden" />
              <span>3D</span>
            </div>
            <h1 className="relative mt-0.5 w-fit font-display text-5xl leading-[0.82] font-black tracking-[-0.01em] text-bone hud-shadow sm:text-6xl [@media(max-height:520px)]:text-3xl">
              RIMBA
              <svg
                viewBox="0 0 40 40"
                className="absolute -right-[0.38em] top-[0.02em] h-[0.34em] w-[0.34em]"
                aria-hidden="true"
              >
                <circle cx="20" cy="20" r="13" fill="none" stroke="#ff6a1f" strokeWidth="2.6" />
                <path d="M20 0v14M20 26v14M0 20h14M26 20h14" stroke="#ff6a1f" strokeWidth="2.6" />
                <circle cx="20" cy="20" r="2.4" fill="#ff6a1f" />
              </svg>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 [@media(max-height:520px)]:flex-nowrap [@media(max-height:520px)]:gap-2">
            <div className="plate flex flex-wrap items-center gap-4 px-3.5 py-2 sm:gap-5 [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1">
              <div className="leading-tight">
                <div className="text-[10px] font-semibold tracking-[0.26em] text-reed [@media(max-height:520px)]:text-[8px]">REKOR</div>
                <div className="tnum font-data text-lg font-semibold text-bone [@media(max-height:520px)]:text-xs">
                  {best > 0 ? best.toLocaleString("id-ID") : "—"}
                </div>
              </div>
              <div className="h-7 w-px bg-bone/15 [@media(max-height:520px)]:h-5" />
              <div className="leading-tight">
                <div className="text-[10px] font-semibold tracking-[0.26em] text-reed [@media(max-height:520px)]:text-[8px]">DANA</div>
                <div className="tnum font-data text-lg font-semibold text-brass [@media(max-height:520px)]:text-xs">
                  ${profile.money.toLocaleString("id-ID")}
                </div>
              </div>
              <div className="hidden h-7 w-px bg-bone/15 sm:block [@media(max-height:520px)]:h-5" />
              <div className="hidden leading-tight sm:block">
                <div className="text-[10px] font-semibold tracking-[0.24em] text-reed [@media(max-height:520px)]:text-[8px]">LOADOUT</div>
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-lg leading-none font-bold tracking-wide text-bone [@media(max-height:520px)]:text-sm">
                    {computed.rifleLabel}
                  </span>
                  {computed.suppressed && (
                    <span className="border border-brass/50 bg-brass/15 px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.16em] text-brass uppercase">
                      PEREDAM
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 [@media(max-height:520px)]:gap-1.5">
              <button
                type="button"
                onClick={onOpenWorkshop}
                className="border border-brass/70 bg-brass/20 px-4 py-2.5 text-sm font-bold tracking-[0.18em] text-bone uppercase backdrop-blur-xs transition-colors hover:border-blaze hover:bg-blaze hover:text-ink [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-[11px]"
              >
                BENGKEL &amp; TOKO
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="border border-bone/30 bg-ink/70 px-3.5 py-2.5 text-sm font-semibold tracking-[0.18em] text-bone/90 uppercase backdrop-blur-xs transition-colors hover:border-bone hover:text-bone [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-[11px]"
              >
                PENGATURAN
              </button>
            </div>
          </div>
        </header>

        {/* ─────────── HUB VIEW: 4 Tall Vertical Scenic Mode Cards ─────────── */}
        {step === "hub" ? (
          <section className="flex flex-1 flex-col justify-center py-2 [@media(max-height:520px)]:py-0.5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4 [@media(max-height:520px)]:grid-flow-col [@media(max-height:520px)]:auto-cols-fr [@media(max-height:520px)]:gap-2.5">
              {[
                {
                  id: "hunt",
                  num: "01",
                  tag: "3 PETA · KONTRAK ACAK",
                  title: "BERBURU BEBAS",
                  desc: "Jelajahi Lembah Rimba, Puncak Salju, atau Sabana Senja secara bebas dengan kontrak berburu dinamis.",
                  cta: "PILIH PETA",
                  img: lembahImg,
                  onClick: openHunt,
                  delay: "0.04s",
                },
                {
                  id: "mission",
                  num: "02",
                  tag: `${completedMissions.length}/${MISSIONS.length} MISI SELESAI`,
                  title: "MISI BERBURU",
                  desc: "Lima operasi terarah di berbagai bioma dengan target spesifik dan hadiah uang besar.",
                  cta: "PILIH MISI",
                  img: saljuImg,
                  onClick: openMission,
                  delay: "0.09s",
                },
                {
                  id: "practice",
                  num: "03",
                  tag: "100–400 M · AMUNISI ∞",
                  title: "LATIHAN",
                  desc: "Lapangan tembak dengan papan sasaran statis 100–400 m, sasaran bergerak 150 m, dan kontrol angin.",
                  cta: "BUKA LAPANGAN",
                  img: latihanImg,
                  onClick: openPractice,
                  delay: "0.14s",
                },
                {
                  id: "sandbox",
                  num: "04",
                  tag: "SPAWN ADMIN · AMUNISI ∞",
                  title: "SANDBOX",
                  desc: "Mode percobaan bebas: spawn hewan 3D di depanmu, bekukan AI, atur angin, dan uji semua senjata.",
                  cta: "PILIH ARENA",
                  img: savanaImg,
                  onClick: openSandbox,
                  delay: "0.19s",
                },
              ].map((card) => (
                <div
                  key={card.id}
                  role="button"
                  tabIndex={0}
                  onClick={card.onClick}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      card.onClick();
                    }
                  }}
                  style={{ animationDelay: card.delay }}
                  className="group anim-rise relative flex min-h-[360px] cursor-pointer flex-col justify-between overflow-hidden border-2 border-emerald-400/55 bg-ink shadow-[0_0_26px_rgba(16,185,129,0.16)] transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-[0_0_38px_rgba(52,211,153,0.34)] sm:min-h-[460px] lg:min-h-[540px] [@media(max-height:520px)]:min-h-[235px]"
                >
                  <img
                    src={card.img}
                    alt={card.title}
                    className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,11,7,0.68)_0%,rgba(8,11,7,0.08)_36%,rgba(8,11,7,0.28)_62%,rgba(8,11,7,0.94)_100%)]" />

                  {/* Top badge */}
                  <div className="relative z-10 flex items-center justify-between p-4 sm:p-5 [@media(max-height:520px)]:p-2.5">
                    <span className="border border-bone/30 bg-ink/70 px-2.5 py-1 font-data text-[11px] font-semibold tracking-[0.16em] text-bone uppercase backdrop-blur-xs [@media(max-height:520px)]:px-1.5 [@media(max-height:520px)]:py-0.5 [@media(max-height:520px)]:text-[9px]">
                      {card.tag}
                    </span>
                    <span className="font-data text-xs font-semibold text-bone/80 hud-shadow [@media(max-height:520px)]:text-[10px]">{card.num}</span>
                  </div>

                  {/* Bottom title + orange CTA */}
                  <div className="relative z-10 p-5 sm:p-6 [@media(max-height:520px)]:p-2.5">
                    <h2 className="font-display text-4xl leading-none font-black tracking-wide text-bone hud-shadow sm:text-5xl [@media(max-height:520px)]:text-2xl">
                      {card.title}
                    </h2>
                    <p className="mt-2.5 text-sm leading-snug text-bone/90 hud-shadow sm:text-base [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:line-clamp-2 [@media(max-height:520px)]:text-[11px]">{card.desc}</p>
                    <div className="mt-5 flex w-full items-center justify-center gap-2 bg-gradient-to-b from-[#ff8a3d] to-[#e65300] px-5 py-3 font-display text-2xl font-black tracking-wider text-ink uppercase shadow-[0_6px_20px_rgba(255,106,31,0.45)] transition-all group-hover:brightness-110 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-base">
                      <span>{card.cta}</span>
                      <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">
                        ▸
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : (
          /* ─────────── SUB-CARD VIEW (hunt / mission / practice) ─────────── */
          <section className="anim-rise flex flex-1 flex-col justify-between gap-4">
            <div>
              {/* Top sub-header */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 [@media(max-height:520px)]:mb-2 [@media(max-height:520px)]:gap-2">
                <div className="flex items-center gap-3 [@media(max-height:520px)]:gap-2">
                  <button
                    type="button"
                    onClick={() => setStep("hub")}
                    className="border border-bone/35 bg-ink/75 px-3.5 py-2 text-sm font-semibold tracking-[0.18em] text-bone uppercase backdrop-blur-xs transition-colors hover:border-blaze hover:text-blaze [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1 [@media(max-height:520px)]:text-xs"
                  >
                    ← Kembali
                  </button>
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.28em] text-reed uppercase hud-shadow [@media(max-height:520px)]:text-[8px]">
                      {step === "hunt"
                        ? "BERBURU BEBAS"
                        : step === "mission"
                          ? `MISI BERBURU · ${completedMissions.length}/${MISSIONS.length} SELESAI`
                          : step === "sandbox"
                            ? "MODE PERCOBAAN · PANEL SPAWN [F2]"
                            : "MODE LATIHAN"}
                    </div>
                    <h2 className="font-display text-3xl leading-none font-black tracking-wide text-bone hud-shadow sm:text-4xl [@media(max-height:520px)]:text-xl">
                      {step === "hunt"
                        ? "PILIH ARENA BERBURU"
                        : step === "mission"
                          ? "PILIH OPERASI MISI"
                          : step === "sandbox"
                            ? "PILIH ARENA SANDBOX"
                            : "LAPANGAN TEMBAK"}
                    </h2>
                  </div>
                </div>

                {/* Quick options inline */}
                <div className="plate flex flex-wrap items-center gap-4 px-3.5 py-2 [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1">
                  <Segmented<"on" | "off">
                    label="Pemandu balistik"
                    value={opts.assist ? "on" : "off"}
                    onChange={(v) => onChange({ ...opts, assist: v === "on" })}
                    options={[
                      { value: "on", label: "Aktif" },
                      { value: "off", label: "Mati", hint: "×1,5" },
                    ]}
                  />
                  <Segmented<CamMode>
                    label="Kamera peluru"
                    value={opts.camMode}
                    onChange={(v) => onChange({ ...opts, camMode: v })}
                    options={[
                      { value: "selalu", label: "Selalu" },
                      { value: "kena", label: "Kena" },
                      { value: "mati", label: "Mati" },
                    ]}
                  />
                </div>
              </div>

              {/* ── HUNT & SANDBOX: Pemilih Waktu & Cuaca + 3 Tall Vertical Biome Poster Cards ── */}
              {(step === "hunt" || step === "sandbox") && (
                <>
                  <div className="plate mb-4 flex flex-wrap items-center justify-between gap-4 px-3.5 py-2.5 [@media(max-height:520px)]:mb-2 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1.5">
                    <Segmented<TimeOfDay>
                      label="Waktu berburu"
                      value={curTime}
                      onChange={(t) => {
                        onChange({ ...opts, timeOfDay: t });
                        onPreviewEnvironment(t, curWeather);
                      }}
                      options={[
                        { value: "pagi", label: "Pagi" },
                        { value: "siang", label: "Siang" },
                        { value: "senja", label: "Senja" },
                        { value: "malam", label: "Malam" },
                      ]}
                    />
                    <Segmented<WeatherKind>
                      label="Cuaca"
                      value={curWeather}
                      onChange={(w) => {
                        onChange({ ...opts, weather: w });
                        onPreviewEnvironment(curTime, w);
                      }}
                      options={[
                        { value: "cerah", label: "Cerah" },
                        { value: "kabut", label: "Kabut Tebal" },
                        { value: "hujan", label: opts.mapId === "salju" ? "Salju Turun" : "Hujan" },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-5 [@media(max-height:520px)]:grid-cols-3 [@media(max-height:520px)]:gap-2.5">
                  {MAP_ORDER.map((id, idx) => {
                    const m = MAPS[id];
                    const active = opts.mapId === id;
                    const mode: GameMode = step === "sandbox" ? "sandbox" : "hunt";
                    return (
                      <div
                        key={id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          onChange({ ...opts, gameMode: mode, mapId: id });
                          onPreviewMap(id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onChange({ ...opts, gameMode: mode, mapId: id });
                            onPreviewMap(id);
                          }
                        }}
                        className={`group relative flex min-h-[380px] cursor-pointer flex-col justify-between overflow-hidden border-2 bg-ink transition-all duration-300 sm:min-h-[450px] lg:min-h-[500px] [@media(max-height:520px)]:min-h-[210px] ${
                          active
                            ? "border-emerald-300 shadow-[0_0_36px_rgba(52,211,153,0.4)]"
                            : "border-emerald-500/40 hover:-translate-y-0.5 hover:border-emerald-300/90"
                        }`}
                      >
                        <img
                          src={MAP_IMG[id]}
                          alt={m.name}
                          className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,11,7,0.68)_0%,rgba(8,11,7,0.06)_36%,rgba(8,11,7,0.34)_64%,rgba(8,11,7,0.95)_100%)]" />

                        <div className="relative z-10 flex items-center justify-between p-4 [@media(max-height:520px)]:p-2.5">
                          <span className="border border-bone/30 bg-ink/70 px-2.5 py-0.5 font-data text-[11px] font-semibold tracking-[0.16em] text-bone uppercase backdrop-blur-xs [@media(max-height:520px)]:px-1.5 [@media(max-height:520px)]:text-[9px]">
                            {step === "sandbox" ? `SANDBOX 0${idx + 1}` : `ARENA 0${idx + 1}`}
                          </span>
                          <span className="border border-brass/50 bg-ink/75 px-2.5 py-0.5 font-data text-[11px] font-semibold text-brass backdrop-blur-xs [@media(max-height:520px)]:px-1.5 [@media(max-height:520px)]:text-[9px]">
                            {windLabel(m.windMult)}
                          </span>
                        </div>

                        <div className="relative z-10 p-5 [@media(max-height:520px)]:p-2.5">
                          <div className="text-[11px] font-semibold tracking-[0.22em] text-emerald-300 uppercase hud-shadow [@media(max-height:520px)]:text-[9px]">
                            {m.climate}
                          </div>
                          <h3 className="mt-0.5 font-display text-4xl leading-none font-black tracking-wide text-bone hud-shadow [@media(max-height:520px)]:text-2xl">
                            {m.name}
                          </h3>
                          <p className="mt-1.5 text-sm leading-snug text-bone/90 hud-shadow [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:line-clamp-2 [@media(max-height:520px)]:text-[11px]">{m.subtitle}</p>
                          <div className="mt-2 font-data text-xs text-reed [@media(max-height:520px)]:hidden">
                            {step === "sandbox" ? "Tekan F2 di dalam game untuk Panel Spawn & AI" : m.habitat}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const next: MenuOptions = { ...opts, gameMode: mode, mapId: id };
                              onChange(next);
                              onStart(next);
                            }}
                            className="mt-4 flex w-full items-center justify-center gap-2 bg-gradient-to-b from-[#ff8a3d] to-[#e65300] px-4 py-3 font-display text-2xl font-black tracking-wider text-ink uppercase shadow-[0_6px_20px_rgba(255,106,31,0.45)] transition-all hover:brightness-110 active:translate-y-px [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-base"
                          >
                            {step === "sandbox" ? "MULAI SANDBOX ▸" : "MULAI BERBURU ▸"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  </div>
                </>
              )}

              {/* ── MISSION: 5 Tall Vertical Mission Poster Cards ── */}
              {step === "mission" && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5 [@media(max-height:520px)]:flex [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:overflow-x-auto [@media(max-height:520px)]:pb-1">
                  {MISSIONS.map((m, idx) => {
                    const active = selectedMission.id === m.id;
                    const done = completedMissions.includes(m.id);
                    const mapSpec = MAPS[m.mapId];
                    return (
                      <div
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          onChange({ ...opts, gameMode: "mission", missionId: m.id, mapId: m.mapId });
                          onPreviewMap(m.mapId);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onChange({ ...opts, gameMode: "mission", missionId: m.id, mapId: m.mapId });
                            onPreviewMap(m.mapId);
                          }
                        }}
                        className={`group relative flex min-h-[390px] cursor-pointer flex-col justify-between overflow-hidden border-2 bg-ink transition-all duration-300 lg:min-h-[490px] [@media(max-height:520px)]:min-h-[220px] [@media(max-height:520px)]:w-[220px] [@media(max-height:520px)]:shrink-0 ${
                          active
                            ? "border-emerald-300 shadow-[0_0_32px_rgba(52,211,153,0.4)]"
                            : "border-emerald-500/40 hover:-translate-y-0.5 hover:border-emerald-300/90"
                        }`}
                      >
                        <img
                          src={MAP_IMG[m.mapId]}
                          alt={m.title}
                          className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,11,7,0.75)_0%,rgba(8,11,7,0.1)_34%,rgba(8,11,7,0.45)_60%,rgba(8,11,7,0.96)_100%)]" />

                        <div className="relative z-10 flex items-start justify-between gap-2 p-3.5">
                          <div className="flex flex-col gap-1">
                            <span className="w-fit border border-bone/30 bg-ink/75 px-2 py-0.5 font-data text-[10px] font-semibold tracking-[0.14em] text-bone uppercase backdrop-blur-xs">
                              {mapSpec.name}
                            </span>
                            {done && (
                              <span className="w-fit bg-emerald-400 px-2 py-0.5 text-[10px] font-bold tracking-[0.16em] text-ink uppercase">
                                SELESAI ✓
                              </span>
                            )}
                          </div>
                          <span className="tnum border border-brass/50 bg-ink/80 px-2 py-0.5 font-data text-xs font-bold text-brass backdrop-blur-xs">
                            +${m.reward.toLocaleString("id-ID")}
                          </span>
                        </div>

                        <div className="relative z-10 p-4 [@media(max-height:520px)]:p-2.5">
                          <div className="font-data text-[10px] tracking-[0.2em] text-emerald-300 uppercase hud-shadow [@media(max-height:520px)]:text-[9px]">
                            MISI 0{idx + 1} · {m.locationLabel}
                          </div>
                          <h3 className="mt-1 font-display text-2xl leading-[0.95] font-black tracking-wide text-bone hud-shadow [@media(max-height:520px)]:text-lg">
                            {m.title}
                          </h3>
                          <div className="mt-1.5 text-xs font-medium text-bone/85 hud-shadow [@media(max-height:520px)]:hidden">{m.habitatLabel}</div>
                          <div className="mt-2 border-t border-bone/20 pt-2 text-xs leading-snug text-bone/90 [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:text-[11px]">
                            {m.objectiveText}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const next: MenuOptions = { ...opts, gameMode: "mission", missionId: m.id, mapId: m.mapId };
                              onChange(next);
                              onStart(next);
                            }}
                            className="mt-3.5 flex w-full items-center justify-center gap-1.5 bg-gradient-to-b from-[#ff8a3d] to-[#e65300] px-3 py-2.5 font-display text-xl font-black tracking-wider text-ink uppercase shadow-[0_6px_18px_rgba(255,106,31,0.45)] transition-all hover:brightness-110 active:translate-y-px [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-base"
                          >
                            MULAI MISI ▸
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ── PRACTICE: Tall Poster Card + Range Controls ── */}
              {step === "practice" && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr] [@media(max-height:520px)]:grid-cols-[240px_1fr] [@media(max-height:520px)]:gap-2.5">
                  <div className="group relative flex min-h-[420px] flex-col justify-between overflow-hidden border-2 border-emerald-300 bg-ink shadow-[0_0_32px_rgba(52,211,153,0.3)] lg:min-h-[500px] [@media(max-height:520px)]:min-h-[215px]">
                    <img
                      src={latihanImg}
                      alt="Lapangan Latihan"
                      className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,11,7,0.68)_0%,rgba(8,11,7,0.1)_38%,rgba(8,11,7,0.45)_65%,rgba(8,11,7,0.95)_100%)]" />
                    <div className="relative z-10 p-4 [@media(max-height:520px)]:p-2.5">
                      <span className="border border-bone/30 bg-ink/75 px-2.5 py-1 font-data text-[11px] font-semibold tracking-[0.16em] text-bone uppercase backdrop-blur-xs [@media(max-height:520px)]:px-1.5 [@media(max-height:520px)]:py-0.5 [@media(max-height:520px)]:text-[9px]">
                        100–400 M · AMUNISI ∞
                      </span>
                    </div>
                    <div className="relative z-10 p-5 [@media(max-height:520px)]:p-2.5">
                      <h3 className="font-display text-4xl leading-none font-black tracking-wide text-bone hud-shadow [@media(max-height:520px)]:text-2xl">
                        LAPANGAN TEMBAK
                      </h3>
                      <p className="mt-2 text-sm leading-snug text-bone/90 hud-shadow [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:text-[11px]">
                        Sasaran statis 100–400 m + sasaran bergerak 150 m.{!touch && <> Tekan <Key>G</Key> untuk atur angin.</>}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const next: MenuOptions = { ...opts, gameMode: "practice", mapId: "lembah" };
                          onChange(next);
                          onStart(next);
                        }}
                        className="mt-4 flex w-full items-center justify-center gap-2 bg-gradient-to-b from-[#ff8a3d] to-[#e65300] px-5 py-3 font-display text-2xl font-black tracking-wider text-ink uppercase shadow-[0_6px_20px_rgba(255,106,31,0.45)] transition-all hover:brightness-110 active:translate-y-px [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-base"
                      >
                        MULAI LATIHAN ▸
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [@media(max-height:520px)]:grid-cols-2 [@media(max-height:520px)]:gap-2.5">
                    <div className="plate p-5 [@media(max-height:520px)]:p-3">
                      <h3 className="font-display text-2xl font-bold tracking-wide text-bone [@media(max-height:520px)]:text-lg">PANDUAN MENEMBAK</h3>
                      <div className="rule-ticks mt-2 h-1.5 opacity-60 [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:h-1" />
                      <ol className="mt-4 space-y-3 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:space-y-1.5">
                        {STEPS.map(([title, body], i) => (
                          <li key={title} className="grid grid-cols-[1.6rem_1fr] gap-x-2">
                            <span className="font-data text-sm font-semibold text-blaze [@media(max-height:520px)]:text-xs">
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            <p className="text-sm leading-snug text-bone/85 [@media(max-height:520px)]:text-[11px]">
                              <b className="font-semibold tracking-wide text-bone">{title}.</b> {body}
                            </p>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="plate p-5 [@media(max-height:520px)]:p-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-2xl font-bold tracking-wide text-bone [@media(max-height:520px)]:text-lg">KONTROL</h3>
                        <span className="tnum font-data text-[11px] text-reed [@media(max-height:520px)]:text-[9px]">
                          {computed.rifleLabel} · {Math.round(computed.muzzleV)} m/dtk
                        </span>
                      </div>
                      <div className="rule-ticks mt-2 h-1.5 opacity-60 [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:h-1" />
                      <div className="mt-4 [@media(max-height:520px)]:mt-2">
                        {touch ? (
                          <p className="text-base leading-snug text-bone/85 [@media(max-height:520px)]:text-xs">
                            <b className="font-semibold text-bone">Layar sentuh.</b> Analog kiri untuk jalan (dorong penuh ke atas untuk lari). Geser sisi kanan untuk membidik. Tombol tembak, teropong, napas, tandai, panggil, zoom, dan zero tersedia di layar.
                          </p>
                        ) : (
                          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
                            {keysList.map(([label, keys]) => (
                              <div key={label} className="contents">
                                <dt className="text-sm text-bone/85">{label}</dt>
                                <dd className="flex justify-end gap-1.5">
                                  {keys.map((k) => (
                                    <Key key={k}>{k}</Key>
                                  ))}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
