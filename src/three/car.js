/**
 * Procedural compact hatchback with the proportions and equipment layout of a
 * Peugeot 308 II (2013–2017, halogen "Active" trim): the typical French driving-school car.
 * Generic shapes only, no badges.
 *
 * Forward = +X, up = +Y, right (curb side in France) = +Z. Wheels touch the ground at y = 0.
 * Length 4.25 m, width 1.80 m, height 1.46 m, wheelbase 2.62 m, 205/55 R16 tyres.
 * Profile points were measured on side photos of the real car.
 *
 * The body is a side-profile extrusion, finely tessellated, then bent by deform():
 * tumblehome, tucked sills, bonnet crown, wrap-around windscreen, rounded nose and tail in plan.
 * Lamps, windows and trims are thin "patches" laid on the same bent surfaces.
 */
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS as C, std, unique, rbox, add, group, noPick, plateTex, labelTex } from './kit.js';

export const CAR_FRONT = 2.19;
export const CAR_REAR = -2.063;

const WHEEL_X = 1.31;
const WHEEL_Y = 0.313;
const WHEEL_SCALE = 0.883; // the wheel is modelled at r = 0.358 m; 205/55 R16 is r = 0.316 m
const TRACK_Z = 0.77;
const HALF_W = 0.902;
const ARCH_R = 0.395; // outline radius (≈ 0.355 m once the bevel is added)
const ARCH_Y = 0.32;
const BT = 0.12; // body: rounding across the width
const BS = 0.04; // body: outline growth of the rounding
const CAB_W = 0.85; // greenhouse half width before tumblehome
const CBT = 0.11;
const CBS = 0.02;

const BOOT_FRONT = -1.3;
const BOOT_FLOOR = 0.66;
const BOOT_HALF = 0.6;
const BAY_REAR = 1.17;
const BAY_FRONT = 1.86;
const BAY_FLOOR = 0.6;
const BAY_HALF = 0.7;
const HOOD_HALF = 0.76;
const HOOD_REAR = 1.12;
const GATE_X = -1.4; // tailgate hinge, at the back of the roof

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- deformation

/** Half-width factor along the height: tucked sills, rounded shoulders, then the greenhouse tumblehome. */
function section(y) {
  if (y < 0.42) return 1 - 0.06 * ((0.42 - y) / 0.22) ** 2;
  if (y < 0.62) return 1;
  if (y < 0.98) return 1 - 0.1 * ((y - 0.62) / 0.36) ** 2;
  return 0.9 * (1 - 0.34 * Math.min(1.2, (y - 0.98) / 0.46) ** 1.1);
}

/** How far the centre of the windscreen sits ahead of the A-pillars, by height. */
function wrap(y) {
  return Math.max(0, 0.43 - (y - 1.04) * 0.771) * smooth(0.9, 1.0, y);
}

/**
 * Bends a point of the straight extrusion into the final body.
 * cab = greenhouse point (gets the windscreen wrap and roof crown, the body gets the bonnet crown).
 */
export function deform(x, y, z, cab = false) {
  const t = z / HALF_W;
  const t2 = t * t;
  const t8 = t2 * t2 * t2 * t2;
  const sf = clamp01((x - 1.45) / (CAR_FRONT - 1.45));
  const sr = clamp01((-1.55 - x) / (-1.55 - CAR_REAR));
  let k = (1 - 0.12 * sf * sf) * (1 - 0.04 * sr * sr) * section(y);
  let nx = x - sf ** 1.5 * (0.07 * t2 + 0.22 * t8) + sr ** 1.5 * (0.05 * t2 + 0.13 * t8);
  let ny = y;
  if (cab) {
    const c = clamp01(1 - (z / CAB_W) ** 2);
    nx += smooth(0.0, 0.5, x) * wrap(y) * c;
    k *= 1 - 0.07 * smooth(-0.5, -1.6, x) * smooth(1.0, 1.25, y); // C-pillars close in towards the tailgate
    ny -= 0.035 * smooth(0.95, 1.38, y); // roof line measured on photos: 1.42 m
    ny += 0.02 * c * clamp01((y - 1.25) / 0.15);
  } else {
    const cr = x < 0.8 ? 0 : x < 1.05 ? (0.095 * (x - 0.8)) / 0.25 : 0.095 - 0.05 * clamp01((x - 1.05) / 1.05);
    ny += cr * Math.max(0, 1 - t2 * t2) * smooth(0.58, 0.72, y);
  }
  return [nx, ny, z * k];
}

function bend(geo, edge = 0.07, crease = 0.75, cab = false) {
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  let g = new TessellateModifier(edge, 16).modify(geo.index ? geo.toNonIndexed() : geo);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = deform(p.getX(i), p.getY(i), p.getZ(i), cab);
    p.setXYZ(i, x, y, z);
  }
  g = toCreasedNormals(g, crease);
  return g;
}

function mesh(geo, mat, { cast = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

/** Extrudes a side profile between z0 and z1 and bends it. */
function slab(points, z0, z1, bt, bs, mat, { edge = 0.07, cab = false } = {}) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0 - 2 * bt,
    bevelEnabled: true,
    bevelThickness: bt,
    bevelSize: bs,
    bevelSegments: 5,
    curveSegments: 8,
  });
  geo.translate(0, 0, z0 + bt);
  return mesh(bend(geo, edge, 0.75, cab), mat);
}

/** A box in straight (pre-deform) space, bent with the body. */
function bentBox(w, h, d, pos, mat, edge = 0.08) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(...pos);
  return mesh(bend(geo, edge, 0.5), mat, { cast: false });
}

// ---------------------------------------------------------------- profiles

/** Polyline with interpolated outward normals; looked up by x (key 0) or y (key 1). */
class Prof {
  constructor(pts, key, sgn) {
    this.pts = pts;
    this.key = key;
    const n = pts.length;
    const segN = [];
    for (let i = 0; i < n - 1; i++) {
      let dx = pts[i + 1][0] - pts[i][0];
      let dy = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      segN.push(sgn > 0 ? [-dy, dx] : [dy, -dx]);
    }
    this.normals = pts.map((_, i) => {
      const a = segN[Math.max(0, i - 1)];
      const b = segN[Math.min(n - 2, i)];
      const x = a[0] + b[0];
      const y = a[1] + b[1];
      const l = Math.hypot(x, y) || 1;
      return [x / l, y / l];
    });
  }

  at(v) {
    const { pts, key, normals } = this;
    const asc = pts[pts.length - 1][key] > pts[0][key];
    let i = 0;
    while (i < pts.length - 2 && (asc ? v > pts[i + 1][key] : v < pts[i + 1][key])) i++;
    const a = pts[i];
    const b = pts[i + 1];
    const t = (v - a[key]) / (b[key] - a[key] || 1);
    const na = normals[i];
    const nb = normals[i + 1];
    let nx = na[0] + (nb[0] - na[0]) * t;
    let ny = na[1] + (nb[1] - na[1]) * t;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, n: [nx, ny] };
  }

  /** The polyline pushed along its normals. */
  offset(d) {
    return this.pts.map((p, i) => [p[0] + this.normals[i][0] * d, p[1] + this.normals[i][1] * d]);
  }
}

const spline = (pts, n) => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((v) => [v.x, v.y]);

