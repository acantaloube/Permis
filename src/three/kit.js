/**
 * Small toolkit shared by the 3D scenes: materials, rounded boxes,
 * canvas textures and the pictograms drawn on dashboard / engine parts.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const COLORS = {
  body: 0x4f6378,
  bodyShade: 0x40516a,
  glass: 0x2a333d,
  trim: 0x2c3036,
  trimSoft: 0x454a52,
  rubber: 0x232528,
  metal: 0xa8afb7,
  chrome: 0xd5dade,
  amber: 0xff9f0a,
  red: 0xe5484d,
  white: 0xf4f4f2,
};

export function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...opts });
}

/** Ground-like material: the viewer darkens it automatically in dark mode. */
export function ground(color, opts = {}) {
  const m = std(color, { roughness: 0.95, ...opts });
  m.userData.ground = color;
  return m;
}

/** Material whose glow is animated by a scene: never cloned by the viewer. */
export function unique(mat) {
  mat.userData.unique = true;
  return mat;
}

export function rbox(w, h, d, r = 0.02, seg = 3) {
  const rr = Math.max(0.0005, Math.min(r, Math.min(w, h, d) / 2 - 0.0005));
  return new RoundedBoxGeometry(w, h, d, seg, rr);
}

export function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

export function group(parent, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  g.rotation.set(rot[0], rot[1], rot[2]);
  if (parent) parent.add(g);
  return g;
}

/** Excludes an object (glass, decals…) from picking so clicks go through it. */
export function noPick(obj) {
  obj.traverse((o) => {
    if (o.isMesh) o.raycast = () => {};
  });
  return obj;
}

/** Sets the "resting" glow of a material (the viewer may temporarily override it for highlights). */
export function glow(mat, intensity, color) {
  const base = (mat.userData.base ??= { emissive: mat.emissive.clone(), intensity: mat.emissiveIntensity });
  if (color !== undefined) base.emissive.set(color);
  base.intensity = intensity;
  if (!mat.userData.highlighted) {
    mat.emissive.copy(base.emissive);
    mat.emissiveIntensity = intensity;
  }
}

export function canvasTex(w, h, draw, { srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONT = '"Inter", "Helvetica Neue", Arial, sans-serif';

/** Square icon texture. `fg` = stroke/fill colour, `bg` = background (null = black, used as emissive map). */
export function iconTex(icon, { fg = '#ffffff', bg = '#000000', size = 128, pad = 0 } = {}) {
  return canvasTex(size, size, (g, s) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, s, s);
    g.save();
    if (pad) {
      g.translate(s * pad, s * pad);
      g.scale(1 - 2 * pad, 1 - 2 * pad);
    }
    g.strokeStyle = fg;
    g.fillStyle = fg;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = s * 0.065;
    ICONS[icon](g, s);
    g.restore();
  });
}

function wavyArrow(g, x, y0, y1, amp) {
  g.beginPath();
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = y0 + (y1 - y0) * t;
    const xx = x + Math.sin(t * Math.PI * 2) * amp;
    if (i === 0) g.moveTo(xx, y);
    else g.lineTo(xx, y);
  }
  g.stroke();
  const ah = Math.abs(y1 - y0) * 0.22;
  g.beginPath();
  g.moveTo(x - ah * 0.7, y1 + ah);
  g.lineTo(x, y1);
  g.lineTo(x + ah * 0.7, y1 + ah);
  g.stroke();
}

