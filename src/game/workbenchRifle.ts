import * as THREE from "three";
import type { AttachmentSlot, Loadout } from "./types";
import { RIFLES } from "./armory";
import { buildGlbRifle } from "./glbRifle";

export interface SlotRig {
  group: THREE.Group;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  pinLocal: THREE.Vector3;
  focusPos: THREE.Vector3;
  focusTarget: THREE.Vector3;
}

export interface BuiltWorkbenchRifle {
  root: THREE.Group;
  boltGroup: THREE.Group;
  boltBaseX: number;
  /** Outer shell meshes that turn translucent cyan in X-Ray mode (internals stay opaque). */
  shellMeshes: THREE.Mesh[];
  slots: Record<AttachmentSlot, SlotRig>;
  muzzleTip: THREE.Vector3;
  ejectPort: THREE.Vector3;
  dispose: () => void;
}

function createExtrudedProfile(
  points: [number, number][],
  depth: number,
  bevelSize = 0.007,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createHelicalSpring(
  startX: number,
  endX: number,
  yCenter: number,
  zCenter: number,
  radius: number,
  turns: number,
  tubeR: number,
  mat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const samples = turns * 12;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = THREE.MathUtils.lerp(startX, endX, t);
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(x, yCenter + Math.sin(a) * radius, zCenter + Math.cos(a) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, samples, tubeR, 6, false)), mat);
}

function createSniperCartridge(
  brass: THREE.Material,
  copper: THREE.Material,
  scale: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.0125, 0.085, 12).rotateZ(-Math.PI / 2)), brass);
  const rim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.008, 12).rotateZ(-Math.PI / 2)), brass);
  rim.position.x = -0.045;
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.011, 0.018, 12).rotateZ(-Math.PI / 2)), brass);
  neck.position.x = 0.051;
  const tip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.008, 0.048, 12).rotateZ(-Math.PI / 2)), copper);
  tip.position.x = 0.084;
  g.add(body, rim, neck, tip);
  g.scale.setScalar(scale);
  return g;
}

