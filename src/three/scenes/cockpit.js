import * as THREE from 'three';
import { std, ground, unique, rbox, add, group, noPick, glow, canvasTex, iconTex, ICONS, FONT_STACK, COLORS as C } from '../kit.js';

/*
 * Driver's view, left-hand drive. Forward = +X, up = +Y, passenger side = +Z.
 * The driver's eye sits at (-0.22, 1.2, -0.37).
 */

const FACE = [0, -Math.PI / 2, 0]; // plane rotation so it faces the driver (-X)

function selfLit(tex, intensity = 0.7) {
  return std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: intensity, roughness: 0.35 });
}

function clusterTexture() {
  return canvasTex(1100, 400, (g, w, h) => {
    g.fillStyle = '#0b0d10';
    g.fillRect(0, 0, w, h);
    const dial = (cx, max, step, label, red) => {
      const r = 150;
      const a0 = Math.PI * 0.75;
      const span = Math.PI * 1.5;
      g.lineCap = 'round';
      if (red) {
        g.strokeStyle = '#e5484d';
        g.lineWidth = 10;
        g.beginPath();
        g.arc(cx, 200, r - 8, a0 + span * red, a0 + span);
        g.stroke();
      }
      for (let v = 0; v <= max; v += step / 2) {
        const major = v % step === 0;
        const a = a0 + (v / max) * span;
        g.strokeStyle = major ? '#e9edf2' : '#7f8792';
        g.lineWidth = major ? 6 : 3;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (r - (major ? 26 : 16)), 200 + Math.sin(a) * (r - (major ? 26 : 16)));
        g.lineTo(cx + Math.cos(a) * r, 200 + Math.sin(a) * r);
        g.stroke();
        if (major) {
          g.fillStyle = '#e9edf2';
          g.font = `600 26px ${FONT_STACK}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          const txt = max > 100 ? String(v) : String(v);
          g.fillText(txt, cx + Math.cos(a) * (r - 52), 200 + Math.sin(a) * (r - 52));
        }
      }
      g.fillStyle = '#8b939e';
      g.font = `500 22px ${FONT_STACK}`;
      g.fillText(label, cx, 285);
      // needle at rest
      g.strokeStyle = '#ff7a1a';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(cx, 200);
      g.lineTo(cx + Math.cos(a0) * (r - 20), 200 + Math.sin(a0) * (r - 20));
      g.stroke();
      g.fillStyle = '#1d2127';
      g.beginPath();
      g.arc(cx, 200, 20, 0, Math.PI * 2);
      g.fill();
    };
    dial(275, 220, 20, 'km/h');
    dial(825, 8, 1, 'x1000 tr/min', 6 / 8);
  });
}

function barGauge(kind) {
  return canvasTex(160, 400, (g, w, h) => {
    g.fillStyle = '#0b0d10';
    g.fillRect(0, 0, w, h);
    const lit = kind === 'fuel' ? 5 : 4;
    for (let i = 0; i < 8; i++) {
      const y = 280 - i * 30;
      g.fillStyle = i < lit ? (kind === 'temp' && i > 5 ? '#e5484d' : '#e9edf2') : '#2a2f36';
      g.fillRect(50, y, 60, 20);
    }
    g.fillStyle = '#9aa3ad';
    g.font = `600 24px ${FONT_STACK}`;
    g.textAlign = 'center';
    g.fillText(kind === 'fuel' ? '1/1' : '130', w / 2, 42);
    g.fillText(kind === 'fuel' ? '0' : '50', w / 2, 330);
    g.save();
    g.translate(30, 335);
    g.strokeStyle = '#e9edf2';
    g.fillStyle = '#e9edf2';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.scale(0.78, 0.78);
    ICONS[kind === 'fuel' ? 'fuel' : 'temp'](g, 80);
    g.restore();
    if (kind === 'fuel') {
      g.fillStyle = '#e9edf2';
      g.beginPath();
      g.moveTo(122, 368);
      g.lineTo(140, 358);
      g.lineTo(140, 378);
      g.closePath();
      g.fill();
    }
  });
}

function screenTexture() {
  return canvasTex(470, 260, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#141a22');
    grd.addColorStop(1, '#0c1016');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2b3a4d';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(-10, 200);
    g.bezierCurveTo(120, 160, 200, 230, 300, 120);
    g.lineTo(480, 80);
    g.moveTo(140, -10);
    g.lineTo(220, 270);
    g.stroke();
    g.strokeStyle = '#3d7bff';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(-10, 200);
    g.bezierCurveTo(120, 160, 200, 230, 300, 120);
    g.stroke();
    g.fillStyle = '#e9edf2';
    g.font = `600 44px ${FONT_STACK}`;
    g.fillText('12:45', 330, 220);
    g.fillStyle = '#8b939e';
    g.font = `500 22px ${FONT_STACK}`;
    g.fillText('18 °C', 30, 44);
  });
}

function docTexture(title = "CERTIFICAT D'IMMATRICULATION", band = '#c94f6d', paper = '#f2efe6') {
  return canvasTex(300, 200, (g, w, h) => {
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.fillStyle = band;
    g.fillRect(0, 0, w, 34);
    g.fillStyle = '#ffffff';
    g.font = `700 17px ${FONT_STACK}`;
    g.fillText(title, 12, 23);
    g.fillStyle = '#8c8a83';
    for (let i = 0; i < 6; i++) g.fillRect(14, 54 + i * 22, 140 + ((i * 37) % 110), 8);
    g.fillStyle = '#1f4fbf';
    g.fillRect(w - 62, 52, 46, 30);
  });
}

export default function build() {
  const root = new THREE.Group();
  const state = {
    wiper: 0,
    wiperAngle: 0,
    wiperClock: 0,
    mirrorNight: false,
    rearDefrost: false,
    frontDefrost: false,
    ac: false,
    recirc: false,
    hazard: false,
    highBeam: false,
    rearFog: false,
    rearWiper: false,
    airbagOff: false,
    glovebox: false,
    leveler: 0,
    resetAt: 0,
    time: 0,
  };

  const M = {
    dash: std(0x3e4249, { roughness: 0.88 }),
    dashTop: std(0x34383e, { roughness: 0.92 }),
    trim: std(0x5a5f67, { roughness: 0.7 }),
    dark: std(0x1e2125, { roughness: 0.6 }),
    cavity: std(0x23262a, { roughness: 0.95 }),
    leather: std(0x26292d, { roughness: 0.75 }),
    headliner: std(0xd9d4cc, { roughness: 0.95 }),
    seat: std(0x4d5259, { roughness: 0.9 }),
    body: std(C.body, { roughness: 0.45, metalness: 0.05 }),
    chrome: std(C.chrome, { metalness: 0.8, roughness: 0.25 }),
    knurl: std(0x6d727a, { roughness: 0.55, metalness: 0.2 }),
  };
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xc4d8e6, transparent: true, opacity: 0.07, roughness: 0.05, depthWrite: false });

  // Outside world
  add(root, new THREE.CircleGeometry(60, 64), ground(0xd6d3cd), [0, 0, 0], [-Math.PI / 2, 0, 0], { cast: false });

  // ---------- Dashboard (with a real opening for the glovebox) ----------
  add(root, rbox(0.55, 0.3, 1.05, 0.015), M.dash, [0.85, 0.86, -0.255]);
  add(root, rbox(0.55, 0.3, 0.15, 0.015), M.dash, [0.85, 0.86, 0.705]);
  add(root, rbox(0.55, 0.15, 0.36, 0.015), M.dash, [0.85, 0.935, 0.45]);
  add(root, rbox(0.62, 0.05, 1.58, 0.02), M.dashTop, [0.9, 1.025, 0]);
  add(root, rbox(0.45, 0.28, 1.56, 0.03), M.dash, [0.95, 0.57, 0]);
  add(root, rbox(0.16, 0.06, 0.5, 0.025), M.dashTop, [0.64, 1.09, -0.37]);

  // Side vents
  for (const z of [-0.68, 0.68]) {
    add(root, rbox(0.02, 0.07, 0.12, 0.01), M.dark, [0.57, 0.93, z]);
    for (let i = 0; i < 3; i++) add(root, new THREE.BoxGeometry(0.005, 0.006, 0.11), M.trim, [0.559, 0.91 + i * 0.02, z]);
  }

  // ---------- Instrument cluster ----------
  add(root, rbox(0.06, 0.18, 0.47, 0.02), M.dark, [0.6, 0.985, -0.37]);
  const cluster = add(root, new THREE.PlaneGeometry(0.44, 0.16), selfLit(clusterTexture(), 0.85), [0.5685, 0.985, -0.37], FACE, { cast: false });
  const fuelGauge = add(root, new THREE.PlaneGeometry(0.04, 0.1), selfLit(barGauge('fuel'), 0.85), [0.5675, 0.985, -0.1742], FACE, { cast: false });
  const tempGauge = add(root, new THREE.PlaneGeometry(0.04, 0.1), selfLit(barGauge('temp'), 0.85), [0.5675, 0.985, -0.5658], FACE, { cast: false });

  const lightDefs = [
    ['oilLight', "Voyant de pression d'huile moteur", 'oil', '#ff3b30', -0.4, 1.05],
    ['batteryLight', 'Voyant de charge de la batterie', 'battery', '#ff3b30', -0.37, 1.05],
    ['engineLight', "Voyant d'anomalie moteur", 'engine', '#ffb020', -0.34, 1.05],
    ['rearDefrostLight', 'Témoin de dégivrage de la lunette arrière', 'rearDefrost', '#ffb020', -0.4, 1.022],
    ['brakeLight', 'Voyant de frein / frein de stationnement', 'brake', '#ff3b30', -0.37, 1.022],
    ['seatbeltLight', 'Témoin de ceinture non bouclée', 'seatbelt', '#ff3b30', -0.34, 1.022],
    ['indicatorLight', 'Témoin des clignotants', 'indicators', '#30d158', -0.4, 0.994],
    ['highBeamLight', 'Témoin des feux de route', 'highBeam', '#3b82f6', -0.37, 0.994],
    ['fogLight', 'Témoin du feu de brouillard arrière', 'rearFog', '#ffb020', -0.34, 0.994],
    ['coolantTempLight', 'Voyant de température trop élevée du liquide de refroidissement', 'temp', '#ff3b30', -0.4, 0.966],
    ['doorLight', "Voyant de portière mal fermée", 'door', '#ff3b30', -0.37, 0.966],
    ['tpmsLight', 'Voyant de baisse de pression des pneumatiques', 'tpms', '#ffb020', -0.34, 0.966],
  ];
  const lights = {};
  for (const [id, label, icon, color, z, y] of lightDefs) {
    const tex = iconTex(icon, { size: 96, pad: 0.08 });
    const mat = unique(std(0x0b0d10, { emissive: color, emissiveMap: tex, emissiveIntensity: 0.05, roughness: 0.4 }));
    const mesh = add(root, new THREE.PlaneGeometry(0.021, 0.021), mat, [0.5675, y, z], FACE, { cast: false });
    lights[id] = { label, mesh, mat, color };
  }

  // ---------- Steering wheel, column and stalks ----------
  const wheel = group(root, [0.22, 0.84, -0.37], [0, 0, -0.45]);
  const w = group(wheel, [0, 0, 0], [0, -Math.PI / 2, 0]);
  const rim = add(w, new THREE.TorusGeometry(0.185, 0.02, 16, 72), M.leather);
  const spokes = [
    add(w, rbox(0.13, 0.035, 0.022, 0.01), M.leather, [0.12, -0.01, 0.005]),
    add(w, rbox(0.13, 0.035, 0.022, 0.01), M.leather, [-0.12, -0.01, 0.005]),
    add(w, rbox(0.035, 0.12, 0.022, 0.01), M.leather, [0, -0.12, 0.005]),
  ];
  const hub = add(w, new THREE.CylinderGeometry(0.066, 0.066, 0.05, 36), M.leather, [0, 0, 0.015], [Math.PI / 2, 0, 0]);
  add(w, new THREE.CylinderGeometry(0.035, 0.045, 0.42, 20), M.dark, [0, 0, -0.23], [Math.PI / 2, 0, 0]);
  add(w, rbox(0.13, 0.1, 0.16, 0.03), M.dark, [0, -0.01, -0.12]);

  const wiperStalk = group(w, [0.06, 0.03, -0.1]);
  add(wiperStalk, new THREE.CylinderGeometry(0.007, 0.009, 0.15, 12), M.dark, [0.075, 0, 0], [0, 0, Math.PI / 2]);
  add(wiperStalk, new THREE.CylinderGeometry(0.013, 0.013, 0.03, 16), M.trim, [0.16, 0, 0], [0, 0, Math.PI / 2]);
  // Twist ring at the tip of the wiper stalk: rear wiper
  const rearWiperRing = group(wiperStalk, [0.19, 0, 0]);
  add(rearWiperRing, new THREE.CylinderGeometry(0.0135, 0.0135, 0.022, 16), std(0x7c838c, { roughness: 0.5 }), [0, 0, 0], [0, 0, Math.PI / 2]);
  add(rearWiperRing, new THREE.BoxGeometry(0.004, 0.006, 0.03), M.dark, [0.004, 0.0135, 0]);
  const lightStalk = group(w, [-0.06, 0.03, -0.1]);
  add(lightStalk, new THREE.CylinderGeometry(0.009, 0.007, 0.15, 12), M.dark, [-0.075, 0, 0], [0, 0, Math.PI / 2]);
  add(lightStalk, new THREE.CylinderGeometry(0.013, 0.013, 0.05, 16), M.trim, [-0.17, 0, 0], [0, 0, Math.PI / 2]);
  add(lightStalk, new THREE.CylinderGeometry(0.0135, 0.0135, 0.012, 16), std(0x9aa1a9), [-0.155, 0, 0], [0, 0, Math.PI / 2]);

  // Cruise control / speed limiter stalk: lower left, angled down so its tip
  // shows past the rim between 8 and 9 o'clock, as seen from the driver's seat.
  const cruiseStalk = group(w, [-0.05, -0.03, -0.08], [0, 0, 0.33]);
  add(cruiseStalk, new THREE.CylinderGeometry(0.007, 0.009, 0.19, 12), M.dark, [-0.095, 0, 0], [0, 0, Math.PI / 2]);
  add(cruiseStalk, new THREE.CylinderGeometry(0.015, 0.015, 0.045, 18), std(0x8a9099, { roughness: 0.45 }), [-0.21, 0, 0], [0, 0, Math.PI / 2]);
  add(cruiseStalk, new THREE.CircleGeometry(0.0145, 24), selfLit(iconTex('cruise', { fg: '#ffffff', bg: '#2a2d32', pad: 0.12 }), 0.3), [-0.2331, 0, 0], [0, -Math.PI / 2, 0], { cast: false });
  // same icon on the side facing the driver
  add(cruiseStalk, new THREE.PlaneGeometry(0.03, 0.022), selfLit(iconTex('cruise', { fg: '#ffffff', bg: '#2a2d32', pad: 0.12 }), 0.3), [-0.21, 0, 0.0155], [0, 0, 0], { cast: false });

  // Steering wheel adjustment lever, under the column; its handle drops into
  // the lower opening of the wheel, next to the bottom spoke.
  const steerLever = group(w, [0, -0.085, -0.15]);
  add(steerLever, rbox(0.1, 0.016, 0.03, 0.006), std(0x2a2d31, { roughness: 0.55 }), [-0.035, -0.02, 0], [0, 0, 0.75]);
  add(steerLever, rbox(0.05, 0.028, 0.05, 0.011), std(0x8a9099, { roughness: 0.45 }), [-0.072, -0.053, 0], [0, 0, 0.75]);

  // ---------- Lower-left controls: headlight leveler + dash dimmer ----------
  const leveler = group(root);
  add(leveler, rbox(0.012, 0.07, 0.045, 0.005), M.dark, [0.571, 0.755, -0.68]);
  const levelerWheel = group(leveler, [0.566, 0.755, -0.68]);
  add(levelerWheel, new THREE.CylinderGeometry(0.019, 0.019, 0.013, 28), M.knurl, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) add(levelerWheel, new THREE.BoxGeometry(0.002, 0.04, 0.0135), M.dark, [0, 0, 0], [0, 0, (i / 4) * Math.PI]);
  add(leveler, new THREE.PlaneGeometry(0.03, 0.03), selfLit(iconTex('headlightLevel', { bg: '#2a2d32', pad: 0.1 }), 0.25), [0.5745, 0.812, -0.68], FACE, { cast: false });

  const dimmer = group(root);
  add(dimmer, rbox(0.012, 0.07, 0.045, 0.005), M.dark, [0.571, 0.755, -0.745]);
  add(dimmer, new THREE.CylinderGeometry(0.019, 0.019, 0.013, 28), M.knurl, [0.566, 0.755, -0.745], [Math.PI / 2, 0, 0]);
  add(dimmer, new THREE.PlaneGeometry(0.03, 0.03), selfLit(iconTex('dimmer', { bg: '#2a2d32', pad: 0.12 }), 0.25), [0.5745, 0.812, -0.745], FACE, { cast: false });

  // ---------- Center stack ----------
  add(root, rbox(0.02, 0.15, 0.26, 0.01), M.dark, [0.57, 0.935, 0.02]);
  const screen = add(root, new THREE.PlaneGeometry(0.235, 0.13), selfLit(screenTexture(), 0.9), [0.5595, 0.935, 0.02], FACE, { cast: false });
  for (const z of [-0.14, 0.18]) {
    add(root, rbox(0.02, 0.07, 0.05, 0.01), M.dark, [0.57, 0.935, z]);
    for (let i = 0; i < 3; i++) add(root, new THREE.BoxGeometry(0.005, 0.005, 0.045), M.trim, [0.559, 0.915 + i * 0.02, z]);
  }

  const buttonDefs = [
    ['acBtn', 'Climatisation (A/C)', 'ac', '#ffffff', -0.08, 'ac'],
    ['frontDefrostBtn', 'Désembuage / dégivrage du pare-brise', 'frontDefrost', '#ffffff', -0.03, 'frontDefrost'],
    ['hazardBtn', 'Feux de détresse', 'hazard', '#ff4040', 0.02, 'hazard'],
    ['rearDefrostBtn', 'Dégivrage de la lunette arrière', 'rearDefrost', '#ffffff', 0.07, 'rearDefrost'],
    ['recircBtn', "Recyclage de l'air", 'recirc', '#ffffff', 0.12, 'recirc'],
    ['rearFogBtn', 'Feu de brouillard arrière', 'rearFog', '#ffffff', 0.17, 'rearFog'],
  ];
  const buttons = {};
  for (const [id, label, icon, fg, z, key] of buttonDefs) {
    const g = group(root);
    add(g, rbox(0.016, 0.036, 0.044, 0.006), M.dark, [0.567, 0.83, z]);
    const tex = iconTex(icon, { fg, bg: '#1b1e22', pad: 0.12 });
    add(g, new THREE.PlaneGeometry(0.034, 0.026), std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.4 }), [0.5585, 0.826, z], FACE, { cast: false });
    const ledMat = unique(std(0x2a2d31, { emissive: 0xffa31a, emissiveIntensity: 0 }));
    add(g, new THREE.BoxGeometry(0.003, 0.0035, 0.014), ledMat, [0.5585, 0.8445, z], [0, 0, 0], { cast: false });
    buttons[id] = { label, group: g, ledMat, key };
  }
  for (const z of [-0.06, 0.02, 0.1]) {
    add(root, new THREE.CylinderGeometry(0.022, 0.022, 0.02, 32), M.dark, [0.565, 0.765, z], [0, 0, Math.PI / 2]);
    add(root, new THREE.CylinderGeometry(0.023, 0.023, 0.004, 32), M.trim, [0.559, 0.765, z], [0, 0, Math.PI / 2]);
  }

  // ---------- Glovebox: cavity, lid, contents ----------
  add(root, new THREE.BoxGeometry(0.22, 0.01, 0.36), M.cavity, [0.69, 0.705, 0.45]);
  add(root, new THREE.BoxGeometry(0.01, 0.15, 0.36), M.cavity, [0.8, 0.78, 0.45]);
  add(root, new THREE.BoxGeometry(0.22, 0.01, 0.36), M.cavity, [0.69, 0.855, 0.45]);
  add(root, new THREE.BoxGeometry(0.22, 0.15, 0.01), M.cavity, [0.69, 0.78, 0.275]);
  add(root, new THREE.BoxGeometry(0.22, 0.15, 0.01), M.cavity, [0.69, 0.78, 0.625]);
  const lid = group(root, [0.575, 0.7, 0.45]);
  add(lid, rbox(0.016, 0.16, 0.36, 0.006), M.dash, [-0.006, 0.08, 0]);
  add(lid, rbox(0.012, 0.016, 0.09, 0.005), M.chrome, [-0.016, 0.135, 0]);

  const vest = group(root);
  add(vest, rbox(0.13, 0.05, 0.2, 0.018), std(0xd4ef2f, { roughness: 0.8, emissive: 0xd4ef2f, emissiveIntensity: 0.08 }), [0.69, 0.735, 0.4]);
  for (const z of [0.35, 0.45]) add(vest, new THREE.BoxGeometry(0.132, 0.006, 0.025), std(0xc4c9ce, { metalness: 0.6, roughness: 0.3 }), [0.69, 0.761, z]);

  const docMat = std(0xffffff, { map: docTexture(), roughness: 0.8 });
  const paper = std(0xf2efe6, { roughness: 0.9 });
  const registration = add(root, new THREE.BoxGeometry(0.15, 0.1, 0.004), [paper, paper, paper, paper, paper, docMat], [0.725, 0.77, 0.617]);
  const insurance = add(root, new THREE.BoxGeometry(0.08, 0.004, 0.06), std(0x86c98a, { roughness: 0.85 }), [0.63, 0.713, 0.55]);

  const constatMat = std(0xffffff, { map: docTexture('CONSTAT AMIABLE', '#2f6fe0', '#f4e27a'), roughness: 0.8 });
  const constatEdge = std(0xf4e27a, { roughness: 0.85 });
  const constat = add(root, new THREE.BoxGeometry(0.09, 0.006, 0.065), [constatEdge, constatEdge, constatMat, constatEdge, constatEdge, constatEdge], [0.72, 0.716, 0.56], [0, 0.1, 0]);

  // Disposable breathalyser (éthylotest): white tube + blue cap, on the vest
  const breathalyzer = group(root, [0.7, 0.772, 0.36], [Math.PI / 2, 0, 0.15]);
  add(breathalyzer, new THREE.CylinderGeometry(0.009, 0.009, 0.085, 16), std(0xf2f2ee, { roughness: 0.5 }));
  add(breathalyzer, new THREE.CylinderGeometry(0.0095, 0.0095, 0.02, 16), std(0x2f6fe0, { roughness: 0.4 }), [0, 0.05, 0]);
  add(breathalyzer, new THREE.CylinderGeometry(0.012, 0.012, 0.03, 16), std(0x86b7ff, { transparent: true, opacity: 0.7, roughness: 0.2 }), [0, -0.05, 0]);

  // Passenger airbag key switch, on the right-hand wall of the glovebox
  const airbagSwitch = group(root, [0.608, 0.79, 0.614], [0, -Math.PI / 2, 0]);
  add(airbagSwitch, rbox(0.01, 0.05, 0.05, 0.006), M.dark);
  const airbagKey = group(airbagSwitch, [-0.008, 0, 0]);
  add(airbagKey, new THREE.CylinderGeometry(0.013, 0.013, 0.006, 24), std(0x9aa1a9, { metalness: 0.6, roughness: 0.35 }), [0, 0, 0], [0, 0, Math.PI / 2]);
  add(airbagKey, new THREE.BoxGeometry(0.004, 0.018, 0.003), M.dark, [-0.004, 0, 0]);
  add(airbagSwitch, new THREE.PlaneGeometry(0.024, 0.024), selfLit(iconTex('airbagOff', { fg: '#ffffff', bg: '#2a2d32', pad: 0.08 }), 0.25), [-0.0055, 0.036, 0], FACE, { cast: false });

  // ---------- Windshield, wipers, A-pillars ----------
  const u = new THREE.Vector3(-0.67, 0.42, 0).normalize();
  const n = new THREE.Vector3(u.y, -u.x, 0);
  const ws = group(root, [1.12, 1.035, 0]);
  ws.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), u, n));
  noPick(add(ws, new THREE.PlaneGeometry(1.5, 0.8), glassMat, [0, 0.395, 0], [0, 0, 0], { cast: false, receive: false }));
  for (const x of [-0.77, 0.77]) add(ws, rbox(0.07, 0.82, 0.07, 0.025), M.dashTop, [x, 0.4, -0.02]);
  const wiperArms = [];
  for (const [px, len] of [[-0.05, 0.6], [-0.62, 0.52]]) {
    const arm = group(ws, [px, 0.04, 0.02]);
    add(arm, new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16), M.dark, [0, 0, 0], [Math.PI / 2, 0, 0]);
    add(arm, rbox(len, 0.012, 0.012, 0.004), M.dark, [len / 2, 0, 0.014]);
    add(arm, rbox(len * 0.82, 0.01, 0.018, 0.004), std(0x15171a, { roughness: 0.8 }), [len * 0.56, 0.004, 0.002]);
    wiperArms.push(arm);
  }
  add(root, rbox(0.12, 0.04, 1.58, 0.01), M.dark, [1.16, 1.02, 0]);
  add(root, rbox(0.95, 0.04, 1.66, 0.02), M.body, [1.66, 0.99, 0], [0, 0, -0.12]);
  for (const s of [1, -1]) {
    const mg = group(root, [0.42, 1.06, s * 1.0]);
    add(mg, rbox(0.12, 0.1, 0.2, 0.04), M.body);
    add(mg, new THREE.PlaneGeometry(0.17, 0.075), std(0xbfc8d0, { metalness: 0.9, roughness: 0.08 }), [-0.061, 0, 0], FACE, { cast: false });
  }

  // ---------- Roof, rear-view mirror, visors ----------
  add(root, new THREE.BoxGeometry(1.1, 0.04, 1.62), M.headliner, [-0.1, 1.47, 0]);
  add(root, rbox(0.08, 0.05, 1.6, 0.02), M.headliner, [0.46, 1.455, 0]);
  for (const z of [-0.42, 0.42]) add(root, rbox(0.12, 0.016, 0.36, 0.006), M.headliner, [0.39, 1.43, z], [0, 0, 0.15]);
  add(root, new THREE.CylinderGeometry(0.008, 0.008, 0.06, 10), M.dark, [0.47, 1.425, 0.02]);
  const mirror = group(root, [0.462, 1.4, 0.02]);
  const mirrorHead = group(mirror, [-0.006, -0.04, 0]);
  add(mirrorHead, rbox(0.045, 0.075, 0.27, 0.02), M.dark);
  const mirrorGlassMat = unique(std(0xd0d6dc, { metalness: 1, roughness: 0.06 }));
  add(mirrorHead, new THREE.PlaneGeometry(0.255, 0.062), mirrorGlassMat, [-0.0235, 0, 0], FACE, { cast: false });
  add(mirrorHead, rbox(0.03, 0.012, 0.04, 0.004), M.trim, [-0.012, -0.043, 0]);

  // ---------- Doors, floor, console, seat ----------
  for (const s of [-1, 1]) {
    add(root, rbox(1.15, 0.5, 0.06, 0.03), M.trim, [-0.05, 0.72, s * 0.82]);
    add(root, rbox(0.5, 0.05, 0.09, 0.02), M.seat, [-0.12, 0.88, s * 0.775]);
    add(root, rbox(1.15, 0.04, 0.09, 0.015), M.dashTop, [-0.05, 0.98, s * 0.82]);
    add(root, rbox(0.08, 0.5, 0.08, 0.02), M.headliner, [-0.58, 1.22, s * 0.8]);
    noPick(add(root, new THREE.PlaneGeometry(1.0, 0.44), glassMat, [-0.05, 1.2, s * 0.835], [0, 0, 0], { cast: false, receive: false }));
  }
  const doorPocket = add(root, rbox(0.42, 0.08, 0.07, 0.02), M.dark, [0.08, 0.53, -0.775]);
  add(root, new THREE.BoxGeometry(1.6, 0.04, 1.62), std(0x2f3237, { roughness: 1 }), [0.05, 0.29, 0]);
  add(root, rbox(0.8, 0.34, 0.24, 0.03), M.dash, [0.2, 0.46, 0.02]);
  const gear = group(root);
  add(gear, new THREE.CylinderGeometry(0.03, 0.055, 0.06, 20), M.leather, [0.3, 0.66, 0.02]);
  add(gear, new THREE.CylinderGeometry(0.008, 0.008, 0.1, 10), M.chrome, [0.3, 0.72, 0.02]);
  add(gear, new THREE.SphereGeometry(0.03, 24, 16), M.leather, [0.3, 0.78, 0.02]);
  const handbrake = add(root, rbox(0.25, 0.035, 0.045, 0.015), M.leather, [-0.02, 0.67, 0.02], [0, 0, -0.2]);
  const armrest = add(root, rbox(0.3, 0.08, 0.22, 0.03), M.seat, [-0.42, 0.72, 0.02]);
  add(root, rbox(0.5, 0.12, 0.5, 0.05), M.seat, [-0.3, 0.52, 0.42]);
  add(root, rbox(0.12, 0.6, 0.5, 0.05), M.seat, [-0.62, 0.86, 0.42], [0, 0, 0.18]);
  add(root, rbox(0.1, 0.16, 0.26, 0.04), M.seat, [-0.72, 1.24, 0.42]);

  // ---------- Parts ----------
  const wiperNames = ['Arrêt', 'Intermittent', 'Vitesse lente', 'Vitesse rapide'];
  const toggle = (key, on = 'Activé', off = 'Désactivé') => (s) => {
    s[key] = !s[key];
    return s[key] ? on : off;
  };

  const parts = {
    headlightLeveler: {
      label: 'Molette de réglage de la hauteur des feux',
      objects: [leveler],
      action: (s) => {
        s.leveler = (s.leveler + 1) % 4;
        return `Position ${s.leveler}`;
      },
    },
    dimmer: { label: "Molette d'intensité de l'éclairage du tableau de bord", objects: [dimmer] },
    lightStalk: { label: 'Commodo des feux et des clignotants', objects: [lightStalk], action: toggle('highBeam', 'Feux de route allumés', 'Feux de croisement') },
    cruiseStalk: { label: 'Commande du régulateur / limiteur de vitesse', objects: [cruiseStalk] },
    steeringAdjust: { label: 'Levier de réglage du volant (hauteur et profondeur)', objects: [steerLever] },
    wiperStalk: {
      label: 'Commodo des essuie-glaces',
      objects: [wiperStalk],
      action: (s) => {
        s.wiper = (s.wiper + 1) % 4;
        return wiperNames[s.wiper];
      },
    },
    rearWiperSwitch: {
      label: "Bague de commande de l'essuie-glace arrière",
      objects: [rearWiperRing],
      action: toggle('rearWiper', 'Essuie-glace arrière en marche', 'Essuie-glace arrière arrêté'),
    },
    wiperBlades: { label: "Balais d'essuie-glace", objects: wiperArms },
    steeringWheel: { label: 'Volant', objects: [rim, ...spokes] },
    horn: { label: 'Avertisseur sonore (klaxon)', objects: [hub] },
    cluster: { label: 'Compteur de vitesse et compte-tours', objects: [cluster] },
    fuelGauge: { label: 'Jauge de carburant', objects: [fuelGauge] },
    tempGauge: { label: 'Température du liquide de refroidissement', objects: [tempGauge] },
    screen: { label: 'Écran multimédia', objects: [screen] },
    rearMirror: { label: 'Rétroviseur intérieur', objects: [mirrorHead], action: toggle('mirrorNight', 'Position nuit', 'Position jour') },
    glovebox: { label: 'Boîte à gants', objects: [lid], neutral: true, action: toggle('glovebox', 'Ouverte', 'Fermée') },
    vest: { label: 'Gilet de haute visibilité', objects: [vest] },
    registration: { label: "Certificat d'immatriculation (carte grise)", objects: [registration] },
    insurance: { label: "Attestation d'assurance", objects: [insurance] },
    constat: { label: 'Constat amiable', objects: [constat] },
    breathalyzer: { label: 'Éthylotest', objects: [breathalyzer] },
    airbagSwitch: {
      label: "Commande de désactivation de l'airbag passager",
      objects: [airbagSwitch],
      action: toggle('airbagOff', 'Airbag passager désactivé (OFF)', 'Airbag passager activé (ON)'),
    },
    doorPocket: { label: 'Vide-poche de portière', objects: [doorPocket], neutral: true, message: 'Vide' },
    armrest: { label: 'Accoudoir central', objects: [armrest], neutral: true, message: 'Vide' },
    gearLever: { label: 'Levier de vitesses', objects: [gear] },
    handbrake: { label: 'Frein de stationnement', objects: [handbrake] },
  };
  for (const [id, l] of Object.entries(lights)) parts[id] = { label: l.label, objects: [l.mesh] };
  for (const [id, b] of Object.entries(buttons)) {
    parts[id] = {
      label: b.label,
      objects: [b.group],
      action: id === 'hazardBtn' ? toggle('hazard', 'Allumés', 'Éteints') : toggle(b.key),
    };
  }

  const approach = (cur, target, dt, speed = 10) => cur + (target - cur) * Math.min(1, dt * speed);

  return {
    root,
    parts,
    state,
    view: {
      mode: 'look',
      eye: [-0.22, 1.2, -0.37],
      lookAt: [0.6, 0.88, -0.14],
      fov: 60,
      fovRange: [22, 72],
      yawRange: 1.35,
      pitchRange: [-0.95, 0.6],
    },
    env: { fog: [18, 60], light: [3, 6, -2], shadowBox: 3, shadows: false, envIntensity: 1.05 },
    reset() {
      Object.assign(state, {
        wiper: 0,
        wiperAngle: 0,
        wiperClock: 0,
        mirrorNight: false,
        rearDefrost: false,
        frontDefrost: false,
        ac: false,
        recirc: false,
        hazard: false,
        highBeam: false,
        rearFog: false,
        rearWiper: false,
        airbagOff: false,
        glovebox: false,
        leveler: 0,
        resetAt: state.time,
      });
    },
    update(t, dt) {
      state.time = t;
      const selfTest = t - state.resetAt < 1.4;
      const blink = Math.sin(t * Math.PI * 3) > 0;

      // Wipers
      let target = 0;
      if (state.wiper > 0) {
        const sweep = state.wiper === 3 ? 0.75 : 1.3;
        const pause = state.wiper === 1 ? 2.0 : 0;
        state.wiperClock += dt;
        const cyc = state.wiperClock % (sweep + pause);
        target = cyc < sweep ? 1.45 * (0.5 - 0.5 * Math.cos((cyc / sweep) * Math.PI * 2)) : 0;
        state.wiperAngle = target;
      } else {
        state.wiperClock = 0;
        state.wiperAngle = approach(state.wiperAngle, 0, dt, 4);
      }
      for (const arm of wiperArms) arm.rotation.z = state.wiperAngle;
      wiperStalk.rotation.z = approach(wiperStalk.rotation.z, -0.12 * state.wiper, dt);

      // Mirror, glovebox, leveler
      mirrorHead.rotation.z = approach(mirrorHead.rotation.z, state.mirrorNight ? 0.17 : 0, dt);
      mirrorGlassMat.color.set(state.mirrorNight ? 0x7d858d : 0xd0d6dc);
      lid.rotation.z = approach(lid.rotation.z, state.glovebox ? 1.45 : 0, dt, 7);
      levelerWheel.rotation.z = approach(levelerWheel.rotation.z, -0.7 * state.leveler, dt);
      lightStalk.rotation.y = approach(lightStalk.rotation.y, state.highBeam ? -0.18 : 0, dt);
      rearWiperRing.rotation.x = approach(rearWiperRing.rotation.x, state.rearWiper ? 0.9 : 0, dt);
      airbagKey.rotation.x = approach(airbagKey.rotation.x, state.airbagOff ? Math.PI / 2 : 0, dt);

      // Buttons LEDs
      for (const b of Object.values(buttons)) {
        const on = b.key === 'hazard' ? state.hazard && blink : state[b.key];
        glow(b.ledMat, on ? 2.2 : 0, b.key === 'hazard' ? 0xff3b30 : 0xffa31a);
      }

      // Warning lights
      for (const [id, l] of Object.entries(lights)) {
        let on = selfTest;
        if (!selfTest) {
          if (id === 'rearDefrostLight') on = state.rearDefrost;
          else if (id === 'indicatorLight') on = state.hazard && blink;
          else if (id === 'highBeamLight') on = state.highBeam;
          else if (id === 'fogLight') on = state.rearFog;
          else on = false;
        }
        glow(l.mat, on ? 2.4 : 0.05);
      }
    },
  };
}
