import type { CamMode, GameOptions } from "../game/types";

interface Props {
  opts: GameOptions;
  onChange: (o: GameOptions) => void;
  onStart: () => void;
  best: number;
  touch: boolean;
}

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
      <div className="mb-1.5 text-[11px] font-semibold tracking-[0.28em] text-reed uppercase">{label}</div>
      <div className="inline-flex flex-wrap border border-bone/20 bg-ink/50 p-0.5">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={`px-3.5 py-2 text-[15px] font-medium tracking-wide transition-colors ${
                active ? "bg-bone text-ink" : "text-bone/75 hover:bg-bone/10 hover:text-bone"
              }`}
            >
              {o.label}
              {o.hint && <span className={`ml-1.5 font-data text-[11px] ${active ? "text-ink/65" : "text-blaze"}`}>{o.hint}</span>}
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
  ["Bidik", ["Mouse", "← ↑ ↓ →"]],
  ["Tembak", ["Klik kiri", "Spasi"]],
  ["Teropong", ["Klik kanan", "F"]],
  ["Zoom 4–24×", ["Scroll", "+ −"]],
  ["Tahan napas", ["Shift"]],
  ["Zero teropong", ["Q", "E"]],
  ["Isi ulang", ["R"]],
  ["Mode kamera peluru", ["C"]],
  ["Suara · Jeda", ["M", "Esc"]],
];

const STEPS: [string, string][] = [
  ["Ukur", "Buka teropong. Pengukur jarak membaca apa pun yang ada di garis bidik."],
  ["Koreksi", "Peluru jatuh dan terdorong angin. Geser bidikan sampai penanda oranye — atau tanda mil yang sesuai — menutup sasaran."],
  ["Lepaskan", "Tahan napas agar bidikan diam, lalu tembak. Bunyi letusan tiba belakangan; kawanan baru kabur setelah mendengarnya."],
];

export default function Menu({ opts, onChange, onStart, best, touch }: Props) {
  return (
    <div className="scroll-thin absolute inset-0 overflow-y-auto font-hud">
      <div className="pointer-events-none fixed inset-0 bg-ink/80 lg:bg-transparent lg:bg-[linear-gradient(100deg,rgba(11,14,9,.95)_0%,rgba(11,14,9,.84)_36%,rgba(11,14,9,.3)_68%,rgba(11,14,9,.12)_100%)]" />

      <div className="relative mx-auto grid min-h-full max-w-[1440px] grid-cols-1 gap-10 px-6 py-10 sm:px-10 lg:grid-cols-[minmax(0,580px)_1fr] lg:gap-14 lg:px-16 lg:py-14">
        {/* ─────────── judul & mulai ─────────── */}
        <section className="anim-rise flex flex-col justify-center">
          <div className="flex items-center gap-3 text-[12px] font-semibold tracking-[0.34em] text-reed">
            <span>SNIPER HUNTER</span>
            <span className="rule-ticks h-2 w-24 opacity-70" />
            <span>3D</span>
          </div>

          <h1 className="relative mt-3 w-fit font-display text-[clamp(5.5rem,17vw,11.5rem)] leading-[0.8] font-black tracking-[-0.01em] text-bone">
            RIMBA
            <svg viewBox="0 0 40 40" className="absolute -right-[0.34em] top-[0.02em] h-[0.3em] w-[0.3em]" aria-hidden="true">
              <circle cx="20" cy="20" r="13" fill="none" stroke="#ff6a1f" strokeWidth="2.5" />
              <path d="M20 0v14M20 26v14M0 20h14M26 20h14" stroke="#ff6a1f" strokeWidth="2.5" />
              <circle cx="20" cy="20" r="2.4" fill="#ff6a1f" />
            </svg>
          </h1>

          <p className="mt-6 max-w-[30em] text-xl leading-snug text-bone/90 sm:text-2xl">
            Lima belas peluru. Angin lembah yang terus berubah. Ukur jarak, tahan napas, lalu ikuti pelurumu sampai ke
            sasaran.
          </p>

          <div className="mt-8 flex flex-col gap-5">
            <Segmented<"on" | "off">
              label="Pemandu balistik"
              value={opts.assist ? "on" : "off"}
              onChange={(v) => onChange({ ...opts, assist: v === "on" })}
              options={[
                { value: "on", label: "Aktif" },
                { value: "off", label: "Mati", hint: "skor ×1,5" },
              ]}
            />
            <Segmented<CamMode>
              label="Kamera peluru"
              value={opts.camMode}
              onChange={(v) => onChange({ ...opts, camMode: v })}
              options={[
                { value: "selalu", label: "Selalu" },
                { value: "kena", label: "Saat kena sasaran" },
                { value: "mati", label: "Mati" },
              ]}
            />
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
            <button
              type="button"
              autoFocus
              onClick={onStart}
              className="group inline-flex items-center gap-4 bg-blaze px-8 py-4 font-display text-3xl font-black tracking-wide text-ink transition-colors hover:bg-[#ff8442] active:translate-y-px"
            >
              MULAI BERBURU
              <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">
                ▸
              </span>
            </button>
            <div className="leading-tight">
              <div className="text-[11px] font-semibold tracking-[0.28em] text-reed">REKOR</div>
              <div className="tnum font-data text-2xl font-semibold text-bone">
                {best > 0 ? best.toLocaleString("id-ID") : "—"}
              </div>
            </div>
          </div>

          <p className="mt-5 text-[15px] tracking-wide text-reed">
            Rusa · babi hutan · serigala · beruang — 5 peluru per magasin, senapan bolt-action.
          </p>
        </section>

        {/* ─────────── kartu lapangan ─────────── */}
        <aside className="flex items-end lg:justify-end">
          <div className="plate anim-rise w-full max-w-[460px] p-5 sm:p-6" style={{ animationDelay: ".12s" }}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold tracking-wide text-bone">KARTU LAPANGAN</h2>
              <span className="font-data text-[11px] text-reed">.308 · 830 m/dtk</span>
            </div>
            <div className="rule-ticks mt-2 h-2 opacity-60" />

            <ol className="mt-4 space-y-2.5">
              {STEPS.map(([title, body], i) => (
                <li key={title} className="grid grid-cols-[1.6rem_1fr] gap-x-2">
                  <span className="font-data text-sm font-semibold text-blaze">{String(i + 1).padStart(2, "0")}</span>
                  <p className="text-[15px] leading-snug text-bone/85">
                    <b className="font-semibold tracking-wide text-bone">{title}.</b> {body}
                  </p>
                </li>
              ))}
            </ol>

            <div className="mt-5 border-t border-bone/15 pt-4">
              {touch ? (
                <p className="text-[15px] leading-snug text-bone/85">
                  <b className="font-semibold text-bone">Layar sentuh.</b> Geser layar untuk membidik. Tombol tembak,
                  teropong, napas, zoom, dan zero muncul di layar.
                </p>
              ) : (
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
                  {KEYS.map(([label, keys]) => (
                    <div key={label} className="contents">
                      <dt className="text-[15px] text-bone/85">{label}</dt>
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

            <div className="mt-4 border-t border-bone/15 pt-3 font-data text-[12px] leading-relaxed text-reed">
              <span className="text-bone">Skor</span> = nilai hewan × zona + 1/meter + 100 bila bergerak
              <br />
              Kepala ×2 · Jantung–paru ×1,6 · Leher ×1,3 · Badan ×0,7
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
