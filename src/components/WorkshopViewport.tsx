import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AttachmentSlot, Loadout } from "../game/types";
import { buildWorkbenchRifle, type BuiltWorkbenchRifle } from "../game/workbenchRifle";
import { onWeaponModelsLoaded } from "../game/weaponModels";

interface Props {
  loadout: Loadout;
  selectedSlot: AttachmentSlot;
  explodedMode: boolean;
  xrayMode: boolean;
  showCallouts: boolean;
  suppressed: boolean;
  recoilMult: number;
  fireSignal: number;
  boltSignal: number;
  resetCamSignal: number;
  focusSlotSignal: number;
  onSelectSlot: (slot: AttachmentSlot) => void;
}

const SLOTS: { id: AttachmentSlot; label: string; dx: number; dy: number }[] = [
  { id: "optic", label: "TEROPONG", dx: -36, dy: -74 },
  { id: "muzzle", label: "MONCONG", dx: 48, dy: -56 },
  { id: "magazine", label: "MAGASIN", dx: -44, dy: 72 },
  { id: "underbarrel", label: "PENYANGGA", dx: 48, dy: 68 },
];

const DEFAULT_CAM_POS = new THREE.Vector3(0.05, 0.28, 2.75);
const DEFAULT_CAM_TGT = new THREE.Vector3(0.05, 0.02, 0);

interface Shell {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  age: number;
}

function makeFlashSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,240,1)");
  g.addColorStop(0.28, "rgba(255,200,110,0.9)");
  g.addColorStop(0.62, "rgba(255,106,31,0.35)");
  g.addColorStop(1, "rgba(255,80,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const s = new THREE.Sprite(mat);
  s.visible = false;
  return { sprite: s, tex, mat };
}

