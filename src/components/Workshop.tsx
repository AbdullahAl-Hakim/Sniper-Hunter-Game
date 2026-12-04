import { useCallback, useEffect, useRef, useState } from "react";
import {
  ATTACHMENTS,
  RIFLE_ORDER,
  RIFLES,
  addMoney,
  buyAttachment,
  buyRifle,
  computeLoadout,
  equipAttachment,
  equipRifle,
  hasAttachment,
  hasRifle,
  listSlotAttachments,
} from "../game/armory";
import { Sfx } from "../game/audio";
import type { AttachmentSlot, Loadout, PlayerProfile, RifleId } from "../game/types";
import WorkshopViewport from "./WorkshopViewport";

interface Props {
  profile: PlayerProfile;
  onProfileChange: (next: PlayerProfile) => void;
  onClose: () => void;
}

const fmt = (n: number) => Math.round(n).toLocaleString("id-ID");

const SLOT_TABS: { slot: AttachmentSlot; label: string }[] = [
  { slot: "muzzle", label: "MONCONG" },
  { slot: "optic", label: "TEROPONG" },
  { slot: "underbarrel", label: "PENYANGGA" },
  { slot: "magazine", label: "MAGASIN" },
];

function PartSilhouette({ slot, id }: { slot: AttachmentSlot; id: string }) {
  const stroke = "currentColor";
  if (slot === "muzzle") {
    if (id === "suppressor") {
      return (
        <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/80">
          <line x1="6" y1="14" x2="20" y2="14" stroke={stroke} strokeWidth="2.5" />
          <rect x="20" y="7" width="58" height="14" rx="2" fill="none" stroke={stroke} strokeWidth="1.8" />
          <line x1="36" y1="7" x2="36" y2="21" stroke="#ff6a1f" strokeWidth="1.2" />
          <line x1="62" y1="7" x2="62" y2="21" stroke="#ff6a1f" strokeWidth="1.2" />
        </svg>
      );
    }
    if (id === "brake") {
      return (
        <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/80">
          <line x1="12" y1="14" x2="30" y2="14" stroke={stroke} strokeWidth="2.5" />
          <rect x="30" y="8" width="38" height="12" rx="1.5" fill="none" stroke={stroke} strokeWidth="1.8" />
          <line x1="40" y1="8" x2="40" y2="20" stroke="#ff6a1f" strokeWidth="1.5" />
          <line x1="50" y1="8" x2="50" y2="20" stroke="#ff6a1f" strokeWidth="1.5" />
          <line x1="60" y1="8" x2="60" y2="20" stroke="#ff6a1f" strokeWidth="1.5" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/70">
        <line x1="16" y1="14" x2="62" y2="14" stroke={stroke} strokeWidth="3" />
        <rect x="62" y="10" width="10" height="8" rx="1" fill="none" stroke={stroke} strokeWidth="1.6" />
      </svg>
    );
  }

  if (slot === "optic") {
    if (id === "thermal") {
      return (
        <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/85">
          <line x1="14" y1="23" x2="74" y2="23" stroke={stroke} strokeWidth="1.5" />
          <line x1="28" y1="18" x2="28" y2="23" stroke={stroke} strokeWidth="2" />
          <line x1="56" y1="18" x2="56" y2="23" stroke={stroke} strokeWidth="2" />
          <rect x="18" y="8" width="44" height="10" rx="1.5" fill="none" stroke={stroke} strokeWidth="1.7" />
          <rect x="62" y="7" width="12" height="12" rx="1.5" fill="rgba(255,106,31,0.22)" stroke="#ff6a1f" strokeWidth="1.8" />
          <circle cx="40" cy="13" r="2.2" fill="#38bdf8" />
        </svg>
      );
    }
    const isLong = id === "long";
    return (
      <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/80">
        <line x1="14" y1="23" x2="74" y2="23" stroke={stroke} strokeWidth="1.5" />
        <line x1="30" y1="17" x2="30" y2="23" stroke={stroke} strokeWidth="2" />
        <line x1="56" y1="17" x2="56" y2="23" stroke={stroke} strokeWidth="2" />
        <rect x="16" y="10" width={isLong ? 46 : 38} height="7" rx="1.5" fill="none" stroke={stroke} strokeWidth="1.6" />
        <polygon
          points={isLong ? "62,10 78,6 78,20 62,17" : "54,10 68,8 68,19 54,17"}
          fill="none"
          stroke={isLong ? "#ff6a1f" : stroke}
          strokeWidth="1.6"
        />
      </svg>
    );
  }

  if (slot === "underbarrel") {
    if (id === "bipod") {
      return (
        <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/80">
          <line x1="20" y1="6" x2="68" y2="6" stroke={stroke} strokeWidth="2" />
          <rect x="38" y="6" width="12" height="5" fill="none" stroke={stroke} strokeWidth="1.5" />
          <line x1="41" y1="11" x2="28" y2="25" stroke="#ff6a1f" strokeWidth="2" />
          <line x1="47" y1="11" x2="60" y2="25" stroke="#ff6a1f" strokeWidth="2" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/70">
        <line x1="20" y1="10" x2="68" y2="10" stroke={stroke} strokeWidth="2" />
        <circle cx="44" cy="16" r="4" fill="none" stroke={stroke} strokeWidth="1.6" />
      </svg>
    );
  }

  // magazine
  const isExt = id === "ext";
  return (
    <svg viewBox="0 0 88 28" className="h-6 w-16 text-bone/80">
      <path
        d={isExt ? "M36 3 L52 3 L55 25 L39 25 Z" : "M36 7 L52 7 L53 22 L37 22 Z"}
        fill="none"
        stroke={isExt ? "#ff6a1f" : stroke}
        strokeWidth="1.7"
      />
      {isExt && <line x1="39" y1="20" x2="54" y2="20" stroke={stroke} strokeWidth="1.5" />}
    </svg>
  );
}

function StatBar({ label, value, detail, delta = 0 }: { label: string; value: number; detail: string; delta?: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  const diff = Math.round(delta);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-semibold tracking-[0.18em] text-reed uppercase">{label}</span>
        <span className="tnum font-data text-bone/90">
          {detail}
          {diff !== 0 && (
            <span className={`ml-1.5 font-semibold ${diff > 0 ? "text-emerald-400" : "text-blaze"}`}>
              {diff > 0 ? `+${diff}` : diff}
            </span>
          )}
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full bg-bone/12">
        <div className="h-full bg-blaze transition-all duration-300 ease-out" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

export default function Workshop({ profile, onProfileChange, onClose }: Props) {
  const [selectedSlot, setSelectedSlot] = useState<AttachmentSlot>("muzzle");
  const [preview, setPreview] = useState<Partial<Loadout> | null>(null);
  const [hoverPreview, setHoverPreview] = useState<Partial<Loadout> | null>(null);
  const [explodedMode, setExplodedMode] = useState(false);
  const [xrayMode, setXrayMode] = useState(false);
  const [showCallouts, setShowCallouts] = useState(true);
  const [telemetryOpen, setTelemetryOpen] = useState(() => window.innerHeight > 520);
  const [dockOpen, setDockOpen] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const isTouch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  const [fireSignal, setFireSignal] = useState(0);
  const [boltSignal, setBoltSignal] = useState(0);
  const [resetCamSignal, setResetCamSignal] = useState(0);
  const [focusSlotSignal, setFocusSlotSignal] = useState(0);

  const sfxRef = useRef<Sfx | null>(null);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    const s = new Sfx();
    sfxRef.current = s;
    return () => {
      s.dispose();
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  const flashNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2400);
  }, []);

  const shownLoadout: Loadout = {
    ...profile.loadout,
    ...(preview ?? {}),
    ...(hoverPreview ?? {}),
  };

  const isPreviewing =
    shownLoadout.rifle !== profile.loadout.rifle ||
    shownLoadout.muzzle !== profile.loadout.muzzle ||
    shownLoadout.optic !== profile.loadout.optic ||
    shownLoadout.underbarrel !== profile.loadout.underbarrel ||
    shownLoadout.magazine !== profile.loadout.magazine;

  const computed = computeLoadout(shownLoadout);
  const baseComputed = computeLoadout(profile.loadout);
  const shownRifleSpec = RIFLES[shownLoadout.rifle];
  const shownRifleOwned = hasRifle(profile, shownLoadout.rifle);
  const shownRifleEquipped = profile.loadout.rifle === shownLoadout.rifle;

  const handleTestFire = useCallback(() => {
    const sfx = sfxRef.current;
    if (sfx) {
      sfx.init();
      sfx.shot(computed.suppressed, shownLoadout.rifle);
      sfx.bolt(0.35);
    }
    setFireSignal((n) => n + 1);
  }, [computed.suppressed, shownLoadout.rifle]);

  const handleRackBolt = useCallback(() => {
    const sfx = sfxRef.current;
    if (sfx) {
      sfx.init();
      sfx.bolt(0);
    }
    setBoltSignal((n) => n + 1);
  }, []);

  const handleSelectSlot = useCallback((slot: AttachmentSlot, focus = true) => {
    setSelectedSlot(slot);
    sfxRef.current?.init();
    sfxRef.current?.click();
    if (focus) setFocusSlotSignal((n) => n + 1);
  }, []);

  const handleSelectRifle = (id: RifleId) => {
    sfxRef.current?.init();
    sfxRef.current?.click();
    if (hasRifle(profile, id)) {
      onProfileChange(equipRifle(profile, id));
      setPreview(null);
      setBoltSignal((n) => n + 1);
      flashNotice(`Senapan aktif: ${RIFLES[id].name}`);
    } else {
      setPreview((p) => ({ ...(p ?? {}), rifle: id }));
      flashNotice(`Pratinjau: ${RIFLES[id].name} ($${fmt(RIFLES[id].price)})`);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === "Escape") {
        onClose();
      } else if (e.code === "Space") {
        e.preventDefault();
        handleTestFire();
      } else if (e.code === "KeyE") {
        setExplodedMode((v) => !v);
        sfxRef.current?.init();
        sfxRef.current?.click();
      } else if (e.code === "KeyX") {
        setXrayMode((v) => !v);
        sfxRef.current?.init();
        sfxRef.current?.click();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, handleTestFire]);

  const slotItems = listSlotAttachments(selectedSlot);

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col overflow-hidden bg-[#0b0f0a] font-hud text-bone"
      role="dialog"
      aria-modal="true"
      aria-label="Bengkel dan Toko Senjata 3D"
    >
      {/* ─────────── TOP COMMAND BAR ─────────── */}
      <header className="scroll-thin z-20 flex flex-wrap items-center justify-between gap-2 border-b border-bone/15 bg-ink/90 px-3 py-2.5 backdrop-blur-md sm:px-5 [@media(max-height:520px)]:flex-nowrap [@media(max-height:520px)]:overflow-x-auto [@media(max-height:520px)]:py-1.5">
        {/* Kiri: Kembali + Pemilih 3 Senapan */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3 [@media(max-height:520px)]:flex-nowrap [@media(max-height:520px)]:gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border border-bone/30 bg-ink/70 px-3 py-1.5 text-xs font-bold tracking-[0.18em] text-bone uppercase transition-colors hover:border-blaze hover:text-blaze [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-1 [@media(max-height:520px)]:text-[10px]"
          >
            ← Kembali
          </button>

          <div className="hidden h-6 w-px bg-bone/15 sm:block [@media(max-height:520px)]:h-4" />

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 [@media(max-height:520px)]:flex-nowrap" role="group" aria-label="Pilih senapan">
            {RIFLE_ORDER.map((id) => {
              const spec = RIFLES[id];
              const owned = hasRifle(profile, id);
              const equipped = profile.loadout.rifle === id;
              const active = shownLoadout.rifle === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectRifle(id)}
                  className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-bold tracking-wider uppercase transition-colors ${
                    active
                      ? "border-blaze bg-blaze text-ink"
                      : equipped
                        ? "border-blaze/60 bg-blaze/15 text-bone"
                        : "border-bone/20 bg-ink/60 text-bone/85 hover:border-bone/50"
                  }`}
                >
                  <span>{spec.name}</span>
                  {!owned && (
                    <span className={`font-data text-[10px] ${active ? "text-ink/80" : "text-brass"}`}>
                      ${fmt(spec.price)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Kanan: Kontrol Bengkel 3D + Dana */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2 [@media(max-height:520px)]:flex-nowrap">
          <button
            type="button"
            onClick={() => setExplodedMode((v) => !v)}
            className={`border px-2.5 py-1.5 font-data text-[11px] font-semibold tracking-wider uppercase transition-colors ${
              explodedMode
                ? "border-blaze bg-blaze/20 text-blaze"
                : "border-bone/20 bg-ink/60 text-bone/80 hover:border-bone/45"
            }`}
            title="Pisahkan komponen (E)"
          >
            Exploded [E]
          </button>
          <button
            type="button"
            onClick={() => setXrayMode((v) => !v)}
            className={`border px-2.5 py-1.5 font-data text-[11px] font-semibold tracking-wider uppercase transition-colors ${
              xrayMode
                ? "border-blaze bg-blaze/20 text-blaze"
                : "border-bone/20 bg-ink/60 text-bone/80 hover:border-bone/45"
            }`}
            title="Mode X-Ray (X)"
          >
            X-Ray [X]
          </button>
          <button
            type="button"
            onClick={() => setShowCallouts((v) => !v)}
            className={`hidden border px-2.5 py-1.5 font-data text-[11px] font-semibold tracking-wider uppercase transition-colors md:inline-block ${
              showCallouts
                ? "border-bone/40 bg-bone/15 text-bone"
                : "border-bone/20 bg-ink/60 text-reed hover:border-bone/45"
            }`}
          >
            Pin 3D
          </button>
          <button
            type="button"
            onClick={handleRackBolt}
            className="hidden border border-bone/20 bg-ink/60 px-2.5 py-1.5 font-data text-[11px] font-semibold tracking-wider text-bone/85 uppercase transition-colors hover:border-bone/50 sm:inline-block"
          >
            Kokang
          </button>
          <button
            type="button"
            onClick={handleTestFire}
            className="border border-blaze bg-blaze px-3 py-1.5 font-data text-[11px] font-bold tracking-wider text-ink uppercase transition-colors hover:bg-[#ff8442]"
            title="Uji Tembak (Spasi)"
          >
            Uji Tembak
          </button>
          <button
            type="button"
            onClick={() => setResetCamSignal((n) => n + 1)}
            className="hidden border border-bone/20 bg-ink/60 px-2.5 py-1.5 font-data text-[11px] text-reed uppercase transition-colors hover:border-bone/45 hover:text-bone lg:inline-block"
          >
            Reset Kam
          </button>

          <div className="h-6 w-px bg-bone/15" />

          <div className="border border-brass/40 bg-ink/80 px-2.5 py-1 text-right">
            <span className="mr-1.5 text-[10px] font-semibold tracking-[0.2em] text-reed">DANA</span>
            <span className="tnum font-data text-sm font-bold text-brass">${fmt(profile.money)}</span>
          </div>

          {/* TEMP: tombol uji coba tambah uang */}
          <button
            type="button"
            onClick={() => {
              sfxRef.current?.init();
              sfxRef.current?.cash();
              onProfileChange(addMoney(profile, 1000));
            }}
            className="border border-blaze/60 bg-blaze/15 px-2 py-1.5 font-data text-[10px] font-semibold text-blaze transition-colors hover:bg-blaze hover:text-ink"
            title="Tombol sementara untuk percobaan"
          >
            +$1K (TES)
          </button>
        </div>
      </header>

      {/* ─────────── NOTIFIKASI SINGKAT ─────────── */}
      {notice && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-30 -translate-x-1/2">
          <div className="plate anim-rise flex items-center gap-2 border-blaze/60 px-3.5 py-1.5 font-data text-xs text-bone">
            <span className="h-2 w-2 rounded-full bg-blaze" />
            <span>{notice}</span>
          </div>
        </div>
      )}

      {/* ─────────── FULL-SCREEN 3D VIEWPORT ─────────── */}
      <main className="relative flex-1 overflow-hidden">
        <WorkshopViewport
          loadout={shownLoadout}
          selectedSlot={selectedSlot}
          explodedMode={explodedMode}
          xrayMode={xrayMode}
          showCallouts={showCallouts}
          suppressed={computed.suppressed}
          recoilMult={computed.recoilMult}
          fireSignal={fireSignal}
          boltSignal={boltSignal}
          resetCamSignal={resetCamSignal}
          focusSlotSignal={focusSlotSignal}
          onSelectSlot={(s) => handleSelectSlot(s, true)}
        />

        {/* Petunjuk orbit pojok kiri atas viewport */}
        <div className="pointer-events-none absolute left-4 top-3 hidden font-data text-[10px] tracking-[0.18em] text-reed/80 uppercase sm:block">
          {isTouch ? "Geser: Putar 360° · Cubit: Zoom" : "Seret: Putar 360° · Scroll: Zoom · Spasi: Uji Tembak"}
        </div>

        {/* ─────────── FLOATING RIGHT TELEMETRY PANEL ─────────── */}
        {telemetryOpen ? (
          <aside className="plate scroll-thin absolute right-3 top-3 z-20 max-h-[calc(100%-175px)] w-[272px] overflow-y-auto p-4 sm:right-5 sm:top-4 sm:w-[292px] [@media(max-height:520px)]:top-2 [@media(max-height:520px)]:max-h-[calc(100%-96px)] [@media(max-height:520px)]:w-[230px] [@media(max-height:520px)]:p-2.5">
            <div className="flex items-start justify-between gap-2 border-b border-bone/15 pb-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-data text-[10px] tracking-[0.2em] text-reed">{shownRifleSpec.caliber}</span>
                  {computed.suppressed && (
                    <span className="border border-brass/50 bg-brass/15 px-1.5 py-0.5 font-data text-[9px] font-semibold text-brass">
                      PEREDAM
                    </span>
                  )}
                  {isPreviewing && (
                    <span className="border border-emerald-400/50 bg-emerald-400/15 px-1.5 py-0.5 font-data text-[9px] font-bold text-emerald-300">
                      PRATINJAU
                    </span>
                  )}
                </div>
                <h2 className="mt-0.5 font-display text-2xl leading-none font-black tracking-wide text-bone">
                  {computed.rifleLabel}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTelemetryOpen(false)}
                className="border border-bone/20 px-2 py-0.5 font-data text-[10px] text-reed hover:border-bone/50 hover:text-bone"
                title="Sembunyikan telemetri"
              >
                —
              </button>
            </div>

            <p className="mt-2 text-xs leading-snug text-bone/80">{shownRifleSpec.description}</p>

            {/* Tombol Beli / Pakai Senapan jika sedang mempratinjau senapan lain */}
            {!shownRifleEquipped && (
              <div className="mt-3 flex items-center gap-2">
                {shownRifleOwned ? (
                  <button
                    type="button"
                    onClick={() => {
                      sfxRef.current?.init();
                      sfxRef.current?.bolt(0);
                      onProfileChange(equipRifle(profile, shownLoadout.rifle));
                      setPreview(null);
                      flashNotice(`Senapan dipasang: ${shownRifleSpec.name}`);
                    }}
                    className="flex-1 bg-bone py-2 text-xs font-bold tracking-[0.2em] text-ink uppercase hover:bg-blaze"
                  >
                    PAKAI SENAPAN INI
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={profile.money < shownRifleSpec.price}
                    onClick={() => {
                      sfxRef.current?.init();
                      sfxRef.current?.cash();
                      onProfileChange(buyRifle(profile, shownLoadout.rifle));
                      setPreview(null);
                      flashNotice(`Berhasil membeli ${shownRifleSpec.name}!`);
                    }}
                    className={`flex-1 py-2 text-xs font-bold tracking-[0.18em] uppercase transition-colors ${
                      profile.money >= shownRifleSpec.price
                        ? "bg-blaze text-ink hover:bg-[#ff8442]"
                        : "cursor-not-allowed border border-bone/15 bg-ink/50 text-reed/50"
                    }`}
                  >
                    {profile.money >= shownRifleSpec.price
                      ? `BELI & PAKAI · $${fmt(shownRifleSpec.price)}`
                      : `DANA KURANG ($${fmt(shownRifleSpec.price)})`}
                  </button>
                )}
                {isPreviewing && (
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="border border-bone/25 px-2.5 py-2 text-[10px] font-semibold text-reed uppercase hover:text-bone"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            <div className="rule-ticks my-3 h-1.5 opacity-60" />

            <div className="space-y-2.5">
              <StatBar
                label="Kecepatan"
                value={computed.velocity}
                detail={`${Math.round(computed.muzzleV)} m/dtk`}
                delta={isPreviewing ? computed.velocity - baseComputed.velocity : 0}
              />
              <StatBar
                label="Daya Hancur"
                value={computed.power}
                detail={`×${computed.dmgMult.toFixed(2)}`}
                delta={isPreviewing ? computed.power - baseComputed.power : 0}
              />
              <StatBar
                label="Stabilitas"
                value={computed.stability}
                detail={`rekoil ×${computed.recoilMult.toFixed(2)}`}
                delta={isPreviewing ? computed.stability - baseComputed.stability : 0}
              />
              <StatBar
                label="Kesenyapan"
                value={computed.stealth}
                detail={`${computed.hearRadius} m`}
                delta={isPreviewing ? computed.stealth - baseComputed.stealth : 0}
              />
              <StatBar
                label="Amunisi"
                value={computed.capacity}
                detail={`${computed.magSize}/${computed.totalAmmo}`}
                delta={isPreviewing ? computed.capacity - baseComputed.capacity : 0}
              />
            </div>

            <div className="mt-3.5 border-t border-bone/15 pt-2.5 text-[11px] text-reed">
              <div className="flex justify-between">
                <span>Moncong</span>
                <span className="text-bone/90">{ATTACHMENTS.muzzle[shownLoadout.muzzle].name}</span>
              </div>
              <div className="flex justify-between">
                <span>Teropong</span>
                <span className="text-bone/90">{ATTACHMENTS.optic[shownLoadout.optic].name}</span>
              </div>
              <div className="flex justify-between">
                <span>Penyangga</span>
                <span className="text-bone/90">{ATTACHMENTS.underbarrel[shownLoadout.underbarrel].name}</span>
              </div>
              <div className="flex justify-between">
                <span>Magasin</span>
                <span className="text-bone/90">{ATTACHMENTS.magazine[shownLoadout.magazine].name}</span>
              </div>
            </div>
          </aside>
        ) : (
          <button
            type="button"
            onClick={() => setTelemetryOpen(true)}
            className="plate absolute right-4 top-4 z-20 px-3 py-2 font-data text-xs font-semibold tracking-wider text-bone uppercase hover:border-blaze"
          >
            Telemetri ▸
          </button>
        )}

        {/* ─────────── BOTTOM MODULAR ATTACHMENT DOCK ─────────── */}
        <section className="absolute inset-x-0 bottom-0 z-20 border-t border-bone/15 bg-ink/88 px-3 pb-3 pt-2 backdrop-blur-md sm:px-5 [@media(max-height:520px)]:pb-1.5 [@media(max-height:520px)]:pt-1.5">
          {/* Slot tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 [@media(max-height:520px)]:pb-1.5">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Slot attachment">
              {SLOT_TABS.map(({ slot, label }) => {
                const active = selectedSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setDockOpen(true);
                      handleSelectSlot(slot, true);
                    }}
                    className={`border px-3 py-1 font-data text-[11px] font-bold tracking-[0.2em] uppercase transition-colors [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5 [@media(max-height:520px)]:text-[10px] ${
                      active
                        ? "border-blaze bg-blaze text-ink"
                        : "border-bone/20 bg-ink/70 text-bone/80 hover:border-bone/45 hover:text-bone"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              {isPreviewing && (
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    setHoverPreview(null);
                  }}
                  className="font-data text-[11px] text-brass hover:underline"
                >
                  Kembali ke Loadout Terpasang
                </button>
              )}
              <button
                type="button"
                onClick={() => setDockOpen((v) => !v)}
                className="border border-bone/25 bg-ink/70 px-2 py-0.5 font-data text-[10px] font-semibold tracking-wider text-bone/85 uppercase hover:border-blaze"
              >
                {dockOpen ? "Sembunyikan ▾" : "Attachment ▴"}
              </button>
            </div>
          </div>

          {/* Horizontal attachment cards */}
          {dockOpen && (
          <div className="scroll-thin flex gap-2.5 overflow-x-auto pb-1">
            {slotItems.map((spec) => {
              const owned = hasAttachment(profile, selectedSlot, spec.id);
              const equipped = profile.loadout[selectedSlot] === spec.id;
              const previewed = shownLoadout[selectedSlot] === spec.id && !equipped;
              const canAfford = profile.money >= spec.price;

              return (
                <div
                  key={spec.key}
                  onMouseEnter={() => setHoverPreview({ [selectedSlot]: spec.id })}
                  onMouseLeave={() => setHoverPreview(null)}
                  onClick={() => {
                    sfxRef.current?.init();
                    sfxRef.current?.click();
                    if (owned) {
                      onProfileChange(equipAttachment(profile, selectedSlot, spec.id));
                      setPreview(null);
                      setHoverPreview(null);
                      flashNotice(`Terpasang: ${spec.name}`);
                    } else {
                      setPreview((p) => ({ ...(p ?? {}), [selectedSlot]: spec.id }));
                    }
                  }}
                  className={`flex min-w-[230px] max-w-[265px] shrink-0 cursor-pointer flex-col justify-between gap-2 border p-3 transition-colors [@media(max-height:520px)]:min-w-[168px] [@media(max-height:520px)]:max-w-[195px] [@media(max-height:520px)]:gap-1 [@media(max-height:520px)]:p-2 ${
                    equipped
                      ? "border-blaze bg-blaze/15"
                      : previewed
                        ? "border-emerald-400/80 bg-emerald-400/10"
                        : "border-bone/15 bg-ink/70 hover:border-bone/45"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <PartSilhouette slot={selectedSlot} id={spec.id} />
                      <span className="tnum font-data text-xs font-bold">
                        {equipped ? (
                          <span className="bg-blaze px-1.5 py-0.5 text-[9px] tracking-[0.16em] text-ink uppercase">
                            DIPAKAI
                          </span>
                        ) : owned ? (
                          <span className="text-[10px] tracking-[0.14em] text-reed uppercase">DIMILIKI</span>
                        ) : (
                          <span className="text-brass">${fmt(spec.price)}</span>
                        )}
                      </span>
                    </div>
                    <div className="mt-1.5 font-display text-lg leading-tight font-bold tracking-wide text-bone [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:text-base">
                      {spec.name}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-bone/75 [@media(max-height:520px)]:hidden">{spec.description}</p>
                  </div>

                  <div className="flex justify-end">
                    {equipped ? (
                      <span className="font-data text-[10px] font-semibold tracking-[0.18em] text-blaze uppercase">
                        TERPASANG ✓
                      </span>
                    ) : owned ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sfxRef.current?.init();
                          sfxRef.current?.click();
                          onProfileChange(equipAttachment(profile, selectedSlot, spec.id));
                          setPreview(null);
                          setHoverPreview(null);
                          flashNotice(`Terpasang: ${spec.name}`);
                        }}
                        className="bg-bone px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-ink uppercase hover:bg-blaze"
                      >
                        PAKAI
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={(e) => {
                          e.stopPropagation();
                          sfxRef.current?.init();
                          sfxRef.current?.cash();
                          onProfileChange(buyAttachment(profile, selectedSlot, spec.id));
                          setPreview(null);
                          setHoverPreview(null);
                          flashNotice(`Dibeli & dipasang: ${spec.name}`);
                        }}
                        className={`px-3 py-1 text-[10px] font-bold tracking-[0.18em] uppercase transition-colors ${
                          canAfford
                            ? "bg-blaze text-ink hover:bg-[#ff8442]"
                            : "cursor-not-allowed border border-bone/15 bg-ink/50 text-reed/50"
                        }`}
                      >
                        {canAfford ? `BELI · $${fmt(spec.price)}` : "DANA KURANG"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </section>
      </main>
    </div>
  );
}
