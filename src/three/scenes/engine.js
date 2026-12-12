import * as THREE from 'three';
import { std, ground, rbox, add, group, iconTex, labelTex, noPick, COLORS as C } from '../kit.js';
import { createCar } from '../car.js';

function translucent(color, opacity) {
  return std(color, { transparent: true, opacity, roughness: 0.2, depthWrite: false });
}

function capIcon(parent, icon, pos, r, fg, bg) {
  const m = add(
    parent,
    new THREE.CircleGeometry(r, 32),
    std(0xffffff, { map: iconTex(icon, { fg, bg, pad: 0.16 }), roughness: 0.5 }),
    pos,
    [-Math.PI / 2, 0, Math.PI / 2],
    { cast: false },
  );
  return m;
}

function marks(parent, pos, w, h, minY, maxY) {
  const tex = labelTex(
    [
      { line: [20, 256 * maxY, 110, 256 * maxY], width: 7 },
      { line: [20, 256 * minY, 110, 256 * minY], width: 7 },
      { text: 'MAX', x: 122, y: 256 * maxY, size: 46 },
      { text: 'MIN', x: 122, y: 256 * minY, size: 46 },
    ],
    { fg: '#2b2f35' },
  );
  const m = add(parent, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), pos, [0, Math.PI / 2, 0], { cast: false });
  return m;
}

const HOOD_OPEN = 1.05;
const HOOD_CLOSED = -0.13; // follows the wing line
const approach = (cur, target, dt, speed = 6) => cur + (target - cur) * Math.min(1, dt * speed);