// Outlines (before the bevel grows them by BS / CBS). Values at the side of the car:
// the bonnet crown and the windscreen wrap are added by deform().
const TOP_PTS = spline(
  [[-1.9, 0.95], [-1.6, 0.963], [-1.15, 0.977], [-0.2, 0.932], [0.82, 0.885], [0.95, 0.892], [1.2, 0.902], [1.44, 0.884], [1.68, 0.84], [1.9, 0.79], [2.06, 0.74]],
  140,
);
const NOSE_PTS = spline(
  [[2.06, 0.74], [2.108, 0.7], [2.137, 0.635], [2.152, 0.55], [2.155, 0.47], [2.145, 0.4], [2.115, 0.33], [2.06, 0.288], [1.97, 0.275]],
  48,
);
const TAIL_PTS = spline(
  [[-1.9, 0.95], [-1.946, 0.875], [-1.985, 0.775], [-2.008, 0.68], [-2.019, 0.6], [-2.023, 0.5], [-2.012, 0.4], [-1.99, 0.335], [-1.93, 0.295]],
  54,
);
const WS0 = [0.92, 0.88]; // windscreen line at the A-pillars, foot (inside the body)
const WS1 = [0.3, 1.385]; // … and top
const ROOF_PTS = spline([[0.3, 1.385], [0.15, 1.408], [-0.2, 1.417], [-0.7, 1.4], [-1.18, 1.348], [-1.45, 1.296], [-1.555, 1.258]], 40);
const SPOILER = [-1.578, 1.23];
const GLASS_LOW = [-1.9, 0.952];

const TOP = new Prof(TOP_PTS, 0, 1);
const NOSE = new Prof(NOSE_PTS, 1, 1);
const TAIL = new Prof(TAIL_PTS, 1, -1);
const ROOF = new Prof(ROOF_PTS, 0, -1);
const SCREEN = new Prof([WS0, WS1], 1, -1);
const BACKLIGHT = new Prof([SPOILER, GLASS_LOW], 1, -1);
const topY = (x) => TOP.at(x).y;

function pushPt(list, p) {
  const q = list[list.length - 1];
  if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-4) list.push(p);
}

function arch(list, cx) {
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    pushPt(list, [cx + ARCH_R * Math.cos(a), ARCH_Y + ARCH_R * Math.sin(a)]);
  }
}

/** Side outline of the lower body. bay / boot hollow out the engine bay / the boot. */
function bodyOutline({ bay = false, boot = false } = {}) {
  const pts = [];
  pushPt(pts, [1.97, 0.275]);
  pushPt(pts, [WHEEL_X + ARCH_R, 0.28]);
  arch(pts, WHEEL_X);
  pushPt(pts, [WHEEL_X - ARCH_R, 0.28]);
  pushPt(pts, [-WHEEL_X + ARCH_R, 0.28]);
  arch(pts, -WHEEL_X);
  pushPt(pts, [-WHEEL_X - ARCH_R, 0.29]);
  const tailUp = TAIL_PTS.slice().reverse();
  if (boot) {
    for (const p of tailUp) if (p[1] < BOOT_FLOOR) pushPt(pts, p);
    pushPt(pts, [TAIL.at(BOOT_FLOOR).x, BOOT_FLOOR]);
    pushPt(pts, [BOOT_FRONT, BOOT_FLOOR]);
    pushPt(pts, [BOOT_FRONT, topY(BOOT_FRONT)]);
  } else {
    for (const p of tailUp) pushPt(pts, p);
  }
  for (const p of TOP_PTS) {
    if (boot && p[0] <= BOOT_FRONT) continue;
    if (bay && p[0] >= BAY_REAR && p[0] <= BAY_FRONT) continue;
    if (bay && p[0] > BAY_FRONT && pts[pts.length - 1][0] < BAY_REAR) {
      pushPt(pts, [BAY_REAR, topY(BAY_REAR)]);
      pushPt(pts, [BAY_REAR, BAY_FLOOR]);
      pushPt(pts, [BAY_FRONT, BAY_FLOOR]);
      pushPt(pts, [BAY_FRONT, topY(BAY_FRONT)]);
    }
    pushPt(pts, p);
  }
  for (const p of NOSE_PTS.slice(0, -1)) pushPt(pts, p);
  return pts;
}

/** Side outline of the greenhouse (pillars + roof); the glass is laid on top as patches. */
function cabinOutline({ boot = false } = {}) {
  const pts = [[0.86, 0.85], WS0];
  for (const p of ROOF_PTS) {
    if (boot && p[0] < GATE_X) break;
    pushPt(pts, p);
  }
  if (boot) {
    pushPt(pts, [GATE_X, ROOF.at(GATE_X).y]);
    pushPt(pts, [GATE_X, 1.28]);
    pushPt(pts, [BOOT_FRONT, 1.28]);
    pushPt(pts, [BOOT_FRONT, 0.9]);
  } else {
    pushPt(pts, SPOILER);
    pushPt(pts, GLASS_LOW);
    pushPt(pts, [-1.88, 0.9]);
  }
  return pts;
}

// ---------------------------------------------------------------- surfaces & patches

const bevOff = (z, half, bt, bs) => {
  const w = Math.max(0, Math.abs(z) - (half - bt)) / bt;
  return bs * Math.sqrt(Math.max(0, 1 - w * w));
};

// Surface maps: (a, b, offset) → [x, y, z, cab] in straight space. a = z on the front / rear / top surfaces.
const onSide = (s) => (x, y, off = 0) => [x, y, s * (HALF_W + off), false];
const onCabSide = (s) => (x, y, off = 0) => [x, y, s * (CAB_W + off), true];
const onProf = (prof, half, bt, bs, cab) => (z, v, off = 0) => {
  const { x, y, n } = prof.at(v);
  const d = bevOff(z, half, bt, bs) + off;
  return [x + n[0] * d, y + n[1] * d, z, cab];
};
const FRONT = onProf(NOSE, HALF_W, BT, BS, false);
const REARS = onProf(TAIL, HALF_W, BT, BS, false);
const BONNET = onProf(TOP, HALF_W, BT, BS, false);
const SCREENS = onProf(SCREEN, CAB_W, CBT, CBS, true);
const BACKS = onProf(BACKLIGHT, CAB_W, CBT, CBS, true);

const V3 = (p) => new THREE.Vector3(...deform(...p));
const pointOn = (map, a, b, off = 0) => V3(map(a, b, off));

function normalOn(map, a, b) {
  const e = 0.004;
  const ta = pointOn(map, a + e, b).sub(pointOn(map, a - e, b));
  const tb = pointOn(map, a, b + e).sub(pointOn(map, a, b - e));
  const n = new THREE.Vector3().crossVectors(ta, tb).normalize();
  const out = pointOn(map, a, b, 0.01).sub(pointOn(map, a, b));
  if (n.dot(out) < 0) n.negate();
  return n;
}

const _m = new THREE.Matrix4();
/** Orientation with local X (or Z) along the surface normal and local Y as close to "up" as possible. */
function frame(n, axis = 'x') {
  const out = n.clone().normalize();
  const up = Math.abs(out.y) > 0.95 ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const Y = up.sub(out.clone().multiplyScalar(up.dot(out))).normalize();
  if (axis === 'x') _m.makeBasis(out, Y, new THREE.Vector3().crossVectors(out, Y));
  else _m.makeBasis(new THREE.Vector3().crossVectors(Y, out), Y, out);
  return new THREE.Quaternion().setFromRotationMatrix(_m);
}

/** Places obj on a surface; `origin` is subtracted for objects living in a hinged group. */
function mount(parent, obj, map, a, b, off = 0, { axis = 'x', origin = null } = {}) {
  const p = pointOn(map, a, b, off);
  if (origin) p.sub(origin);
  obj.position.copy(p);
  obj.quaternion.copy(frame(normalOn(map, a, b), axis));
  parent.add(obj);
  return obj;
}