export function buildWorkbenchRifle(loadout: Loadout): BuiltWorkbenchRifle {
  // Senapan bermodel GLB; bila model belum selesai dimuat, jatuh ke rig prosedural.
  if (RIFLES[loadout.rifle]?.glb) {
    const glb = buildGlbRifle(loadout);
    if (glb) return glb;
  }
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const shellMeshes: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const regShell = (m: THREE.Mesh) => {
    shellMeshes.push(m);
    return m;
  };

  const is338 = loadout.rifle === "338";
  const is243 = loadout.rifle === "243";
  const barrelLen = is243 ? 1.04 : is338 ? 1.36 : 1.16;
  const barrelR0 = is338 ? 0.036 : is243 ? 0.027 : 0.031;
  const barrelR1 = is338 ? 0.028 : is243 ? 0.02 : 0.024;
  const cartScale = is338 ? 1.25 : is243 ? 0.88 : 1.0;

  // ── PBR Materials (inspired by weapon assembly studio)
  const receiverSteel = trackMat(new THREE.MeshStandardMaterial({ color: "#2b323b", metalness: 0.86, roughness: 0.28 }));
  const darkMetal = trackMat(new THREE.MeshStandardMaterial({ color: "#1a1f26", metalness: 0.78, roughness: 0.38 }));
  const barrelSteel = trackMat(new THREE.MeshStandardMaterial({ color: "#252b34", metalness: 0.92, roughness: 0.22 }));
  const accentMetal = trackMat(new THREE.MeshStandardMaterial({ color: "#4b5563", metalness: 0.88, roughness: 0.24 }));
  const chromeBolt = trackMat(new THREE.MeshStandardMaterial({ color: "#cfd8e3", metalness: 0.96, roughness: 0.14 }));
  const stockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: is243 ? "#865432" : is338 ? "#343d36" : "#623a21",
      metalness: is338 ? 0.22 : 0.06,
      roughness: is338 ? 0.68 : 0.58,
    }),
  );
  const polymerDark = trackMat(new THREE.MeshStandardMaterial({ color: "#14171c", metalness: 0.12, roughness: 0.82 }));
  const brass = trackMat(new THREE.MeshStandardMaterial({ color: "#eab308", metalness: 0.94, roughness: 0.19 }));
  const copper = trackMat(new THREE.MeshStandardMaterial({ color: "#c26d3a", metalness: 0.9, roughness: 0.24 }));
  const opticGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: "#38bdf8",
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  );
  const windowPoly = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: "#94a3b8",
      metalness: 0.05,
      roughness: 0.14,
      transparent: true,
      opacity: 0.3,
    }),
  );
  const emissiveOrange = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#ff6a1f",
      emissive: "#ff6a1f",
      emissiveIntensity: 1.6,
      roughness: 0.25,
    }),
  );

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z = 0,
    isShell = true,
  ) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    parent.add(m);
    if (isShell) regShell(m);
    return m;
  };

  const addCylX = (
    parent: THREE.Object3D,
    rLeft: number,
    rRight: number,
    len: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z = 0,
    segs = 22,
    isShell = true,
  ) => {
    const m = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rRight, rLeft, len, segs).rotateZ(-Math.PI / 2)),
      mat,
    );
    m.position.set(x, y, z);
    parent.add(m);
    if (isShell) regShell(m);
    return m;
  };

  const addPicatinny = (parent: THREE.Object3D, startX: number, endX: number, yBase: number, width: number) => {
    const len = endX - startX;
    const cx = (startX + endX) * 0.5;
    addBox(parent, len, 0.018, width * 0.86, darkMetal, cx, yBase + 0.009, 0);
    const step = 0.036;
    const count = Math.max(2, Math.floor(len / step));
    for (let i = 0; i < count; i++) {
      const lx = startX + 0.018 + i * step;
      if (lx > endX - 0.014) break;
      addBox(parent, 0.018, 0.014, width, darkMetal, lx, yBase + 0.022, 0);
    }
  };

  // ════════════════════════ RECEIVER & INTERNAL MECHANICS ════════════════════════
  // Sculpted beveled sniper receiver
  const recMesh = new THREE.Mesh(
    trackGeo(
      createExtrudedProfile(
        [
          [-0.26, -0.05],
          [0.28, -0.05],
          [0.3, -0.01],
          [0.27, 0.072],
          [-0.22, 0.072],
          [-0.27, 0.04],
        ],
        0.082,
        0.008,
      ),
    ),
    receiverSteel,
  );
  root.add(regShell(recMesh));

  // Receiver top Picatinny rail
  addPicatinny(root, -0.2, 0.26, 0.074, 0.056);

  // Ejection port recess on +Z side
  addBox(root, 0.165, 0.044, 0.014, polymerDark, 0.045, 0.026, 0.044, true);

  // ── Internal Mechanical Core (stays solid & gleaming in X-Ray mode!)
  // Helical firing pin / recoil spring inside bolt channel
  const firingSpring = createHelicalSpring(-0.22, 0.02, 0.022, 0, 0.015, 11, 0.0038, accentMetal, trackGeo);
  root.add(firingSpring);
  // Chambered brass sniper cartridge (gleaming inside chamber!)
  const chamberRound = createSniperCartridge(brass, copper, cartScale, trackGeo);
  chamberRound.position.set(0.11, 0.022, 0);
  root.add(chamberRound);

  // ── Bolt Assembly (animates during rack & test fire — stays solid in X-Ray!)
  const boltGroup = new THREE.Group();
  const boltBaseX = -0.06;
  boltGroup.position.set(boltBaseX, 0.022, 0);
  root.add(boltGroup);
  addCylX(boltGroup, 0.024, 0.024, 0.3, chromeBolt, 0, 0, 0, 18, false);
  // Spiral flutes on bolt body
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addBox(boltGroup, 0.16, 0.005, 0.005, darkMetal, 0.02, Math.sin(a) * 0.023, Math.cos(a) * 0.023, false);
  }
  const shroud = addCylX(boltGroup, 0.028, 0.025, 0.055, darkMetal, -0.16, 0, 0, 16, false);
  shroud.position.x = -0.16;
  const handleArm = addBox(boltGroup, 0.022, 0.02, 0.115, receiverSteel, -0.115, -0.018, 0.062, false);
  handleArm.rotation.x = 0.36;
  const knob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.026, 16, 14)), polymerDark);
  knob.position.set(-0.115, -0.045, 0.125);
  boltGroup.add(knob);

  // ════════════════════════ SCULPTED SNIPER STOCK & GRIP ════════════════════════
  if (is338) {
    // Tactical skeletonized sniper chassis with adjustable cheek rest & rear monopod
    const chassisUpper = new THREE.Mesh(
      trackGeo(
        createExtrudedProfile(
          [
            [-0.88, -0.005],
            [-0.25, -0.01],
            [-0.25, -0.065],
            [-0.86, -0.055],
          ],
          0.066,
          0.007,
        ),
      ),
      stockMat,
    );
    root.add(regShell(chassisUpper));
    const chassisLower = new THREE.Mesh(
      trackGeo(
        createExtrudedProfile(
          [
            [-0.88, -0.155],
            [-0.36, -0.145],
            [-0.36, -0.11],
            [-0.86, -0.115],
          ],
          0.054,
          0.006,
        ),
      ),
      darkMetal,
    );
    root.add(regShell(chassisLower));
    // Vertical skeleton bridge
    addBox(root, 0.05, 0.11, 0.058, darkMetal, -0.58, -0.085, 0);
    // Adjustable cheek riser + twin steel posts
    addBox(root, 0.25, 0.042, 0.074, polymerDark, -0.56, 0.045, 0);
    addBox(root, 0.016, 0.06, 0.016, chromeBolt, -0.63, 0.012, 0);
    addBox(root, 0.016, 0.06, 0.016, chromeBolt, -0.49, 0.012, 0);
    // Rubber recoil buttpad
    addBox(root, 0.042, 0.175, 0.076, polymerDark, -0.9, -0.08, 0);
    // Rear monopod foot
    addBox(root, 0.032, 0.075, 0.032, accentMetal, -0.78, -0.18, 0);
    // Ergonomic vertical tactical pistol grip
    const grip = new THREE.Mesh(
      trackGeo(
        createExtrudedProfile(
          [
            [-0.24, -0.045],
            [-0.17, -0.045],
            [-0.23, -0.23],
            [-0.31, -0.22],
          ],
          0.062,
          0.007,
        ),
      ),
      polymerDark,
    );
    root.add(regShell(grip));
  } else {
    // Sculpted Monte-Carlo hunting rifle stock (beveled ExtrudeGeometry)
    const stockMesh = new THREE.Mesh(
      trackGeo(
        createExtrudedProfile(
          [
            [-0.88, -0.015],
            [-0.45, 0.015],
            [-0.3, -0.025],
            [-0.22, -0.04],
            [-0.28, -0.175],
            [-0.35, -0.165],
            [-0.42, -0.095],
            [-0.88, -0.165],
          ],
          0.072,
          0.009,
        ),
      ),
      stockMat,
    );
    root.add(regShell(stockMesh));
    // Recoil buttpad
    addBox(root, 0.038, 0.158, 0.078, polymerDark, -0.895, -0.09, 0);
    // Cheekpiece accent on +Z side
    addBox(root, 0.24, 0.055, 0.014, stockMat, -0.58, -0.025, 0.04);
  }

  // Trigger guard & curved match trigger
  addBox(root, 0.15, 0.012, 0.034, darkMetal, -0.115, -0.125, 0);
  addBox(root, 0.012, 0.075, 0.034, darkMetal, -0.045, -0.088, 0);
  addBox(root, 0.012, 0.075, 0.034, darkMetal, -0.185, -0.088, 0);
  const trigger = addBox(root, 0.012, 0.055, 0.014, chromeBolt, -0.12, -0.082, 0, false);
  trigger.rotation.z = 0.24;

  // ════════════════════════ FOREND / HANDGUARD & FLUTED BARREL ════════════════════════
  const barrelStartX = 0.27;
  const barrelEndX = barrelStartX + barrelLen;

  // Barrel nut collar
  addCylX(root, 0.054, 0.054, 0.075, darkMetal, barrelStartX + 0.035, 0.02, 0, 16);

  // Cold-hammer-forged free-floating barrel
  addCylX(root, barrelR0, barrelR1, barrelLen, barrelSteel, barrelStartX + barrelLen * 0.5, 0.02, 0, 26);

  // Fluted ribs on .338 & .243 barrels
  if (is338 || is243) {
    const fluteStart = barrelStartX + (is338 ? 0.72 : 0.45);
    const fluteLen = barrelEndX - fluteStart - 0.08;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = (barrelR0 + barrelR1) * 0.5;
      addBox(
        root,
        fluteLen,
        0.006,
        0.006,
        accentMetal,
        fluteStart + fluteLen * 0.5,
        0.02 + Math.sin(a) * r,
        Math.cos(a) * r,
      );
    }
  }

  if (is338) {
    // Ventilated octagonal M-LOK tactical shroud (inspired by weaponBuilder.ts!)
    const shroudLen = 0.68;
    const shroudCx = barrelStartX + shroudLen * 0.5;
    addBox(root, shroudLen, 0.022, 0.086, stockMat, shroudCx, 0.078, 0);
    addBox(root, shroudLen, 0.024, 0.082, stockMat, shroudCx, -0.068, 0);
    for (const side of [-1, 1]) {
      const upPlate = addBox(root, shroudLen, 0.032, 0.016, stockMat, shroudCx, 0.044, side * 0.054);
      upPlate.rotation.x = side * 0.34;
      const loPlate = addBox(root, shroudLen, 0.032, 0.016, stockMat, shroudCx, -0.034, side * 0.054);
      loPlate.rotation.x = -side * 0.34;
      for (let p = 0; p < 4; p++) {
        addBox(root, 0.032, 0.08, 0.018, accentMetal, barrelStartX + 0.1 + p * 0.17, 0.005, side * 0.058);
      }
    }
    // Continuous top handguard Picatinny rail
    addPicatinny(root, barrelStartX + 0.02, barrelStartX + shroudLen - 0.02, 0.088, 0.052);
  } else {
    // Classic contoured hunting forend
    const foreMesh = new THREE.Mesh(
      trackGeo(
        createExtrudedProfile(
          [
            [0.12, -0.088],
            [0.72, -0.072],
            [0.76, -0.025],
            [0.72, -0.008],
            [0.12, -0.015],
          ],
          0.076,
          0.008,
        ),
      ),
      stockMat,
    );
    root.add(regShell(foreMesh));
  }

  // ════════════════════════ SLOT 1: MUZZLE ════════════════════════
  const muzzleGroup = new THREE.Group();
  const muzzleBase = new THREE.Vector3(barrelEndX, 0.02, 0);
  muzzleGroup.position.copy(muzzleBase);
  root.add(muzzleGroup);

  let muzzleLen = 0.045;
  if (loadout.muzzle === "suppressor") {
    muzzleLen = 0.42;
    // QD locking collar
    addCylX(muzzleGroup, 0.038, 0.038, 0.055, accentMetal, 0.028, 0, 0, 20);
    // Main baffled suppressor tube
    addCylX(muzzleGroup, 0.046, 0.046, 0.35, darkMetal, 0.23, 0, 0, 26);
    // Heat-dissipation baffle rings
    for (let i = 0; i < 4; i++) {
      addCylX(muzzleGroup, 0.049, 0.049, 0.016, receiverSteel, 0.11 + i * 0.075, 0, 0, 26);
    }
    // Titanium endcap & bore
    addCylX(muzzleGroup, 0.044, 0.038, 0.022, accentMetal, 0.415, 0, 0, 20);
    addCylX(muzzleGroup, 0.018, 0.018, 0.01, polymerDark, 0.425, 0, 0, 14);
  } else if (loadout.muzzle === "brake") {
    muzzleLen = 0.2;
    addCylX(muzzleGroup, 0.036, 0.036, 0.032, accentMetal, 0.016, 0, 0, 18);
    // Beveled 3-chamber sniper tank brake
    const brakeBody = new THREE.Mesh(
      trackGeo(
        createExtrudedProfile(
          [
            [0.03, -0.034],
            [0.19, -0.034],
            [0.205, -0.022],
            [0.205, 0.022],
            [0.19, 0.034],
            [0.03, 0.034],
          ],
          0.074,
          0.005,
        ),
      ),
      darkMetal,
    );
    muzzleGroup.add(regShell(brakeBody));
    for (let i = 0; i < 3; i++) {
      addBox(muzzleGroup, 0.022, 0.046, 0.082, polymerDark, 0.068 + i * 0.044, 0, 0);
    }
    addBox(muzzleGroup, 0.01, 0.072, 0.078, emissiveOrange, 0.04, 0, 0);
  } else {
    // Knurled thread protector cap
    addCylX(muzzleGroup, barrelR1 * 1.12, barrelR1 * 1.12, 0.046, darkMetal, 0.022, 0, 0, 18);
  }

  // ════════════════════════ SLOT 2: OPTIC ════════════════════════
  const opticGroup = new THREE.Group();
  const opticBase = new THREE.Vector3(0.02, 0.185, 0);
  opticGroup.position.copy(opticBase);
  root.add(opticGroup);

  const isLong = loadout.optic === "long";
  const isThermal = loadout.optic === "thermal";
  // Cantilevered precision dual scope mount
  addBox(opticGroup, 0.34, 0.022, 0.056, darkMetal, 0.0, -0.082, 0);
  for (const rx of [-0.125, 0.125]) {
    addBox(opticGroup, 0.042, 0.068, 0.062, darkMetal, rx, -0.046, 0);
    addCylX(opticGroup, 0.048, 0.048, 0.046, receiverSteel, rx, 0, 0, 22);
    // Ring clamp screws
    addCylX(opticGroup, 0.007, 0.007, 0.068, chromeBolt, rx, 0.032, 0, 8);
  }
  // Main 34mm tube
  addCylX(opticGroup, 0.038, 0.038, isLong ? 0.58 : 0.48, darkMetal, isLong ? 0.04 : 0.01, 0, 0, 26);
  // Eyepiece bell + zoom ring
  addCylX(opticGroup, 0.054, 0.04, 0.15, darkMetal, -0.275, 0, 0, 26);
  addCylX(opticGroup, 0.048, 0.048, 0.026, polymerDark, -0.18, 0, 0, 22);
  addCylX(opticGroup, 0.048, 0.048, 0.008, opticGlass, -0.35, 0, 0, 22, false);
  // Objective bell + optional sunshade or thermal sensor box
  const objR = isLong ? 0.076 : isThermal ? 0.064 : 0.058;
  const objX = isLong ? 0.36 : 0.28;
  const objLen = isLong ? 0.22 : 0.16;
  addCylX(opticGroup, 0.04, objR, objLen, darkMetal, objX, 0, 0, 28);
  if (isThermal) {
    // Thermal imaging sensor housing + amber/cyan Germanium sensor lens
    addBox(opticGroup, 0.24, 0.092, 0.094, receiverSteel, 0.16, 0.012, 0);
    addBox(opticGroup, 0.055, 0.025, 0.072, emissiveOrange, 0.06, 0.062, 0, false);
    addCylX(opticGroup, objR - 0.006, objR - 0.006, 0.012, emissiveOrange, objX + objLen * 0.5, 0, 0, 24, false);
  } else if (isLong) {
    // Extended sunshade hood
    addCylX(opticGroup, objR, objR, 0.11, receiverSteel, objX + objLen * 0.5 + 0.055, 0, 0, 28);
    addCylX(opticGroup, objR - 0.006, objR - 0.006, 0.01, opticGlass, objX + objLen * 0.5 + 0.1, 0, 0, 24, false);
  } else {
    addCylX(opticGroup, objR - 0.005, objR - 0.005, 0.01, opticGlass, objX + objLen * 0.5, 0, 0, 24, false);
  }
  // Tactical zero-stop elevation & windage turrets
  const elTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.03, 0.062, 20)), receiverSteel);
  elTurret.position.set(0.0, 0.062, 0);
  opticGroup.add(regShell(elTurret));
  const elRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.031, 0.031, 0.008, 20)), emissiveOrange);
  elRing.position.set(0.0, 0.082, 0);
  opticGroup.add(elRing);
  const windTurret = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.054, 18).rotateX(Math.PI / 2)),
    receiverSteel,
  );
  windTurret.position.set(0.0, 0, 0.054);
  opticGroup.add(regShell(windTurret));
  if (isLong) {
    // Side parallax wheel (-Z)
    const pxWheel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.024, 22).rotateX(Math.PI / 2)),
      accentMetal,
    );
    pxWheel.position.set(0.0, 0, -0.056);
    opticGroup.add(regShell(pxWheel));
  }

  // ════════════════════════ SLOT 3: UNDERBARREL ════════════════════════
  const underGroup = new THREE.Group();
  const underBase = new THREE.Vector3(0.58, -0.095, 0);
  underGroup.position.copy(underBase);
  root.add(underGroup);

  if (loadout.underbarrel === "bipod") {
    // Rail clamp block + swivel yoke
    addBox(underGroup, 0.13, 0.044, 0.082, darkMetal, 0, 0, 0);
    addBox(underGroup, 0.06, 0.035, 0.09, accentMetal, 0.01, -0.03, 0);
    for (const side of [-1, 1]) {
      // Upper leg + notched telescoping lower leg + rubber foot
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.014, 0.24, 12)), receiverSteel);
      leg.position.set(0.035, -0.12, side * 0.085);
      leg.rotation.x = -side * 0.48;
      leg.rotation.z = 0.18;
      underGroup.add(regShell(leg));

      const lowerLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.011, 0.22, 12)), chromeBolt);
      lowerLeg.position.set(0.075, -0.28, side * 0.175);
      lowerLeg.rotation.x = -side * 0.48;
      lowerLeg.rotation.z = 0.18;
      underGroup.add(lowerLeg);

      const foot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.036, 12)), polymerDark);
      foot.position.set(0.098, -0.38, side * 0.23);
      underGroup.add(regShell(foot));

      // External return spring along bipod strut
      const bpSpring = createHelicalSpring(-0.02, 0.05, -0.075, side * 0.065, 0.008, 7, 0.0025, chromeBolt, trackGeo);
      underGroup.add(bpSpring);
    }
  } else {
    // Classic sling swivel stud
    addBox(underGroup, 0.052, 0.02, 0.032, darkMetal, 0, 0, 0);
    const stud = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.016, 0.005, 8, 16)), accentMetal);
    stud.position.set(0, -0.022, 0);
    underGroup.add(regShell(stud));
  }

  // ════════════════════════ SLOT 4: MAGAZINE ════════════════════════
  const magGroup = new THREE.Group();
  const magBase = new THREE.Vector3(0.09, -0.095, 0);
  magGroup.position.copy(magBase);
  root.add(magGroup);

  const isExt = loadout.magazine === "ext";
  const magH = isExt ? 0.29 : 0.145;
  const magProfile = new THREE.Mesh(
    trackGeo(
      createExtrudedProfile(
        [
          [-0.07, 0.02],
          [0.072, 0.02],
          [0.088, -magH + 0.02],
          [-0.052, -magH + 0.02],
        ],
        0.056,
        0.005,
      ),
    ),
    darkMetal,
  );
  magGroup.add(regShell(magProfile));
  // Polymer basepad
  addBox(magGroup, 0.156, 0.028, 0.068, polymerDark, 0.018, -magH + 0.012, 0);

  if (isExt) {
    // Translucent witness window + visible stacked brass cartridges inside!
    addBox(magGroup, 0.095, 0.14, 0.062, windowPoly, 0.012, -magH * 0.48, 0, false);
    addBox(magGroup, 0.148, 0.012, 0.066, emissiveOrange, 0.016, -magH + 0.052, 0, false);
    for (let i = 0; i < 4; i++) {
      const r = createSniperCartridge(brass, copper, cartScale * 0.85, trackGeo);
      r.position.set(0.005 + i * 0.003, -0.075 - i * 0.036, 0);
      magGroup.add(r);
    }
  }

  // Center the rifle cleanly around origin
  root.position.set(-0.24, 0.04, 0);

  const slots: Record<AttachmentSlot, SlotRig> = {
    muzzle: {
      group: muzzleGroup,
      basePos: muzzleBase,
      explodeOffset: new THREE.Vector3(0.38, 0, 0),
      pinLocal: new THREE.Vector3(barrelEndX + muzzleLen * 0.5, 0.065, 0),
      focusPos: new THREE.Vector3(barrelEndX - 0.1, 0.22, 1.35),
      focusTarget: new THREE.Vector3(barrelEndX - 0.12, 0.04, 0),
    },
    optic: {
      group: opticGroup,
      basePos: opticBase,
      explodeOffset: new THREE.Vector3(0, 0.34, 0),
      pinLocal: new THREE.Vector3(0.02, 0.28, 0),
      focusPos: new THREE.Vector3(-0.18, 0.36, 1.45),
      focusTarget: new THREE.Vector3(-0.18, 0.2, 0),
    },
    underbarrel: {
      group: underGroup,
      basePos: underBase,
      explodeOffset: new THREE.Vector3(0, -0.32, 0),
      pinLocal: new THREE.Vector3(0.58, -0.18, 0),
      focusPos: new THREE.Vector3(0.4, -0.1, 1.45),
      focusTarget: new THREE.Vector3(0.34, -0.12, 0),
    },
    magazine: {
      group: magGroup,
      basePos: magBase,
      explodeOffset: new THREE.Vector3(0, -0.36, 0),
      pinLocal: new THREE.Vector3(0.09, -0.22, 0),
      focusPos: new THREE.Vector3(-0.12, -0.14, 1.35),
      focusTarget: new THREE.Vector3(-0.14, -0.15, 0),
    },
  };

  return {
    root,
    boltGroup,
    boltBaseX,
    shellMeshes,
    slots,
    muzzleTip: new THREE.Vector3(barrelEndX + muzzleLen + 0.04, 0.02, 0),
    ejectPort: new THREE.Vector3(0.045, 0.045, 0.065),
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
