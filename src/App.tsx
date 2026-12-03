import { useCallback, useEffect, useRef, useState } from "react";
import Hud from "./components/Hud";
import Menu from "./components/Menu";
import { Loading, Pause, Results } from "./components/Overlays";
import { Game } from "./game/Game";
import type { GameOptions, HudState, ShotResult, Summary, Trophy } from "./game/types";

type Screen = "loading" | "menu" | "play" | "pause" | "result";

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);

  const [screen, setScreen] = useState<Screen>("loading");
  const [error, setError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [toasts, setToasts] = useState<Trophy[]>([]);
  const [result, setResult] = useState<ShotResult | null>(null);
  const [message, setMessage] = useState<{ id: number; text: string } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [flash, setFlash] = useState(0);
  const [opts, setOpts] = useState<GameOptions>({ assist: true, camMode: "selalu" });
  const [best, setBest] = useState(0);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    let game: Game | null = null;
    let cancelled = false;
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!cancelled) fn();
      }, ms);
      timers.add(id);
    };

    // beri kesempatan layar muat tampil dulu; membangun lembah butuh sekejap
    later(() => {
      if (!mountRef.current || !reticleRef.current) return;
      try {
        game = new Game(mountRef.current, reticleRef.current, {
          onHud: setHud,
          onTrophy: (t) => {
            setToasts((l) => [...l.slice(-2), t]);
            later(() => setToasts((l) => l.filter((x) => x.id !== t.id)), 6500);
          },
          onResult: (r) => {
            setResult(r);
            later(() => setResult((cur) => (cur && cur.id === r.id ? null : cur)), 3800);
          },
          onMessage: (text) => {
            const id = performance.now() + Math.random();
            setMessage({ id, text });
            later(() => setMessage((cur) => (cur && cur.id === id ? null : cur)), 2800);
          },
          onPause: () => setScreen("pause"),
          onEnd: (s) => {
            setSummary(s);
            setBest(s.best);
            setScreen("result");
          },
          onFlash: () => setFlash((f) => f + 1),
        });
        gameRef.current = game;
        // hook pengujian: buka dengan #debug untuk mengakses instance dari konsol
        if (window.location.hash.includes("debug")) (window as unknown as { __rimba?: Game }).__rimba = game;
        setTouch(game.isTouch);
        setBest(Game.bestScore());
        setScreen("menu");
      } catch (e) {
        console.error(e);
        setError("Perangkat atau browser ini tidak bisa menjalankan WebGL. Coba browser lain atau aktifkan akselerasi grafis.");
      }
    }, 80);

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      game?.dispose();
      gameRef.current = null;
    };
  }, []);

  const start = useCallback(() => {
    setToasts([]);
    setResult(null);
    setMessage(null);
    setSummary(null);
    gameRef.current?.start(opts);
    setScreen("play");
  }, [opts]);

  const resume = useCallback(() => {
    gameRef.current?.resume();
    setScreen("play");
  }, []);

  const endSession = useCallback(() => gameRef.current?.endSession(), []);

  const toMenu = useCallback(() => {
    gameRef.current?.toMenu();
    setScreen("menu");
  }, []);

  const pause = useCallback(() => gameRef.current?.pause(), []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink text-bone select-none">
      <div ref={mountRef} className={`absolute inset-0 ${screen === "play" ? "cursor-none" : ""}`} />
      <canvas ref={reticleRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />

      {screen === "play" && hud && hud.mode !== "menu" && (
        <Hud hud={hud} toasts={toasts} result={result} message={message?.text ?? null} game={gameRef.current} touch={touch} onPause={pause} />
      )}

      {flash > 0 && screen === "play" && <div key={flash} className="anim-flash pointer-events-none absolute inset-0 bg-black" />}

      {screen === "loading" && <Loading error={error} />}
      {screen === "menu" && <Menu opts={opts} onChange={setOpts} onStart={start} best={best} touch={touch} />}
      {screen === "pause" && <Pause hud={hud} onResume={resume} onEnd={endSession} />}
      {screen === "result" && summary && <Results s={summary} onAgain={start} onMenu={toMenu} />}
    </main>
  );
}