/** A flat polygon (in the surface's (a, b) space) laid on a surface, slightly proud of it. */
function patch(poly, map, off, mat, { edge = 0.025, origin = null, cast = false, receive = true } = {}) {
  const shape = new THREE.Shape(poly.map(([a, b]) => new THREE.Vector2(a, b)));
  const base = new THREE.ShapeGeometry(shape, 6);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  let g = new TessellateModifier(edge, 16).modify(base);
  const p = g.attributes.position;
  const [a0, b0] = [p.getX(0), p.getY(0)];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = deform(...map(p.getX(i), p.getY(i), off));
    p.setXYZ(i, x, y, z);
  }
  // Make the triangles face outwards
  const A = new THREE.Vector3().fromBufferAttribute(p, 0);
  const B = new THREE.Vector3().fromBufferAttribute(p, 1);
  const Cc = new THREE.Vector3().fromBufferAttribute(p, 2);
  const fn = new THREE.Vector3().crossVectors(B.sub(A), Cc.sub(A));
  if (fn.dot(normalOn(map, a0, b0)) < 0) {
    const arr = p.array;
    for (let i = 0; i < arr.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const tmp = arr[i + 3 + k];
        arr[i + 3 + k] = arr[i + 6 + k];
        arr[i + 6 + k] = tmp;
      }
    }
  }
  if (origin) g.translate(-origin.x, -origin.y, -origin.z);
  g = toCreasedNormals(g, 0.6);
  const m = mesh(g, mat, { cast });
  m.receiveShadow = receive;
  return m;
}

// ---------------------------------------------------------------- projected decals
// Lamp outlines measured on straight side / front / rear photos are projected onto the
// finished body along one axis, so they land where the photo shows them whatever the bends.

const AXES = { '+x': [0, 1], '-x': [0, -1], '+y': [1, 1], '+z': [2, 1], '-z': [2, -1] };
const CELL = 0.04;

/** Projection frame: rays travel along -W; outlines are drawn in (U, V). Axis 0/1/2 or a horizontal angle (radians from +x towards +z). */
function frameOf(key) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  if (key === 0) return { U: V3(0, 0, 1), V: V3(0, 1, 0), W: V3(1, 0, 0) };
  if (key === 1) return { U: V3(1, 0, 0), V: V3(0, 0, 1), W: V3(0, 1, 0) };
  if (key === 2) return { U: V3(1, 0, 0), V: V3(0, 1, 0), W: V3(0, 0, 1) };
  const c = Math.cos(key);
  const sn = Math.sin(key);
  return { U: V3(-sn, 0, c), V: V3(0, 1, 0), W: V3(c, 0, sn) };
}

/** Triangles of some meshes (root space) in a projection frame, binned on a grid across the rays. */
class Caster {
  constructor(meshes, key) {
    this.f = frameOf(key);
    this.horizontal = key !== 1;
    const { U, V, W } = this.f;
    const tris = [];
    const a = new THREE.Vector3();
    for (const m of meshes) {
      const p = m.geometry.attributes.position;
      const idx = m.geometry.index;
      const n = idx ? idx.count : p.count;
      for (let i = 0; i < n; i++) {
        a.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld);
        tris.push(a.dot(U), a.dot(V), a.dot(W));
      }
    }
    const t = (this.t = new Float32Array(tris));
    this.cells = new Map();
    for (let k = 0; k < t.length; k += 9) {
      const u0 = Math.floor(Math.min(t[k], t[k + 3], t[k + 6]) / CELL);
      const u1 = Math.floor(Math.max(t[k], t[k + 3], t[k + 6]) / CELL);
      const v0 = Math.floor(Math.min(t[k + 1], t[k + 4], t[k + 7]) / CELL);
      const v1 = Math.floor(Math.max(t[k + 1], t[k + 4], t[k + 7]) / CELL);
      for (let i = u0; i <= u1; i++) {
        for (let j = v0; j <= v1; j++) {
          const key2 = i * 4096 + j;
          if (!this.cells.has(key2)) this.cells.set(key2, []);
          this.cells.get(key2).push(k);
        }
      }
    }
  }

  /**
   * First hit of a ray through (pu, pv) travelling along -sign·W; null if none, or if the face
   * is grazing, or (dom) if it is turned more towards U than towards the ray.
   */
  cast(pu, pv, sign, dom = 0) {
    const { t } = this;
    const list = this.cells.get(Math.floor(pu / CELL) * 4096 + Math.floor(pv / CELL));
    if (!list) return null;
    let best = null;
    let bestD = -Infinity;
    for (const k of list) {
      const u0 = t[k], v0 = t[k + 1];
      const u1 = t[k + 3] - u0, v1 = t[k + 4] - v0;
      const u2 = t[k + 6] - u0, v2 = t[k + 7] - v0;
      const det = u1 * v2 - u2 * v1;
      if (Math.abs(det) < 1e-12) continue;
      const du = pu - u0, dv = pv - v0;
      const b1 = (du * v2 - u2 * dv) / det;
      const b2 = (u1 * dv - du * v1) / det;
      if (b1 < -1e-6 || b2 < -1e-6 || b1 + b2 > 1 + 1e-6) continue;
      const d = t[k + 2] + b1 * (t[k + 5] - t[k + 2]) + b2 * (t[k + 8] - t[k + 2]);
      if (d * sign > bestD) {
        bestD = d * sign;
        best = k;
      }
    }
    if (best === null) return null;
    const P = (o) => new THREE.Vector3(t[best + o], t[best + o + 1], t[best + o + 2]);
    const A = P(0);
    const n = P(3).sub(A).cross(P(6).sub(A)).normalize(); // (u, v, w) components
    if (n.z * sign < 0) n.negate();
    const nw = n.z * sign;
    if (nw < 0.2) return null;
    if (dom && this.horizontal && nw < dom * Math.abs(n.x)) return null;
    const { U, V, W } = this.f;
    const toWorld = (q) => U.clone().multiplyScalar(q.x).addScaledVector(V, q.y).addScaledVector(W, q.z);
    return { p: toWorld(new THREE.Vector3(pu, pv, bestD * sign)), n: toWorld(n).normalize() };
  }

  /** World point → (u, v) outline coordinates of this frame. */
  uv(p) {
    return [p.dot(this.f.U), p.dot(this.f.V)];
  }
}

/**
 * A flat outline seen from one side ('+z' right, '-z' left: (x, y); '+x' front, '-x' rear: (z, y);
 * '+y' top: (x, z); or a Caster built on a horizontal angle: (u, y)), projected onto the caster's
 * surfaces and lifted `off` along their normals.
 */
function projPatch(caster, poly, sign, off, mat, { edge = 0.02, origin = null, cast = false, dom = 0 } = {}) {
  const shape = new THREE.Shape(poly.map(([a, b]) => new THREE.Vector2(a, b)));
  const base = new THREE.ShapeGeometry(shape, 6);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const g0 = new TessellateModifier(edge, 16).modify(base);
  const src = g0.attributes.position;
  const W = caster.f.W.clone().multiplyScalar(sign);
  const out = [];
  const tri = [];
  for (let i = 0; i < src.count; i++) {
    const h = caster.cast(src.getX(i), src.getY(i), sign, dom);
    tri.push(h ? h.p.addScaledVector(h.n, off) : null);
    if (tri.length === 3) {
      if (tri.every(Boolean)) {
        const fn = tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0]));
        if (fn.dot(W) < 0) tri.reverse();
        for (const q of tri) out.push(q.x, q.y, q.z);
      }
      tri.length = 0;
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  if (origin) g.translate(-origin.x, -origin.y, -origin.z);
  g = toCreasedNormals(g, 0.6);
  return mesh(g, mat, { cast });
}

