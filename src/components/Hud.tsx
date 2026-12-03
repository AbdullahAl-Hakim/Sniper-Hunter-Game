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
        onPress();
      }}
      onPointerUp={onRelease}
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

export default function Hud({ hud, toasts, result, message, game, touch, onPause }: Props) {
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
  const compact = touch ? "scale-[0.74]" : "max-md:scale-[0.74]";
  const up = hud.holdUp;
  const right = hud.holdRight;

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
      <div className="absolute left-4 top-4 flex items-start gap-3 sm:left-6 sm:top-5">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.28em] text-bone/70 hud-shadow">
            <span>SKOR</span>
            {hud.mapLabel && (
              <span className="border border-bone/25 bg-ink/55 px-1.5 py-px text-[10px] tracking-[0.2em] text-brass uppercase">
                {hud.mapLabel}
              </span>
            )}
          </div>
          <div className={`tnum font-display leading-none font-black text-bone hud-shadow ${touch ? "text-4xl" : "text-5xl sm:text-6xl"}`}>
            {fmt(hud.score)}
          </div>
          <div
            className={`tnum mt-1.5 gap-3 text-sm font-medium tracking-wide text-bone/85 hud-shadow ${touch && hud.scoped ? "hidden" : "flex"}`}
          >
            <span>
              BURUAN <b className="font-semibold text-bone">{hud.kills}</b>
            </span>
            <span>
              TEMBAKAN <b className="font-semibold text-bone">{hud.shots}</b>
            </span>
          </div>

          {!hud.scoped && hud.gameMode === "mission" && hud.mission && (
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
          )}

          {!hud.scoped && hud.gameMode === "sandbox" && (
            <div className="plate mt-2.5 w-60 max-w-[62vw] border-l-2 !border-l-emerald-400 px-3 py-2">
              <div className="text-[10px] font-semibold tracking-[0.26em] text-emerald-400">MODE SANDBOX</div>
              <div className="mt-0.5 text-xs text-bone/90">Spawn hewan &amp; uji model 3D</div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-reed">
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
            <div className="plate mt-2.5 w-60 max-w-[62vw] px-3 py-2">
              <div className="text-[10px] font-semibold tracking-[0.26em] text-blaze">MODE LATIHAN</div>
              <div className="mt-0.5 text-xs text-bone/90">Sasaran 100–400 m · Gerak 150 m</div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-reed">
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
          )}
        </div>
        {(touch || hud.freeLook) && (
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

        <div
          className={`plate px-3.5 py-3 ${touch ? "pointer-events-auto" : ""}`}
          role={touch ? "button" : undefined}
          aria-label={touch ? "Isi ulang" : undefined}
          onPointerDown={touch ? () => game?.reload() : undefined}
        >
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
            {empty && hud.reserve > 0 && !touch && <Kbd>R</Kbd>}
            {touch && hud.mag < hud.magSize && hud.reserve > 0 && hud.reloading === 0 && <span className="text-bone">KETUK: ISI</span>}
          </div>
          <div className="mt-1 h-[3px] w-full bg-bone/15">
            <div className="h-full bg-blaze" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      </div>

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
          <div className="absolute bottom-36 left-4 grid grid-cols-3 gap-1.5">
            <div />
            <TouchBtn label="▲" className="h-11 w-11 text-sm" onPress={() => game.setMoveInput(0, 1)} onRelease={() => game.setMoveInput(0, 0)} />
            <div />
            <TouchBtn label="◀" className="h-11 w-11 text-sm" onPress={() => game.setMoveInput(-1, 0)} onRelease={() => game.setMoveInput(0, 0)} />
            <TouchBtn
              label={hud.posture === "prone" ? "T" : hud.posture === "crouch" ? "J" : "B"}
              className="h-11 w-11 text-xs"
              active={hud.posture !== "stand"}
              onPress={() => game.cyclePosture()}
            />
            <TouchBtn label="▶" className="h-11 w-11 text-sm" onPress={() => game.setMoveInput(1, 0)} onRelease={() => game.setMoveInput(0, 0)} />
            <div />
            <TouchBtn label="▼" className="h-11 w-11 text-sm" onPress={() => game.setMoveInput(0, -1)} onRelease={() => game.setMoveInput(0, 0)} />
            <TouchBtn label="↑" className="h-11 w-11 text-sm" onPress={() => game.jump()} />
          </div>
          <div className="absolute bottom-5 right-4 flex flex-col items-end gap-3">
            {hud.scoped && (
              <div className="flex items-center gap-2">
                <TouchBtn label={`Z ${hud.zero}`} className="h-11 w-11 text-[10px]" onPress={() => game.cycleZero(1, true)} />
                <TouchBtn label="−" className="h-11 w-11 text-xl" onPress={() => game.zoomBy(1 / 1.3)} />
                <TouchBtn label="+" className="h-11 w-11 text-xl" onPress={() => game.zoomBy(1.3)} />
              </div>
            )}
            <div className="flex items-center gap-3">
              {hud.scoped && (
                <TouchBtn
                  label="Napas"
                  className="h-14 w-14 text-xs"
                  active={hud.holding}
                  onPress={() => game.setHold(true)}
                  onRelease={() => game.setHold(false)}
                />
              )}
              <TouchBtn label="Teropong" className="h-14 w-14 text-[10px]" active={hud.scoped} onPress={() => game.toggleScope()} />
            </div>
            <TouchBtn label="Tembak" className="h-20 w-20 !border-blaze !bg-blaze/85 text-base !text-ink" onPress={() => game.fire()} />
          </div>
        </>
      )}
    </div>
  );
}
