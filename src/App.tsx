import { useCallback, useEffect, useRef, useState } from "react";
import AdminPanel from "./components/AdminPanel";
import Hud from "./components/Hud";
import Menu, { type MenuOptions } from "./components/Menu";
import { Loading, Pause, Results } from "./components/Overlays";
import SettingsModal from "./components/SettingsModal";
import Workshop from "./components/Workshop";
import { Game } from "./game/Game";
import { loadProfile, loadSettings, saveProfile, saveSettings } from "./game/armory";
import { MISSIONS, loadCompletedMissions } from "./game/missions";
import type { GameSettings, HudState, PlayerProfile, ShotResult, Summary, Trophy } from "./game/types";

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
  const [opts, setOpts] = useState<MenuOptions>({
    assist: true,
    camMode: "selalu",
    gameMode: "hunt",
    mapId: "lembah",
    missionId: MISSIONS[0].id,
    timeOfDay: "pagi",
    weather: "cerah",
  });
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [completedMissions, setCompletedMissions] = useState<string[]>(() => loadCompletedMissions());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [workshopOpen, setWorkshopOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const adminOpenRef = useRef(false);
  adminOpenRef.current = adminOpen;
  const [best, setBest] = useState(0);
  const [touch, setTouch] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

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
          onPause: () => {
            if (!adminOpenRef.current) setScreen("pause");
          },
          onAdminToggle: () => {
            setAdminOpen((prev) => {
              const next = !prev;
              gameRef.current?.setAdminOpen(next);
              return next;
            });
          },
          onEnd: (s) => {
            setSummary(s);
            setBest(s.best);
            setProfile(loadProfile());
            setCompletedMissions(loadCompletedMissions());
            setSettingsOpen(false);
            setAdminOpen(false);
            setScreen("result");
          },
          onFlash: () => setFlash((f) => f + 1),
        });
        gameRef.current = game;
        game.applySettings(settingsRef.current);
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

  // Workshop punya WebGLRenderer sendiri: hentikan render game di belakangnya
  useEffect(() => {
    gameRef.current?.setSuspended(workshopOpen && screen === "menu");
  }, [workshopOpen, screen]);

  const handleProfileChange = useCallback((next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    gameRef.current?.applySettings(next);
  }, []);

  const start = useCallback(
    (override?: Partial<MenuOptions>) => {
      const merged = override ? { ...opts, ...override } : opts;
      setWorkshopOpen(false);
      setSettingsOpen(false);
      setAdminOpen(false);
      setToasts([]);
      setResult(null);
      setMessage(null);
      setSummary(null);
      gameRef.current?.start({ ...merged, loadout: profile.loadout });
      setScreen("play");
    },
    [opts, profile.loadout],
  );

  const resume = useCallback(() => {
    setSettingsOpen(false);
    setAdminOpen(false);
    gameRef.current?.resume();
    setScreen("play");
  }, []);

  const openAdminFromPause = useCallback(() => {
    setSettingsOpen(false);
    setAdminOpen(true);
    setScreen("play");
    gameRef.current?.resume();
    gameRef.current?.setAdminOpen(true);
  }, []);

  const closeAdmin = useCallback(() => {
    setAdminOpen(false);
    gameRef.current?.setAdminOpen(false);
  }, []);

  const endSession = useCallback(() => {
    setSettingsOpen(false);
    gameRef.current?.endSession();
  }, []);

  const toMenu = useCallback(() => {
    setSettingsOpen(false);
    setProfile(loadProfile());
    setCompletedMissions(loadCompletedMissions());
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
      {screen === "menu" && (
        <Menu
          opts={opts}
          onChange={setOpts}
          onStart={start}
          onPreviewMap={(id) => gameRef.current?.previewMap(id)}
          onPreviewEnvironment={(t, w) => gameRef.current?.previewEnvironment(t, w)}
          onOpenWorkshop={() => setWorkshopOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          profile={profile}
          completedMissions={completedMissions}
          best={best}
          touch={touch}
        />
      )}
      {screen === "pause" && (
        <Pause
          hud={hud}
          onResume={resume}
          onSettings={() => setSettingsOpen(true)}
          onAdmin={openAdminFromPause}
          onEnd={endSession}
        />
      )}
      {screen === "play" && adminOpen && gameRef.current && (
        <AdminPanel game={gameRef.current} onClose={closeAdmin} />
      )}
      {screen === "result" && summary && <Results s={summary} onAgain={start} onMenu={toMenu} />}

      {workshopOpen && screen === "menu" && (
        <Workshop
          profile={profile}
          onProfileChange={handleProfileChange}
          onClose={() => setWorkshopOpen(false)}
        />
      )}
      {settingsOpen && (screen === "menu" || screen === "pause") && (
        <SettingsModal
          settings={settings}
          onSettingsChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
