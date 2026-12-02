/**
 * Procedural "clay" hatchback. Forward = +X, up = +Y, right (curb side in France) = +Z.
 * Wheels touch the ground at y = 0. Overall length ≈ 4.3 m, width ≈ 1.76 m.
 */
import * as THREE from 'three';
import { COLORS as C, std, unique, rbox, add, group, noPick, plateTex } from './kit.js';

const ARCH_R = 0.46;
const WHEEL_X = 1.3;
const WHEEL_Y = 0.355;
const HALF_W = 0.88;

function bodyShape({ bay = false } = {}) {
  const s = new THREE.Shape();
  s.moveTo(2.02, 0.32);
  s.lineTo(WHEEL_X + ARCH_R, 0.32);
  s.absarc(WHEEL_X, 0.34, ARCH_R, 0, Math.PI, false);
  s.lineTo(-WHEEL_X + ARCH_R, 0.32);
  s.absarc(-WHEEL_X, 0.34, ARCH_R, 0, Math.PI, false);
  s.lineTo(-1.98, 0.32);
  s.quadraticCurveTo(-2.1, 0.34, -2.1, 0.5);
  s.lineTo(-2.08, 0.9);
  s.quadraticCurveTo(-2.06, 1.0, -1.92, 1.0);
  s.lineTo(1.0, 0.98);
  if (bay) {
    s.lineTo(1.0, 0.6);
    s.lineTo(1.82, 0.6);
    s.lineTo(1.82, 0.865);
  }
  s.lineTo(1.85, 0.86);
  s.quadraticCurveTo(2.07, 0.82, 2.08, 0.62);
  s.lineTo(2.06, 0.4);
  s.quadraticCurveTo(2.06, 0.32, 2.02, 0.32);
  return s;
}

function fenderShape() {
  const s = new THREE.Shape();
  s.moveTo(0.84, 0.98);
  s.lineTo(1.0, 0.98);
  s.lineTo(1.85, 0.86);
  s.quadraticCurveTo(2.07, 0.82, 2.08, 0.62);
  s.lineTo(2.06, 0.4);
  s.quadraticCurveTo(2.06, 0.32, 2.02, 0.32);
  s.lineTo(WHEEL_X + ARCH_R, 0.32);
  s.absarc(WHEEL_X, 0.34, ARCH_R, 0, Math.PI, false);
  s.lineTo(0.84, 0.98);
  return s;
}

function greenhouseShape() {
  const s = new THREE.Shape();
  s.moveTo(-1.95, 0.98);
  s.lineTo(-1.78, 1.4);
  s.quadraticCurveTo(-1.7, 1.5, -1.5, 1.5);
  s.lineTo(0.2, 1.5);
  s.quadraticCurveTo(0.3, 1.5, 0.36, 1.44);
  s.lineTo(1.02, 0.98);
  s.lineTo(-1.95, 0.98);
  return s;
}

