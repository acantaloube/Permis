import * as THREE from 'three';
import { std, ground, rbox, add, glow, COLORS as C } from '../kit.js';
import { createCar } from '../car.js';

/** Car parked along a curb (curb on the right = +Z, as in France). */
export default function build() {
  const root = new THREE.Group();
  const state = { blinking: new Set() };

  // Ground: road, curb, sidewalk
  add(root, new THREE.PlaneGeometry(60, 30), ground(0xd0cdc6), [0, 0, -12], [-Math.PI / 2, 0, 0], { cast: false });
  add(root, rbox(60, 0.14, 0.26, 0.03), ground(0xbdb9b1), [0, 0.07, 1.53]);
  add(root, new THREE.BoxGeometry(60, 0.12, 6), ground(0xe9e6e0), [0, 0.06, 4.66], [0, 0, 0], { cast: false });
  for (let x = -27; x < 30; x += 6) {
    add(root, new THREE.PlaneGeometry(3, 0.12), ground(0xf3f2ee), [x, 0.003, -1.9], [-Math.PI / 2, 0, 0], { cast: false });
  }

  const car = createCar();
  car.group.position.z = 0.3;
  root.add(car.group);

  const T = car.refs;
  const parts = {
    tireFL: { label: 'Pneumatique avant gauche', objects: [T.tires.FL] },
    tireFR: { label: 'Pneumatique avant droit', objects: [T.tires.FR] },
    tireRL: { label: 'Pneumatique arrière gauche', objects: [T.tires.RL] },
    tireRR: { label: 'Pneumatique arrière droit', objects: [T.tires.RR] },
    plateFront: { label: "Plaque d'immatriculation avant", objects: [T.plates.front] },
    plateRear: { label: "Plaque d'immatriculation arrière", objects: [T.plates.rear] },
    indFR: { label: 'Clignotant avant droit (côté trottoir)', objects: [T.indicators.FR] },
    indSR: { label: 'Répétiteur latéral droit (côté trottoir)', objects: [T.indicators.SR] },
    indRR: { label: 'Clignotant arrière droit (côté trottoir)', objects: [T.indicators.RR] },
    indFL: { label: 'Clignotant avant gauche (côté chaussée)', objects: [T.indicators.FL] },
    indSL: { label: 'Répétiteur latéral gauche (côté chaussée)', objects: [T.indicators.SL] },
    indRL: { label: 'Clignotant arrière gauche (côté chaussée)', objects: [T.indicators.RL] },
    headlightL: { label: 'Projecteur avant gauche', objects: [T.headlights.L] },
    headlightR: { label: 'Projecteur avant droit', objects: [T.headlights.R] },
    tailL: { label: 'Feu arrière gauche', objects: [T.tails.L] },
    tailR: { label: 'Feu arrière droit', objects: [T.tails.R] },
    mirrorL: { label: 'Rétroviseur extérieur gauche', objects: [T.mirrors.L] },
    mirrorR: { label: 'Rétroviseur extérieur droit', objects: [T.mirrors.R] },
  };

  // Preferred viewing direction for focus/reveal (so rear parts are framed from behind, etc.)
  const F = 1, R = -1;
  const dirs = {
    tireFL: [0.35, 0.25, -1], tireFR: [0.35, 0.25, 1], tireRL: [-0.35, 0.25, -1], tireRR: [-0.35, 0.25, 1],
    plateFront: [F, 0.35, 0.35], plateRear: [R, 0.35, 0.35],
    indFR: [F, 0.3, 0.6], indFL: [F, 0.3, -0.6], indRR: [R, 0.3, 0.6], indRL: [R, 0.3, -0.6],
    indSR: [0.3, 0.3, 1], indSL: [0.3, 0.3, -1],
    headlightL: [F, 0.3, -0.5], headlightR: [F, 0.3, 0.5], tailL: [R, 0.3, -0.5], tailR: [R, 0.3, 0.5],
    mirrorL: [0.6, 0.4, -1], mirrorR: [0.6, 0.4, 1],
  };
  for (const [id, d] of Object.entries(dirs)) parts[id].dir = d;

  const indicatorIds = ['indFR', 'indSR', 'indRR', 'indFL', 'indSL', 'indRL'];
  for (const id of indicatorIds) {
    parts[id].action = (s) => {
      if (s.blinking.has(id)) {
        s.blinking.delete(id);
        return 'éteint';
      }
      s.blinking.add(id);
      return 'clignote';
    };
  }

  const indicatorMats = Object.fromEntries(
    indicatorIds.map((id) => {
      const key = id.slice(3);
      return [id, T.indicators[key].material];
    }),
  );

  return {
    root,
    parts,
    state,
    view: {
      mode: 'orbit',
      position: [4.6, 1.9, 5.3],
      target: [0, 0.62, 0.3],
      fov: 30,
      minDistance: 2.2,
      maxDistance: 11,
      maxPolarAngle: 1.47,
    },
    env: { fog: [13, 30], light: [5, 9, 4], shadowBox: 4.5, shadows: true, envIntensity: 0.75 },
    reset() {
      state.blinking.clear();
    },
    update(t) {
      const on = Math.sin(t * Math.PI * 3) > 0;
      for (const id of indicatorIds) {
        glow(indicatorMats[id], state.blinking.has(id) && on ? 2.4 : 0.02, C.amber);
      }
    },
  };
}
