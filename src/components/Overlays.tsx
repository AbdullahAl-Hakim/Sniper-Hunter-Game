import type { HudState, Summary } from "../game/types";

const fmt = (n: number) => Math.round(n).toLocaleString("id-ID");

export function Loading({ error }: { error: string | null }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink px-6 text-center font-hud">
      <div className="font-display text-6xl font-black tracking-wide text-bone">RIMBA</div>
      <div className="rule-ticks mt-4 h-2 w-40 opacity-60" />
      {error ? (
        <p className="mt-5 max-w-md text-lg leading-snug text-bone/90" role="alert">
          {error}
        </p>
      ) : (
        <p className="anim-pulse mt-5 text-sm font-semibold tracking-[0.3em] text-reed" role="status">
          MENYIAPKAN LEMBAH…
        </p>
      )}
    </div>
  );
}

export function Pause({
  hud,
  onResume,
  onSettings,
  onAdmin,
  onEnd,
}: {
  hud: HudState | null;
  onResume: () => void;
  onSettings: () => void;
  onAdmin?: () => void;
  onEnd: () => void;
}) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-ink/75 p-4 font-hud backdrop-blur-sm sm:px-6" role="dialog" aria-modal="true" aria-label="Jeda">
      <div className="plate scroll-thin anim-rise max-h-[92dvh] w-full max-w-sm overflow-y-auto p-7 [@media(max-height:520px)]:p-4">
        <div className="text-[11px] font-semibold tracking-[0.3em] text-reed [@media(max-height:520px)]:text-[9px]">PERBURUAN DIJEDA</div>
        <h2 className="mt-1 font-display text-7xl leading-none font-black text-bone [@media(max-height:520px)]:text-4xl">JEDA</h2>
        <div className="rule-ticks mt-4 h-2 opacity-60 [@media(max-height:520px)]:mt-2.5 [@media(max-height:520px)]:h-1" />
        {hud && (
          <div className="tnum mt-4 grid grid-cols-3 gap-3 font-data [@media(max-height:520px)]:mt-2.5">
            <div>
              <div className="text-[10px] tracking-[0.2em] text-reed">SKOR</div>
              <div className="text-xl font-semibold text-bone [@media(max-height:520px)]:text-base">{fmt(hud.score)}</div>
            </div>
            <div>
              <div className="text-[10px] tracking-[0.2em] text-reed">BURUAN</div>
              <div className="text-xl font-semibold text-bone [@media(max-height:520px)]:text-base">{hud.kills}</div>
            </div>
            <div>
              <div className="text-[10px] tracking-[0.2em] text-reed">PELURU</div>
              <div className="text-xl font-semibold text-bone [@media(max-height:520px)]:text-base">{hud.mag + hud.reserve}</div>
            </div>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2.5 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:gap-1.5">
          <button
            type="button"
            autoFocus
            onClick={onResume}
            className="bg-blaze px-6 py-3 font-display text-2xl font-black tracking-wide text-ink transition-colors hover:bg-[#ff8442] [@media(max-height:520px)]:py-2 [@media(max-height:520px)]:text-xl"
          >
            LANJUTKAN
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="border border-bone/30 px-6 py-2.5 text-lg font-medium tracking-wide text-bone/90 transition-colors hover:border-blaze hover:text-bone [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-sm"
          >
            Pengaturan
          </button>
          {onAdmin && hud?.gameMode === "sandbox" && (
            <button
              type="button"
              onClick={onAdmin}
              className="border border-emerald-400/50 bg-emerald-400/10 px-6 py-2.5 text-lg font-medium tracking-wide text-emerald-300 transition-colors hover:bg-emerald-400 hover:text-ink [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-sm"
            >
              Panel Spawn [F2]
            </button>
          )}
          <button
            type="button"
            onClick={onEnd}
            className="border border-bone/30 px-6 py-2.5 text-lg font-medium tracking-wide text-bone/90 transition-colors hover:border-bone hover:text-bone [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-sm"
          >
            Akhiri perburuan
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="border-l border-bone/20 pl-3">
      <div className="text-[10px] font-semibold tracking-[0.24em] text-reed">{label}</div>
      <div className="tnum font-data text-2xl font-semibold text-bone">
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-reed">{unit}</span>}
      </div>
    </div>
  );
}