function extrude(shape, width, bevelT, bevelS, mat) {
  const depth = width - 2 * bevelT;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelT,
    bevelSize: bevelS,
    bevelSegments: 6,
    curveSegments: 32,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function wheel(side) {
  const g = new THREE.Group();
  const rubber = std(C.rubber, { roughness: 0.92, side: THREE.DoubleSide });
  const pts = [
    [0.205, -0.12], [0.29, -0.125], [0.335, -0.112], [0.353, -0.075], [0.358, 0],
    [0.353, 0.075], [0.335, 0.112], [0.29, 0.125], [0.205, 0.12],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tire = new THREE.Mesh(new THREE.LatheGeometry(pts, 56), rubber);
  tire.rotation.x = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rimMat = std(C.metal, { metalness: 0.55, roughness: 0.35 });
  const rim = add(g, new THREE.CylinderGeometry(0.212, 0.212, 0.2, 40), rimMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
  rim.castShadow = false;
  const face = side * 0.101;
  add(g, new THREE.CylinderGeometry(0.17, 0.17, 0.01, 40), std(C.trimSoft, { roughness: 0.5 }), [0, 0, face], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(g, rbox(0.15, 0.034, 0.018, 0.008), rimMat, [Math.cos(a) * 0.09, Math.sin(a) * 0.09, face + side * 0.008], [0, 0, a]);
  }
  add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.02, 24), std(C.chrome, { metalness: 0.7, roughness: 0.25 }), [0, 0, face + side * 0.014], [Math.PI / 2, 0, 0]);
  return g;
}

/**
 * @param {{ bay?: boolean }} opts bay = engine bay version (hood open, bay hollow)
 */
export function createCar({ bay = false } = {}) {
  const root = new THREE.Group();
  const bodyMat = std(C.body, { roughness: 0.45, metalness: 0.05 });
  const shadeMat = std(C.bodyShade, { roughness: 0.6 });
  const trimMat = std(C.trim, { roughness: 0.6 });
  const glassMat = std(C.glass, { roughness: 0.12, metalness: 0.35 });
  const refs = { tires: {}, indicators: {}, plates: {}, headlights: {}, tails: {}, mirrors: {} };

  root.add(extrude(bodyShape({ bay }), HALF_W * 2, 0.07, 0.05, bodyMat));
  if (bay) {
    for (const side of [1, -1]) {
      const f = extrude(fenderShape(), 0.2, 0.04, 0.05, bodyMat);
      f.position.z = side * (HALF_W - 0.1);
      root.add(f);
    }
  }
  root.add(noPick(extrude(greenhouseShape(), 1.5, 0.05, 0.04, glassMat)));
  add(root, rbox(1.9, 0.06, 1.52, 0.03), bodyMat, [-0.62, 1.53, 0]);
  add(root, rbox(0.09, 0.5, 1.53, 0.02), bodyMat, [-0.4, 1.24, 0]);
  for (const side of [1, -1]) {
    add(root, rbox(0.82, 0.06, 0.06, 0.025), bodyMat, [0.69, 1.21, side * 0.73], [0, 0, -0.608]);
    add(root, rbox(0.5, 0.06, 0.06, 0.025), bodyMat, [-1.86, 1.2, side * 0.73], [0, 0, 1.18]);
  }

  // Wheels
  const wheels = { FL: [WHEEL_X, -1], FR: [WHEEL_X, 1], RL: [-WHEEL_X, -1], RR: [-WHEEL_X, 1] };
  for (const [key, [x, side]] of Object.entries(wheels)) {
    const w = wheel(side);
    w.position.set(x, WHEEL_Y, side * (HALF_W - 0.125));
    root.add(w);
    refs.tires[key] = w;
  }

  // Front: headlights, indicators, grille, plate
  for (const side of [1, -1]) {
    const key = side > 0 ? 'R' : 'L';
    refs.headlights[key] = add(root, rbox(0.08, 0.11, 0.36, 0.035), std(0xf2f5f7, { roughness: 0.15, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 0.05 }), [2.06, 0.765, side * 0.55]);
    const indMat = unique(std(0xffb340, { roughness: 0.25, emissive: C.amber, emissiveIntensity: 0.02 }));
    refs.indicators['F' + key] = add(root, rbox(0.06, 0.045, 0.13, 0.018), indMat, [2.1, 0.66, side * 0.7]);
    const repMat = unique(std(0xffb340, { roughness: 0.25, emissive: C.amber, emissiveIntensity: 0.02 }));
    refs.indicators['S' + key] = add(root, rbox(0.1, 0.032, 0.02, 0.01), repMat, [1.05, 0.83, side * (HALF_W + 0.004)]);
    const tailMat = std(0xb3262c, { roughness: 0.2, metalness: 0.1, emissive: 0xff2020, emissiveIntensity: 0.08 });
    refs.tails[key] = add(root, rbox(0.06, 0.13, 0.34, 0.03), tailMat, [-2.13, 0.85, side * 0.58]);
    const rindMat = unique(std(0xffb340, { roughness: 0.25, emissive: C.amber, emissiveIntensity: 0.02 }));
    refs.indicators['R' + key] = add(root, rbox(0.05, 0.05, 0.2, 0.018), rindMat, [-2.145, 0.72, side * 0.6]);

    // Mirrors
    const mg = group(root, [0.9, 1.06, side * 0.99]);
    add(mg, rbox(0.12, 0.1, 0.2, 0.04), bodyMat, [0, 0, 0]);
    add(mg, rbox(0.08, 0.03, 0.12, 0.012), trimMat, [0.01, -0.04, -side * 0.12]);
    add(mg, new THREE.PlaneGeometry(0.17, 0.075), std(0xbfc8d0, { metalness: 0.9, roughness: 0.08 }), [-0.0605, 0, 0], [0, -Math.PI / 2, 0]);
    refs.mirrors[key] = mg;

    // Door seams and handles
    for (const x of [0.8, -0.36, -0.8]) {
      add(root, new THREE.BoxGeometry(0.006, 0.52, 0.004), shadeMat, [x, 0.71, side * (HALF_W + 0.0005)], [0, 0, 0], { cast: false });
    }
    add(root, rbox(0.12, 0.024, 0.02, 0.009), shadeMat, [0.18, 0.9, side * (HALF_W + 0.006)]);
    add(root, rbox(0.12, 0.024, 0.02, 0.009), shadeMat, [-0.9, 0.9, side * (HALF_W + 0.006)]);
  }
  add(root, rbox(0.04, 0.085, 0.66, 0.02), trimMat, [2.1, 0.69, 0]);
  add(root, rbox(0.03, 0.07, 0.9, 0.02), trimMat, [2.12, 0.37, 0]);
  add(root, rbox(0.03, 0.05, 1.3, 0.02), trimMat, [-2.15, 0.38, 0]);

  const plateGeo = new THREE.BoxGeometry(0.012, 0.11, 0.52);
  const plateFace = std(0xffffff, { map: plateTex('AB-123-CD'), roughness: 0.35 });
  const plateEdge = std(0x9aa1a8, { roughness: 0.5 });
  refs.plates.front = add(root, plateGeo, [plateFace, plateEdge, plateEdge, plateEdge, plateEdge, plateEdge], [2.145, 0.5, 0]);
  refs.plates.rear = add(root, plateGeo, [plateEdge, plateFace.clone(), plateEdge, plateEdge, plateEdge, plateEdge], [-2.165, 0.58, 0]);

  // Wipers at the base of the windshield + rear wiper
  add(root, rbox(0.03, 0.02, 0.62, 0.008), trimMat, [1.03, 1.0, -0.28], [0, 0.05, 0]);
  add(root, rbox(0.03, 0.02, 0.55, 0.008), trimMat, [1.03, 1.0, 0.36], [0, 0.05, 0]);
  add(root, rbox(0.03, 0.02, 0.4, 0.008), trimMat, [-1.9, 1.15, 0.06], [0.0, 0, 1.2]);

  let hood = null;
  if (bay) {
    // Hood hinged at the windshield base, opened
    hood = group(root, [1.0, 1.0, 0], [0, 0, 1.05]);
    add(hood, rbox(0.9, 0.035, 1.66, 0.015), bodyMat, [0.45, 0, 0]);
    add(hood, new THREE.BoxGeometry(0.82, 0.004, 1.5), std(0x9b958c, { roughness: 0.9 }), [0.45, -0.02, 0]);
    // Prop rod from the bay front to the hood underside
    const a = new THREE.Vector3(1.78, 0.62, -0.62);
    const b = new THREE.Vector3(1.0 + 0.75 * Math.cos(1.05) + 0.02 * Math.sin(1.05), 1.0 + 0.75 * Math.sin(1.05) - 0.02 * Math.cos(1.05), -0.62);
    const len = a.distanceTo(b);
    const rod = add(root, new THREE.CylinderGeometry(0.007, 0.007, len, 8), std(C.metal, { metalness: 0.6, roughness: 0.4 }), [(a.x + b.x) / 2, (a.y + b.y) / 2, -0.62]);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }

  return { group: root, refs, hood };
}
