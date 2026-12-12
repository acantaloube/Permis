/**
 * 3D viewer: one WebGL renderer reused across questions, scenes built lazily and cached.
 * - "orbit" scenes (exterior, engine bay, road) use OrbitControls
 * - "look" scenes (cockpit) keep the camera at the driver's eye and let you look around
 * Emits pick / drag events; highlights, focus and tooltips are driven by the app.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SCENES = {
  cockpit: () => import('./scenes/cockpit.js'),
  engine: () => import('./scenes/engine.js'),
  exterior: () => import('./scenes/exterior.js'),
  road: () => import('./scenes/road.js'),
};

const HL = {
  hover: { color: new THREE.Color(0x4a78ff), intensity: 0.55 },
  correct: { color: new THREE.Color(0x14b86a), intensity: 0.7 },
  wrong: { color: new THREE.Color(0xff3b3b), intensity: 0.8 },
  reveal: { color: new THREE.Color(0x14b86a), intensity: 'pulse' },
};

const DEG = Math.PI / 180;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class LookControls {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.enabled = false;
    this.yaw = 0;
    this.pitch = 0;
    this.center = 0;
    this.yawRange = 1.2;
    this.pitchRange = [-0.8, 0.6];
    this.fov = 60;
    this.fovRange = [25, 75];
    this.drag = null;
    this.pinch = new Map();
    dom.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.drag = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture?.(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (this.pinch.size === 2 && this.pinch.has(e.pointerId)) {
        const pts = [...this.pinch.values()];
        const before = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const p2 = [...this.pinch.values()];
        const after = Math.hypot(p2[0].x - p2[1].x, p2[0].y - p2[1].y);
        if (before > 0) this.zoom(before / after);
        return;
      }
      if (!this.drag) return;
      const k = (this.fov * DEG) / Math.max(200, dom.clientHeight);
      this.yaw += (e.clientX - this.drag.x) * k;
      this.pitch += (e.clientY - this.drag.y) * k;
      this.drag = { x: e.clientX, y: e.clientY };
      if (this.pinch.has(e.pointerId)) this.pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.onChange?.();
    });
    const end = (e) => {
      this.pinch.delete(e.pointerId);
      if (this.pinch.size === 0) this.drag = null;
    };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
    dom.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.zoom(Math.exp(e.deltaY * 0.0012));
      },
      { passive: false },
    );
  }
  zoom(f) {
    this.fov = clamp(this.fov * f, this.fovRange[0], this.fovRange[1]);
    this.onChange?.();
  }
  update() {
    this.yaw = clamp(this.yaw, this.center - this.yawRange, this.center + this.yawRange);
    this.pitch = clamp(this.pitch, this.pitchRange[0], this.pitchRange[1]);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

function dirToYawPitch(d) {
  const v = d.clone().normalize();
  return { yaw: Math.atan2(-v.x, -v.z), pitch: Math.asin(clamp(v.y, -1, 1)) };
}

function isVisible(o) {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

export class Viewer {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'viewer';
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'viewer-canvas';
    this.el.appendChild(this.canvas);

    this.tipEl = document.createElement('div');
    this.tipEl.className = 'viewer-tip';
    this.tipEl.innerHTML = '<span class="viewer-tip-dot"></span><span class="viewer-tip-text"></span>';
    this.measureEl = document.createElement('div');
    this.measureEl.className = 'viewer-measure';
    this.el.append(this.tipEl, this.measureEl);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xbdb7ac, 0.55);
    this.key = new THREE.DirectionalLight(0xffffff, 1.9);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 4;
    this.scene.add(this.hemi, this.key, this.key.target);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.02, 600);
    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.enablePan = false;
    this.orbit.rotateSpeed = 0.7;
    this.look = new LookControls(this.camera, this.canvas);
    this.look.onChange = () => this._fitFov();

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.cache = new Map();
    this.def = null;
    this.highlights = new Map();
    this.hovered = null;
    this.tween = null;
    this.tip = null;
    this.time = 0;
    this.clock = new THREE.Clock();
    this.running = false;
    this.onPick = null;
    this.onDrag = null;
    this.onHover = null;

    this._bindPointer();
    this.resizeObserver = new ResizeObserver(() => this._resize());
    this.resizeObserver.observe(this.el);
    this.io = new IntersectionObserver((entries) => {
      this.visible = entries[0]?.isIntersecting ?? true;
      this._syncLoop();
    });
    this.io.observe(this.el);
    document.addEventListener('visibilitychange', () => this._syncLoop());
    this.refreshTheme();
  }

  // ---------------- lifecycle ----------------
  attach(container) {
    container.appendChild(this.el);
    this.attached = true;
    this._resize();
    this._syncLoop();
  }
  detach() {
    this.el.remove();
    this.attached = false;
    this._syncLoop();
  }
  _syncLoop() {
    const should = this.attached && this.visible !== false && !document.hidden && !!this.def;
    if (should && !this.running) {
      this.clock.getDelta();
      this.renderer.setAnimationLoop(() => this._tick());
      this.running = true;
    } else if (!should && this.running) {
      this.renderer.setAnimationLoop(null);
      this.running = false;
    }
  }

  refreshTheme() {
    const css = getComputedStyle(document.documentElement);
    const bg = new THREE.Color(css.getPropertyValue('--viewer-bg').trim() || '#efede9');
    this.scene.background = bg;
    if (this.scene.fog) this.scene.fog.color.copy(bg);
    this.bg = bg;
    this.dark = document.documentElement.dataset.theme !== 'light';
    if (this.def) this._tintGround(this.def);
  }

  /** Ground materials keep their designed colour in light mode and are darkened in dark mode. */
  _tintGround(def) {
    def.root.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      const light = o.material.userData.ground;
      if (light === undefined) return;
      o.material.color.set(light);
      if (this.dark) o.material.color.multiplyScalar(0.2).lerp(this.bg, 0.35);
    });
  }

  async preload(name) {
    return this._load(name);
  }

  _load(name) {
    if (!this.cache.has(name)) {
      const p = SCENES[name]().then((mod) => {
        const def = mod.default();
        def.name = name;
        this._register(def);
        return def;
      });
      p.catch(() => this.cache.delete(name));
      this.cache.set(name, p);
    }
    return this.cache.get(name);
  }

  _register(def) {
    for (const [id, p] of Object.entries(def.parts)) {
      p.id = id;
      p.materials = [];
      for (const obj of p.objects) {
        obj.traverse((o) => {
          if (!o.isMesh) return;
          o.userData.partId = id;
          const list = Array.isArray(o.material) ? o.material : [o.material];
          const out = list.map((m) => {
            if (!m.emissive) return m;
            let mm = m;
            if (!m.userData.unique) {
              mm = m.clone();
              mm.userData = {};
            }
            mm.userData.base ??= { emissive: mm.emissive.clone(), intensity: mm.emissiveIntensity };
            if (!p.materials.includes(mm)) p.materials.push(mm);
            return mm;
          });
          o.material = Array.isArray(o.material) ? out : out[0];
        });
      }
    }
  }

  /** Shows a scene (builds it on first use) and resets its state and camera. */
  async show(name) {
    const token = (this.showToken = (this.showToken || 0) + 1);
    const def = await this._load(name);
    if (token !== this.showToken) return null;
    if (this.def && this.def !== def) this.scene.remove(this.def.root);
    this.def = def;
    this.scene.add(def.root);
    this._tintGround(def);
    def.reset?.();
    this.highlights.clear();
    this.hovered = null;
    this.noHover = null;
    this.tip = null;
    this.tipEl.classList.remove('show');
    this.measureEl.classList.remove('show');
    this.interactive = true;

    const env = def.env || {};
    const [near, far] = env.fog || [20, 80];
    this.scene.fog = new THREE.Fog(this.bg, near, far);
    this.scene.environmentIntensity = env.envIntensity ?? 0.8;
    this.renderer.shadowMap.enabled = env.shadows !== false;
    this.key.castShadow = env.shadows !== false;
    const t = env.shadowTarget || def.view.target || [0, 0, 0];
    this.key.target.position.set(t[0], t[1], t[2]);
    const lp = env.light || [5, 9, 4];
    this.key.position.set(t[0] + lp[0], t[1] + lp[1], t[2] + lp[2]);
    const b = env.shadowBox || 5;
    Object.assign(this.key.shadow.camera, { left: -b, right: b, top: b, bottom: -b, near: 0.5, far: 120 });
    this.key.shadow.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.traverse((o) => {
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => (m.needsUpdate = true));
      }
    });

    this._applyView(def.view);
    this._resize();
    this._syncLoop();
    return def;
  }

  _applyView(v) {
    this.tween = null;
    this.mode = v.mode;
    if (v.mode === 'orbit') {
      this.look.enabled = false;
      this.orbit.enabled = true;
      this.orbit.minDistance = v.minDistance ?? 1;
      this.orbit.maxDistance = v.maxDistance ?? 50;
      this.orbit.maxPolarAngle = v.maxPolarAngle ?? Math.PI / 2;
      this.camera.position.set(...v.position);
      this.orbit.target.set(...v.target);
      this.baseFov = v.fov ?? 40;
      this.orbit.update();
    } else {
      this.orbit.enabled = false;
      this.look.enabled = true;
      this.camera.position.set(...v.eye);
      const { yaw, pitch } = dirToYawPitch(new THREE.Vector3(...v.lookAt).sub(this.camera.position));
      Object.assign(this.look, {
        yaw,
        pitch,
        center: yaw,
        fov: v.fov ?? 60,
        fovRange: v.fovRange ?? [25, 75],
        yawRange: v.yawRange ?? 1.2,
        pitchRange: v.pitchRange ?? [-0.8, 0.6],
      });
      this.look.update();
    }
    this._fitFov();
  }

  _fitFov() {
    const base = this.mode === 'look' ? this.look.fov : this.baseFov;
    const ref = 1.6;
    const aspect = this.camera.aspect || ref;
    let f = base;
    if (aspect < ref) f = (2 * Math.atan(Math.tan((base * DEG) / 2) * (ref / aspect))) / DEG;
    this.camera.fov = Math.min(f, 88);
    this.camera.updateProjectionMatrix();
  }

  _resize() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this._fitFov();
  }

  // ---------------- camera helpers ----------------
  resetView() {
    if (!this.def) return;
    const v = this.def.view;
    if (v.mode === 'orbit') {
      this._tweenOrbit(new THREE.Vector3(...v.position), new THREE.Vector3(...v.target), v.fov ?? 40);
    } else {
      const { yaw, pitch } = dirToYawPitch(new THREE.Vector3(...v.lookAt).sub(new THREE.Vector3(...v.eye)));
      this._tweenLook(yaw, pitch, v.fov ?? 60);
    }
  }

  zoom(dir) {
    if (this.mode === 'look') {
      this.look.zoom(dir > 0 ? 0.8 : 1.25);
    } else {
      const off = this.camera.position.clone().sub(this.orbit.target);
      const d = clamp(off.length() * (dir > 0 ? 0.78 : 1.28), this.orbit.minDistance, this.orbit.maxDistance);
      this._tweenOrbit(this.orbit.target.clone().add(off.setLength(d)), this.orbit.target.clone(), this.baseFov, 0.35);
    }
  }

  partBox(id) {
    const p = this.def?.parts[id];
    if (!p) return null;
    const box = new THREE.Box3();
    p.objects.forEach((o) => {
      o.updateWorldMatrix(true, true);
      o.traverse((c) => {
        if (c.isMesh && !c.userData.hitArea) box.expandByObject(c);
      });
    });
    return box;
  }

  /** Smoothly frames one or several parts. */
  focus(ids, { tight = false } = {}) {
    const list = Array.isArray(ids) ? ids : [ids];
    const box = new THREE.Box3();
    list.forEach((id) => {
      const b = this.partBox(id);
      if (b) box.union(b);
    });
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    if (this.mode === 'orbit') {
      const hinted = list.map((id) => this.def.parts[id]?.dir).filter(Boolean);
      let dir = hinted.length === list.length
        ? hinted.reduce((acc, d) => acc.add(new THREE.Vector3(...d).normalize()), new THREE.Vector3())
        : this.camera.position.clone().sub(this.orbit.target);
      // Parts all around the car (e.g. front and rear lights): the hints cancel out, so
      // look from the curb side, slightly above, instead of straight down
      if (hinted.length > 1 && Math.hypot(dir.x, dir.z) < 0.35 * hinted.length) dir = new THREE.Vector3(0.15, 0.5, 1);
      dir.normalize();
      if (dir.lengthSq() < 0.01) dir.copy(this.camera.position).sub(this.orbit.target).normalize();
      const fit = tight
        ? (size / 2 / Math.tan((this.camera.fov * DEG) / 2)) * 1.05
        : (Math.max(size, 0.6) / 2 / Math.tan((this.camera.fov * DEG) / 2)) * 1.8;
      const d = clamp(fit, this.orbit.minDistance, this.orbit.maxDistance);
      const pos = c.clone().add(dir.multiplyScalar(d));
      if (pos.y < 0.4) pos.y = 0.4;
      this._tweenOrbit(pos, c, this.baseFov);
    } else {
      const d = c.clone().sub(this.camera.position);
      const { yaw, pitch } = dirToYawPitch(d);
      const ang = (2 * Math.atan(size / 2 / d.length())) / DEG;
      const fov = clamp(ang * 2.6, this.look.fovRange[0], this.look.fov);
      this._tweenLook(yaw, pitch, fov);
    }
  }

  _tweenOrbit(pos, target, fov, dur = 0.9) {
    const from = { pos: this.camera.position.clone(), target: this.orbit.target.clone(), fov: this.baseFov };
    this.tween = {
      t: 0,
      dur,
      apply: (k) => {
        this.camera.position.lerpVectors(from.pos, pos, k);
        this.orbit.target.lerpVectors(from.target, target, k);
        this.baseFov = from.fov + (fov - from.fov) * k;
        this._fitFov();
      },
    };
  }

  _tweenLook(yaw, pitch, fov, dur = 0.8) {
    const from = { yaw: this.look.yaw, pitch: this.look.pitch, fov: this.look.fov };
    let dy = yaw - from.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.tween = {
      t: 0,
      dur,
      apply: (k) => {
        this.look.yaw = from.yaw + dy * k;
        this.look.pitch = from.pitch + (pitch - from.pitch) * k;
        this.look.fov = from.fov + (fov - from.fov) * k;
        this._fitFov();
      },
    };
  }

  // ---------------- highlights & tooltip ----------------
  setHighlight(id, kind) {
    if (kind) this.highlights.set(id, kind);
    else this.highlights.delete(id);
  }
  clearHighlights() {
    this.highlights.clear();
  }

  showTip(id, text, kind = 'info', ms = 2800) {
    this.tip = { id, text, kind, until: this.time + ms / 1000 };
    this.tipEl.dataset.kind = kind;
    this.tipEl.querySelector('.viewer-tip-text').textContent = text;
    this.tipEl.classList.add('show');
  }

  // ---------------- pointer ----------------
  _ndc(e) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  _pick(e) {
    if (!this.def) return null;
    this._ndc(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.def.root, true);
    for (const h of hits) {
      if (!isVisible(h.object)) continue;
      if (h.object.userData.hitArea && this.def.drag?.part !== h.object.userData.partId) continue;
      return { partId: h.object.userData.partId ?? null, point: h.point };
    }
    return null;
  }

  _bindPointer() {
    const el = this.el;
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.def || !(e.target === this.canvas)) return;
        this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
        this.tween = null;
        if (this.def.drag && this.interactive) {
          const hit = this._pick(e);
          if (hit?.partId === this.def.drag.part) {
            this.dragging = e.pointerId;
            this.canvas.setPointerCapture(e.pointerId);
            this.el.classList.add('is-dragging');
            e.stopPropagation();
            e.preventDefault();
          }
        }
      },
      { capture: true },
    );
    el.addEventListener('pointermove', (e) => {
      if (this.dragging === e.pointerId) {
        this._ndc(e);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        const p = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) {
          this.def.drag.move(p);
          this.onDrag?.(this.def.state);
        }
        return;
      }
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.hoverEvent = e;
      }
    });
    const up = (e) => {
      if (this.dragging === e.pointerId) {
        this.dragging = null;
        this.el.classList.remove('is-dragging');
        this.onDrag?.(this.def.state, true);
        return;
      }
      if (!this.down || e.target !== this.canvas) return;
      const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
      const dt = performance.now() - this.down.t;
      this.down = null;
      if (moved > 7 || dt > 800) return;
      this._click(e);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => {
      this.dragging = null;
      this.down = null;
      this.el.classList.remove('is-dragging');
    });
    el.addEventListener('pointerleave', () => {
      this.hoverEvent = null;
      this._setHover(null);
    });
  }

  _click(e) {
    if (!this.interactive) return;
    const hit = this._pick(e);
    const partId = hit?.partId ?? null;
    const part = partId ? this.def.parts[partId] : null;
    if (partId && this.def.drag?.part === partId) return;
    let message = null;
    if (part?.action && (this.canAct?.(partId) ?? true)) message = part.action(this.def.state) ?? null;
    else if (part?.message) message = part.message;
    this.onPick?.({ partId, part, message, state: this.def.state });
  }

  _setHover(id) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.canvas.style.cursor = id ? (this.def?.drag?.part === id ? 'grab' : 'pointer') : '';
  }

  // ---------------- frame ----------------
  _tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;
    const def = this.def;
    if (!def) return;

    if (this.tween) {
      this.tween.t += dt / this.tween.dur;
      const k = ease(Math.min(1, this.tween.t));
      this.tween.apply(k);
      if (this.tween.t >= 1) this.tween = null;
    }
    if (this.mode === 'orbit') {
      if (this.tween) this.camera.lookAt(this.orbit.target);
      else this.orbit.update();
    } else {
      this.look.update();
    }

    def.update?.(this.time, dt);

    if (this.hoverEvent && this.interactive && this.dragging == null) {
      const hit = this._pick(this.hoverEvent);
      this._setHover(hit?.partId ?? null);
      this.hoverEvent = null;
    } else if (!this.interactive && this.hovered) {
      this._setHover(null);
    }

    this._applyHighlights();
    this._updateOverlays();
    this.renderer.render(this.scene, this.camera);
  }

  _applyHighlights() {
    const pulse = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(this.time * 6));
    for (const p of Object.values(this.def.parts)) {
      let kind = this.highlights.get(p.id) || null;
      if (!kind && this.hovered === p.id && this.def.drag?.part !== p.id && this.noHover !== p.id) kind = 'hover';
      if (kind === p._kind && kind !== 'reveal') continue;
      p._kind = kind;
      for (const m of p.materials) {
        if (kind) {
          const h = HL[kind];
          m.userData.highlighted = true;
          m.emissive.copy(h.color);
          m.emissiveIntensity = h.intensity === 'pulse' ? pulse : h.intensity;
        } else {
          m.userData.highlighted = false;
          m.emissive.copy(m.userData.base.emissive);
          m.emissiveIntensity = m.userData.base.intensity;
        }
      }
    }
  }

  _project(v) {
    const p = v.clone().project(this.camera);
    const behind = p.z > 1;
    return { x: (p.x * 0.5 + 0.5) * this.el.clientWidth, y: (-p.y * 0.5 + 0.5) * this.el.clientHeight, behind };
  }

  _updateOverlays() {
    if (this.tip) {
      if (this.time > this.tip.until) {
        this.tip = null;
        this.tipEl.classList.remove('show');
      } else {
        const box = this.partBox(this.tip.id);
        if (box && !box.isEmpty()) {
          const c = box.getCenter(new THREE.Vector3());
          c.y = box.max.y;
          const s = this._project(c);
          const w = this.el.clientWidth;
          const half = Math.min(this.tipEl.offsetWidth, w - 16) / 2 + 8;
          const x = clamp(s.x, half, w - half);
          const y = clamp(s.y - 12, 44, this.el.clientHeight - 8);
          this.tipEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
          this.tipEl.style.visibility = s.behind ? 'hidden' : 'visible';
        }
      }
    }
    const ov = this.def.overlay?.();
    if (ov) {
      const s = this._project(ov.position);
      this.measureEl.textContent = ov.text;
      this.measureEl.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
      this.measureEl.classList.add('show');
    } else {
      this.measureEl.classList.remove('show');
    }
  }
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch {
    return false;
  }
}
