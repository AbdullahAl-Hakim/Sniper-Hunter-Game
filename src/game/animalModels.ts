import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

export interface ExternalAnimalRig {
  group: THREE.Group;
  localBox: THREE.Box3;
  update: (dt: number, state: "idle" | "walk" | "run" | "dead") => void;
  dispose: () => void;
}

interface ModelTemplate {
  scene: THREE.Group;
  clips: {
    idle: THREE.AnimationClip | null;
    walk: THREE.AnimationClip | null;
    run: THREE.AnimationClip | null;
  };
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotY: number;
  isSkinned: boolean;
}

const templates = new Map<string, ModelTemplate>();
let preloadStarted = false;
const readyListeners = new Set<() => void>();

function notifyReady() {
  readyListeners.forEach((fn) => fn());
}

function pickClip(clips: THREE.AnimationClip[], keywords: string[]): THREE.AnimationClip | null {
  for (const kw of keywords) {
    const found = clips.find((c) => c.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return null;
}

function computeFit(root: THREE.Object3D, targetLen: number) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const longestHoriz = Math.max(size.x, size.z, 0.01);
  const scale = targetLen / longestHoriz;
  const rotY = size.x > size.z * 1.15 ? -Math.PI / 2 : 0;
  // Rotate center by rotY so horizontal centering aligns exactly with (0, 0) hitbox origin
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const rx = center.x * cos + center.z * sin;
  const rz = -center.x * sin + center.z * cos;
  return {
    scale,
    offsetX: -rx * scale,
    offsetY: -box.min.y * scale,
    offsetZ: -rz * scale,
    rotY,
  };
}

export function isWolfModelReady(): boolean {
  return templates.has("wolf");
}

export function getLoadedModelFlags() {
  return {
    wolf: templates.has("wolf"),
    deer: templates.has("deer"),
    bear: templates.has("bear"),
  };
}

function loadWolf() {
  const texLoader = new THREE.TextureLoader();
  const loadTex = (url: string) => {
    const t = texLoader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const bodyMat = new THREE.MeshStandardMaterial({ map: loadTex("/models/wolf/Wolf_Body_1k.jpg"), roughness: 0.88, metalness: 0.04 });
  const furMat = new THREE.MeshStandardMaterial({
    map: loadTex("/models/wolf/Wolf_Fur.jpg"),
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ map: loadTex("/models/wolf/Wolf_Eyes_1.jpg"), roughness: 0.2, metalness: 0.1 });

  // wolf.glb: hasil konversi wolf.fbx (2,1 MB) → GLB + kompresi meshopt (~0,43 MB)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    "/models/wolf/wolf.glb",
    (gltf) => {
      const fbx = gltf.scene;
      fbx.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const name = `${mesh.name} ${Array.isArray(mesh.material) ? mesh.material.map((m) => m.name).join(" ") : (mesh.material?.name ?? "")}`.toLowerCase();
        mesh.material = name.includes("eye") ? eyeMat : name.includes("fur") ? furMat : bodyMat;
        mesh.frustumCulled = false;
      });
      const { scale, offsetX, offsetY, offsetZ, rotY } = computeFit(fbx, 1.45);
      const clips = gltf.animations ?? [];
      const runClip = pickClip(clips, ["run", "gallop"]) ?? clips[0] ?? null;
      const walkClip = pickClip(clips, ["walk", "creep"]) ?? runClip;
      const idleClip = pickClip(clips, ["idle", "sit"]) ?? walkClip;
      templates.set("wolf", {
        scene: fbx,
        clips: { idle: idleClip, walk: walkClip, run: runClip },
        scale,
        offsetX,
        offsetY,
        offsetZ,
        rotY,
        isSkinned: true,
      });
      notifyReady();
    },
    undefined,
    (err) => console.warn("Gagal memuat wolf.glb:", err),
  );
}

function loadGlbAnimal(key: "deer" | "bear", url: string, targetLen: number) {
  new GLTFLoader().load(
    url,
    (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
      });
      const { scale, offsetX, offsetY, offsetZ, rotY } = computeFit(root, targetLen);
      const clips = gltf.animations ?? [];
      const runClip = pickClip(clips, ["run", "gallop"]) ?? clips[0] ?? null;
      const walkClip = pickClip(clips, ["walk"]) ?? runClip;
      const idleClip = pickClip(clips, ["idle"]) ?? walkClip;
      templates.set(key, {
        scene: root,
        clips: { idle: idleClip, walk: walkClip, run: runClip },
        scale,
        offsetX,
        offsetY,
        offsetZ,
        rotY,
        isSkinned: clips.length > 0,
      });
      notifyReady();
    },
    undefined,
    (err) => console.warn(`Gagal memuat ${url}:`, err),
  );
}