export const ICONS = {
  oil(g, s) {
    g.beginPath();
    g.moveTo(s * 0.2, s * 0.66);
    g.lineTo(s * 0.2, s * 0.48);
    g.lineTo(s * 0.36, s * 0.48);
    g.lineTo(s * 0.42, s * 0.42);
    g.lineTo(s * 0.56, s * 0.42);
    g.lineTo(s * 0.62, s * 0.5);
    g.lineTo(s * 0.86, s * 0.4);
    g.lineTo(s * 0.68, s * 0.66);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.49, s * 0.42);
    g.lineTo(s * 0.49, s * 0.34);
    g.moveTo(s * 0.41, s * 0.34);
    g.lineTo(s * 0.57, s * 0.34);
    g.moveTo(s * 0.2, s * 0.52);
    g.lineTo(s * 0.1, s * 0.46);
    g.lineTo(s * 0.1, s * 0.58);
    g.lineTo(s * 0.2, s * 0.6);
    g.stroke();
    g.beginPath();
    g.arc(s * 0.87, s * 0.58, s * 0.045, 0, Math.PI * 2);
    g.fill();
  },
  battery(g, s) {
    g.strokeRect(s * 0.18, s * 0.34, s * 0.64, s * 0.4);
    g.fillRect(s * 0.27, s * 0.26, s * 0.1, s * 0.08);
    g.fillRect(s * 0.63, s * 0.26, s * 0.1, s * 0.08);
    g.beginPath();
    g.moveTo(s * 0.27, s * 0.54);
    g.lineTo(s * 0.41, s * 0.54);
    g.moveTo(s * 0.34, s * 0.47);
    g.lineTo(s * 0.34, s * 0.61);
    g.moveTo(s * 0.59, s * 0.54);
    g.lineTo(s * 0.73, s * 0.54);
    g.stroke();
  },
  engine(g, s) {
    g.beginPath();
    g.moveTo(s * 0.14, s * 0.44);
    g.lineTo(s * 0.14, s * 0.66);
    g.moveTo(s * 0.14, s * 0.55);
    g.lineTo(s * 0.24, s * 0.55);
    g.lineTo(s * 0.24, s * 0.42);
    g.lineTo(s * 0.36, s * 0.42);
    g.lineTo(s * 0.42, s * 0.34);
    g.lineTo(s * 0.66, s * 0.34);
    g.lineTo(s * 0.7, s * 0.42);
    g.lineTo(s * 0.78, s * 0.42);
    g.lineTo(s * 0.78, s * 0.5);
    g.lineTo(s * 0.88, s * 0.44);
    g.lineTo(s * 0.88, s * 0.72);
    g.lineTo(s * 0.78, s * 0.66);
    g.lineTo(s * 0.78, s * 0.72);
    g.lineTo(s * 0.34, s * 0.72);
    g.lineTo(s * 0.24, s * 0.64);
    g.lineTo(s * 0.24, s * 0.55);
    g.moveTo(s * 0.48, s * 0.34);
    g.lineTo(s * 0.48, s * 0.26);
    g.moveTo(s * 0.4, s * 0.26);
    g.lineTo(s * 0.58, s * 0.26);
    g.stroke();
  },
  rearDefrost(g, s) {
    g.strokeRect(s * 0.16, s * 0.3, s * 0.68, s * 0.46);
    const amp = s * 0.035;
    [0.33, 0.5, 0.67].forEach((x) => wavyArrow(g, s * x, s * 0.7, s * 0.2, amp));
  },
  frontDefrost(g, s) {
    g.beginPath();
    g.moveTo(s * 0.12, s * 0.78);
    g.quadraticCurveTo(s * 0.5, s * 0.64, s * 0.88, s * 0.78);
    g.lineTo(s * 0.78, s * 0.3);
    g.quadraticCurveTo(s * 0.5, s * 0.22, s * 0.22, s * 0.3);
    g.closePath();
    g.stroke();
    const amp = s * 0.03;
    [0.36, 0.5, 0.64].forEach((x) => wavyArrow(g, s * x, s * 0.66, s * 0.36, amp));
  },
  hazard(g, s) {
    g.lineWidth = s * 0.07;
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.14);
    g.lineTo(s * 0.9, s * 0.84);
    g.lineTo(s * 0.1, s * 0.84);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.42);
    g.lineTo(s * 0.68, s * 0.73);
    g.lineTo(s * 0.32, s * 0.73);
    g.closePath();
    g.stroke();
  },
  brake(g, s) {
    g.beginPath();
    g.arc(s * 0.5, s * 0.5, s * 0.24, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(s * 0.5, s * 0.5, s * 0.38, Math.PI * 0.72, Math.PI * 1.28);
    g.stroke();
    g.beginPath();
    g.arc(s * 0.5, s * 0.5, s * 0.38, -Math.PI * 0.28, Math.PI * 0.28);
    g.stroke();
    g.font = `800 ${s * 0.34}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('!', s * 0.5, s * 0.52);
  },
  seatbelt(g, s) {
    g.beginPath();
    g.arc(s * 0.5, s * 0.22, s * 0.09, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(s * 0.32, s * 0.86);
    g.lineTo(s * 0.34, s * 0.46);
    g.quadraticCurveTo(s * 0.5, s * 0.36, s * 0.66, s * 0.46);
    g.lineTo(s * 0.68, s * 0.86);
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.62, s * 0.38);
    g.lineTo(s * 0.4, s * 0.78);
    g.stroke();
  },
  indicators(g, s) {
    const arrow = (dir) => {
      g.beginPath();
      const cx = s * 0.5 + dir * s * 0.22;
      g.moveTo(cx + dir * s * 0.2, s * 0.5);
      g.lineTo(cx - dir * s * 0.02, s * 0.3);
      g.lineTo(cx - dir * s * 0.02, s * 0.42);
      g.lineTo(cx - dir * s * 0.16, s * 0.42);
      g.lineTo(cx - dir * s * 0.16, s * 0.58);
      g.lineTo(cx - dir * s * 0.02, s * 0.58);
      g.lineTo(cx - dir * s * 0.02, s * 0.7);
      g.closePath();
      g.fill();
    };
    arrow(-1);
    arrow(1);
  },
  highBeam(g, s) {
    g.beginPath();
    g.moveTo(s * 0.62, s * 0.26);
    g.quadraticCurveTo(s * 0.94, s * 0.5, s * 0.62, s * 0.74);
    g.closePath();
    g.stroke();
    g.beginPath();
    [0.32, 0.44, 0.56, 0.68].forEach((y) => {
      g.moveTo(s * 0.12, s * y);
      g.lineTo(s * 0.48, s * y);
    });
    g.stroke();
  },
  rearFog(g, s) {
    g.beginPath();
    g.moveTo(s * 0.38, s * 0.26);
    g.quadraticCurveTo(s * 0.06, s * 0.5, s * 0.38, s * 0.74);
    g.closePath();
    g.stroke();
    g.beginPath();
    [0.34, 0.5, 0.66].forEach((y) => {
      g.moveTo(s * 0.52, s * y);
      g.lineTo(s * 0.9, s * y);
    });
    g.moveTo(s * 0.7, s * 0.24);
    g.bezierCurveTo(s * 0.62, s * 0.4, s * 0.78, s * 0.6, s * 0.7, s * 0.76);
    g.stroke();
  },
  fuel(g, s) {
    g.strokeRect(s * 0.24, s * 0.24, s * 0.32, s * 0.56);
    g.fillRect(s * 0.3, s * 0.3, s * 0.2, s * 0.16);
    g.beginPath();
    g.moveTo(s * 0.56, s * 0.36);
    g.lineTo(s * 0.7, s * 0.42);
    g.lineTo(s * 0.7, s * 0.66);
    g.quadraticCurveTo(s * 0.7, s * 0.74, s * 0.78, s * 0.72);
    g.lineTo(s * 0.78, s * 0.36);
    g.lineTo(s * 0.7, s * 0.28);
    g.moveTo(s * 0.18, s * 0.8);
    g.lineTo(s * 0.62, s * 0.8);
    g.stroke();
  },
  temp(g, s) {
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.16);
    g.lineTo(s * 0.5, s * 0.6);
    g.moveTo(s * 0.5, s * 0.26);
    g.lineTo(s * 0.62, s * 0.26);
    g.moveTo(s * 0.5, s * 0.38);
    g.lineTo(s * 0.62, s * 0.38);
    g.moveTo(s * 0.5, s * 0.5);
    g.lineTo(s * 0.62, s * 0.5);
    g.stroke();
    g.beginPath();
    g.arc(s * 0.5, s * 0.66, s * 0.08, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    [0.8, 0.9].forEach((y) => {
      g.moveTo(s * 0.14, s * y);
      g.bezierCurveTo(s * 0.3, s * (y - 0.06), s * 0.36, s * (y + 0.06), s * 0.5, s * y);
      g.bezierCurveTo(s * 0.64, s * (y - 0.06), s * 0.7, s * (y + 0.06), s * 0.86, s * y);
    });
    g.stroke();
  },
  headlightLevel(g, s) {
    g.beginPath();
    g.moveTo(s * 0.66, s * 0.2);
    g.quadraticCurveTo(s * 0.98, s * 0.46, s * 0.66, s * 0.72);
    g.closePath();
    g.stroke();
    g.beginPath();
    [0.3, 0.46, 0.62].forEach((y) => {
      g.moveTo(s * 0.54, s * y);
      g.lineTo(s * 0.2, s * (y + 0.1));
    });
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.38, s * 0.14);
    g.lineTo(s * 0.38, s * 0.9);
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.28, s * 0.24);
    g.lineTo(s * 0.38, s * 0.12);
    g.lineTo(s * 0.48, s * 0.24);
    g.moveTo(s * 0.28, s * 0.8);
    g.lineTo(s * 0.38, s * 0.92);
    g.lineTo(s * 0.48, s * 0.8);
    g.stroke();
  },
  dimmer(g, s) {
    g.beginPath();
    g.arc(s * 0.5, s * 0.5, s * 0.16, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.moveTo(s * 0.5 + Math.cos(a) * s * 0.26, s * 0.5 + Math.sin(a) * s * 0.26);
      g.lineTo(s * 0.5 + Math.cos(a) * s * 0.38, s * 0.5 + Math.sin(a) * s * 0.38);
    }
    g.stroke();
  },
  washer(g, s) {
    g.beginPath();
    g.moveTo(s * 0.12, s * 0.82);
    g.quadraticCurveTo(s * 0.5, s * 0.7, s * 0.88, s * 0.82);
    g.lineTo(s * 0.78, s * 0.34);
    g.quadraticCurveTo(s * 0.5, s * 0.26, s * 0.22, s * 0.34);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.72);
    g.lineTo(s * 0.5, s * 0.6);
    g.stroke();
    for (let i = -2; i <= 2; i++) {
      for (let k = 1; k <= 3; k++) {
        const a = -Math.PI / 2 + i * 0.32;
        g.beginPath();
        g.arc(s * 0.5 + Math.cos(a) * s * 0.08 * k, s * 0.58 + Math.sin(a) * s * 0.08 * k, s * 0.022, 0, Math.PI * 2);
        g.fill();
      }
    }
  },
  ac(g, s) {
    g.font = `700 ${s * 0.36}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('A/C', s * 0.5, s * 0.52);
  },
  recirc(g, s) {
    g.beginPath();
    g.moveTo(s * 0.12, s * 0.74);
    g.lineTo(s * 0.18, s * 0.56);
    g.lineTo(s * 0.32, s * 0.5);
    g.lineTo(s * 0.44, s * 0.36);
    g.lineTo(s * 0.7, s * 0.36);
    g.lineTo(s * 0.84, s * 0.5);
    g.lineTo(s * 0.88, s * 0.74);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(s * 0.5, s * 0.6, s * 0.12, Math.PI * 0.1, Math.PI * 1.7);
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.62, s * 0.44);
    g.lineTo(s * 0.62, s * 0.56);
    g.lineTo(s * 0.52, s * 0.5);
    g.stroke();
  },
  coolant(g, s) {
    ICONS.temp(g, s);
  },
  brakeFluid(g, s) {
    ICONS.brake(g, s);
  },
  oilCan(g, s) {
    ICONS.oil(g, s);
  },
  /** Car seen from above with the front-left door open. */
  door(g, s) {
    g.beginPath();
    g.moveTo(s * 0.38, s * 0.12);
    g.lineTo(s * 0.62, s * 0.12);
    g.quadraticCurveTo(s * 0.72, s * 0.12, s * 0.72, s * 0.24);
    g.lineTo(s * 0.72, s * 0.8);
    g.quadraticCurveTo(s * 0.72, s * 0.9, s * 0.62, s * 0.9);
    g.lineTo(s * 0.38, s * 0.9);
    g.quadraticCurveTo(s * 0.28, s * 0.9, s * 0.28, s * 0.8);
    g.lineTo(s * 0.28, s * 0.62);
    g.moveTo(s * 0.28, s * 0.4);
    g.lineTo(s * 0.28, s * 0.24);
    g.quadraticCurveTo(s * 0.28, s * 0.12, s * 0.38, s * 0.12);
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.28, s * 0.4);
    g.lineTo(s * 0.1, s * 0.56);
    g.stroke();
  },
  /** Tyre cross-section with an exclamation mark (low tyre pressure). */
  tpms(g, s) {
    g.beginPath();
    g.moveTo(s * 0.2, s * 0.2);
    g.quadraticCurveTo(s * 0.1, s * 0.5, s * 0.22, s * 0.74);
    g.lineTo(s * 0.78, s * 0.74);
    g.quadraticCurveTo(s * 0.9, s * 0.5, s * 0.8, s * 0.2);
    g.stroke();
    g.beginPath();
    [0.3, 0.43, 0.57, 0.7].forEach((x) => {
      g.moveTo(s * x, s * 0.74);
      g.lineTo(s * x, s * 0.84);
    });
    g.stroke();
    g.font = `800 ${s * 0.4}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('!', s * 0.5, s * 0.47);
  },
  /** Cruise control: speedometer with an arrow. */
  cruise(g, s) {
    g.beginPath();
    g.arc(s * 0.5, s * 0.58, s * 0.3, Math.PI * 0.9, Math.PI * 2.1);
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.58);
    g.lineTo(s * 0.68, s * 0.4);
    g.stroke();
    g.beginPath();
    g.arc(s * 0.5, s * 0.58, s * 0.06, 0, Math.PI * 2);
    g.fill();
  },
  /** Passenger airbag OFF. */
  airbagOff(g, s) {
    g.beginPath();
    g.arc(s * 0.3, s * 0.24, s * 0.08, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(s * 0.26, s * 0.36);
    g.lineTo(s * 0.3, s * 0.62);
    g.lineTo(s * 0.48, s * 0.62);
    g.stroke();
    g.beginPath();
    g.arc(s * 0.66, s * 0.36, s * 0.16, 0, Math.PI * 2);
    g.stroke();
    g.font = `800 ${s * 0.2}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('OFF', s * 0.5, s * 0.84);
  },
};