export default function WorkshopViewport({
  loadout,
  selectedSlot,
  explodedMode,
  xrayMode,
  showCallouts,
  suppressed,
  recoilMult,
  fireSignal,
  boltSignal,
  resetCamSignal,
  focusSlotSignal,
  onSelectSlot,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lineRefs = useRef<Record<string, SVGLineElement | null>>({});
  const dotRefs = useRef<Record<string, SVGCircleElement | null>>({});

  const simRef = useRef({
    exploded: 0,
    explodedTarget: 0,
    xray: false,
    showCallouts: true,
    suppressed: false,
    recoilMult: 1,
    slotSwap: { muzzle: 0, optic: 0, underbarrel: 0, magazine: 0 } as Record<AttachmentSlot, number>,
    recoilX: 0,
    recoilPitch: 0,
    boltAnim: 0,
    flashT: 0,
    autoGlide: false,
    camPosTarget: DEFAULT_CAM_POS.clone(),
    camLookTarget: DEFAULT_CAM_TGT.clone(),
  });

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    holder: THREE.Group;
    rig: BuiltWorkbenchRifle | null;
    origMats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
    xrayMat: THREE.MeshPhysicalMaterial;
    cadLines: Record<AttachmentSlot, THREE.Line>;
    muzzleLight: THREE.PointLight;
    flashSprite: THREE.Sprite;
    shellGeo: THREE.CylinderGeometry;
    shellMat: THREE.MeshStandardMaterial;
    shells: Shell[];
  } | null>(null);

  const prevLoadoutRef = useRef<Loadout>(loadout);
  const [modelsTick, setModelsTick] = useState(0);
  useEffect(() => onWeaponModelsLoaded(() => setModelsTick((n) => n + 1)), []);

  // Sync scalar props
  useEffect(() => {
    simRef.current.explodedTarget = explodedMode ? 1 : 0;
  }, [explodedMode]);

  useEffect(() => {
    simRef.current.showCallouts = showCallouts;
  }, [showCallouts]);

  useEffect(() => {
    simRef.current.suppressed = suppressed;
    simRef.current.recoilMult = recoilMult;
  }, [suppressed, recoilMult]);

  // Apply X-Ray material toggle (only outer shell meshes turn translucent cyan; bolt, spring & cartridges stay solid!)
  useEffect(() => {
    simRef.current.xray = xrayMode;
    const ctx = sceneRef.current;
    if (!ctx || !ctx.rig) return;
    for (const m of ctx.rig.shellMeshes) {
      if (xrayMode) {
        m.material = ctx.xrayMat;
      } else {
        const orig = ctx.origMats.get(m);
        if (orig) m.material = orig;
      }
    }
  }, [xrayMode]);

  // Trigger Bolt Rack
  useEffect(() => {
    if (boltSignal === 0) return;
    simRef.current.boltAnim = 1;
  }, [boltSignal]);

  // Trigger Test Fire
  useEffect(() => {
    if (fireSignal === 0) return;
    const sim = simRef.current;
    const ctx = sceneRef.current;
    sim.recoilX = 0.14 * sim.recoilMult;
    sim.recoilPitch = 0.08 * sim.recoilMult;
    sim.flashT = 1;
    sim.boltAnim = 1;
    if (ctx && ctx.rig) {
      const shell = new THREE.Mesh(ctx.shellGeo, ctx.shellMat);
      const port = ctx.rig.ejectPort.clone().add(ctx.rig.root.position);
      shell.position.copy(port);
      shell.rotation.set(Math.random(), Math.random(), Math.random());
      ctx.scene.add(shell);
      ctx.shells.push({
        mesh: shell,
        vel: new THREE.Vector3(-0.35 + (Math.random() - 0.5) * 0.2, 1.35 + Math.random() * 0.4, 1.2 + Math.random() * 0.4),
        rot: new THREE.Vector3(8 + Math.random() * 8, 6 + Math.random() * 8, 10 + Math.random() * 8),
        age: 0,
      });
    }
  }, [fireSignal]);

  // Reset Camera
  useEffect(() => {
    if (resetCamSignal === 0) return;
    simRef.current.camPosTarget.copy(DEFAULT_CAM_POS);
    simRef.current.camLookTarget.copy(DEFAULT_CAM_TGT);
    simRef.current.autoGlide = true;
  }, [resetCamSignal]);

  // Focus Camera on Selected Slot
  useEffect(() => {
    if (focusSlotSignal === 0) return;
    const ctx = sceneRef.current;
    if (!ctx || !ctx.rig) return;
    const slotRig = ctx.rig.slots[selectedSlot];
    simRef.current.camPosTarget.copy(slotRig.focusPos);
    simRef.current.camLookTarget.copy(slotRig.focusTarget);
    simRef.current.autoGlide = true;
  }, [focusSlotSignal, selectedSlot]);

  // Rebuild rifle when loadout changes (with smooth slide-in animation for swapped slot!)
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const prev = prevLoadoutRef.current;
    const swap = simRef.current.slotSwap;
    if (prev.muzzle !== loadout.muzzle) swap.muzzle = 1;
    if (prev.optic !== loadout.optic) swap.optic = 1;
    if (prev.underbarrel !== loadout.underbarrel) swap.underbarrel = 1;
    if (prev.magazine !== loadout.magazine) swap.magazine = 1;
    if (prev.rifle !== loadout.rifle) {
      swap.muzzle = swap.optic = swap.underbarrel = swap.magazine = 0.65;
    }
    prevLoadoutRef.current = loadout;

    if (ctx.rig) {
      ctx.holder.remove(ctx.rig.root);
      ctx.rig.dispose();
    }
    ctx.origMats.clear();
    const rig = buildWorkbenchRifle(loadout);
    for (const m of rig.shellMeshes) {
      ctx.origMats.set(m, m.material);
      if (simRef.current.xray) m.material = ctx.xrayMat;
    }
    ctx.holder.add(rig.root);
    ctx.rig = rig;
  }, [loadout, modelsTick]);

  // Main Three.js setup & 60fps loop
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: !coarse, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b0f0a");
    scene.fog = new THREE.Fog("#0b0f0a", 6, 15);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 40);
    camera.position.copy(DEFAULT_CAM_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.copy(DEFAULT_CAM_TGT);
    controls.minDistance = 1.0;
    controls.maxDistance = 5.2;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.addEventListener("start", () => {
      simRef.current.autoGlide = false;
    });

    // Studio lighting
    const keyLight = new THREE.DirectionalLight("#fff1dc", 2.2);
    keyLight.position.set(3, 5, 4);
    const rimLight = new THREE.DirectionalLight("#7cb5d6", 1.1);
    rimLight.position.set(-4, 2, -3);
    const warmFill = new THREE.PointLight("#ff7b2e", 0.9, 8);
    warmFill.position.set(1.5, -1.2, 2);
    scene.add(keyLight, rimLight, warmFill);

    // Subtle tactical workbench grid below rifle
    const grid = new THREE.GridHelper(10, 28, "#2c3829", "#171e16");
    grid.position.y = -0.62;
    scene.add(grid);

    const holder = new THREE.Group();
    scene.add(holder);

    const xrayMat = new THREE.MeshPhysicalMaterial({
      color: "#00e5ff",
      emissive: "#0284c7",
      emissiveIntensity: 0.28,
      metalness: 0.2,
      roughness: 0.15,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });

    // Dashed CAD lines for exploded view
    const cadMat = new THREE.LineDashedMaterial({
      color: "#ff6a1f",
      dashSize: 0.03,
      gapSize: 0.02,
      transparent: true,
      opacity: 0.65,
    });
    const cadLines = {} as Record<AttachmentSlot, THREE.Line>;
    for (const s of SLOTS) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, cadMat);
      line.visible = false;
      holder.add(line);
      cadLines[s.id] = line;
    }

    const muzzleLight = new THREE.PointLight("#ff9c40", 0, 5);
    holder.add(muzzleLight);
    const flash = makeFlashSprite();
    holder.add(flash.sprite);

    const shellGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.052, 10);
    const shellMat = new THREE.MeshStandardMaterial({ color: "#d4a94c", metalness: 0.85, roughness: 0.25 });

    const rig = buildWorkbenchRifle(loadout);
    const origMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    for (const m of rig.shellMeshes) {
      origMats.set(m, m.material);
    }
    holder.add(rig.root);

    sceneRef.current = {
      scene,
      camera,
      holder,
      rig,
      origMats,
      xrayMat,
      cadLines,
      muzzleLight,
      flashSprite: flash.sprite,
      shellGeo,
      shellMat,
      shells: [],
    };

    const resize = () => {
      const w = el.clientWidth || window.innerWidth;
      const h = el.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);

    const _v = new THREE.Vector3();
    const _world = new THREE.Vector3();
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      const sim = simRef.current;
      const ctx = sceneRef.current;
      if (!ctx || !ctx.rig) return;

      // Smooth camera glide when focusing slot or resetting
      if (sim.autoGlide) {
        const k = 1 - Math.exp(-7 * dt);
        camera.position.lerp(sim.camPosTarget, k);
        controls.target.lerp(sim.camLookTarget, k);
        if (camera.position.distanceTo(sim.camPosTarget) < 0.01) sim.autoGlide = false;
      }
      controls.update();

      // Exploded & swap slide-in animation
      sim.exploded += (sim.explodedTarget - sim.exploded) * (1 - Math.exp(-8 * dt));
      for (const s of SLOTS) {
        const id = s.id;
        sim.slotSwap[id] *= Math.exp(-9 * dt);
        if (sim.slotSwap[id] < 0.002) sim.slotSwap[id] = 0;
        const sr = ctx.rig.slots[id];
        const factor = Math.max(sim.exploded, sim.slotSwap[id] * 0.75);
        sr.group.position.copy(sr.basePos).addScaledVector(sr.explodeOffset, factor);

        // Update CAD leader line
        const cad = ctx.cadLines[id];
        if (factor > 0.03) {
          cad.visible = true;
          const posAttr = cad.geometry.attributes.position as THREE.BufferAttribute;
          const p0 = _v.copy(sr.basePos).add(ctx.rig.root.position);
          const p1 = _world.copy(sr.group.position).add(ctx.rig.root.position);
          posAttr.setXYZ(0, p0.x, p0.y, p0.z);
          posAttr.setXYZ(1, p1.x, p1.y, p1.z);
          posAttr.needsUpdate = true;
          cad.computeLineDistances();
        } else {
          cad.visible = false;
        }
      }

      // Recoil recovery
      sim.recoilX *= Math.exp(-10 * dt);
      sim.recoilPitch *= Math.exp(-9 * dt);
      holder.position.x = -sim.recoilX;
      holder.rotation.z = sim.recoilPitch;

      // Bolt cycle animation
      if (sim.boltAnim > 0) {
        sim.boltAnim = Math.max(0, sim.boltAnim - dt * 1.45);
        const phase = 1 - sim.boltAnim;
        // 0..0.2 lift handle, 0.2..0.55 pull back, 0.55..0.85 push forward, 0.85..1 lock down
        const lift = phase < 0.2 ? phase / 0.2 : phase > 0.85 ? (1 - phase) / 0.15 : 1;
        const pull =
          phase < 0.2 ? 0 : phase < 0.55 ? (phase - 0.2) / 0.35 : phase < 0.85 ? 1 - (phase - 0.55) / 0.3 : 0;
        ctx.rig.boltGroup.rotation.x = -lift * 1.1;
        ctx.rig.boltGroup.position.x = ctx.rig.boltBaseX - pull * 0.16;
      } else {
        ctx.rig.boltGroup.rotation.x = 0;
        ctx.rig.boltGroup.position.x = ctx.rig.boltBaseX;
      }

      // Muzzle flash
      if (sim.flashT > 0) {
        sim.flashT = Math.max(0, sim.flashT - dt * 9);
        const tip = ctx.rig.muzzleTip.clone().add(ctx.rig.root.position);
        ctx.muzzleLight.position.copy(tip);
        ctx.muzzleLight.intensity = sim.flashT * (sim.suppressed ? 1.5 : 8);
        ctx.flashSprite.position.copy(tip);
        ctx.flashSprite.visible = sim.flashT > 0.05;
        const sc = (sim.suppressed ? 0.16 : 0.48) * (0.6 + (1 - sim.flashT) * 0.7);
        ctx.flashSprite.scale.setScalar(sc);
        (ctx.flashSprite.material as THREE.SpriteMaterial).opacity = sim.flashT * (sim.suppressed ? 0.35 : 0.95);
      } else {
        ctx.muzzleLight.intensity = 0;
        ctx.flashSprite.visible = false;
      }

      // Ejected brass shells
      for (let i = ctx.shells.length - 1; i >= 0; i--) {
        const sh = ctx.shells[i];
        sh.age += dt;
        sh.vel.y -= 9.8 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rot.x * dt;
        sh.mesh.rotation.y += sh.rot.y * dt;
        sh.mesh.rotation.z += sh.rot.z * dt;
        if (sh.mesh.position.y < -0.6) {
          sh.mesh.position.y = -0.6;
          sh.vel.y *= -0.35;
          sh.vel.x *= 0.6;
          sh.vel.z *= 0.6;
        }
        if (sh.age > 2.4) {
          ctx.scene.remove(sh.mesh);
          ctx.shells.splice(i, 1);
        }
      }

      // Project 3D Callout Pins into 2D screen space
      const w = el.clientWidth;
      const h = el.clientHeight;
      for (const s of SLOTS) {
        const btn = pinRefs.current[s.id];
        const line = lineRefs.current[s.id];
        const dot = dotRefs.current[s.id];
        if (!btn || !line || !dot) continue;
        if (!sim.showCallouts) {
          btn.style.opacity = "0";
          btn.style.pointerEvents = "none";
          line.style.opacity = "0";
          dot.style.opacity = "0";
          continue;
        }
        const sr = ctx.rig.slots[s.id];
        _world.copy(sr.pinLocal).addScaledVector(sr.explodeOffset, sim.exploded);
        ctx.rig.root.localToWorld(_world);
        _world.project(camera);
        if (_world.z > 1) {
          btn.style.opacity = "0";
          line.style.opacity = "0";
          dot.style.opacity = "0";
          continue;
        }
        const sx = (_world.x * 0.5 + 0.5) * w;
        const sy = (-_world.y * 0.5 + 0.5) * h;
        const px = Math.min(w - 76, Math.max(76, sx + s.dx));
        const py = Math.min(h - 190, Math.max(78, sy + s.dy));
        btn.style.opacity = "1";
        btn.style.pointerEvents = "auto";
        btn.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`;
        line.style.opacity = "1";
        line.setAttribute("x1", String(sx));
        line.setAttribute("y1", String(sy));
        line.setAttribute("x2", String(px));
        line.setAttribute("y2", String(py));
        dot.style.opacity = "1";
        dot.setAttribute("cx", String(sx));
        dot.setAttribute("cy", String(sy));
      }

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      controls.dispose();
      if (sceneRef.current?.rig) sceneRef.current.rig.dispose();
      xrayMat.dispose();
      cadMat.dispose();
      Object.values(cadLines).forEach((l) => l.geometry.dispose());
      flash.tex.dispose();
      flash.mat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      envRT.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* SVG Leader Lines */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        {SLOTS.map((s) => {
          const active = selectedSlot === s.id;
          return (
            <g key={s.id}>
              <line
                ref={(el) => {
                  lineRefs.current[s.id] = el;
                }}
                stroke={active ? "#ff6a1f" : "rgba(236,229,208,0.45)"}
                strokeWidth={active ? 1.6 : 1}
                strokeDasharray={active ? undefined : "3 3"}
              />
              <circle
                ref={(el) => {
                  dotRefs.current[s.id] = el;
                }}
                r={active ? 4 : 3}
                fill={active ? "#ff6a1f" : "#ece5d0"}
              />
            </g>
          );
        })}
      </svg>

      {/* Interactive 3D Pin Buttons */}
      {SLOTS.map((s) => {
        const active = selectedSlot === s.id;
        return (
          <button
            key={s.id}
            ref={(el) => {
              pinRefs.current[s.id] = el;
            }}
            type="button"
            onClick={() => onSelectSlot(s.id)}
            className={`absolute left-0 top-0 z-10 border px-2.5 py-1 font-data text-[10px] font-bold tracking-[0.2em] uppercase backdrop-blur-md transition-colors ${
              active
                ? "border-blaze bg-blaze text-ink shadow-[0_0_16px_rgba(255,106,31,0.5)]"
                : "border-bone/35 bg-ink/80 text-bone hover:border-blaze hover:text-blaze"
            }`}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