export function preloadAnimalModels(onReady?: () => void) {
  if (onReady) readyListeners.add(onReady);
  if (preloadStarted) {
    if (templates.size > 0) onReady?.();
    return;
  }
  preloadStarted = true;
  loadWolf();
  loadGlbAnimal("deer", "/models/deer/deer.glb", 1.75);
  loadGlbAnimal("bear", "/models/bear/bear.glb", 2.15);
}

function speciesToKey(speciesId: string): string | null {
  if (speciesId === "serigala") return "wolf";
  if (speciesId === "rusa_jantan" || speciesId === "rusa_betina") return "deer";
  if (speciesId === "beruang") return "bear";
  return null;
}

export function createExternalAnimalRig(speciesId: string): ExternalAnimalRig | null {
  const key = speciesToKey(speciesId);
  if (!key) return null;
  const tpl = templates.get(key);
  if (!tpl) return null;

  const wrapper = new THREE.Group();
  const cloned = cloneSkeleton(tpl.scene) as THREE.Group;
  cloned.scale.setScalar(tpl.scale);
  cloned.position.set(tpl.offsetX, tpl.offsetY, tpl.offsetZ);
  cloned.rotation.y = tpl.rotY;
  wrapper.add(cloned);
  wrapper.updateMatrixWorld(true);
  const localBox = new THREE.Box3().setFromObject(wrapper);

  // Skinned animated rig (Wolf FBX)
  if (tpl.isSkinned) {
    const mixer = new THREE.AnimationMixer(cloned);
    const actions: Record<"idle" | "walk" | "run", THREE.AnimationAction | null> = {
      idle: tpl.clips.idle ? mixer.clipAction(tpl.clips.idle) : null,
      walk: tpl.clips.walk ? mixer.clipAction(tpl.clips.walk) : null,
      run: tpl.clips.run ? mixer.clipAction(tpl.clips.run) : null,
    };
    let curState: "idle" | "walk" | "run" | "dead" = "idle";
    let curAction: THREE.AnimationAction | null = actions.idle;
    if (curAction) {
      curAction.play();
      curAction.timeScale = 0.65;
    }
    return {
      group: wrapper,
      localBox,
      update: (dt, state) => {
        if (state === "dead") {
          if (curAction) curAction.paused = true;
          return;
        }
        if (state !== curState) {
          curState = state;
          const next = actions[state] ?? actions.walk ?? actions.idle;
          if (next && next !== curAction) {
            next.reset().fadeIn(0.2).play();
            if (curAction) curAction.fadeOut(0.2);
            curAction = next;
          }
        }
        if (curAction) {
          curAction.paused = false;
          curAction.timeScale = state === "run" ? 1.55 : state === "walk" ? 1.0 : 0.45;
        }
        mixer.update(dt);
      },
      dispose: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(cloned);
      },
    };
  }

  // Static GLB mesh (Deer / Bear): subtle procedural gait bob & gallop pitch
  let phase = Math.random() * Math.PI * 2;
  return {
    group: wrapper,
    localBox,
    update: (dt, state) => {
      if (state === "dead") {
        cloned.position.y = tpl.offsetY;
        cloned.rotation.x = 0;
        cloned.rotation.z = 0;
        return;
      }
      if (state === "run") {
        phase += dt * 13;
        cloned.position.y = tpl.offsetY + Math.abs(Math.sin(phase)) * 0.14;
        cloned.rotation.x = Math.sin(phase + 0.5) * 0.08;
        cloned.rotation.z = Math.cos(phase * 0.5) * 0.03;
      } else if (state === "walk") {
        phase += dt * 6.5;
        cloned.position.y = tpl.offsetY + Math.abs(Math.sin(phase)) * 0.045;
        cloned.rotation.x = Math.sin(phase) * 0.025;
        cloned.rotation.z = Math.cos(phase * 0.5) * 0.02;
      } else {
        phase += dt * 1.4;
        cloned.position.y = tpl.offsetY + Math.sin(phase) * 0.008;
        cloned.rotation.x = 0;
        cloned.rotation.z = 0;
      }
    },
    dispose: () => {
      /* shared template geometries/materials stay alive */
    },
  };
}
