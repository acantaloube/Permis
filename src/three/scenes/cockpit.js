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

// Two chrome-ringed dials read over the rim: speedometer on the left (clockwise),
// rev counter on the right (anticlockwise), a dark display between them.
function clusterTexture() {
  return canvasTex(1100, 340, (g, w, h) => {
    // binnacle interior (matte), dark pods and a central display
    g.fillStyle = '#16181b';
    g.fillRect(0, 0, w, h);
    const cy = 172;
    g.fillStyle = '#050607';
    for (const cx of [250, 850]) {
      g.beginPath();
      g.arc(cx, cy, 160, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#0b0d10';
    g.beginPath();
    g.roundRect(420, 46, 260, 252, 22);
    g.fill();
    g.strokeStyle = '#2a3038';
    g.lineWidth = 3;
    g.stroke();
    const dial = (cx, max, step, label, red, dir) => {
      const r = 128;
      const a0 = Math.PI * 0.75;
      const span = Math.PI * 1.5;
      const P = (a, rr) => [cx + dir * Math.cos(a) * rr, cy + Math.sin(a) * rr];
      // chrome ring
      const grd = g.createLinearGradient(cx, cy - r - 30, cx, cy + r + 30);
      grd.addColorStop(0, '#f2f4f6');
      grd.addColorStop(0.5, '#8d949c');
      grd.addColorStop(1, '#d9dde1');
      g.strokeStyle = grd;
      g.lineWidth = 9;
      g.beginPath();
      g.arc(cx, cy, r + 24, 0, Math.PI * 2);
      g.stroke();
      g.lineCap = 'round';
      if (red) {
        g.strokeStyle = '#e5484d';
        g.lineWidth = 9;
        g.beginPath();
        for (let k = 0; k <= 20; k++) {
          const [x, y] = P(a0 + span * (red + ((1 - red) * k) / 20), r - 7);
          k ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      for (let v = 0; v <= max; v += step / 2) {
        const major = v % step === 0;
        const a = a0 + (v / max) * span;
        const [x1, y1] = P(a, r - (major ? 22 : 13));
        const [x2, y2] = P(a, r);
        g.strokeStyle = major ? '#e9edf2' : '#6f7782';
        g.lineWidth = major ? 5 : 3;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
        if (major) {
          const [tx, ty] = P(a, r - 44);
          g.fillStyle = '#e9edf2';
          g.font = `600 19px ${FONT_STACK}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(String(v), tx, ty);
        }
      }
      g.fillStyle = '#8b939e';
      g.font = `500 19px ${FONT_STACK}`;
      g.fillText(label, cx, cy + 82);
      // needle at rest
      const [nx, ny] = P(a0, r - 18);
      g.strokeStyle = '#ff7a1a';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(nx, ny);
      g.stroke();
      g.fillStyle = '#1d2127';
      g.beginPath();
      g.arc(cx, cy, 17, 0, Math.PI * 2);
      g.fill();
    };
    dial(250, 220, 20, 'km/h', 0, 1);
    dial(850, 8, 1, 'x1000 tr/min', 6 / 8, -1);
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
  // "i-Cockpit" layout: small low wheel, instruments raised under a cowl and
  // read over the rim, touchscreen high in the centre flanked by two vents.
  add(root, rbox(0.55, 0.3, 1.05, 0.015), M.dash, [0.85, 0.86, -0.255]);
  add(root, rbox(0.55, 0.3, 0.15, 0.015), M.dash, [0.85, 0.86, 0.705]);
  add(root, rbox(0.55, 0.15, 0.36, 0.015), M.dash, [0.85, 0.935, 0.45]);
  // dash top, open over the driver where the instrument binnacle sits
  add(root, rbox(0.62, 0.05, 0.17, 0.02), M.dashTop, [0.9, 1.025, -0.705]);
  add(root, rbox(0.62, 0.05, 0.92, 0.02), M.dashTop, [0.9, 1.025, 0.33]);
  add(root, rbox(0.42, 0.05, 0.52, 0.02), M.dashTop, [1.0, 1.025, -0.37]);
  add(root, rbox(0.45, 0.28, 1.56, 0.03), M.dash, [0.95, 0.57, 0]);
  // knee-level shelf line running under the binnacle
  add(root, rbox(0.04, 0.03, 1.2, 0.012), M.dashTop, [0.585, 0.995, -0.18]);

  // Side vents at the dash ends, chrome surround
  for (const z of [-0.68, 0.68]) {
    add(root, rbox(0.012, 0.088, 0.14, 0.012), M.chrome, [0.572, 0.93, z]);
    add(root, rbox(0.02, 0.07, 0.12, 0.01), M.dark, [0.567, 0.93, z]);
    for (let i = 0; i < 3; i++) add(root, new THREE.BoxGeometry(0.005, 0.006, 0.11), M.trim, [0.556, 0.91 + i * 0.02, z]);
  }

  // ---------- Instrument cluster (raised binnacle, read over the wheel) ----------
  const binnacle = group(root, [0.68, 1.068, -0.37], [0, 0, -0.3]);
  add(binnacle, rbox(0.09, 0.15, 0.5, 0.02), M.dark, [0.045, 0, 0]);
  const cluster = add(binnacle, new THREE.PlaneGeometry(0.44, 0.136), selfLit(clusterTexture(), 0.85), [-0.0015, 0, 0], FACE, { cast: false });
  const fuelGauge = add(binnacle, new THREE.PlaneGeometry(0.035, 0.09), selfLit(barGauge('fuel'), 0.85), [-0.0025, 0, 0.2], FACE, { cast: false });
  const tempGauge = add(binnacle, new THREE.PlaneGeometry(0.035, 0.09), selfLit(barGauge('temp'), 0.85), [-0.0025, 0, -0.2], FACE, { cast: false });
  // cowl over the dials and its two cheeks
  add(root, rbox(0.24, 0.024, 0.56, 0.012), M.dashTop, [0.7, 1.16, -0.37], [0, 0, -0.08]);
  for (const dz of [-0.285, 0.285]) add(root, rbox(0.2, 0.15, 0.024, 0.01), M.dashTop, [0.69, 1.082, -0.37 + dz]);
  // brow under the dials
  add(root, rbox(0.12, 0.04, 0.56, 0.015), M.dash, [0.63, 0.962, -0.37]);

  const lightDefs = [
    ['oilLight', "Voyant de pression d'huile moteur", 'oil', '#ff3b30', -0.03, 0.042],
    ['batteryLight', 'Voyant de charge de la batterie', 'battery', '#ff3b30', 0, 0.042],
    ['engineLight', "Voyant d'anomalie moteur", 'engine', '#ffb020', 0.03, 0.042],
    ['rearDefrostLight', 'Témoin de dégivrage de la lunette arrière', 'rearDefrost', '#ffb020', -0.03, 0.014],
    ['brakeLight', 'Voyant de frein / frein de stationnement', 'brake', '#ff3b30', 0, 0.014],
    ['seatbeltLight', 'Témoin de ceinture non bouclée', 'seatbelt', '#ff3b30', 0.03, 0.014],
    ['indicatorLight', 'Témoin des clignotants', 'indicators', '#30d158', -0.03, -0.014],
    ['highBeamLight', 'Témoin des feux de route', 'highBeam', '#3b82f6', 0, -0.014],
    ['fogLight', 'Témoin du feu de brouillard arrière', 'rearFog', '#ffb020', 0.03, -0.014],
    ['coolantTempLight', 'Voyant de température trop élevée du liquide de refroidissement', 'temp', '#ff3b30', -0.03, -0.042],
    ['doorLight', "Voyant de portière mal fermée", 'door', '#ff3b30', 0, -0.042],
    ['tpmsLight', 'Voyant de baisse de pression des pneumatiques', 'tpms', '#ffb020', 0.03, -0.042],
  ];
  const lights = {};
  for (const [id, label, icon, color, z, y] of lightDefs) {
    const tex = iconTex(icon, { size: 96, pad: 0.08 });
    const mat = unique(std(0x0b0d10, { emissive: color, emissiveMap: tex, emissiveIntensity: 0.05, roughness: 0.4 }));
    const mesh = add(binnacle, new THREE.PlaneGeometry(0.021, 0.021), mat, [-0.0025, y, z], FACE, { cast: false });
    lights[id] = { label, mesh, mat, color };
  }

  // ---------- Steering wheel (small, flat top and bottom), column and stalks ----------
  const wheel = group(root, [0.2, 0.85, -0.37], [0, 0, -0.4]);
  const w = group(wheel, [0, 0, 0], [0, -Math.PI / 2, 0]);
  const rimPts = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const x = 0.176 * Math.cos(a);
    let y = 0.176 * Math.sin(a);
    if (y < -0.142) y = -0.142 + (y + 0.142) * 0.15;
    if (y > 0.158) y = 0.158 + (y - 0.158) * 0.35;
    rimPts.push(new THREE.Vector3(x, y, 0));
  }
  const rim = add(w, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true), 180, 0.02, 14, true), M.leather);
  const spokeMat = std(0x2b2e33, { roughness: 0.6 });
  const spokes = [
    add(w, rbox(0.11, 0.05, 0.022, 0.012), M.leather, [0.115, -0.015, 0.005]),
    add(w, rbox(0.11, 0.05, 0.022, 0.012), M.leather, [-0.115, -0.015, 0.005]),
    add(w, rbox(0.032, 0.11, 0.02, 0.01), M.leather, [0.04, -0.095, 0.004], [0, 0, 0.38]),
    add(w, rbox(0.032, 0.11, 0.02, 0.01), M.leather, [-0.04, -0.095, 0.004], [0, 0, -0.38]),
  ];
  // satin inserts: spoke button pads and the chrome "U" on the lower spoke
  for (const sx of [-1, 1]) {
    add(w, rbox(0.06, 0.036, 0.008, 0.008), spokeMat, [sx * 0.11, -0.015, 0.017]);
    add(w, new THREE.CylinderGeometry(0.009, 0.009, 0.006, 20), M.chrome, [sx * 0.125, -0.015, 0.022], [Math.PI / 2, 0, 0]);
  }
  add(w, rbox(0.075, 0.014, 0.012, 0.005), M.chrome, [0, -0.135, 0.01]);
  const hub = add(w, new THREE.CylinderGeometry(0.064, 0.058, 0.05, 36), M.leather, [0, 0.005, 0.015], [Math.PI / 2, 0, 0]);
  hub.scale.set(1.12, 1, 0.95);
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
  // Twist ring on the lights stalk: rear fog lamp (as on the real car)
  const fogRing = group(lightStalk, [-0.135, 0, 0]);
  add(fogRing, new THREE.CylinderGeometry(0.0125, 0.0125, 0.02, 16), std(0x9aa1a9, { roughness: 0.45 }), [0, 0, 0], [0, 0, Math.PI / 2]);
  add(fogRing, new THREE.BoxGeometry(0.004, 0.005, 0.016), std(0xffb020, { emissive: 0xffb020, emissiveIntensity: 0.3 }), [0, 0.0125, 0]);

  // Cruise control / speed limiter stalk, below the lights stalk
  const cruiseStalk = group(w, [-0.06, -0.02, -0.075], [0, 0, 0.3]);
  add(cruiseStalk, new THREE.CylinderGeometry(0.006, 0.007, 0.13, 12), M.dark, [-0.065, 0, 0], [0, 0, Math.PI / 2]);
  add(cruiseStalk, new THREE.CylinderGeometry(0.011, 0.011, 0.03, 16), std(0x7c838c, { roughness: 0.5 }), [-0.14, 0, 0], [0, 0, Math.PI / 2]);
  add(cruiseStalk, new THREE.CircleGeometry(0.0105, 20), selfLit(iconTex('cruise', { fg: '#ffffff', bg: '#2a2d32', pad: 0.12 }), 0.3), [-0.1555, 0, 0], [0, -Math.PI / 2, 0], { cast: false });

  // Steering wheel adjustment lever, under the column
  const steerLever = group(w, [0, -0.072, -0.15]);
  add(steerLever, rbox(0.11, 0.014, 0.03, 0.006), std(0x2a2d31, { roughness: 0.55 }), [-0.04, 0, 0], [0, 0, 0.25]);
  add(steerLever, rbox(0.03, 0.02, 0.035, 0.008), M.trim, [-0.095, -0.012, 0], [0, 0, 0.25]);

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

  // ---------- Center stack: touchscreen between two vents, one chrome frame ----------
  const stack = group(root, [0.556, 0.975, 0.0], [0, -0.15, 0]);
  add(stack, rbox(0.012, 0.165, 0.45, 0.02), M.chrome, [0.008, 0, 0]);
  add(stack, rbox(0.02, 0.15, 0.435, 0.016), M.dark, [0, 0, 0]);
  const screen = add(stack, new THREE.PlaneGeometry(0.215, 0.13), selfLit(screenTexture(), 0.9), [-0.0105, 0, 0], FACE, { cast: false });
  for (const z of [-0.163, 0.163]) {
    add(stack, rbox(0.006, 0.12, 0.075, 0.008), M.cavity, [-0.008, 0, z]);
    for (let i = 0; i < 5; i++) add(stack, new THREE.BoxGeometry(0.005, 0.005, 0.068), M.trim, [-0.012, -0.044 + i * 0.022, z]);
  }

  // Button strip under the screen, hazard switch in the middle
  add(root, rbox(0.012, 0.05, 0.4, 0.008), M.dark, [0.569, 0.855, 0.0]);
  const buttonDefs = [
    ['frontDefrostBtn', 'Désembuage / dégivrage du pare-brise', 'frontDefrost', '#ffffff', -0.1, 'frontDefrost'],
    ['rearDefrostBtn', 'Dégivrage de la lunette arrière', 'rearDefrost', '#ffffff', -0.05, 'rearDefrost'],
    ['hazardBtn', 'Feux de détresse', 'hazard', '#ff4040', 0.0, 'hazard'],
    ['recircBtn', "Recyclage de l'air", 'recirc', '#ffffff', 0.05, 'recirc'],
    ['acBtn', 'Climatisation (A/C)', 'ac', '#ffffff', 0.1, 'ac'],
  ];
  const buttons = {};
  for (const [id, label, icon, fg, z, key] of buttonDefs) {
    const g = group(root);
    add(g, rbox(0.016, 0.036, 0.044, 0.006), M.dark, [0.561, 0.855, z]);
    const tex = iconTex(icon, { fg, bg: '#1b1e22', pad: 0.12 });
    add(g, new THREE.PlaneGeometry(0.034, 0.026), std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.4 }), [0.5525, 0.851, z], FACE, { cast: false });
    const ledMat = unique(std(0x2a2d31, { emissive: 0xffa31a, emissiveIntensity: 0 }));
    add(g, new THREE.BoxGeometry(0.003, 0.0035, 0.014), ledMat, [0.5525, 0.8695, z], [0, 0, 0], { cast: false });
    buttons[id] = { label, group: g, ledMat, key };
  }
  // audio volume knob and central-locking switch at the ends of the strip
  add(root, new THREE.CylinderGeometry(0.017, 0.017, 0.022, 32), M.knurl, [0.556, 0.855, -0.155], [0, 0, Math.PI / 2]);
  add(root, rbox(0.016, 0.036, 0.044, 0.006), M.dark, [0.561, 0.855, 0.155]);
  add(root, new THREE.PlaneGeometry(0.03, 0.022), selfLit(canvasTex(96, 72, (g) => {
    g.fillStyle = '#1b1e22';
    g.fillRect(0, 0, 96, 72);
    g.strokeStyle = '#e9edf2';
    g.lineWidth = 6;
    g.strokeRect(32, 34, 32, 26);
    g.beginPath();
    g.arc(48, 34, 11, Math.PI, 0);
    g.stroke();
  }), 0.3), [0.5525, 0.851, 0.155], FACE, { cast: false });
  // storage cubby below
  add(root, rbox(0.02, 0.09, 0.26, 0.015), M.cavity, [0.566, 0.755, 0.0]);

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
  for (const s of [-1, 1]) add(root, rbox(0.09, 0.022, 0.014, 0.006), M.chrome, [0.22, 0.93, s * 0.785]);
  const doorPocket = add(root, rbox(0.42, 0.08, 0.07, 0.02), M.dark, [0.08, 0.53, -0.775]);
  add(root, new THREE.BoxGeometry(1.6, 0.04, 1.62), std(0x2f3237, { roughness: 1 }), [0.05, 0.29, 0]);
  add(root, rbox(0.8, 0.34, 0.24, 0.03), M.dash, [0.2, 0.46, 0.02]);
  const gear = group(root);
  add(gear, new THREE.CylinderGeometry(0.03, 0.055, 0.06, 20), M.leather, [0.3, 0.66, 0.02]);
  add(gear, new THREE.CylinderGeometry(0.008, 0.008, 0.1, 10), M.chrome, [0.3, 0.72, 0.02]);
  add(gear, new THREE.SphereGeometry(0.03, 24, 16), M.leather, [0.3, 0.78, 0.02]);
  add(gear, new THREE.SphereGeometry(0.031, 24, 12, 0, Math.PI * 2, 0, 0.9), M.chrome, [0.3, 0.781, 0.02]);
  for (const dz of [-0.125, 0.125]) add(root, rbox(0.55, 0.012, 0.012, 0.005), M.chrome, [0.3, 0.632, 0.02 + dz]);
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
    rearFogBtn: { label: 'Feu de brouillard arrière (bague du commodo des feux)', objects: [fogRing], action: toggle('rearFog') },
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
      lookAt: [0.6, 0.95, -0.12],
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
      fogRing.rotation.x = approach(fogRing.rotation.x, state.rearFog ? -0.9 : 0, dt);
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
