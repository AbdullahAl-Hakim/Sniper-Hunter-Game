import * as THREE from "three";
import { RIFLES } from "./armory";
import type { AttachmentSlot, Loadout } from "./types";
import { getWeaponParts, type WeaponPart } from "./weaponModels";
import type { BuiltWorkbenchRifle, SlotRig } from "./workbenchRifle";

/** Model GLB: moncong -Z. Rig Bengkel: moncong +X. */
const MODEL_ROT_Y = -Math.PI / 2;
/** Samakan ukuran dengan senapan prosedural (±1.5 satuan). */
const SCALE = 1.25;

/**
 * Membangun senapan dari model GLB dengan antarmuka yang sama seperti
 * `buildWorkbenchRifle`. Bagian yang ada di GLB (scope, magasin, bipod,
 * peredam) dipasang sebagai aksesori terpisah; sisanya memakai bentuk sederhana.
 * Mengembalikan null bila model belum selesai dimuat.
 */
export function buildGlbRifle(loadout: Loadout): BuiltWorkbenchRifle | null {
  const parts = getWeaponParts(loadout.rifle);
  const bodySrc = parts?.get("body");
  if (!parts || !bodySrc) return null;

  const spec = RIFLES[loadout.rifle];
  const integralMuzzle = Boolean(spec.fixedMuzzle);
  const muzzleId = spec.fixedMuzzle ?? loadout.muzzle;

  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const shellMeshes: THREE.Mesh[] = [];

  // Geser vertikal supaya badan senapan berpusat di y=0.
  const bodyBoxLocal = new THREE.Box3().setFromObject(bodySrc);
  const yOff = -((bodyBoxLocal.min.y + bodyBoxLocal.max.y) / 2) * SCALE;

  const makeWrap = () => {
    const w = new THREE.Group();
    w.rotation.y = MODEL_ROT_Y;
    w.scale.setScalar(SCALE);
    w.position.y = yOff;
    return w;
  };

  const regShell = (o: THREE.Object3D) => {
    o.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) shellMeshes.push(c as THREE.Mesh);
    });
  };

  const addSlotGroup = (obj: THREE.Object3D | null) => {
    const g = new THREE.Group();
    root.add(g);
    if (obj) {
      const w = makeWrap();
      w.add(obj);
      g.add(w);
      regShell(obj);
    }
    return g;
  };

  const part = (p: WeaponPart) => parts.get(p)?.clone();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const trackMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);
  const steel = trackMat(new THREE.MeshStandardMaterial({ color: "#2b323b", metalness: 0.6, roughness: 0.4 }));
  /** Silinder sederhana sepanjang +X, mulai dari titik asal. */
  const makeCan = (radius: number, len: number) => {
    const geo = trackGeo(new THREE.CylinderGeometry(radius, radius, len, 16));
    geo.rotateZ(-Math.PI / 2);
    geo.translate(len / 2, 0, 0);
    return new THREE.Mesh(geo, steel);
  };

  // ── Badan
  const bodyGroup = addSlotGroup(bodySrc.clone());
  root.updateMatrixWorld(true);
  const bodyBox = new THREE.Box3().setFromObject(bodyGroup);

  const boxOf = (o: THREE.Object3D | null, fallback: THREE.Box3) => {
    if (!o) return fallback;
    o.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(o);
  };

  // Tinggi laras di ujung moncong (rata-rata sumbu vertikal titik ujung).
  const endHeight = (o: THREE.Object3D, tipX: number) => {
    let lo = Infinity;
    let hi = -Infinity;
    const v = new THREE.Vector3();
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (v.x > tipX - 0.03) {
          lo = Math.min(lo, v.y);
          hi = Math.max(hi, v.y);
        }
      }
    });
    return Number.isFinite(lo) ? (lo + hi) / 2 : 0.04;
  };

  // ── Slot 1: moncong
  const bodyTipX = bodyBox.max.x;
  const barrelY = endHeight(bodyGroup, bodyTipX);
  let muzzleModel: THREE.Object3D | null = null;
  let muzzleFallback: THREE.Object3D | null = null;
  if (!integralMuzzle) {
    if (muzzleId === "suppressor") {
      muzzleModel = part("suppressor") ?? null;
      if (!muzzleModel) muzzleFallback = makeCan(0.032, 0.3);
    } else if (muzzleId === "brake") {
      muzzleFallback = makeCan(0.027, 0.1);
    }
  }
  const muzzleGroup = addSlotGroup(muzzleModel);
  if (muzzleFallback) {
    muzzleFallback.position.set(bodyTipX, barrelY, 0);
    muzzleGroup.add(muzzleFallback);
    regShell(muzzleFallback);
  }
  root.updateMatrixWorld(true);
  const muzzleAdded = muzzleModel ?? muzzleFallback;
  const tipX = muzzleAdded ? boxOf(muzzleGroup, bodyBox).max.x : bodyTipX;

  // ── Slot 2: teropong
  const opticObj = part("scope") ?? null;
  const opticGroup = addSlotGroup(opticObj);

  // ── Slot 3: bawah laras
  let underObj: THREE.Object3D | null = null;
  let underFallback: THREE.Object3D | null = null;
  if (loadout.underbarrel === "bipod") {
    underObj = part("bipod") ?? null;
    if (!underObj) {
      underFallback = new THREE.Group();
      for (const side of [-1, 1]) {
        const geo = trackGeo(new THREE.CylinderGeometry(0.008, 0.007, 0.3, 8));
        const leg = new THREE.Mesh(geo, steel);
        leg.position.set(0, -0.15, side * 0.045);
        leg.rotation.x = -side * 0.3;
        underFallback.add(leg);
      }
      underFallback.position.set(bodyTipX - 0.4, barrelY - 0.03, 0);
    }
  }
  const underGroup = addSlotGroup(underObj);
  if (underFallback) {
    underGroup.add(underFallback);
    regShell(underFallback);
  }

  // ── Slot 4: magasin (diperpanjang = diregangkan ke bawah dari bagian atas)
  let magObj: THREE.Object3D | null = null;
  const magSrc = part("mag");
  if (magSrc) {
    const mb = new THREE.Box3().setFromObject(magSrc);
    const pivot = new THREE.Group();
    pivot.position.set((mb.min.x + mb.max.x) / 2, mb.max.y, (mb.min.z + mb.max.z) / 2);
    magSrc.position.sub(pivot.position);
    pivot.add(magSrc);
    if (loadout.magazine === "ext") pivot.scale.y = 1.4;
    magObj = pivot;
  }
  const magGroup = addSlotGroup(magObj);

  root.updateMatrixWorld(true);
  const opticBox = boxOf(opticObj ? opticGroup : null, bodyBox);
  const underBox = boxOf(underObj ? underGroup : underFallback, new THREE.Box3(
    new THREE.Vector3(bodyBox.max.x - 0.5, bodyBox.min.y, -0.03),
    new THREE.Vector3(bodyBox.max.x - 0.3, bodyBox.min.y + 0.1, 0.03),
  ));
  const magBox = boxOf(magObj ? magGroup : null, bodyBox);
  const c = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());

  const zero = new THREE.Vector3();
  const mk = (
    group: THREE.Group,
    pin: THREE.Vector3,
    explode: THREE.Vector3,
    focusPos: THREE.Vector3,
    focusTarget: THREE.Vector3,
  ): SlotRig => ({
    group,
    basePos: zero.clone(),
    explodeOffset: explode,
    pinLocal: pin,
    focusPos,
    focusTarget,
  });

  const mc = new THREE.Vector3(tipX - 0.08, barrelY, 0);
  const oc = c(opticBox);
  const uc = c(underBox);
  const gc = c(magBox);
  const slots: Record<AttachmentSlot, SlotRig> = {
    muzzle: mk(muzzleGroup, mc, new THREE.Vector3(0.38, 0, 0), new THREE.Vector3(tipX - 0.1, barrelY + 0.2, 1.35), new THREE.Vector3(tipX - 0.12, barrelY, 0)),
    optic: mk(opticGroup, oc.clone(), new THREE.Vector3(0, 0.34, 0), new THREE.Vector3(oc.x, oc.y + 0.15, 1.45), oc.clone()),
    underbarrel: mk(underGroup, uc.clone(), new THREE.Vector3(0, -0.32, 0), new THREE.Vector3(uc.x, uc.y + 0.1, 1.45), uc.clone()),
    magazine: mk(magGroup, gc.clone(), new THREE.Vector3(0, -0.36, 0), new THREE.Vector3(gc.x, gc.y, 1.35), gc.clone()),
  };

  const boltGroup = new THREE.Group();
  root.add(boltGroup);

  return {
    root,
    boltGroup,
    boltBaseX: 0,
    shellMeshes,
    slots,
    muzzleTip: new THREE.Vector3(tipX + 0.04, barrelY, 0),
    ejectPort: new THREE.Vector3(-0.05, barrelY, 0.05),
    // Geometri dan material GLB dipakai bersama (cache), jadi tidak di-dispose di sini.
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