const put = (parent, obj) => (parent.add(obj), obj);
const rect = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
const mirrorA = (poly, s) => (s > 0 ? poly : poly.map(([a, b]) => [-a, b]));

/** Thin strip following a polyline (door gaps, shut lines, wiper blades). */
function stripPoly(pts, w) {
  const left = [];
  const right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[Math.max(0, i - 1)];
    const q = pts[Math.min(pts.length - 1, i + 1)];
    let dx = q[0] - p[0];
    let dy = q[1] - p[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    left.push([pts[i][0] - dy * (w / 2), pts[i][1] + dx * (w / 2)]);
    right.push([pts[i][0] + dy * (w / 2), pts[i][1] - dx * (w / 2)]);
  }
  return [...left, ...right.reverse()];
}

/** Rounded rectangle polygon centred on (a, b). */
function roundRect(a, b, w, h, r, n = 4) {
  const out = [];
  const corners = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180], [w / 2 - r, -h / 2 + r, 270]];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= n; i++) {
      const t = ((start + (i / n) * 90) * Math.PI) / 180;
      out.push([a + cx + r * Math.cos(t), b + cy + r * Math.sin(t)]);
    }
  }
  return out;
}

// ---------------------------------------------------------------- wheels

function wheel(side) {
  const g = new THREE.Group();
  const rubber = std(C.rubber, { roughness: 0.92, side: THREE.DoubleSide });
  const pts = [
    [0.235, -0.11], [0.29, -0.118], [0.335, -0.108], [0.353, -0.072], [0.358, 0],
    [0.353, 0.072], [0.335, 0.108], [0.29, 0.118], [0.235, 0.11],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tire = new THREE.Mesh(new THREE.LatheGeometry(pts, 56), rubber);
  tire.rotation.x = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rimMat = std(C.metal, { metalness: 0.55, roughness: 0.35 });
  const rim = add(g, new THREE.CylinderGeometry(0.24, 0.24, 0.19, 40), rimMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
  rim.castShadow = false;
  const face = side * 0.096;
  add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.01, 40), std(C.trimSoft, { roughness: 0.5 }), [0, 0, face], [Math.PI / 2, 0, 0]);
  // Ten-spoke wheel cover
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    add(g, rbox(0.17, 0.03, 0.016, 0.007), rimMat, [Math.cos(a) * 0.105, Math.sin(a) * 0.105, face + side * 0.008], [0, 0, a]);
  }
  add(g, new THREE.CylinderGeometry(0.045, 0.045, 0.02, 24), std(C.chrome, { metalness: 0.7, roughness: 0.25 }), [0, 0, face + side * 0.014], [Math.PI / 2, 0, 0]);
  // Tread-wear indicator mark (▲ TWI) moulded on the sidewall, near the shoulder
  const a = 0.5;
  const twi = add(
    g,
    new THREE.PlaneGeometry(0.06, 0.03),
    std(0xffffff, { map: twiTex(), transparent: true, roughness: 0.9 }),
    [Math.cos(a) * 0.318, Math.sin(a) * 0.318, side * 0.1135],
    [0, side > 0 ? 0 : Math.PI, side * (a + Math.PI / 2)],
    { cast: false },
  );
  return { g, twi };
}

let _twi = null;
function twiTex() {
  _twi ||= labelTex(
    [{ text: '▲ TWI', x: 128, y: 64, size: 70, align: 'center', weight: 800 }],
    { w: 256, h: 128, fg: '#8f949b' },
  );
  return _twi;
}

// ---------------------------------------------------------------- car

/**
 * @param {{ bay?: boolean, boot?: boolean }} opts
 *   bay = engine-bay version (the bonnet opens on a hollow bay); boot = the tailgate opens on a hollow boot
 */
