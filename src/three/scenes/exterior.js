import * as THREE from 'three';
import { std, ground, rbox, add, glow, COLORS as C } from '../kit.js';
import { createCar } from '../car.js';
import { randomInt } from '../../deck.js';

const ANOMALIES = ['hernie', 'coupure', 'craquelures'];
const ANOMALY_RATE = 0.4; // probabilité qu'un pneu présente une anomalie du flanc
const rand = () => randomInt(1_000_000) / 1_000_000;

/** Car parked along a curb (curb on the right = +Z, as in France). */
export default function build() {
  const root = new THREE.Group();
  const state = { blinking: new Set(), lit: new Set(), tires: {}, trunkOpen: false, trunkChecked: false, fuelOpen: false, snap: true };

  // Ground: road, curb, sidewalk
  add(root, new THREE.PlaneGeometry(60, 30), ground(0xd0cdc6), [0, 0, -12], [-Math.PI / 2, 0, 0], { cast: false });
  add(root, rbox(60, 0.14, 0.26, 0.03), ground(0xbdb9b1), [0, 0.07, 1.53]);
  add(root, new THREE.BoxGeometry(60, 0.12, 6), ground(0xe9e6e0), [0, 0.06, 4.66], [0, 0, 0], { cast: false });
  for (let x = -27; x < 30; x += 6) {
    add(root, new THREE.PlaneGeometry(3, 0.12), ground(0xf3f2ee), [x, 0.003, -1.9], [-Math.PI / 2, 0, 0], { cast: false });
  }

  const car = createCar({ boot: true });
  car.group.position.z = 0.3;
  root.add(car.group);

  const T = car.refs;

  // ---- Anomalies du flanc, pré-construites sur chaque pneu puis tirées au sort à chaque question
  const tireSides = { tireFL: ['FL', -1], tireFR: ['FR', 1], tireRL: ['RL', -1], tireRR: ['RR', 1] };
  const anomalyMeshes = {};
  for (const [id, [key, side]] of Object.entries(tireSides)) {
    const holder = new THREE.Group();
    T.tires[key].add(holder);
    const make = (kind) => {
      const g = new THREE.Group();
      g.visible = false;
      holder.add(g);
      if (kind === 'hernie') {
        const m = add(g, new THREE.SphereGeometry(0.05, 24, 16), std(0x2b2e32, { roughness: 0.85 }), [0.275, 0, side * 0.117]);
        m.scale.set(0.95, 1.15, 0.45);
      } else if (kind === 'coupure') {
        add(g, rbox(0.1, 0.013, 0.012, 0.004), std(0x060606, { roughness: 1 }), [0.27, 0, side * 0.122], [0, 0, 0.35]);
        add(g, new THREE.BoxGeometry(0.07, 0.004, 0.013), std(0x9c8f7a, { roughness: 0.9 }), [0.27, 0, side * 0.122], [0, 0, 0.35]);
      } else {
        const crack = std(0x8a8d92, { roughness: 1 });
        for (let i = 0; i < 9; i++) {
          const r = 0.235 + (i % 3) * 0.032;
          const a = (i - 4) * 0.07;
          add(g, new THREE.BoxGeometry(0.03 + (i % 4) * 0.008, 0.004, 0.012), crack, [Math.cos(a) * r, Math.sin(a) * r, side * 0.121], [0, 0, a + 1.2 + (i % 2) * 0.9]);
        }
      }
      return g;
    };
    anomalyMeshes[id] = Object.fromEntries(ANOMALIES.map((k) => [k, make(k)]));
  }

  const randomizeTires = () => {
    for (const id of Object.keys(tireSides)) {
      const anomaly = rand() < ANOMALY_RATE ? ANOMALIES[randomInt(ANOMALIES.length)] : null;
      state.tires[id] = { anomaly };
      for (const [k, g] of Object.entries(anomalyMeshes[id])) {
        g.visible = k === anomaly;
        // position aléatoire sur le flanc, en évitant la zone écrasée contre le sol
        if (g.visible) g.rotation.z = (-60 + rand() * 300) * (Math.PI / 180);
      }
    }
  };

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
    headlightL: { label: 'Bloc optique avant gauche', objects: [T.headlights.L] },
    headlightR: { label: 'Bloc optique avant droit', objects: [T.headlights.R] },
    lowBeamL: { label: 'Feu de croisement gauche', objects: [T.lowBeams.L] },
    lowBeamR: { label: 'Feu de croisement droit', objects: [T.lowBeams.R] },
    highBeamL: { label: 'Feu de route gauche', objects: [T.highBeams.L] },
    highBeamR: { label: 'Feu de route droit', objects: [T.highBeams.R] },
    posL: { label: 'Feu de position avant gauche', objects: [T.positions.L] },
    posR: { label: 'Feu de position avant droit', objects: [T.positions.R] },
    drlL: { label: 'Feu diurne à LED gauche', objects: [T.drls.L] },
    drlR: { label: 'Feu diurne à LED droit', objects: [T.drls.R] },
    tailL: { label: 'Feu arrière gauche (position et stop)', objects: [T.tails.L] },
    tailR: { label: 'Feu arrière droit (position et stop)', objects: [T.tails.R] },
    stop3: { label: 'Troisième feu stop', objects: [T.lamps.stop3] },
    rearFog: { label: 'Feu de brouillard arrière', objects: [T.lamps.rearFog] },
    reverse: { label: 'Feu de recul', objects: [T.lamps.reverse] },
    plateLight: { label: "Éclairage de la plaque d'immatriculation arrière", objects: [T.lamps.plate] },
    reflectorL: { label: 'Catadioptre arrière gauche (dispositif réfléchissant)', objects: [T.reflectors.L], message: 'Propre et en bon état' },
    reflectorR: { label: 'Catadioptre arrière droit (dispositif réfléchissant)', objects: [T.reflectors.R], message: 'Propre et en bon état' },
    mirrorL: { label: 'Rétroviseur extérieur gauche', objects: [T.mirrors.L] },
    mirrorR: { label: 'Rétroviseur extérieur droit', objects: [T.mirrors.R] },
    twiFR: { label: "Repère du témoin d'usure (▲ TWI) — pneu avant droit", objects: [T.twi.FR] },
    twiFL: { label: "Repère du témoin d'usure (▲ TWI) — pneu avant gauche", objects: [T.twi.FL] },
    twiRR: { label: "Repère du témoin d'usure (▲ TWI) — pneu arrière droit", objects: [T.twi.RR] },
    twiRL: { label: "Repère du témoin d'usure (▲ TWI) — pneu arrière gauche", objects: [T.twi.RL] },
    washerJets: { label: 'Gicleurs de lave-glace avant', objects: [T.washerJets] },
    fuelFlap: {
      label: 'Trappe à carburant',
      objects: [T.fuelFlap],
      action: (s) => {
        s.fuelOpen = !s.fuelOpen;
        return s.fuelOpen ? 'Trappe ouverte' : 'Trappe refermée';
      },
    },
    fuelCap: { label: 'Bouchon du réservoir de carburant', objects: [T.fuelCap], message: 'Bouchon bien vissé' },
    tailgate: {
      label: 'Hayon (coffre)',
      objects: [T.tailgate.children[0]],
      action: (s) => {
        s.trunkOpen = !s.trunkOpen;
        s.trunkChecked = false;
        return s.trunkOpen ? 'Coffre ouvert' : 'Coffre refermé';
      },
    },
    tailgateHandle: {
      label: 'Poignée du hayon',
      objects: [T.tailgate.children[1]],
      action: (s) => {
        if (s.trunkOpen) return "Le coffre est ouvert : refermez-le d'abord";
        s.trunkChecked = true;
        return 'Le hayon ne se soulève pas : le coffre est bien fermé';
      },
    },
    triangle: { label: 'Triangle de pré-signalisation (dans sa housse)', objects: [T.triangle] },
    tailAccess: { label: 'Trappes d’accès aux ampoules des feux arrière', objects: [T.tailAccess] },
  };

  // Preferred viewing direction for focus/reveal (so rear parts are framed from behind, etc.)
  const F = 1, R = -1;
  const dirs = {
    tireFL: [0.35, 0.25, -1], tireFR: [0.35, 0.25, 1], tireRL: [-0.35, 0.25, -1], tireRR: [-0.35, 0.25, 1],
    plateFront: [F, 0.35, 0.35], plateRear: [R, 0.35, 0.35],
    indFR: [F, 0.3, 0.6], indFL: [F, 0.3, -0.6], indRR: [R, 0.3, 0.6], indRL: [R, 0.3, -0.6],
    indSR: [0.3, 0.3, 1], indSL: [0.3, 0.3, -1],
    headlightL: [F, 0.3, -0.5], headlightR: [F, 0.3, 0.5], tailL: [R, 0.3, -0.5], tailR: [R, 0.3, 0.5],
    lowBeamL: [F, 0.3, -0.5], lowBeamR: [F, 0.3, 0.5], highBeamL: [F, 0.3, -0.5], highBeamR: [F, 0.3, 0.5],
    posL: [F, 0.3, -0.5], posR: [F, 0.3, 0.5], drlL: [F, 0.2, -0.5], drlR: [F, 0.2, 0.5],
    stop3: [R, 0.5, 0.2], rearFog: [R, 0.25, -0.4], reverse: [R, 0.25, 0.4], plateLight: [R, 0.3, 0.2],
    reflectorL: [R, 0.25, -0.5], reflectorR: [R, 0.25, 0.5],
    mirrorL: [0.6, 0.4, -1], mirrorR: [0.6, 0.4, 1],
    twiFR: [0.25, 0.1, 1], twiRR: [0.25, 0.1, 1], twiFL: [0.25, 0.1, -1], twiRL: [0.25, 0.1, -1], washerJets: [0.6, 1, 0.25],
    fuelFlap: [-0.3, 0.3, 1], fuelCap: [-0.3, 0.3, 1],
    tailgate: [R, 0.45, 0.35], tailgateHandle: [R, 0.35, 0.3], triangle: [R, 0.7, 0.2], tailAccess: [R, 0.55, -0.6],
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

  // Lamps: a click switches them on, to check that they work
  const lampIds = ['lowBeamL', 'lowBeamR', 'highBeamL', 'highBeamR', 'posL', 'posR', 'drlL', 'drlR', 'tailL', 'tailR', 'stop3', 'rearFog', 'reverse', 'plateLight'];
  const lampColor = (id) => (/^(tail|stop3|rearFog)/.test(id) ? 0xff2020 : 0xffffff);
  const lampMats = {};
  for (const id of lampIds) {
    lampMats[id] = parts[id].objects[0].material;
    parts[id].action = (s) => {
      if (s.lit.has(id)) {
        s.lit.delete(id);
        return 'éteint';
      }
      s.lit.add(id);
      return 'allumé : propre et en bon état';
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
      minDistance: 1.0,
      maxDistance: 11,
      maxPolarAngle: 1.47,
    },
    env: { fog: [13, 30], light: [5, 9, 4], shadowBox: 4.5, shadows: true, envIntensity: 0.75 },
    reset() {
      state.blinking.clear();
      state.lit.clear();
      Object.assign(state, { trunkOpen: false, trunkChecked: false, fuelOpen: false, snap: true });
      randomizeTires();
    },
    update(t, dt) {
      const on = Math.sin(t * Math.PI * 3) > 0;
      for (const id of indicatorIds) {
        glow(indicatorMats[id], state.blinking.has(id) && on ? 2.4 : 0.02, C.amber);
      }
      for (const id of lampIds) glow(lampMats[id], state.lit.has(id) ? 2.2 : /^drl/.test(id) ? 0.1 : 0.04, lampColor(id));
      const k = state.snap ? 1 : Math.min(1, dt * 6);
      state.snap = false;
      const gate = T.tailgate;
      gate.rotation.z += ((state.trunkOpen ? -2.75 : 0) - gate.rotation.z) * k;
      T.fuelFlap.rotation.y += ((state.fuelOpen ? 1.6 : 0) - T.fuelFlap.rotation.y) * k;
    },
  };
}
