import { useRef, useState } from "react";
import type { Game } from "../game/Game";
import type { HudState, ShotResult, Trophy } from "../game/types";

interface Props {
  hud: HudState;
  toasts: Trophy[];
  result: ShotResult | null;
  message: string | null;
  game: Game | null;
  touch: boolean;
  onPause: () => void;
}

const fmt = (n: number) => Math.round(n).toLocaleString("id-ID");

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-[3px] border border-bone/35 bg-ink/60 px-1.5 py-px font-data text-[11px] leading-4 text-bone/90">
      {children}
    </span>
  );
}

function Round({ live }: { live: boolean }) {
  return (
    <svg viewBox="0 0 8 28" className="h-8 w-[9px]" aria-hidden="true">
      <path d="M4 0c2.2 2.6 3.2 5.2 3.2 8.4V10H.8V8.4C.8 5.2 1.8 2.6 4 0Z" fill={live ? "#c9793a" : "rgba(236,229,208,.14)"} />
      <rect x="0.4" y="10.6" width="7.2" height="15" rx="0.8" fill={live ? "#c9a55a" : "rgba(236,229,208,.14)"} />
      <rect x="0" y="26" width="8" height="2" fill={live ? "#9c7d3c" : "rgba(236,229,208,.14)"} />
    </svg>
  );
}

function WindDial({ angle }: { angle: number }) {
  return (
    <svg viewBox="0 0 60 60" className="h-14 w-14 shrink-0" aria-hidden="true">
      <circle cx="30" cy="30" r="26" fill="rgba(17,21,14,.5)" stroke="rgba(236,229,208,.3)" />
      {Array.from({ length: 12 }, (_, i) => (
        <line
          key={i}
          x1="30"
          y1="4"
          x2="30"
          y2={i % 3 === 0 ? 10 : 7}
          stroke="rgba(236,229,208,.45)"
          transform={`rotate(${i * 30} 30 30)`}
        />
      ))}
      {/* arah pandang */}
      <path d="M30 13 33.5 20h-7Z" fill="rgba(236,229,208,.55)" />
      <g style={{ transform: `rotate(${(angle * 180) / Math.PI}deg)`, transformOrigin: "30px 30px", transition: "transform .25s linear" }}>
        <path d="M30 44V20" stroke="#ff6a1f" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M30 14.5 35 24H25Z" fill="#ff6a1f" />
      </g>
      <circle cx="30" cy="30" r="2" fill="#ece5d0" />
    </svg>
  );
}

function ResultBanner({ r }: { r: ShotResult }) {
  const tone = r.kind === "kill" ? "text-blaze" : r.kind === "wound" ? "text-brass" : "text-bone/85";
  return (
    <div key={r.id} className="anim-banner flex flex-col items-center text-center" role="status">
      <div className={`font-display text-[clamp(2rem,6vw,4.25rem)] font-black leading-none tracking-wide ${tone} hud-shadow`}>
        {r.title}
        {r.points > 0 && <span className="ml-4 text-bone">+{fmt(r.points)}</span>}
      </div>
      <div className="mt-2 font-hud text-[clamp(.95rem,2vw,1.25rem)] font-medium tracking-wide text-bone hud-shadow">
        {r.detail}
      </div>
    </div>
  );
}

function TouchBtn({
  label,
  className = "",
  onPress,
  onRelease,
  active,
}: {
  label: string;
  className?: string;
  onPress: () => void;
  onRelease?: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onPress();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onRelease?.();
      }}
      onPointerLeave={onRelease}
      onPointerCancel={onRelease}
      onContextMenu={(e) => e.preventDefault()}
      className={`pointer-events-auto flex touch-none items-center justify-center rounded-full border font-hud text-sm font-semibold tracking-wider uppercase active:scale-95 ${
        active ? "border-blaze bg-blaze/25 text-bone" : "border-bone/40 bg-ink/65 text-bone"
      } ${className}`}
    >
      {label}
    </button>
  );
}