export function createCar({ bay = false, boot = false } = {}) {
  const root = new THREE.Group();
  const bodyMat = std(C.body, { roughness: 0.42, metalness: 0.08 });
  const shadeMat = std(C.bodyShade, { roughness: 0.6 });
  const gapMat = std(0x1b1e22, { roughness: 0.8 });
  const trimMat = std(C.trim, { roughness: 0.6 });
  const blackGloss = std(0x15171a, { roughness: 0.25, metalness: 0.2 });
  const glassMat = std(0x3a4550, { roughness: 0.12, metalness: 0.35 });
  const chrome = std(C.chrome, { metalness: 0.8, roughness: 0.22 });
  const housing = std(0x2e3238, { roughness: 0.25, metalness: 0.45 });
  const reflector = std(0xbfc6cd, { roughness: 0.3, metalness: 0.4 }); // chrome bowls behind the clear headlamp glass
  const refs = {
    tires: {}, twi: {}, indicators: {}, plates: {}, headlights: {}, lowBeams: {}, highBeams: {}, positions: {}, drls: {},
    tails: {}, mirrors: {}, reflectors: {}, lamps: {},
  };
  const lamp = (color, emissive, intensity = 0.04) =>
    unique(std(color, { roughness: 0.12, metalness: 0.25, emissive, emissiveIntensity: intensity }));

  // ---- Body: full-profile side strips + a hollowed centre when the bay or the boot opens
  const notch = bay ? BAY_HALF : boot ? BOOT_HALF : 0;
  if (notch) {
    // (the strips reach under the closed panel by their rounding, so the shut line stays crisp)
    const lap = boot ? BT : 0.05;
    for (const s of [1, -1]) {
      const z0 = s > 0 ? notch - lap : -HALF_W;
      root.add(slab(bodyOutline(), z0, z0 + HALF_W - notch + lap, BT, BS, bodyMat));
    }
    root.add(slab(bodyOutline({ bay, boot }), -(notch + 0.1), notch + 0.1, 0.02, BS, bodyMat));
  } else {
    root.add(slab(bodyOutline(), -HALF_W, HALF_W, BT, BS, bodyMat));
  }
  // Greenhouse: pillars and roof in body colour
  const cabOpt = { edge: 0.06, cab: true };
  if (boot) {
    for (const s of [1, -1]) {
      const z0 = s > 0 ? BOOT_HALF - CBT : -CAB_W;
      root.add(slab(cabinOutline(), z0, z0 + CAB_W - BOOT_HALF + CBT, CBT, CBS, bodyMat, cabOpt));
    }
    root.add(slab(cabinOutline({ boot }), -(BOOT_HALF + 0.1), BOOT_HALF + 0.1, 0.02, CBS, bodyMat, cabOpt));
  } else {
    root.add(slab(cabinOutline(), -CAB_W, CAB_W, CBT, CBS, bodyMat, cabOpt));
  }
  // Surfaces the projected decals land on
  const shell = root.children.slice();
  root.updateMatrixWorld(true);
  const casters = {};
  const caster = (key) => (casters[key] ||= new Caster(shell, key));
  const proj = (poly, dir, off, mat, opt) => projPatch(caster(AXES[dir][0]), poly, AXES[dir][1], off, mat, opt);
  /** Outline pieces drawn in different views ([dir, points]), placed on the body, then redrawn as seen from `angle`. */
  const wrapOutline = (pieces, angle) => {
    const out = [];
    for (const [dir, pts] of pieces) {
      for (const [a, b] of pts) {
        const h = caster(AXES[dir][0]).cast(a, b, AXES[dir][1]);
        if (h) out.push(caster(angle).uv(h.p));
      }
    }
    return out;
  };
  const projA = (poly, angle, off, mat, opt) => projPatch(caster(angle), poly, 1, off, mat, opt);

  // Dark underbody and wheel-arch liners
  root.add(bentBox(3.7, 0.01, 1.2, [0.05, 0.2, 0], gapMat, 0.3));
  // (the arch cut-out runs right through the extrusion: the liner closes the tunnel)
  for (const x of [WHEEL_X, -WHEEL_X]) {
    const liner = new THREE.CylinderGeometry(ARCH_R - 0.012, ARCH_R - 0.012, 2 * HALF_W - 0.06, 32, 1, true, Math.PI / 2, Math.PI);
    liner.rotateX(Math.PI / 2);
    add(root, liner, std(0x1a1c1f, { roughness: 1, side: THREE.DoubleSide }), [x, ARCH_Y, 0], [0, 0, 0], { cast: false });
  }

  // ---- Glass
  const glass = (poly, map, off = 0.004) => noPick(put(root, patch(poly, map, off, glassMat, { edge: 0.05, receive: false })));
  glass([[-0.8, 0.92], [0.8, 0.92], [0.77, 1.365], [-0.77, 1.365]], SCREENS);
  for (const s of [1, -1]) {
    const side = onCabSide(s);
    // Side windows: front door, rear door, small fixed quarter light; thick C-pillar behind
    glass(
      [[0.781, 0.931], [0.31, 1.316], [0.2, 1.352], [-0.2, 1.365], [-0.7, 1.352], [-1.0, 1.322], [-1.11, 1.3], [-1.155, 1.262], [-1.162, 1.06], [-1.14, 1.022], [-0.2, 0.977]],
      side,
      0.003,
    );
    // Black rubber surround of the side windows (Active trim: no chrome)
    root.add(patch(stripPoly([[0.795, 0.925], [0.31, 1.328], [0.2, 1.364], [-0.2, 1.377], [-0.7, 1.364], [-1.0, 1.334], [-1.115, 1.312], [-1.168, 1.268], [-1.175, 1.06], [-1.15, 1.014]], 0.022), side, 0.0045, gapMat, { edge: 0.03 }));
    // B-pillar and the quarter-light divider in gloss black, chrome-free (Active trim)
    root.add(patch(rect(-0.305, -0.215, 0.97, 1.366), side, 0.006, blackGloss));
    root.add(patch([[-1.005, 1.0], [-0.98, 1.0], [-0.983, 1.335], [-1.008, 1.335]], side, 0.006, blackGloss));
    // Black window seal along the belt line
    root.add(patch(stripPoly([[0.79, 0.929], [-0.2, 0.975], [-1.15, 1.02]], 0.012), side, 0.005, gapMat));
  }
  // Black scuttle panel between the bonnet and the windscreen
  root.add(patch(rect(-0.8, 0.8, 0.86, HOOD_REAR + 0.01), BONNET, 0.003, trimMat, { edge: 0.05 }));

  // ---- Wheels
  const wheels = { FL: [WHEEL_X, -1], FR: [WHEEL_X, 1], RL: [-WHEEL_X, -1], RR: [-WHEEL_X, 1] };
  for (const [key, [x, side]] of Object.entries(wheels)) {
    const { g: w, twi } = wheel(side);
    w.scale.setScalar(WHEEL_SCALE);
    w.position.set(x, WHEEL_Y, side * TRACK_Z);
    root.add(w);
    refs.tires[key] = w;
    refs.twi[key] = twi;
  }

  // ---- Front: swept headlamps (dipped + main beam, side light, indicator), grille, LED day lights.
  // Outlines from front and side photos of the phase-1 car; the lamp turns the corner and runs
  // back along the top of the wing, under the bonnet shut line.
  // Outline pieces: front face (z, y) inner → outer and side (x, y), measured on the photos; the lamp
  // is projected in one piece from 45° so it wraps the corner without a seam.
  const HL_TOP_F = [[0.44, 0.648], [0.46, 0.676], [0.56, 0.7], [0.7, 0.732], [0.84, 0.764]];
  const HL_SIDE = [[2.03, 0.786], [1.93, 0.806], [1.8, 0.822], [1.7, 0.834], [1.6, 0.845], [1.64, 0.828], [1.71, 0.745], [1.79, 0.7], [1.9, 0.69], [2.0, 0.696]];
  const HL_BOT_F = [[0.86, 0.642], [0.76, 0.62], [0.64, 0.612], [0.52, 0.626]];
  for (const s of [1, -1]) {
    const key = s > 0 ? 'R' : 'L';
    const dir = s > 0 ? '+z' : '-z';
    const ang = s * Math.PI / 4;
    const hl = group(root);
    const lampLoop = wrapOutline([['+x', mirrorA(HL_TOP_F, s)], [dir, HL_SIDE], ['+x', mirrorA(HL_BOT_F, s)]], ang);
    hl.add(projA(lampLoop, ang, 0.004, reflector, { edge: 0.015 }));
    // Black bezel along the bottom of the lamp, chrome brow along the top
    const bottom = wrapOutline([[dir, [[1.72, 0.752], [1.79, 0.71], [1.9, 0.7], [2.0, 0.706]]], ['+x', mirrorA([[0.86, 0.652], [0.76, 0.63], [0.64, 0.622], [0.52, 0.636], [0.46, 0.656]], s)]], ang);
    hl.add(projA(stripPoly(bottom, 0.02), ang, 0.006, blackGloss, { edge: 0.012 }));
    const brow = wrapOutline([[dir, [[1.62, 0.84], [1.7, 0.83], [1.8, 0.818], [1.93, 0.802], [2.03, 0.782]]], ['+x', mirrorA([[0.84, 0.76], [0.7, 0.728], [0.56, 0.696], [0.47, 0.672]], s)]], ang);
    hl.add(projA(stripPoly(brow, 0.008), ang, 0.007, chrome, { edge: 0.012 }));
    const beam = (r) => {
      const geo = new THREE.CylinderGeometry(r, r, 0.016, 32);
      geo.rotateZ(-Math.PI / 2);
      return new THREE.Mesh(geo, lamp(0xc9d0d6, 0xffffff));
    };
    refs.lowBeams[key] = mount(hl, beam(0.034), FRONT, s * 0.79, 0.69, 0.012);
    refs.highBeams[key] = mount(hl, beam(0.03), FRONT, s * 0.65, 0.664, 0.012);
    refs.positions[key] = put(hl, proj(mirrorA(stripPoly([[0.5, 0.65], [0.6, 0.638], [0.72, 0.64]], 0.01), s), '+x', 0.009, lamp(0xffffff, 0xffffff), { edge: 0.012, dom: 0.85 }));
    refs.indicators['F' + key] = put(hl, proj(mirrorA([[0.47, 0.66], [0.56, 0.645], [0.58, 0.66], [0.49, 0.678]], s), '+x', 0.008, lamp(0xffb340, C.amber, 0.02), { edge: 0.012, dom: 0.85 }));
    refs.headlights[key] = hl;

    // Lower bumper corner: black intake round the fog lamp, LED day-light / side-light strip above
    root.add(patch(mirrorA([[0.47, 0.295], [0.76, 0.305], [0.8, 0.345], [0.79, 0.405], [0.5, 0.395]], s), FRONT, 0.003, blackGloss));
    root.add(patch(mirrorA(stripPoly([[0.54, 0.398], [0.74, 0.404], [0.79, 0.375], [0.79, 0.33], [0.74, 0.302]], 0.012), s), FRONT, 0.006, chrome, { edge: 0.012 }));
    const drl = group(root);
    refs.drls[key] = put(drl, patch(mirrorA([[0.42, 0.425], [0.82, 0.432], [0.86, 0.45], [0.42, 0.44]], s), FRONT, 0.012, lamp(0xbfc5cc, 0xffffff, 0.1), { edge: 0.012 }));
    const fog = mount(root, new THREE.Group(), FRONT, s * 0.65, 0.35, 0.006);
    add(fog, new THREE.CylinderGeometry(0.036, 0.036, 0.012, 28).rotateZ(-Math.PI / 2), chrome);
    add(fog, new THREE.CylinderGeometry(0.028, 0.028, 0.012, 28).rotateZ(-Math.PI / 2), std(0xdfe4e8, { roughness: 0.15, metalness: 0.3 }), [0.003, 0, 0]);
  }
  // Grille (gloss black, chrome top bar and slats), right under the bonnet edge
  root.add(patch([[-0.44, 0.69], [0.44, 0.69], [0.36, 0.55], [-0.36, 0.55]], FRONT, 0.003, chrome, { edge: 0.03 }));
  root.add(patch([[-0.42, 0.675], [0.42, 0.675], [0.35, 0.558], [-0.35, 0.558]], FRONT, 0.006, blackGloss, { edge: 0.03 }));
  for (const y of [0.588, 0.618, 0.648]) {
    const w = 0.35 + ((y - 0.558) / 0.117) * 0.07;
    root.add(patch(rect(-w + 0.01, w - 0.01, y - 0.003, y + 0.003), FRONT, 0.008, chrome, { edge: 0.03 }));
  }
  // Lower air intake, across the bumper under the plate
  root.add(patch([[-0.5, 0.29], [0.5, 0.29], [0.52, 0.388], [-0.52, 0.388]], FRONT, 0.003, blackGloss, { edge: 0.03 }));
  for (const y of [0.32, 0.355]) root.add(patch(rect(-0.48, 0.48, y - 0.004, y + 0.004), FRONT, 0.006, trimMat, { edge: 0.03 }));

  // ---- Sides: mirrors with the side repeaters, door gaps, handles, shoulder crease, sills
  for (const s of [1, -1]) {
    const key = s > 0 ? 'R' : 'L';
    const mg = group(root, [0.648, 1.0, s * 0.935]);
    // Black foot on the door, rounded body-colour shell, mirror glass facing back
    add(mg, rbox(0.07, 0.05, 0.12, 0.018), trimMat, [0.0, -0.035, -s * 0.085]);
    const shellGeo = new THREE.SphereGeometry(1, 28, 18, Math.PI / 2, Math.PI);
    shellGeo.scale(0.11, 0.066, 0.122);
    add(mg, shellGeo, std(C.body, { roughness: 0.42, metalness: 0.08, side: THREE.DoubleSide }), [-0.05, 0, 0]);
    const glassGeo = new THREE.CircleGeometry(1, 32);
    glassGeo.scale(0.058, 0.112, 1);
    add(mg, glassGeo, std(0xbfc8d0, { metalness: 0.9, roughness: 0.08 }), [-0.052, 0, 0], [0, -Math.PI / 2, 0]);
    refs.mirrors[key] = mg;
    refs.indicators['S' + key] = add(mg, rbox(0.05, 0.016, 0.1, 0.007), lamp(0xffb340, C.amber, 0.02), [0.022, -0.034, s * 0.058], [0, s * 0.45, 0.35]);

    const side = onSide(s);
    // Door gaps: front door, B-pillar, rear door (its back edge runs round the wheel arch)
    const gaps = [
      [[0.88, 0.29], [0.88, 0.88]],
      [[-0.226, 0.29], [-0.226, 0.93]],
      [[-1.16, 0.975], [-1.13, 0.85], [-1.075, 0.7], [-1.0, 0.595], [-0.92, 0.47], [-0.87, 0.36], [-0.85, 0.29]],
    ];
    for (const g of gaps) root.add(patch(stripPoly(g, 0.006), side, 0.002, gapMat, { edge: 0.03 }));
    // Shoulder crease, rising towards the rear, with the handles on it
    root.add(patch(stripPoly([[1.62, 0.79], [0.85, 0.768], [-0.07, 0.773], [-0.93, 0.805], [-1.75, 0.825]], 0.01), side, 0.0015, shadeMat, { edge: 0.04 }));
    for (const [x, y] of [[-0.07, 0.8], [-0.93, 0.832]]) {
      const h = mount(root, new THREE.Mesh(rbox(0.024, 0.03, 0.15, 0.011), bodyMat), side, x, y, 0.006);
      h.castShadow = true;
      root.add(patch(rect(x - 0.08, x + 0.08, y - 0.023, y + 0.02), side, 0.0015, shadeMat, { edge: 0.03 }));
    }
    root.add(patch(stripPoly([[0.86, 0.405], [0.0, 0.44], [-0.85, 0.5]], 0.008), side, 0.0015, shadeMat, { edge: 0.04 }));
    // Black sill trim
    root.add(patch(rect(-0.88, 0.88, 0.29, 0.33), side, 0.002, trimMat, { edge: 0.06 }));
  }

  // ---- Fuel filler flap (right rear wing, above the arch) and its cap
  const fuel = mount(root, new THREE.Group(), onSide(1), -1.42, 0.86, 0, { axis: 'z' });
  add(fuel, new THREE.CylinderGeometry(0.07, 0.07, 0.006, 32), std(0x1d1f22, { roughness: 0.9 }), [0, 0, 0.001], [Math.PI / 2, 0, 0], { cast: false });
  refs.fuelCap = add(fuel, new THREE.CylinderGeometry(0.03, 0.03, 0.012, 24), std(0x1c1e21, { roughness: 0.5 }), [0, 0, 0.004], [Math.PI / 2, 0, 0]);
  add(refs.fuelCap, rbox(0.04, 0.008, 0.01, 0.003), std(0x2b2e33), [0, 0.008, 0]);
  refs.fuelFlap = group(fuel, [0.078, 0, 0.011]);
  add(refs.fuelFlap, new THREE.CylinderGeometry(0.078, 0.078, 0.008, 40), bodyMat, [-0.078, 0, 0], [Math.PI / 2, 0, 0]);

  // ---- Rear lamps on the body: outer units (tail/brake, indicator, reversing light), wrapping round
  const reverseMat = lamp(0xeef1f4, 0xffffff);
  for (const s of [1, -1]) {
    const key = s > 0 ? 'R' : 'L';
    root.add(patch(mirrorA([[0.6, 0.828], [0.9, 0.793], [0.925, 0.86], [0.91, 0.942], [0.6, 0.942]], s), REARS, 0.003, housing, { edge: 0.02 }));
    const tail = patch(mirrorA([[0.6, 0.832], [0.9, 0.798], [0.92, 0.86], [0.905, 0.937], [0.6, 0.937]], s), REARS, 0.006, lamp(0xb3262c, 0xff2020, 0.08), { edge: 0.015 });
    // the lamp wraps round onto the wing as a wedge pointing forwards
    tail.add(proj([[-1.64, 0.928], [-1.76, 0.952], [-1.96, 0.952], [-2.0, 0.82], [-1.86, 0.832], [-1.74, 0.88]], s > 0 ? '+z' : '-z', 0.005, tail.material, { edge: 0.015 }));
    root.add(tail);
    refs.tails[key] = tail;
    refs.indicators['R' + key] = put(root, patch(mirrorA([[0.62, 0.885], [0.72, 0.885], [0.72, 0.92], [0.62, 0.92]], s), REARS, 0.009, lamp(0xffb340, C.amber, 0.02), { edge: 0.012 }));
    const rev = patch(mirrorA(rect(0.75, 0.87, 0.885, 0.922), s), REARS, 0.009, reverseMat, { edge: 0.012 });
    if (s < 0) refs.lamps.reverse = put(root, rev);
    else refs.lamps.reverseR = rev;
    // Reflectors: lower corners of the bumper
    refs.reflectors[key] = put(root, patch(mirrorA(rect(0.64, 0.8, 0.405, 0.43), s), REARS, 0.006, std(0xc0262d, { roughness: 0.15, metalness: 0.3 }), { edge: 0.015 }));
  }
  refs.lamps.reverse.add(refs.lamps.reverseR);
  delete refs.lamps.reverseR;
  // Bumper shoulder under the tailgate, running round the corners to the wheel arches
  root.add(patch(stripPoly([[-0.9, 0.62], [-0.6, 0.635], [0, 0.64], [0.6, 0.635], [0.9, 0.62]], 0.012), REARS, 0.0015, shadeMat, { edge: 0.04 }));
  for (const s of [1, -1]) root.add(patch(stripPoly([[-2.0, 0.6], [-1.88, 0.62], [-1.76, 0.66]], 0.01), onSide(s), 0.0015, shadeMat, { edge: 0.04 }));
  // Black diffuser at the bottom of the rear bumper
  root.add(patch(rect(-0.82, 0.82, 0.29, 0.36), REARS, 0.003, blackGloss, { edge: 0.04 }));

  // ---- Tailgate (with the rear window), hinged at the back of the roof
  const gateGap = boot ? 0 : 0.003;
  const roofRear = ROOF_PTS.filter((p) => p[0] < GATE_X);
  const glassLine = Array.from({ length: 11 }, (_, i) => [SPOILER[0] + ((GLASS_LOW[0] - SPOILER[0]) * i) / 10, SPOILER[1] + ((GLASS_LOW[1] - SPOILER[1]) * i) / 10]);
  const upper = new Prof([[GATE_X, ROOF.at(GATE_X).y], ...roofRear, ...glassLine], 0, -1).offset(CBS + gateGap);
  const lower = new Prof(TAIL_PTS.filter((p) => p[1] >= BOOT_FLOOR - 0.005), 1, -1).offset(BS + gateGap);
  const outer = [...upper, ...lower];
  const inner = new Prof(outer, 0, -1).offset(-0.045);
  const hinge = new THREE.Vector3(...deform(outer[0][0], outer[0][1], 0, true));
  const tailgate = group(root, hinge.toArray());
  const gateShape = new THREE.Shape([...outer, ...inner.reverse()].map(([x, y]) => new THREE.Vector2(x, y)));
  const gw = BOOT_HALF - 0.008;
  const gateGeo = new THREE.ExtrudeGeometry(gateShape, { depth: 2 * gw - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.004, bevelSegments: 2, curveSegments: 4 });
  gateGeo.translate(0, 0, -gw + 0.01);
  const panelGeo = bend(gateGeo, 0.06, 0.75, true);
  panelGeo.translate(-hinge.x, -hinge.y, -hinge.z);
  const panel = mesh(panelGeo, bodyMat);
  tailgate.add(panel);
  refs.tailgate = tailgate;
  refs.tailgatePanel = panel;
  const gOpt = { origin: hinge };
  const gOff = gateGap + 0.004;
  // Rear window, third brake light under the spoiler, rear wiper
  panel.add(noPick(patch([[-0.56, 0.99], [0.56, 0.99], [0.5, 1.21], [-0.5, 1.21]], BACKS, gOff + 0.003, glassMat, { ...gOpt, edge: 0.04, receive: false })));
  // Gloss-black spoiler lip over the glass, black frit on the pillars beside it
  panel.add(patch(rect(-0.56, 0.56, 1.205, 1.232), BACKS, gOff + 0.002, blackGloss, { ...gOpt, edge: 0.04 }));
  for (const s of [1, -1]) root.add(patch(mirrorA([[0.6, 0.99], [0.76, 0.99], [0.72, 1.232], [0.6, 1.232]], s), BACKS, 0.004, blackGloss, { edge: 0.04 }));
  refs.lamps.stop3 = put(tailgate, patch(rect(-0.15, 0.15, 1.213, 1.226), BACKS, gOff + 0.006, lamp(0xb3262c, 0xff2020), { ...gOpt, edge: 0.012 }));
  const wiper = mount(panel, new THREE.Group(), BACKS, 0, 1.1, gOff + 0.01, gOpt);
  add(wiper, rbox(0.012, 0.03, 0.03, 0.008), trimMat, [0, 0, 0]);
  add(wiper, rbox(0.012, 0.016, 0.36, 0.006), trimMat, [0.006, 0.05, 0.17], [-0.22, 0, 0]);
  // Inner lamp units on the tailgate: tail light + rear fog lamp (both sides)
  const fogMat = lamp(0xb3262c, 0xff2020);
  const fogs = [1, -1].map((s) => patch(mirrorA([[0.4, 0.905], [0.592, 0.835], [0.592, 0.937], [0.42, 0.937]], s), REARS, gOff + 0.004, fogMat, { ...gOpt, edge: 0.015 }));
  refs.lamps.rearFog = fogs[1];
  fogs[1].add(fogs[0]);
  tailgate.add(fogs[1]);
  // Number plate in its recess, plate lights and the opening button in the trim strip above it
  const plateGeo = new THREE.BoxGeometry(0.012, 0.11, 0.52);
  const plateFace = std(0xffffff, { map: plateTex('AB-123-CD'), roughness: 0.35 });
  const plateEdge = std(0x9aa1a8, { roughness: 0.5 });
  tailgate.add(patch(rect(-0.3, 0.3, 0.685, 0.815), REARS, gOff - 0.001, std(0x23262a, { roughness: 0.7 }), { ...gOpt, edge: 0.04 }));
  refs.plates.rear = mount(tailgate, new THREE.Mesh(plateGeo, [plateFace, plateEdge, plateEdge, plateEdge, plateEdge, plateEdge]), REARS, 0, 0.75, gOff + 0.006, gOpt);
  tailgate.add(patch(rect(-0.32, 0.32, 0.822, 0.85), REARS, gOff + 0.002, chrome, { ...gOpt, edge: 0.03 }));
  const plateLightMat = lamp(0xeef1f4, 0xffffff);
  const plateLights = [-0.2, 0.2].map((z) => mount(tailgate, new THREE.Mesh(rbox(0.012, 0.012, 0.06, 0.004), plateLightMat), REARS, z, 0.836, gOff + 0.008, gOpt));
  refs.lamps.plate = plateLights[0];
  plateLights[0].attach(plateLights[1]);
  refs.tailgateHandle = mount(tailgate, new THREE.Mesh(rbox(0.014, 0.022, 0.07, 0.008), std(0x1c1e21, { roughness: 0.5 })), REARS, 0, 0.836, gOff + 0.01, gOpt);

  // Shut lines round the bonnet and the tailgate (real gaps when they open)
  for (const s of [1, -1]) {
    root.add(patch(stripPoly([[s * HOOD_HALF, HOOD_REAR], [s * HOOD_HALF, 1.6], [s * HOOD_HALF, 2.0]], 0.006), BONNET, 0.0015, gapMat, { edge: 0.04 }));
    root.add(patch(stripPoly([[s * (BOOT_HALF - 0.004), BOOT_FLOOR], [s * (BOOT_HALF - 0.004), 0.95]], 0.006), REARS, 0.0015, gapMat, { edge: 0.04 }));
  }
  root.add(patch(stripPoly([[-0.94, 0.776], [-0.84, 0.77], [-0.7, 0.738], [-0.56, 0.706], [-0.44, 0.697], [0, 0.697], [0.44, 0.697], [0.56, 0.706], [0.7, 0.738], [0.84, 0.77], [0.94, 0.776]], 0.006), FRONT, 0.0015, gapMat, { edge: 0.04 }));

  // ---- Wipers parked along the scuttle, with the washer jets built into the arms
  refs.washerJets = group(root);
  for (const [z0, z1] of [[-0.06, -0.66], [0.6, 0.08]]) {
    const pts = Array.from({ length: 9 }, (_, i) => [z0 + ((z1 - z0) * i) / 8, 1.045]);
    root.add(patch(stripPoly(pts, 0.02), SCREENS, 0.014, trimMat, { edge: 0.03, cast: true }));
    mount(root, new THREE.Mesh(rbox(0.03, 0.03, 0.05, 0.01), trimMat), SCREENS, z0, 1.04, 0.018);
    mount(refs.washerJets, new THREE.Mesh(rbox(0.012, 0.013, 0.024, 0.004), std(0x0e0f11, { roughness: 0.4 })), SCREENS, z0 + (z1 - z0) * 0.45, 1.052, 0.024);
  }

  // Front plate (bumper, below the grille)
  refs.plates.front = mount(root, new THREE.Mesh(plateGeo, [plateFace.clone(), plateEdge, plateEdge, plateEdge, plateEdge, plateEdge]), FRONT, 0, 0.45, 0.008);

  // ---- Opening boot: carpet, bulb hatches, warning triangle
  if (boot) {
    const BOOT_IN = BOOT_HALF - BT + 0.01; // inner face of the body sides round the opening
    const carpet = std(0x2a2c30, { roughness: 1 });
    const x0 = -2.0;
    const x1 = BOOT_FRONT - BS - 0.004;
    const len = x1 - x0;
    root.add(bentBox(len, 0.012, BOOT_IN * 2, [(x0 + x1) / 2, BOOT_FLOOR + BS + 0.006, 0], carpet));
    root.add(bentBox(0.012, 0.62, BOOT_IN * 2, [x1 - 0.006, 0.96, 0], carpet));
    root.add(bentBox(GATE_X - x1 - 0.02, 0.012, BOOT_IN * 2, [(GATE_X + x1) / 2, 1.235, 0], carpet));
    for (const s of [1, -1]) root.add(bentBox(len, 0.3, 0.012, [(x0 + x1) / 2, 0.81, s * (BOOT_IN - 0.007)], carpet));
    // Bulb access hatches behind the outer rear lamps
    refs.tailAccess = group(root);
    for (const s of [1, -1]) {
      refs.tailAccess.add(bentBox(0.16, 0.11, 0.012, [-1.84, 0.85, s * (BOOT_IN - 0.016)], std(0x4a4e55, { roughness: 0.7 })));
      refs.tailAccess.add(bentBox(0.04, 0.014, 0.014, [-1.84, 0.89, s * (BOOT_IN - 0.024)], std(0x6a6f76)));
    }
    // Warning triangle in its red case, strapped to the boot floor
    const tri = new THREE.Group();
    tri.position.set(...deform(-1.66, BOOT_FLOOR + BS + 0.03, -0.2));
    tri.rotation.y = 0.2;
    root.add(tri);
    refs.triangle = tri;
    add(tri, rbox(0.12, 0.035, 0.5, 0.01), std(0xc62d2d, { roughness: 0.6 }));
    const triTex = labelTex([{ text: '▲', x: 128, y: 140, size: 170, align: 'center' }], { fg: '#ffffff' });
    add(tri, new THREE.PlaneGeometry(0.09, 0.09), new THREE.MeshBasicMaterial({ map: triTex, transparent: true, depthWrite: false }), [0, 0.0185, 0], [-Math.PI / 2, 0, Math.PI / 2], { cast: false });
  }

  // ---- Bonnet (opens in the engine-bay version), hinged at the scuttle
  let hood = null;
  let prop = null;
  if (bay) {
    const hoodPts = TOP_PTS.filter((p) => p[0] >= HOOD_REAR).concat(NOSE_PTS.filter((p) => p[1] >= 0.7).slice(1));
    const hOuter = new Prof(hoodPts, 0, 1).offset(BS + 0.002);
    const hInner = new Prof(hOuter, 0, 1).offset(-0.03);
    const hinge0 = new THREE.Vector3(...deform(hOuter[0][0], hOuter[0][1], 0));
    hood = group(root, hinge0.toArray());
    const hShape = new THREE.Shape([...hOuter, ...hInner.reverse()].map(([x, y]) => new THREE.Vector2(x, y)));
    const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 2 * HOOD_HALF - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.004, bevelSegments: 2, curveSegments: 4 });
    hGeo.translate(0, 0, -HOOD_HALF + 0.01);
    const g = bend(hGeo, 0.06);
    g.translate(-hinge0.x, -hinge0.y, -hinge0.z);
    hood.add(mesh(g, bodyMat));
    // Underside insulation
    add(hood, new THREE.BoxGeometry(0.7, 0.004, 1.2), std(0x9b958c, { roughness: 0.9 }), [0.42, -0.1, 0], [0, 0, -0.2]);
    // Front edge, where you lift to check that it is latched
    const front = pointOn(FRONT, 0, 0.71, 0.004).sub(hinge0);
    refs.hoodEdge = add(hood, rbox(0.04, 0.04, 0.9, 0.016), bodyMat, [front.x - 0.03, front.y + 0.0, 0]);
    // Prop rod: from the front cross-member (driver side) to a slot under the bonnet
    const a = new THREE.Vector3(1.82, 0.62, -0.5);
    const ang = 1.05;
    const local = new THREE.Vector2(0.62, -0.13);
    const b = new THREE.Vector3(
      hinge0.x + local.x * Math.cos(ang) - local.y * Math.sin(ang),
      hinge0.y + local.x * Math.sin(ang) + local.y * Math.cos(ang),
      -0.5,
    );
    const len = a.distanceTo(b);
    const rod = add(root, new THREE.CylinderGeometry(0.007, 0.007, len, 8), std(C.metal, { metalness: 0.6, roughness: 0.4 }), [(a.x + b.x) / 2, (a.y + b.y) / 2, -0.5]);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    prop = rod;
  }

  // Bonnet creases converging towards the grille (on the opening bonnet in the engine-bay version)
  const hoodOrigin = hood ? hood.position.clone() : null;
  for (const s of [1, -1]) {
    (hood || root).add(patch(mirrorA(stripPoly([[0.52, 1.16], [0.34, 1.6], [0.13, 2.06]], 0.012), s), BONNET, hood ? 0.0035 : 0.0015, shadeMat, { edge: 0.04, origin: hoodOrigin }));
  }

  return { group: root, refs, hood, prop };
}
