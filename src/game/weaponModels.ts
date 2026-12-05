import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { RifleId } from "./armory";

/** Bagian yang diekspor per senapan. Nama node di GLB: `<id>_<part>`. */
export type WeaponPart = "body" | "scope" | "mag" | "bipod" | "suppressor";

/** Senapan yang memakai model GLB (moncong ke -Z, alas senapan di y=0). */
export const WEAPON_MODEL_URLS: Partial<Record<RifleId, string>> = {
  vss: "/models/weapons/vss.glb",
  lr05: "/models/weapons/lr05.glb",
  mosin: "/models/weapons/mosin.glb",
};

const cache = new Map<RifleId, Map<WeaponPart, THREE.Mesh>>();
const listeners = new Set<() => void>();
let started = false;

const PARTS: WeaponPart[] = ["body", "scope", "mag", "bipod", "suppressor"];

function tuneMaterials(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      // Scene game tidak punya environment map: logam penuh akan tampak hitam.
      if (!m.map) {
        m.color.set("#3a424c");
        m.metalness = 0.6;
        m.roughness = 0.4;
      } else {
        m.metalness = Math.min(m.metalness, 0.6);
      }
    }
  });
}

/** Mulai memuat semua model senjata (aman dipanggil berkali-kali). */
export function loadWeaponModels() {
  if (started) return;
  started = true;
  const loader = new GLTFLoader();
  for (const [id, url] of Object.entries(WEAPON_MODEL_URLS) as [RifleId, string][]) {
    loader.load(
      url,
      (gltf) => {
        const parts = new Map<WeaponPart, THREE.Mesh>();
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const part = PARTS.find((p) => mesh.name === `${id}_${p}` || mesh.parent?.name === `${id}_${p}`);
          if (part) parts.set(part, mesh);
        });
        tuneMaterials(gltf.scene);
        if (parts.has("body")) {
          cache.set(id, parts);
          listeners.forEach((cb) => cb());
        } else {
          console.warn(`[weapons] ${url}: bagian "body" tidak ditemukan`);
        }
      },
      undefined,
      (err) => console.warn(`[weapons] gagal memuat ${url}`, err),
    );
  }
}

export function getWeaponParts(id: RifleId): Map<WeaponPart, THREE.Mesh> | undefined {
  return cache.get(id);
}

/** Dipanggil setiap kali satu model selesai dimuat. Mengembalikan fungsi unsubscribe. */
export function onWeaponModelsLoaded(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