function AnalogJoystick({
  onChange,
  sprinting,
}: {
  onChange: (x: number, y: number, sprint: boolean) => void;
  sprinting: boolean;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const pidRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false, sprintZone: false });

  const MAX_R = 38;
  const SPRINT_R = 46;

  const updateFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);

    const sprintZone = dy < -SPRINT_R * 0.86 && Math.abs(dx) < MAX_R * 0.85;
    const clampedR = Math.min(dist, sprintZone ? SPRINT_R : MAX_R);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0.5 ? Math.cos(angle) * clampedR : 0;
    const ky = dist > 0.5 ? Math.sin(angle) * clampedR : 0;

    setKnob({ x: kx, y: ky, active: true, sprintZone });

    const normDist = Math.min(1, dist / MAX_R);
    const nx = dist > 4 ? Math.cos(angle) * normDist : 0;
    const ny = dist > 4 ? -Math.sin(angle) * normDist : 0;
    onChange(nx, ny, sprintZone);
  };

  const reset = () => {
    pidRef.current = null;
    setKnob({ x: 0, y: 0, active: false, sprintZone: false });
    onChange(0, 0, false);
  };

  return (
    <div className="pointer-events-auto relative flex flex-col items-center select-none touch-none">
      <div
        className={`mb-1 rounded-full border px-2 py-px font-data text-[9px] font-bold tracking-[0.2em] uppercase transition-all ${
          sprinting || knob.sprintZone
            ? "border-blaze bg-blaze text-ink shadow-[0_0_12px_rgba(255,106,31,0.55)]"
            : knob.active
              ? "border-bone/35 bg-ink/60 text-bone/75"
              : "border-bone/15 bg-ink/35 text-bone/35"
        }`}
      >
        ▲ LARI
      </div>
      <div
        ref={padRef}
        role="slider"
        aria-label="Analog gerak"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pidRef.current !== null) return;
          pidRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromEvent(e);
        }}
        onPointerMove={(e) => {
          if (pidRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          updateFromEvent(e);
        }}
        onPointerUp={(e) => {
          if (pidRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          reset();
        }}
        onPointerCancel={(e) => {
          if (pidRef.current !== e.pointerId) return;
          reset();
        }}
        className={`relative flex h-28 w-28 items-center justify-center rounded-full border bg-ink/45 backdrop-blur-xs transition-colors ${
          sprinting || knob.sprintZone ? "border-blaze/80" : "border-bone/35"
        }`}
      >
        <div className="pointer-events-none absolute inset-4 rounded-full border border-bone/12" />
        <div className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-bone/25" />
        <div
          style={{ transform: `translate3d(${knob.x.toFixed(1)}px, ${knob.y.toFixed(1)}px, 0)` }}
          className={`pointer-events-none h-11 w-11 rounded-full border-2 shadow-lg transition-colors ${
            sprinting || knob.sprintZone
              ? "border-blaze bg-blaze/80"
              : knob.active
                ? "border-bone bg-bone/35"
                : "border-bone/55 bg-bone/20"
          }`}
        />
      </div>
    </div>
  );
}