/** Engine bay; the hood can be opened, closed and checked. */
export default function build() {
  const root = new THREE.Group();
  const state = { hoodOpen: true, hoodChecked: false, snap: true };
  add(root, new THREE.CircleGeometry(30, 64), ground(0xd6d3cd), [0, 0, 0], [-Math.PI / 2, 0, 0], { cast: false });

  const car = createCar({ bay: true });
  root.add(car.group);
  const hood = car.hood;
  // Front edge of the hood: where you lift it to check that it is latched
  const hoodEdge = add(hood, rbox(0.05, 0.05, 1.2, 0.02), std(C.body, { roughness: 0.45, metalness: 0.05 }), [0.88, -0.012, 0]);

  const dark = std(0x34383e, { roughness: 0.8 });
  const liner = std(0x3d4148, { roughness: 0.9 });
  // Bay liners so the compartment reads as "mechanical"
  add(root, new THREE.BoxGeometry(0.72, 0.01, 1.34), liner, [1.41, 0.654, 0], [0, 0, 0], { cast: false });
  add(root, new THREE.BoxGeometry(0.012, 0.3, 1.34), liner, [1.056, 0.8, 0], [0, 0, 0], { cast: false });
  for (const s of [1, -1]) add(root, new THREE.BoxGeometry(0.72, 0.26, 0.01), liner, [1.41, 0.78, s * 0.674], [0, 0, 0], { cast: false });

  // Engine
  const engine = group(root);
  add(engine, rbox(0.42, 0.24, 0.7, 0.04), std(0x8d939a, { metalness: 0.4, roughness: 0.45 }), [1.4, 0.78, -0.03]);
  add(engine, rbox(0.36, 0.05, 0.56, 0.02), dark, [1.4, 0.925, -0.03]);
  for (const z of [-0.18, -0.06, 0.06]) add(engine, rbox(0.28, 0.012, 0.03, 0.005), std(0x484d55), [1.4, 0.955, z - 0.03]);

  const oilCap = group(root, [1.29, 0.0, -0.24]);
  add(oilCap, new THREE.CylinderGeometry(0.036, 0.036, 0.028, 32), std(0x1c1e21, { roughness: 0.5 }), [0, 0.964, 0]);
  capIcon(oilCap, 'oil', [0, 0.9785, 0], 0.03, '#f2c230', '#1c1e21');

  const dipstick = group(root, [1.6, 0, 0.17]);
  add(dipstick, new THREE.CylinderGeometry(0.005, 0.005, 0.1, 8), std(C.metal, { metalness: 0.6 }), [0, 0.905, 0]);
  add(dipstick, new THREE.TorusGeometry(0.02, 0.0065, 10, 24), std(0xf2a900, { roughness: 0.4 }), [0, 0.955, 0], [0, Math.PI / 2, 0]);

  // Battery
  const battery = group(root);
  add(battery, rbox(0.2, 0.18, 0.15, 0.015), std(0x1d1f22, { roughness: 0.6 }), [1.17, 0.745, 0.5]);
  add(battery, new THREE.CylinderGeometry(0.015, 0.015, 0.025, 16), std(0xd23b3b), [1.12, 0.845, 0.45]);
  add(battery, new THREE.CylinderGeometry(0.015, 0.015, 0.025, 16), std(0x222222), [1.12, 0.845, 0.55]);

  // Coolant expansion tank (pink fluid, MIN/MAX)
  const coolant = group(root);
  add(coolant, rbox(0.14, 0.16, 0.16, 0.03), translucent(0xf6f3ee, 0.5), [1.45, 0.76, 0.5]);
  add(coolant, rbox(0.12, 0.085, 0.14, 0.02), translucent(0xe86aa6, 0.85), [1.45, 0.725, 0.5]);
  add(coolant, new THREE.CylinderGeometry(0.036, 0.036, 0.03, 32), std(0x202326, { roughness: 0.5 }), [1.45, 0.855, 0.5]);
  capIcon(coolant, 'coolant', [1.45, 0.8705, 0.5], 0.03, '#f2c230', '#202326');
  marks(coolant, [1.5215, 0.76, 0.5], 0.1, 0.1, 0.72, 0.34);

  // Washer fluid reservoir (blue cap, windshield icon)
  const washer = group(root);
  add(washer, rbox(0.14, 0.17, 0.18, 0.03), translucent(0xf6f3ee, 0.5), [1.67, 0.745, 0.5]);
  add(washer, rbox(0.12, 0.1, 0.16, 0.02), translucent(0x3d8bff, 0.8), [1.67, 0.71, 0.5]);
  add(washer, new THREE.CylinderGeometry(0.02, 0.02, 0.06, 16), translucent(0xf6f3ee, 0.6), [1.67, 0.86, 0.5]);
  add(washer, new THREE.CylinderGeometry(0.036, 0.036, 0.026, 32), std(0x2f6fe0, { roughness: 0.4 }), [1.67, 0.9, 0.5]);
  capIcon(washer, 'washer', [1.67, 0.9135, 0.5], 0.03, '#ffffff', '#2f6fe0');

  // Brake fluid reservoir (driver side, against the firewall)
  const brake = group(root);
  add(brake, rbox(0.14, 0.08, 0.1, 0.015), std(C.metal, { metalness: 0.5, roughness: 0.4 }), [1.15, 0.7, -0.5]);
  add(brake, rbox(0.12, 0.1, 0.12, 0.025), translucent(0xf6f3ee, 0.5), [1.15, 0.8, -0.5]);
  add(brake, rbox(0.1, 0.055, 0.1, 0.015), translucent(0xd8b54a, 0.85), [1.15, 0.78, -0.5]);
  add(brake, new THREE.CylinderGeometry(0.032, 0.032, 0.026, 32), std(0x1c1e21, { roughness: 0.5 }), [1.15, 0.864, -0.5]);
  capIcon(brake, 'brake', [1.15, 0.8775, -0.5], 0.027, '#f2c230', '#1c1e21');
  marks(brake, [1.2115, 0.8, -0.5], 0.09, 0.09, 0.78, 0.3);

  // Air filter box + duct
  const airBox = group(root);
  add(airBox, rbox(0.24, 0.12, 0.26, 0.03), std(0x2b2e33, { roughness: 0.7 }), [1.6, 0.74, -0.44]);
  add(airBox, new THREE.CylinderGeometry(0.035, 0.035, 0.2, 16), std(0x2b2e33), [1.5, 0.82, -0.3], [Math.PI / 2, 0, 0.4]);

  // Radiator
  const radiator = group(root);
  add(radiator, rbox(0.05, 0.2, 1.0, 0.01), std(0x2a2d31, { roughness: 0.8 }), [1.745, 0.77, 0]);
  for (let i = 0; i < 9; i++) add(radiator, new THREE.BoxGeometry(0.052, 0.004, 0.98), std(0x4a4f57), [1.745, 0.69 + i * 0.02, 0]);

  // Headlight backs, with the rubber caps you remove to change a bulb
  const bulbCovers = group(root);
  for (const s of [1, -1]) {
    add(bulbCovers, rbox(0.05, 0.13, 0.28, 0.02), std(0x2b2e33, { roughness: 0.6 }), [1.79, 0.79, s * 0.55]);
    add(bulbCovers, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 28), std(0x1a1b1d, { roughness: 0.85 }), [1.76, 0.8, s * 0.6], [0, 0, Math.PI / 2]);
    add(bulbCovers, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 24), std(0x1a1b1d, { roughness: 0.85 }), [1.76, 0.8, s * 0.48], [0, 0, Math.PI / 2]);
  }

  // Hose (decor)
  noPick(add(root, new THREE.TorusGeometry(0.1, 0.016, 10, 24, Math.PI), std(0x202225), [1.68, 0.8, 0.12], [0, Math.PI / 2, 0]));

  const parts = {
    washerTank: { label: 'Réservoir de lave-glace', objects: [washer] },
    coolantTank: { label: "Vase d'expansion du liquide de refroidissement", objects: [coolant] },
    brakeTank: { label: 'Réservoir de liquide de frein', objects: [brake] },
    dipstick: { label: 'Jauge de niveau d’huile', objects: [dipstick] },
    oilCap: { label: 'Bouchon de remplissage d’huile moteur', objects: [oilCap] },
    battery: { label: 'Batterie', objects: [battery] },
    airBox: { label: 'Boîtier du filtre à air', objects: [airBox] },
    radiator: { label: 'Radiateur', objects: [radiator] },
    engine: { label: 'Bloc moteur', objects: [engine] },
    bulbCovers: { label: "Arrière des blocs optiques avant (accès aux ampoules)", objects: [bulbCovers] },
    hood: {
      label: 'Capot',
      objects: [hood],
      action: (s) => {
        s.hoodOpen = !s.hoodOpen;
        s.hoodChecked = false;
        return s.hoodOpen ? 'Capot ouvert' : 'Capot refermé (lâché d\'une vingtaine de centimètres)';
      },
    },
    hoodEdge: {
      label: 'Bord avant du capot',
      objects: [hoodEdge],
      action: (s) => {
        if (s.hoodOpen) return "Le capot est ouvert : refermez-le d'abord";
        s.hoodChecked = true;
        return 'Le capot ne se soulève pas : il est bien verrouillé';
      },
    },
  };
  parts.bulbCovers.dir = [0.4, 0.8, 0.2];

  return {
    root,
    parts,
    state,
    view: {
      mode: 'orbit',
      position: [2.95, 2.5, 0.95],
      target: [1.4, 0.8, 0],
      fov: 32,
      minDistance: 1.1,
      maxDistance: 7,
      maxPolarAngle: 1.45,
    },
    env: { fog: [9, 26], light: [4, 8, 2.5], shadowBox: 3.5, shadows: true, envIntensity: 0.85 },
    reset() {
      Object.assign(state, { hoodOpen: true, hoodChecked: false, snap: true });
    },
    update(t, dt) {
      const k = state.snap ? 1 : null;
      state.snap = false;
      const targetRot = state.hoodOpen ? HOOD_OPEN : HOOD_CLOSED;
      const targetY = state.hoodOpen ? 1.0 : 1.045;
      hood.rotation.z = k ? targetRot : approach(hood.rotation.z, targetRot, dt);
      hood.position.y = k ? targetY : approach(hood.position.y, targetY, dt);
      car.prop.visible = hood.rotation.z > 0.95;
    },
  };
}
