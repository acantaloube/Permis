import * as THREE from 'three';
import { std, ground, rbox, add, group, glow, noPick, COLORS as C } from '../kit.js';
import { createCar } from '../car.js';

const CAR_REAR = -2.17; // x of the rear bumper (car at x = 0, driving towards +X)
const LANE_Z = 1.75;

/** Broken-down car on a road; the warning triangle can be dragged along the lane. */
export default function build() {
  const root = new THREE.Group();
  const state = { triangleX: CAR_REAR - 3, distance: 3 };

  add(root, new THREE.PlaneGeometry(400, 200), ground(0xe1e6d6), [0, -0.01, 0], [-Math.PI / 2, 0, 0], { cast: false });
  add(root, new THREE.PlaneGeometry(400, 7.2), ground(0xbab8b2), [0, 0, 0], [-Math.PI / 2, 0, 0], { cast: false });
  const lineMat = ground(0xfafaf7);
  for (const z of [-3.35, 3.35]) add(root, new THREE.PlaneGeometry(400, 0.12), lineMat, [0, 0.004, z], [-Math.PI / 2, 0, 0], { cast: false });
  // Dashed centre line: 3 m lines every 13 m (gives a sense of scale)
  for (let x = -195; x < 200; x += 13) add(root, new THREE.PlaneGeometry(3, 0.12), lineMat, [x, 0.004, 0], [-Math.PI / 2, 0, 0], { cast: false });
  // A few trees / posts for depth
  const trunk = std(0x9b8f7f);
  const leaves = std(0xc7d1b5, { roughness: 1 });
  for (let i = 0; i < 18; i++) {
    const x = -150 + i * 17 + ((i * 7) % 5);
    const z = (i % 2 ? 1 : -1) * (8 + ((i * 13) % 6));
    const t = group(root, [x, 0, z]);
    add(t, new THREE.CylinderGeometry(0.12, 0.16, 1.6, 8), trunk, [0, 0.8, 0]);
    add(t, new THREE.IcosahedronGeometry(1.2, 0), leaves, [0, 2.3, 0]);
  }
  noPick(root);

  const car = createCar();
  car.group.position.z = LANE_Z;
  root.add(car.group);
  const indicatorMats = Object.values(car.refs.indicators).map((m) => m.material);

  // Warning triangle on its stand
  const tri = group(root, [state.triangleX, 0, LANE_Z]);
  tri.scale.setScalar(2.2); // exaggerated so it stays readable from the overview camera
  const red = std(0xe0352b, { roughness: 0.35, emissive: 0xff2a1a, emissiveIntensity: 0.15 });
  const ring = add(tri, new THREE.TorusGeometry(0.3, 0.045, 8, 3), red, [0, 0.42, 0], [0, Math.PI / 2, Math.PI / 2]);
  ring.rotation.order = 'YZX';
  add(tri, new THREE.TorusGeometry(0.2, 0.02, 6, 3), std(0xffffff, { roughness: 0.3 }), [0.01, 0.42, 0], [0, Math.PI / 2, Math.PI / 2]).rotation.order = 'YZX';
  add(tri, rbox(0.06, 0.04, 0.5, 0.01), std(C.trim), [0, 0.02, 0]);
  add(tri, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), std(C.trim), [0, 0.1, 0]);
  // generous invisible hit area so the triangle is easy to grab, even from far away
  const hit = add(tri, new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), [0, 0.6, 0], [0, 0, 0], { cast: false, receive: false });
  hit.userData.hitArea = true;

  const setX = (x) => {
    state.triangleX = Math.max(-90, Math.min(CAR_REAR - 1, x));
    state.distance = CAR_REAR - state.triangleX;
    tri.position.x = state.triangleX;
  };

  const parts = {
    triangle: { label: 'Triangle de pré-signalisation', objects: [tri] },
    car: { label: 'Véhicule en panne (feux de détresse allumés)', objects: [car.group] },
  };

  return {
    root,
    parts,
    state,
    drag: {
      part: 'triangle',
      move(point) {
        setX(point.x);
      },
    },
    overlay() {
      return {
        position: new THREE.Vector3(state.triangleX, 2.3, LANE_Z),
        text: `${Math.round(state.distance)} m`,
      };
    },
    view: {
      mode: 'orbit',
      position: [-4, 21, 34],
      target: [-15, 0, 1.75],
      fov: 38,
      minDistance: 8,
      maxDistance: 70,
      maxPolarAngle: 1.4,
    },
    env: { fog: [55, 150], light: [-10, 25, 12], shadowBox: 40, shadows: true, envIntensity: 0.8, shadowTarget: [-15, 0, 1.5] },
    reset() {
      setX(CAR_REAR - 3);
    },
    update(t) {
      const on = Math.sin(t * Math.PI * 3) > 0;
      for (const m of indicatorMats) glow(m, on ? 2.6 : 0.02, C.amber);
    },
  };
}
