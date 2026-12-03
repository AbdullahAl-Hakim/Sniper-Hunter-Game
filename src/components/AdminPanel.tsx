import { useState } from "react";
import type { Game } from "../game/Game";

interface Props {
  game: Game;
  onClose: () => void;
}

const DISTANCES = [15, 40, 90, 180];

const SPECIES_LIST: { id: string; label: string; tag?: string }[] = [
  { id: "serigala", label: "Serigala", tag: "3D FBX" },
  { id: "rusa_jantan", label: "Rusa Jantan", tag: "3D GLB" },
  { id: "rusa_betina", label: "Rusa Betina", tag: "3D GLB" },
  { id: "beruang", label: "Beruang", tag: "3D GLB" },
  { id: "babi", label: "Babi Hutan" },
];

export default function AdminPanel({ game, onClose }: Props) {
  const [dist, setDist] = useState(40);
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const st = game.adminGetState();

  return (
    <aside
      className="plate anim-rise fixed right-4 top-4 z-40 w-[300px] max-w-[calc(100vw-2rem)] border-blaze/60 p-4 font-hud text-bone shadow-2xl"
      role="dialog"
      aria-label="Panel Admin Percobaan"
    >
      <div className="flex items-center justify-between gap-2 border-b border-bone/15 pb-2.5">
        <div>
          <div className="font-data text-[10px] font-semibold tracking-[0.26em] text-blaze uppercase">
            MODE PERCOBAAN
          </div>
          <h2 className="font-display text-2xl leading-none font-black tracking-wide text-bone">PANEL ADMIN</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="border border-bone/30 px-2.5 py-1 font-data text-[11px] font-semibold text-bone uppercase hover:border-blaze hover:text-blaze"
        >
          Tutup [F2]
        </button>
      </div>

      {/* Status model 3D & populasi */}
      <div className="mt-2.5 flex items-center justify-between border border-bone/15 bg-ink/70 px-2.5 py-1.5 font-data text-[11px]">
        <span className="text-reed">Serigala 3D (FBX)</span>
        <span className={st.wolf3dReady ? "font-bold text-emerald-400" : "text-brass"}>
          {st.wolf3dReady ? "AKTIF ✓" : "Memuat..."}
        </span>
      </div>

      {/* Jarak spawn */}
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold tracking-[0.24em] text-reed uppercase">
          <span>JARAK SPAWN DI DEPAN</span>
          <span className="font-data text-bone">Hewan: {st.animalCount}</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {DISTANCES.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDist(d)}
              className={`border py-1 font-data text-xs font-semibold transition-colors ${
                dist === d
                  ? "border-blaze bg-blaze text-ink"
                  : "border-bone/20 bg-ink/60 text-bone/85 hover:border-bone/50"
              }`}
            >
              {d}m
            </button>
          ))}
        </div>
      </div>

      {/* Tombol spawn spesies */}
      <div className="mt-3">
        <div className="mb-1.5 text-[10px] font-semibold tracking-[0.24em] text-reed uppercase">SPAWN HEWAN</div>
        <div className="grid grid-cols-2 gap-1.5">
          {SPECIES_LIST.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => {
                game.adminSpawn(sp.id, dist, 1);
                refresh();
              }}
              className={`flex items-center justify-between border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                sp.tag
                  ? "col-span-2 border-emerald-400/60 bg-emerald-400/15 text-bone hover:bg-emerald-400 hover:text-ink"
                  : "border-bone/20 bg-ink/65 text-bone/90 hover:border-blaze hover:text-blaze"
              }`}
            >
              <span>+ {sp.label}</span>
              {sp.tag && (
                <span className="bg-emerald-400 px-1.5 py-0.5 font-data text-[9px] font-bold text-ink">{sp.tag}</span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            game.adminSpawn("serigala", dist, 3);
            game.adminSpawn("rusa_jantan", dist + 15, 2);
            refresh();
          }}
          className="mt-1.5 w-full border border-brass/50 bg-brass/15 py-1.5 font-data text-[11px] font-semibold tracking-wider text-brass uppercase hover:bg-brass hover:text-ink"
        >
          + Spawn Kawanan (5 Ekor)
        </button>
      </div>

      {/* Kontrol lingkungan */}
      <div className="mt-3.5 border-t border-bone/15 pt-3">
        <div className="mb-1.5 text-[10px] font-semibold tracking-[0.24em] text-reed uppercase">KONTROL SANDBOX</div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              game.adminToggleFreeze();
              refresh();
            }}
            className={`border px-2 py-1.5 font-data text-[11px] font-semibold uppercase transition-colors ${
              st.frozen
                ? "border-blaze bg-blaze text-ink"
                : "border-bone/20 bg-ink/65 text-bone/85 hover:border-bone/50"
            }`}
          >
            {st.frozen ? "AI: BEKU" : "Bekukan AI"}
          </button>
          <button
            type="button"
            onClick={() => {
              game.adminToggleWind();
              refresh();
            }}
            className={`border px-2 py-1.5 font-data text-[11px] font-semibold uppercase transition-colors ${
              st.windLocked
                ? "border-blaze bg-blaze text-ink"
                : "border-bone/20 bg-ink/65 text-bone/85 hover:border-bone/50"
            }`}
          >
            {st.windLocked ? "Angin: 0" : "Matikan Angin"}
          </button>
          <button
            type="button"
            onClick={() => {
              game.adminRefillAmmo();
              refresh();
            }}
            className="border border-bone/20 bg-ink/65 px-2 py-1.5 font-data text-[11px] font-semibold text-bone/85 uppercase hover:border-bone/50"
          >
            Amunisi Penuh
          </button>
          <button
            type="button"
            onClick={() => {
              game.adminClearAnimals();
              refresh();
            }}
            className="border border-red-400/40 bg-red-500/15 px-2 py-1.5 font-data text-[11px] font-semibold text-red-300 uppercase hover:bg-red-500 hover:text-ink"
          >
            Hapus Hewan
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="mt-3.5 w-full bg-blaze py-2 font-display text-lg font-black tracking-wider text-ink uppercase hover:bg-[#ff8442]"
      >
        LANJUT MAIN ▸
      </button>
    </aside>
  );
}