export function plateTex(text = 'AB-123-CD') {
  return canvasTex(1040, 220, (g, w, h) => {
    g.fillStyle = '#f7f7f5';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f4fbf';
    g.fillRect(0, 0, 110, h);
    g.fillRect(w - 110, 0, 110, h);
    g.fillStyle = '#f2c94c';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.arc(55 + Math.cos(a) * 30, 70 + Math.sin(a) * 30, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffffff';
    g.font = `700 64px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('F', 55, 165);
    g.font = `700 70px ${FONT}`;
    g.fillText('75', w - 55, 160);
    g.fillStyle = '#16181b';
    g.font = `700 150px ${FONT}`;
    g.fillText(text, w / 2, h / 2 + 6);
    g.strokeStyle = '#16181b';
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
  });
}

/** Text label texture, e.g. MIN/MAX marks. */
export function labelTex(lines, { w = 256, h = 256, fg = '#222', bg = 'rgba(0,0,0,0)', size = 40, weight = 700 } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.strokeStyle = fg;
    g.font = `${weight} ${size}px ${FONT}`;
    g.textBaseline = 'middle';
    lines.forEach((l) => {
      g.textAlign = l.align || 'left';
      if (l.line) {
        g.lineWidth = l.width || 5;
        g.beginPath();
        g.moveTo(l.line[0], l.line[1]);
        g.lineTo(l.line[2], l.line[3]);
        g.stroke();
      } else {
        g.font = `${l.weight || weight} ${l.size || size}px ${FONT}`;
        g.fillText(l.text, l.x, l.y);
      }
    });
  });
}

export const FONT_STACK = FONT;