export function Results({
  s,
  onAgain,
  onMenu,
}: {
  s: Summary;
  onAgain: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="scroll-thin absolute inset-0 overflow-y-auto bg-ink/80 font-hud backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Laporan perburuan">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-6 py-10 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-4">
        <div className="anim-rise">
          <div className="flex items-center gap-3 text-[12px] font-semibold tracking-[0.34em] text-reed">
            <span>
              {s.gameMode === "mission"
                ? "LAPORAN MISI"
                : s.gameMode === "practice"
                  ? "LAPORAN LATIHAN"
                  : s.gameMode === "sandbox"
                    ? "LAPORAN SANDBOX"
                    : "LAPORAN PERBURUAN"}
            </span>
            <span className="rule-ticks h-2 flex-1 opacity-60" />
          </div>

          {s.gameMode === "mission" && s.missionTitle && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="font-display text-2xl font-bold tracking-wide text-bone">{s.missionTitle}</span>
              <span
                className={`px-2.5 py-0.5 text-xs font-bold tracking-[0.2em] uppercase ${
                  s.missionDone ? "bg-blaze text-ink" : "border border-bone/30 text-reed"
                }`}
              >
                {s.missionDone ? `SELESAI · +$${fmt(s.missionReward ?? 0)}` : "BELUM SELESAI"}
              </span>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2 [@media(max-height:520px)]:mt-2">
            <div className="tnum font-display text-[clamp(5rem,18vw,10rem)] leading-[0.8] font-black text-bone [@media(max-height:520px)]:text-6xl">{fmt(s.score)}</div>
            <div className="pb-2">
              <div className="text-sm font-semibold tracking-[0.28em] text-reed">POIN</div>
              {s.newBest ? (
                <div className="mt-1 inline-block bg-blaze px-2.5 py-0.5 font-display text-xl font-bold tracking-wide text-ink">REKOR BARU</div>
              ) : (
                <div className="tnum font-data text-sm text-reed">rekor {fmt(s.best)}</div>
              )}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 [@media(max-height:520px)]:mt-4 [@media(max-height:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-y-2">
            <Stat label="BURUAN" value={String(s.kills)} />
            <Stat label="AKURASI" value={String(s.accuracy)} unit="%" />
            <Stat label="TERJAUH" value={s.longest ? String(s.longest) : "—"} unit={s.longest ? "m" : undefined} />
            <Stat label="PELURU" value={String(s.shots)} />
          </div>

          {/* ─────────── ringkasan keuangan & kontrak ─────────── */}
          {s.gameMode !== "practice" && s.gameMode !== "sandbox" && (
            <div className="plate mt-6 grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.24em] text-reed">HADIAH TROFI</div>
                <div className="tnum mt-0.5 font-data text-xl font-semibold text-bone">+${fmt(s.moneyEarned)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.24em] text-reed">
                  {s.gameMode === "mission"
                    ? s.missionDone
                      ? "HADIAH MISI (SELESAI)"
                      : "HADIAH MISI (GAGAL)"
                    : `BONUS KONTRAK (${s.contractsCompleted} SELESAI)`}
                </div>
                <div className="tnum mt-0.5 font-data text-xl font-semibold text-blaze">
                  +${fmt(s.gameMode === "mission" ? (s.missionReward ?? 0) : s.contractBonus)}
                </div>
              </div>
              <div className="sm:border-l sm:border-bone/15 sm:pl-4">
                <div className="text-[10px] font-semibold tracking-[0.24em] text-reed">TOTAL SALDO</div>
                <div className="tnum mt-0.5 font-data text-2xl font-semibold text-brass">${fmt(s.totalMoney)}</div>
              </div>
            </div>
          )}

          <div className="mt-8 [@media(max-height:520px)]:mt-4">
            <div className="text-[11px] font-semibold tracking-[0.28em] text-reed">
              TROFI{!s.assist && <span className="ml-3 text-blaze">TANPA PEMANDU ×1,5</span>}
            </div>
            {s.trophies.length === 0 ? (
              <p className="mt-2 text-lg leading-snug text-bone/85">
                Belum ada buruan kali ini. Baca jaraknya, ikuti koreksi mil di teropong, dan tahan napas sebelum menarik
                pelatuk.
              </p>
            ) : (
              <ul className="scroll-thin mt-2 max-h-[34vh] divide-y divide-bone/12 overflow-y-auto border-y border-bone/15">
                {s.trophies.map((t, i) => (
                  <li key={t.id} className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 py-2">
                    <span className="font-data text-sm text-reed">{String(i + 1).padStart(2, "0")}</span>
                    <div className="min-w-0">
                      <div className="truncate text-lg leading-tight font-semibold tracking-wide text-bone">{t.species}</div>
                      <div className="tnum truncate text-sm leading-tight text-reed">
                        {t.zoneLabel} · {t.distance} m{t.moving ? " · bergerak" : ""}
                      </div>
                    </div>
                    <div className="tnum text-right leading-tight">
                      <div className="font-display text-2xl font-bold text-blaze">+{fmt(t.points)}</div>
                      {t.cash > 0 && <div className="font-data text-xs text-brass">+${fmt(t.cash)}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-8 flex flex-wrap gap-3 [@media(max-height:520px)]:mt-4">
            <button
              type="button"
              autoFocus
              onClick={onAgain}
              className="bg-blaze px-8 py-3.5 font-display text-2xl font-black tracking-wide text-ink transition-colors hover:bg-[#ff8442] [@media(max-height:520px)]:px-6 [@media(max-height:520px)]:py-2 [@media(max-height:520px)]:text-xl"
            >
              BERBURU LAGI ▸
            </button>
            <button
              type="button"
              onClick={onMenu}
              className="border border-bone/30 px-6 py-3.5 text-lg font-medium tracking-wide text-bone/90 transition-colors hover:border-bone hover:text-bone [@media(max-height:520px)]:px-5 [@media(max-height:520px)]:py-2 [@media(max-height:520px)]:text-sm"
            >
              Menu utama
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
