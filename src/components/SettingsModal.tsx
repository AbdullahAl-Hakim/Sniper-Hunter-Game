import { useEffect } from "react";
import { DEFAULT_SETTINGS } from "../game/armory";
import type { GameSettings, GraphicsQuality } from "../game/types";

interface Props {
  settings: GameSettings;
  onSettingsChange: (next: GameSettings) => void;
  onClose: () => void;
}

const GRAPHICS_OPTIONS: { value: GraphicsQuality; label: string }[] = [
  { value: "low", label: "Rendah" },
  { value: "medium", label: "Sedang" },
  { value: "high", label: "Tinggi" },
];

function SliderRow({
  id,
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  id: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold tracking-[0.2em] text-reed uppercase">
          {label}
        </label>
        <span className="tnum font-data text-base font-semibold text-bone">{valueLabel}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mt-2 h-1.5 w-full cursor-pointer appearance-none bg-bone/20 accent-blaze"
      />
    </div>
  );
}

export default function SettingsModal({ settings, onSettingsChange, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const update = (patch: Partial<GameSettings>) => {
    onSettingsChange({ ...settings, ...patch });
  };
  const isTouch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/80 p-3 font-hud backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="plate scroll-thin anim-rise max-h-[92dvh] w-full max-w-md overflow-y-auto p-6 sm:p-7 [@media(max-height:520px)]:max-w-2xl [@media(max-height:520px)]:p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.3em] text-reed [@media(max-height:520px)]:text-[9px]">KONTROL &amp; TAMPILAN</div>
            <h2 className="mt-0.5 font-display text-4xl leading-none font-black tracking-wide text-bone [@media(max-height:520px)]:text-2xl">
              PENGATURAN
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="border border-bone/30 px-3 py-1.5 text-xs font-semibold tracking-[0.2em] text-bone/85 uppercase transition-colors hover:border-blaze hover:text-bone [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1"
          >
            ✕
          </button>
        </div>

        <div className="rule-ticks my-4 h-2 opacity-60 [@media(max-height:520px)]:my-2.5 [@media(max-height:520px)]:h-1" />

        <div className="space-y-5 [@media(max-height:520px)]:grid [@media(max-height:520px)]:grid-cols-2 [@media(max-height:520px)]:gap-5 [@media(max-height:520px)]:space-y-0">
          <div className="space-y-5 [@media(max-height:520px)]:space-y-3">
          <SliderRow
            id="sens-hip"
            label={isTouch ? "Sensitivitas Bidik (Umum)" : "Sensitivitas Mouse (Umum)"}
            valueLabel={`${settings.hipSens.toFixed(2)}×`}
            min={0.4}
            max={2.5}
            step={0.05}
            value={settings.hipSens}
            onChange={(hipSens) => update({ hipSens })}
          />

          <SliderRow
            id="sens-scoped"
            label="Sensitivitas Teropong"
            valueLabel={`${settings.scopedSens.toFixed(2)}×`}
            min={0.4}
            max={2.5}
            step={0.05}
            value={settings.scopedSens}
            onChange={(scopedSens) => update({ scopedSens })}
          />

          <SliderRow
            id="audio-vol"
            label="Volume Audio"
            valueLabel={`${Math.round(settings.volume * 100)}%`}
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.volume * 100)}
            onChange={(pct) => update({ volume: Math.max(0, Math.min(1, pct / 100)) })}
          />
          </div>

          <div className="space-y-5 [@media(max-height:520px)]:space-y-3">
          <div className="flex items-center justify-between gap-4 border-t border-bone/15 pt-4 [@media(max-height:520px)]:border-t-0 [@media(max-height:520px)]:pt-0">
            <div>
              <div className="text-sm font-semibold tracking-[0.2em] text-reed uppercase">Invert Sumbu Y</div>
              <div className="text-xs text-bone/65">{isTouch ? "Balik arah geser vertikal" : "Balik arah gerakan mouse vertikal"}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.invertY}
              onClick={() => update({ invertY: !settings.invertY })}
              className={`min-w-[84px] border px-3.5 py-1.5 text-xs font-bold tracking-[0.2em] uppercase transition-colors ${
                settings.invertY
                  ? "border-blaze bg-blaze text-ink"
                  : "border-bone/25 bg-ink/60 text-bone/75 hover:border-bone/50 hover:text-bone"
              }`}
            >
              {settings.invertY ? "AKTIF" : "MATI"}
            </button>
          </div>

          <div className="border-t border-bone/15 pt-4 [@media(max-height:520px)]:pt-3" role="radiogroup" aria-label="Kualitas Grafis">
            <div className="mb-2 text-sm font-semibold tracking-[0.2em] text-reed uppercase">Kualitas Grafis</div>
            <div className="grid grid-cols-3 border border-bone/20 bg-ink/50 p-0.5">
              {GRAPHICS_OPTIONS.map((opt) => {
                const active = settings.graphics === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => update({ graphics: opt.value })}
                    className={`py-2 text-sm font-semibold tracking-wider transition-colors [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-xs ${
                      active ? "bg-bone text-ink" : "text-bone/75 hover:bg-bone/10 hover:text-bone"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-bone/15 pt-4 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:pt-2.5">
          <button
            type="button"
            onClick={() => onSettingsChange({ ...DEFAULT_SETTINGS })}
            className="text-xs font-semibold tracking-[0.2em] text-reed uppercase transition-colors hover:text-bone"
          >
            Reset Standar
          </button>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="bg-blaze px-6 py-2.5 font-display text-xl font-black tracking-wide text-ink transition-colors hover:bg-[#ff8442] [@media(max-height:520px)]:px-5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-lg"
          >
            SELESAI
          </button>
        </div>
      </div>
    </div>
  );
}