export default function Hud({ hud, toasts, result, message, game, touch, onPause }: Props) {
  const [infoOpen, setInfoOpen] = useState(false);
  const cam = hud.mode === "bulletcam";

  /* ─────────── kamera peluru: bingkai sinema ─────────── */
  if (cam) {
    return (
      <div className="pointer-events-none absolute inset-0 font-hud">
        <div className="absolute inset-x-0 top-0 flex h-[9vh] min-h-12 items-center justify-between bg-black px-5 sm:px-8">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-[0.22em] text-bone">
            <span className="anim-pulse h-2 w-2 rounded-full bg-blaze" />
            KAMERA PELURU
          </div>
          <div className="tnum font-data text-sm text-bone/80">
            <span className="text-lg font-semibold text-bone">{fmt(hud.bulletDist)}</span> m
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex h-[9vh] min-h-12 items-center justify-between bg-black px-5 sm:px-8">
          <div className="tnum font-data text-sm text-bone/80">
            <span className="text-lg font-semibold text-bone">{fmt(hud.bulletSpeed)}</span> m/dtk
          </div>
          <button
            type="button"
            onClick={() => game?.skipBulletCam()}
            className="pointer-events-auto flex items-center gap-2 rounded-sm border border-bone/30 px-3 py-1.5 text-sm tracking-wider text-bone/90 hover:border-blaze hover:text-bone"
          >
            {!touch && <Kbd>Spasi</Kbd>} Lewati ▸
          </button>
        </div>
        {result && (
          <div className="absolute inset-x-4 bottom-[calc(9vh+5vh)]">
            <ResultBanner r={result} />
          </div>
        )}
      </div>
    );
  }

  const busy = hud.reloading > 0 ? "MENGISI ULANG" : hud.bolting > 0 ? "MENGOKANG" : hud.mag === 0 ? "MAGASIN KOSONG" : "SIAP";
  const progress = hud.reloading > 0 ? hud.reloading : hud.bolting;
  const empty = hud.mag === 0 && hud.reloading === 0;
  // pelat HUD diperkecil di layar sentuh / jendela sempit
  const compact = touch ? "scale-[0.68]" : "max-md:scale-[0.74]";
  const up = hud.holdUp;
  const right = hud.holdRight;
  const doneContracts = hud.contracts.filter((c) => c.done).length;

  return (
    <div className="pointer-events-none absolute inset-0 font-hud">
      {/* ─────────── penanda target (Spotting [T]) ─────────── */}
      {hud.spotted.map((m) => (
        <div
          key={m.id}
          style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
          className="absolute -translate-x-1/2 -translate-y-full pb-2"
        >
          <div className="flex flex-col items-center">
            <div className="border border-blaze/80 bg-ink/80 px-2 py-0.5 font-data text-[11px] font-semibold tracking-wider whitespace-nowrap text-bone backdrop-blur-xs">
              <span className={`mr-1 ${m.wounded ? "text-red-400" : "text-blaze"}`}>{m.wounded ? "🩸" : "◇"}</span>
              {m.name} <span className="text-reed">·</span> <span className="text-brass">{m.dist}m</span>
            </div>
            <div className="h-2.5 w-px bg-blaze/85" />
            <div className="h-1.5 w-1.5 rotate-45 border border-blaze bg-blaze/40" />
          </div>
        </div>
      ))}

      {/* ─────────── skor ─────────── */}
      <div className={`absolute flex items-start gap-3 ${touch ? "left-3 top-2.5" : "left-4 top-4 sm:left-6 sm:top-5"}`}>
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.28em] text-bone/70 hud-shadow">
            <span>SKOR</span>
            {hud.mapLabel && (
              <span className="border border-bone/25 bg-ink/55 px-1.5 py-px text-[10px] tracking-[0.2em] text-brass uppercase">
                {hud.mapLabel}
              </span>
            )}
          </div>
          <div className={`tnum font-display leading-none font-black text-bone hud-shadow ${touch ? "text-3xl" : "text-5xl sm:text-6xl"}`}>
            {fmt(hud.score)}
          </div>
          <div
            className={`tnum mt-1 gap-3 font-medium tracking-wide text-bone/85 hud-shadow ${touch ? "text-xs" : "mt-1.5 text-sm"} ${touch && hud.scoped ? "hidden" : "flex"}`}
          >
            <span>
              BURUAN <b className="font-semibold text-bone">{hud.kills}</b>
            </span>
            <span>
              TEMBAKAN <b className="font-semibold text-bone">{hud.shots}</b>
            </span>
          </div>

          {!hud.scoped && hud.gameMode === "mission" && hud.mission && (
            touch ? (
              <div className="mt-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setInfoOpen((v) => !v)}
                  className="pointer-events-auto flex items-center gap-2 border border-blaze/60 bg-ink/70 px-2.5 py-1 font-data text-[10px] font-semibold tracking-wider text-bone uppercase backdrop-blur-xs"
                >
                  <span className="text-blaze">MISI</span>
                  <span className="tnum">
                    {hud.mission.progress}/{hud.mission.target}
                  </span>
                  <span className="text-reed">{infoOpen ? "▴" : "▾"}</span>
                </button>
                {infoOpen && (
                  <div className="plate mt-1.5 w-60 max-w-[58vw] border-l-2 !border-l-blaze px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-[0.2em] text-reed">
                      <span className="truncate text-bone">{hud.mission.title}</span>
                      <span className="font-data text-brass">+${fmt(hud.mission.reward)}</span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2 text-[11px]">
                      <span className={hud.mission.done ? "font-semibold text-blaze" : "text-bone/90"}>
                        {hud.mission.done ? "✓ MISI SELESAI" : hud.mission.objectiveText}
                      </span>
                      <span className="tnum shrink-0 font-data text-[11px] font-semibold text-bone">
                        {hud.mission.progress}/{hud.mission.target}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="plate mt-2.5 w-64 max-w-[66vw] border-l-2 !border-l-blaze px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-[0.24em] text-reed">
                  <span>MISI AKTIF</span>
                  <span className="font-data text-brass">+${fmt(hud.mission.reward)}</span>
                </div>
                <div className="mt-0.5 truncate font-display text-lg leading-tight font-bold tracking-wide text-bone">
                  {hud.mission.title}
                </div>
                <div className="truncate text-[11px] text-reed">{hud.mission.locationLabel}</div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs">
                  <span className={hud.mission.done ? "font-semibold text-blaze" : "text-bone/90"}>
                    {hud.mission.done ? "✓ MISI SELESAI" : hud.mission.objectiveText}
                  </span>
                  <span className="tnum shrink-0 font-data text-xs font-semibold text-bone">
                    {hud.mission.progress}/{hud.mission.target}
                  </span>
                </div>
                {hud.mission.secondaryText && !hud.mission.done && (
                  <div className={`mt-0.5 text-[11px] ${hud.mission.secondaryMet ? "text-emerald-400" : "text-reed"}`}>
                    {hud.mission.secondaryMet ? "✓" : "○"} {hud.mission.secondaryText}
                  </div>
                )}
              </div>
            )
          )}

          {!hud.scoped && hud.gameMode === "sandbox" && (
            <div className="plate mt-2 w-56 max-w-[54vw] border-l-2 !border-l-emerald-400 px-2.5 py-1.5">
              <div className="text-[10px] font-semibold tracking-[0.26em] text-emerald-400">MODE SANDBOX</div>
              <div className="mt-0.5 text-[11px] text-bone/90">Spawn hewan &amp; uji model 3D</div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] text-reed">
                <span>Amunisi ∞</span>
                {!touch && (
                  <span className="flex items-center gap-1">
                    <Kbd>F2</Kbd> panel spawn
                  </span>
                )}
              </div>
            </div>
          )}

          {!hud.scoped && hud.gameMode === "practice" && (
            <div className="plate mt-2 w-56 max-w-[54vw] px-2.5 py-1.5">
              <div className="text-[10px] font-semibold tracking-[0.26em] text-blaze">MODE LATIHAN</div>
              <div className="mt-0.5 text-[11px] text-bone/90">Sasaran 100–400 m · Gerak 150 m</div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] text-reed">
                <span>Angin: {hud.windLocked ? "Mati (0)" : "Aktif"}</span>
                {!touch && (
                  <span className="flex items-center gap-1">
                    <Kbd>G</Kbd> ubah
                  </span>
                )}
              </div>
            </div>
          )}

          {!hud.scoped && hud.gameMode === "hunt" && hud.contracts.length > 0 && (
            touch ? (
              <div className="mt-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setInfoOpen((v) => !v)}
                  className="pointer-events-auto flex items-center gap-2 border border-bone/30 bg-ink/70 px-2.5 py-1 font-data text-[10px] font-semibold tracking-wider text-bone/90 uppercase backdrop-blur-xs"
                >
                  <span className="text-brass">KONTRAK</span>
                  <span className="tnum">
                    {doneContracts}/{hud.contracts.length}
                  </span>
                  <span className="text-reed">{infoOpen ? "▴" : "▾"}</span>
                </button>
                {infoOpen && (
                  <div className="plate mt-1.5 w-60 max-w-[58vw] px-2.5 py-2">
                    <ul className="space-y-1">
                      {hud.contracts.map((c) => (
                        <li key={c.id} className="flex items-baseline justify-between gap-2 text-[11px] leading-tight">
                          <span className={`min-w-0 truncate ${c.done ? "text-reed line-through" : "text-bone/90"}`}>
                            {c.done && <span className="mr-1 font-bold text-blaze">✓</span>}
                            {c.title}
                          </span>
                          <span className="tnum shrink-0 font-data text-[10px] whitespace-nowrap">
                            <span className={c.done ? "text-blaze" : "text-bone/85"}>
                              {c.done ? "✓" : `${c.progress}/${c.target}`}
                            </span>
                            <span className="ml-1 text-brass">+${fmt(c.reward)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="plate mt-2.5 w-60 max-w-[62vw] px-2.5 py-2">
                <div className="text-[10px] font-semibold tracking-[0.26em] text-reed">KONTRAK SESI</div>
                <ul className="mt-1 space-y-1">
                  {hud.contracts.map((c) => (
                    <li key={c.id} className="flex items-baseline justify-between gap-2 text-xs leading-tight">
                      <span className={`min-w-0 truncate ${c.done ? "text-reed line-through" : "text-bone/90"}`}>
                        {c.done && <span className="mr-1 font-bold text-blaze">✓</span>}
                        {c.title}
                      </span>
                      <span className="tnum shrink-0 font-data text-[11px] whitespace-nowrap">
                        <span className={c.done ? "text-blaze" : "text-bone/85"}>
                          {c.done ? "✓" : `${c.progress}/${c.target}`}
                        </span>
                        <span className="ml-1.5 text-brass">+${fmt(c.reward)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          )}
        </div>
        {!touch && hud.freeLook && (
          <button
            type="button"
            onClick={onPause}
            aria-label="Jeda"
            className="pointer-events-auto mt-1 flex h-10 w-10 items-center justify-center rounded-full border border-bone/40 bg-ink/65 text-bone hover:border-blaze"
          >
            <svg viewBox="0 0 12 12" className="h-3.5 w-3.5" aria-hidden="true">
              <rect x="1.5" y="1" width="3" height="10" fill="currentColor" />
              <rect x="7.5" y="1" width="3" height="10" fill="currentColor" />
            </svg>
          </button>
        )}
      </div>

      {/* Tombol Pause di atas-tengah untuk HP */}
      {touch && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onPause}
          aria-label="Jeda"
          className="pointer-events-auto absolute left-1/2 top-2.5 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-bone/35 bg-ink/65 text-bone backdrop-blur-xs active:border-blaze"
        >
          <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
            <rect x="1.5" y="1" width="3" height="10" fill="currentColor" />
            <rect x="7.5" y="1" width="3" height="10" fill="currentColor" />
          </svg>
        </button>
      )}

      {/* ─────────── trofi terbaru ─────────── */}
      <div
        className={`absolute right-4 flex w-64 max-w-[58vw] flex-col gap-2 sm:right-6 ${touch ? "top-4 landscape:top-[88px]" : "top-4 sm:top-5"}`}
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div key={t.id} className="plate anim-toast flex items-center justify-between gap-3 border-l-2 !border-l-blaze px-3 py-2">
            <div className="min-w-0">
              <div className="truncate text-base font-semibold leading-tight tracking-wide text-bone">{t.species}</div>
              <div className="tnum truncate text-[13px] leading-tight text-reed">
                {t.zoneLabel} · {t.distance} m
              </div>
            </div>
            <div className="tnum font-display text-2xl font-bold text-blaze">+{fmt(t.points)}</div>
          </div>
        ))}
      </div>

      {/* ─────────── pesan singkat ─────────── */}
      {message && (
        <div className="absolute inset-x-0 top-[13%] flex justify-center px-4" role="status">
          <div key={message} className="plate anim-rise px-4 py-1.5 text-base font-medium tracking-wide text-bone">
            {message}
          </div>
        </div>
      )}

      {/* ─────────── data teropong: jarak, sasaran, koreksi, napas ─────────── */}
      {hud.scoped && (
        <div
          className={`absolute min-w-[128px] landscape:w-[min(200px,calc(50vw-47vmin-28px))] ${
            touch
              ? "landscape:right-[calc(50%+47vmin+14px)] landscape:top-[74px] landscape:origin-top-left landscape:scale-[0.8]"
              : "landscape:left-[calc(50%+47vmin+18px)] landscape:top-1/2 landscape:-translate-y-1/2"
          } portrait:left-4 portrait:top-[calc(50%+47vmin+6px)] portrait:grid portrait:w-[calc(100vw-2rem-140px)] portrait:max-w-[340px] portrait:grid-cols-2 portrait:gap-x-4`}
        >
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold tracking-[0.28em] text-reed">JARAK</div>
              {hud.hasThermal && (
                <span
                  className={`border px-1.5 py-px font-data text-[10px] font-semibold tracking-[0.16em] uppercase ${
                    hud.thermalOn
                      ? "border-sky-400 bg-sky-500/25 text-sky-200"
                      : "border-bone/25 bg-ink/60 text-reed"
                  }`}
                >
                  {hud.thermalOn ? "THERMAL ON" : "THERMAL [N]"}
                </span>
              )}
            </div>
            <div className="tnum font-data text-4xl font-semibold leading-none text-bone portrait:text-3xl">
              {hud.range ? Math.round(hud.range) : "———"}
              <span className="ml-1 text-base font-normal text-reed">m</span>
            </div>
            <div className="mt-1 h-5 truncate text-[15px] font-semibold tracking-wide text-blaze">
              {hud.targetName ? `${hud.targetName} · ${hud.targetState}` : ""}
            </div>
          </div>

          <div className="rule-ticks my-2 h-1.5 opacity-60 portrait:hidden" />

          <div>
            <div className="text-[11px] font-semibold tracking-[0.28em] text-reed">KOREKSI (MIL)</div>
            <div className="tnum mt-0.5 flex gap-4 font-data text-lg font-medium text-bone portrait:flex-col portrait:gap-0 portrait:text-base">
              {up !== null && right !== null ? (
                <>
                  <span title="Bidik lebih tinggi/rendah">
                    {up >= 0 ? "↑" : "↓"} {Math.abs(up).toFixed(1)}
                  </span>
                  <span title="Bidik lebih ke kiri/kanan">
                    {right >= 0 ? "→" : "←"} {Math.abs(right).toFixed(1)}
                  </span>
                </>
              ) : (
                <span className="text-reed">—</span>
              )}
            </div>
          </div>

          <div className="mt-3 portrait:col-span-2 portrait:mt-1">
            <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.28em] text-reed">
              <span>NAPAS</span>
              <span className={hud.exhausted ? "text-blaze" : hud.holding ? "text-bone" : "text-reed"}>
                {hud.exhausted ? "TERENGAH" : hud.holding ? "DITAHAN" : touch ? "" : "SHIFT"}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full bg-bone/15">
              <div
                className={`h-full ${hud.exhausted ? "bg-blaze" : hud.holding ? "bg-bone" : "bg-reed"}`}
                style={{ width: `${hud.breath * 100}%`, transition: "width .1s linear" }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ─────────── hasil tembakan ─────────── */}
      {result && (
        <div className="absolute inset-x-4 bottom-[22%]">
          <ResultBanner r={result} />
        </div>
      )}

      {/* ─────────── postur, stealth & amunisi ─────────── */}
      {touch ? (
        <div
          className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2"
          role="button"
          aria-label="Isi ulang"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            game?.reload();
          }}
        >
          <div className="plate flex items-center gap-3 px-3 py-1.5">
            <div className="flex flex-col leading-tight">
              <span className="text-[9px] font-semibold tracking-[0.18em] text-reed uppercase">
                {hud.sprinting ? "LARI" : hud.posture === "prone" ? "TIARAP" : hud.posture === "crouch" ? "JONGKOK" : "BERDIRI"}
              </span>
              <span className="text-[10px] font-bold tracking-[0.14em] text-bone uppercase">
                {hud.rifleLabel}
              </span>
            </div>
            <div className="h-6 w-px bg-bone/15" />
            <div className="tnum flex items-baseline gap-1 font-data">
              <span className={`text-lg font-bold ${empty ? "text-blaze" : "text-bone"}`}>{hud.mag}</span>
              <span className="text-[11px] text-reed">
                /{hud.gameMode === "practice" || hud.gameMode === "sandbox" ? "∞" : hud.reserve}
              </span>
            </div>
            {hud.mag < hud.magSize && hud.reserve > 0 && hud.reloading === 0 && (
              <span className="border border-blaze/60 bg-blaze/20 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-blaze uppercase">
                ISI
              </span>
            )}
          </div>
          {(progress > 0 || (!hud.scoped && hud.breath < 0.99)) && (
            <div className="mt-1 h-[2px] w-full bg-bone/15">
              <div
                className={`h-full ${progress > 0 ? "bg-blaze" : hud.exhausted ? "bg-blaze" : "bg-bone/80"}`}
                style={{ width: `${(progress > 0 ? progress : hud.breath) * 100}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className={`absolute bottom-4 left-4 flex origin-bottom-left flex-col gap-2 sm:bottom-6 sm:left-6 ${compact}`}>
          <div className="plate px-3.5 py-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold tracking-[0.22em] text-bone">
                  {hud.sprinting ? "LARI" : hud.posture === "prone" ? "TIARAP" : hud.posture === "crouch" ? "JONGKOK" : "BERDIRI"}
                </span>
                {hud.inCover && (
                  <span className="rounded-[2px] bg-bone/15 px-1.5 py-px text-[10px] font-semibold tracking-[0.18em] text-bone/90">
                    TERSEMBUNYI
                  </span>
                )}
              </div>
              <div className="flex items-end gap-1" title="Tingkat kebisingan langkah" aria-label={`Kebisingan ${Math.round(hud.noise * 100)}%`}>
                {[0.12, 0.35, 0.62, 0.85].map((thr, idx) => {
                  const on = hud.noise >= thr;
                  return (
                    <span
                      key={thr}
                      className={`w-[4px] rounded-[1px] transition-colors ${
                        on ? (idx >= 3 ? "bg-blaze" : idx >= 2 ? "bg-brass" : "bg-bone") : "bg-bone/20"
                      }`}
                      style={{ height: `${6 + idx * 3}px` }}
                    />
                  );
                })}
              </div>
            </div>
            {!hud.scoped && hud.breath < 0.99 && (
              <div className="mt-1.5 h-[3px] w-full bg-bone/15">
                <div
                  className={`h-full ${hud.exhausted ? "bg-blaze" : "bg-bone/80"}`}
                  style={{ width: `${hud.breath * 100}%`, transition: "width .1s linear" }}
                />
              </div>
            )}
          </div>

          <div className="plate px-3.5 py-3">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-bone/12 pb-1.5">
              <span className="text-[11px] font-semibold tracking-[0.2em] text-bone/90 uppercase">
                {hud.rifleLabel}
              </span>
              {hud.suppressed && (
                <span className="rounded-[2px] border border-brass/50 bg-brass/15 px-1.5 py-px text-[9px] font-semibold tracking-[0.18em] text-brass uppercase">
                  PEREDAM
                </span>
              )}
            </div>
            <div className="flex items-end gap-3">
              <div className="flex items-end gap-[5px]" aria-label={`${hud.mag} peluru di magasin`}>
                {Array.from({ length: hud.magSize }, (_, i) => (
                  <Round key={i} live={i < hud.mag} />
                ))}
              </div>
              <div className="leading-none">
                <div className="text-[10px] font-semibold tracking-[0.24em] text-reed">CADANGAN</div>
                <div className="tnum font-data text-2xl font-semibold text-bone">
                  {hud.gameMode === "practice" || hud.gameMode === "sandbox" ? "∞" : hud.reserve}
                </div>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-3 text-[11px] font-semibold tracking-[0.22em]">
              <span className={empty ? "text-blaze" : busy === "SIAP" ? "text-reed" : "text-bone"}>{busy}</span>
              {empty && hud.reserve > 0 && <Kbd>R</Kbd>}
            </div>
            <div className="mt-1 h-[3px] w-full bg-bone/15">
              <div className="h-full bg-blaze" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* ─────────── kartu DOPE: angin, zero, zoom ─────────── */}
      <div
        className={`absolute ${compact} ${
          touch
            ? "landscape:right-4 landscape:top-4 landscape:origin-top-right portrait:left-4 portrait:top-28 portrait:origin-top-left"
            : "bottom-4 right-4 origin-bottom-right sm:bottom-6 sm:right-6"
        }`}
      >
        <div className="plate flex items-center gap-3.5 px-3.5 py-3">
          <WindDial angle={hud.windArrow} />
          <div className="leading-tight">
            <div className="text-[10px] font-semibold tracking-[0.24em] text-reed">ANGIN</div>
            <div className="tnum font-data text-xl font-semibold text-bone">
              {hud.windSpeed.toFixed(1)}
              <span className="ml-1 text-xs font-normal text-reed">m/dtk</span>
            </div>
            <div className="tnum font-data text-xs text-reed">
              silang {hud.windCross >= 0 ? "→" : "←"} {Math.abs(hud.windCross).toFixed(1)}
            </div>
          </div>
          <div className="h-12 w-px bg-bone/15" />
          <div className="grid grid-cols-[auto_auto] items-baseline gap-x-2.5 gap-y-0.5 leading-tight">
            <span className="text-[10px] font-semibold tracking-[0.24em] text-reed">ZERO</span>
            <span className="tnum font-data text-base font-semibold text-bone">{hud.zero} m</span>
            <span className="text-[10px] font-semibold tracking-[0.24em] text-reed">ZOOM</span>
            <span className="tnum font-data text-base font-semibold text-bone">{hud.scoped ? `${hud.zoom.toFixed(1)}×` : "—"}</span>
            <span className="text-[10px] font-semibold tracking-[0.24em] text-reed">ARAH</span>
            <span className="tnum font-data text-base font-semibold text-bone">{String(hud.heading).padStart(3, "0")}°</span>
          </div>
        </div>
      </div>

      {/* ─────────── petunjuk tombol ─────────── */}
      {!touch && (
        <div className="absolute inset-x-0 bottom-5 hidden justify-center lg:flex">
          <div className="flex items-center gap-4 text-[13px] font-medium tracking-wide text-bone/85 hud-shadow">
            {hud.scoped ? (
              <>
                <span className="flex items-center gap-1.5">
                  <Kbd>Shift</Kbd> tahan napas
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>Scroll</Kbd> zoom
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>Q</Kbd>
                  <Kbd>E</Kbd> zero
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>T</Kbd> tandai
                </span>
                {hud.hasThermal && (
                  <span className="flex items-center gap-1.5">
                    <Kbd>N</Kbd> thermal{hud.thermalOn ? ": ON" : ""}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Kbd>Klik</Kbd> tembak
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5">
                  <Kbd>WASD</Kbd> jalan
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>Spasi</Kbd> lompat
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>C</Kbd>
                  <Kbd>Z</Kbd> jongkok/tiarap
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>Klik kanan</Kbd>
                  <Kbd>F</Kbd> teropong
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>R</Kbd> isi ulang
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>H</Kbd> panggil{hud.callCooldown > 0 ? ` (${Math.ceil(hud.callCooldown)}d)` : ""}
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>V</Kbd> kamera: {hud.camMode === "selalu" ? "selalu" : hud.camMode === "kena" ? "kena" : "mati"}
                </span>
                {hud.gameMode === "practice" && (
                  <span className="flex items-center gap-1.5">
                    <Kbd>G</Kbd> angin: {hud.windLocked ? "mati" : "aktif"}
                  </span>
                )}
                {hud.gameMode === "sandbox" && (
                  <span className="flex items-center gap-1.5">
                    <Kbd>F2</Kbd> panel spawn
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ─────────── kontrol sentuh ─────────── */}
      {touch && game && (
        <>
          {/* Kiri bawah: saat scope = tombol tahan Napas besar (jempol kiri tahan napas, jempol kanan bidik+tembak); saat bebas = Analog 360° + Postur */}
          <div className="absolute bottom-3 left-4 flex items-end gap-3">
            {hud.scoped ? (
              <div className="mb-1 flex items-end gap-2.5">
                <TouchBtn
                  label="Napas"
                  className="h-16 w-16 text-xs"
                  active={hud.holding}
                  onPress={() => game.setHold(true)}
                  onRelease={() => game.setHold(false)}
                />
                <TouchBtn
                  label={hud.posture === "prone" ? "T" : hud.posture === "crouch" ? "J" : "B"}
                  className="h-10 w-10 text-xs"
                  active={hud.posture !== "stand"}
                  onPress={() => game.cyclePosture()}
                />
              </div>
            ) : (
              <>
                <AnalogJoystick
                  sprinting={hud.sprinting}
                  onChange={(x, y, sprint) => game.setMoveInput(x, y, sprint)}
                />
                <div className="mb-1 flex flex-col gap-2">
                  <TouchBtn
                    label={hud.posture === "prone" ? "T" : hud.posture === "crouch" ? "J" : "B"}
                    className="h-10 w-10 text-xs"
                    active={hud.posture !== "stand"}
                    onPress={() => game.cyclePosture()}
                  />
                </div>
              </>
            )}
          </div>

          {/* Kanan bawah: Zoom/Zero/Tandai/Thermal (saat scope) atau Panggil/Angin/Lompat (saat bebas), lalu Teropong & Tembak */}
          <div className="absolute bottom-3 right-4 flex flex-col items-end gap-2">
            {hud.scoped ? (
              <div className="flex items-center gap-1.5">
                {hud.hasThermal && (
                  <TouchBtn
                    label="Thrm"
                    className="h-9 w-9 text-[9px]"
                    active={hud.thermalOn}
                    onPress={() => game.toggleThermal()}
                  />
                )}
                <TouchBtn label="Spot" className="h-9 w-9 text-[9px]" onPress={() => game.spotTarget()} />
                <TouchBtn label={`Z ${hud.zero}`} className="h-9 w-9 text-[9px]" onPress={() => game.cycleZero(1, true)} />
                <TouchBtn label="−" className="h-9 w-9 text-lg" onPress={() => game.zoomBy(1 / 1.3)} />
                <TouchBtn label="+" className="h-9 w-9 text-lg" onPress={() => game.zoomBy(1.3)} />
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {hud.gameMode === "practice" && (
                  <TouchBtn
                    label={hud.windLocked ? "Angin:0" : "Angin"}
                    className="h-9 px-2.5 text-[9px]"
                    active={!hud.windLocked}
                    onPress={() => game.togglePracticeWind()}
                  />
                )}
                <TouchBtn
                  label={hud.callCooldown > 0 ? `${Math.ceil(hud.callCooldown)}d` : "Panggil"}
                  className="h-9 px-2.5 text-[9px]"
                  active={hud.callCooldown > 0}
                  onPress={() => game.triggerAnimalCall()}
                />
                <TouchBtn label="↑" className="h-10 w-10 text-sm" onPress={() => game.jump()} />
              </div>
            )}
            <div className="flex items-end gap-2.5">
              <TouchBtn label="Teropong" className="h-12 w-12 text-[9px]" active={hud.scoped} onPress={() => game.toggleScope()} />
              <TouchBtn label="Tembak" className="h-16 w-16 !border-blaze !bg-blaze/85 text-sm !text-ink" onPress={() => game.fire()} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
