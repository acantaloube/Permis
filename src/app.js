/**
 * Révision Permis B — app controller.
 * Practice mode: a freshly shuffled deck (crypto RNG) every session / filter change.
 * Exam mode: one of the 100 official "fiches" = a verification (VI/VE) + its linked road-safety question + a first-aid question.
 */
import { shuffle, pick } from './deck.js';
import { gradeAnswer, MAX_ANSWER } from './grading.js';
import * as progress from './progress.js';

const CATS = {
  VI: { short: 'Intérieur', long: 'Vérification intérieure' },
  VE: { short: 'Extérieur', long: 'Vérification extérieure' },
  QSER: { short: 'Sécurité', long: 'Sécurité routière' },
  secours: { short: 'Secours', long: 'Premiers secours' },
};

const FILTERS = [
  { id: 'all', label: 'Toutes', test: () => true },
  { id: 'VI', label: 'Intérieur', test: (q) => q.category === 'VI' },
  { id: 'VE', label: 'Extérieur', test: (q) => q.category === 'VE' },
  { id: 'QSER', label: 'Sécurité', test: (q) => q.category === 'QSER' },
  { id: 'secours', label: 'Secours', test: (q) => q.category === 'secours' },
  { id: '3d', label: 'Vues 3D', test: (q) => !!q.interaction },
  { id: 'review', label: 'À revoir' },
];

const SCENE_HELP = {
  cockpit: 'Glissez pour regarder autour',
  engine: 'Glissez pour tourner',
  exterior: 'Glissez pour faire le tour',
  road: 'Faites glisser le triangle sur la voie',
};

const ICON = {
  reset: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
};

const TIRE_ANOMALIES = {
  hernie: {
    name: 'hernie (bosse) sur le flanc',
    detail: "Une hernie révèle une rupture de la structure interne du pneu : risque d'éclatement. On ne roule pas avec, le pneu doit être remplacé.",
  },
  coupure: {
    name: 'entaille sur le flanc',
    detail: 'Une coupure profonde peut atteindre la carcasse (on voit parfois les fils). Le pneu doit être contrôlé par un professionnel et, le plus souvent, remplacé.',
  },
  craquelures: {
    name: 'craquelures sur le flanc',
    detail: 'Des craquelures indiquent un caoutchouc vieilli ou desséché (pneu ancien, exposé au soleil, roulé sous-gonflé). Le pneu doit être remplacé.',
  },
};

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const coarse = matchMedia('(pointer: coarse)').matches;

const app = {
  bank: [],
  fiches: [],
  byId: new Map(),
  mode: 'practice',
  filter: 'all',
  deck: [],
  index: 0,
  results: new Map(),
  exam: null,
  attempt: null,
  lastId: null,
};

const stage = $('#stage');

// ------------------------------------------------------------------ 3D viewer (lazy)
let viewer = null;
let viewerPromise = null;

function getViewer() {
  viewerPromise ??= import('./three/viewer.js').then((m) => {
    if (!m.webglAvailable()) throw new Error('WebGL indisponible');
    viewer = new m.Viewer();
    viewer.onPick = onPick;
    viewer.onDrag = onDrag;
    viewer.canAct = canAct;
    return viewer;
  });
  return viewerPromise;
}

// ------------------------------------------------------------------ theme (dark by default)
const THEME_KEY = 'permisB.theme';

function syncThemeButton() {
  const light = document.documentElement.dataset.theme === 'light';
  const label = light ? 'Passer en mode sombre' : 'Passer en mode clair';
  const btn = $('#themeBtn');
  btn.setAttribute('aria-label', label);
  btn.title = label;
  $('#themeColor')?.setAttribute('content', light ? '#f6f5f2' : '#111214');
}

function toggleTheme() {
  const root = document.documentElement;
  const light = root.dataset.theme !== 'light';
  if (light) root.dataset.theme = 'light';
  else delete root.dataset.theme;
  try {
    if (light) localStorage.setItem(THEME_KEY, 'light');
    else localStorage.removeItem(THEME_KEY);
  } catch {}
  syncThemeButton();
  viewer?.refreshTheme();
}

const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 1200));

// ------------------------------------------------------------------ deck
function poolFor(filter) {
  if (filter === 'review') return progress.toReview(app.bank);
  const f = FILTERS.find((x) => x.id === filter) || FILTERS[0];
  return app.bank.filter(f.test);
}

function newDeck({ first } = {}) {
  app.deck = shuffle(
    poolFor(app.filter).map((q) => q.id),
    { avoidFirst: app.lastId },
  );
  if (first && app.byId.has(first)) {
    app.deck = [first, ...app.deck.filter((id) => id !== first)];
  }
  app.index = 0;
  app.results = new Map();
}

function startExam() {
  const f = pick(app.fiches);
  app.exam = { fiche: f.n, ids: [f.verif, f.qser, f.secours].filter((id) => app.byId.has(id)), index: 0, results: [] };
}

// ------------------------------------------------------------------ chrome
function renderFilters() {
  const nav = $('#filters');
  const reviewCount = progress.toReview(app.bank).length;
  nav.innerHTML = FILTERS.filter((f) => f.id !== 'review' || reviewCount > 0 || app.filter === 'review')
    .map((f) => {
      const count = f.id === 'review' ? reviewCount : poolFor(f.id).length;
      const active = app.filter === f.id;
      return `<button type="button" class="chip${active ? ' active' : ''}${f.id === 'review' ? ' chip-review' : ''}" data-filter="${f.id}" aria-pressed="${active}">${f.label}<span class="chip-count">${count}</span></button>`;
    })
    .join('');
}

function updateChrome() {
  document.querySelectorAll('#modeSwitch [data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === app.mode)));
  document.body.dataset.mode = app.mode;
  let ratio = 0;
  if (app.mode === 'exam' && app.exam) {
    ratio = (app.exam.index + (app.attempt?.done ? 1 : 0)) / app.exam.ids.length;
  } else if (app.deck.length) {
    ratio = Math.min(1, (app.index + (app.attempt?.done ? 1 : 0)) / app.deck.length);
  }
  $('#progressFill').style.transform = `scaleX(${ratio})`;
}

// ------------------------------------------------------------------ rendering
function render() {
  updateChrome();
  if (app.mode === 'exam') {
    if (!app.exam) startExam();
    if (app.exam.index >= app.exam.ids.length) return renderExamResult();
    const q = app.byId.get(app.exam.ids[app.exam.index]);
    return renderQuestion(q, { counter: `Fiche ${app.exam.fiche} · ${app.exam.index + 1} / ${app.exam.ids.length}`, header: examStepper() });
  }
  if (!app.deck.length) return renderEmpty();
  if (app.index >= app.deck.length) return renderSummary();
  renderQuestion(app.byId.get(app.deck[app.index]), { counter: `${app.index + 1} / ${app.deck.length}` });
}

function examStepper() {
  const names = ['Vérification', 'Question liée', 'Premiers secours'];
  const ex = app.exam;
  return `<ol class="stepper" aria-label="Déroulé de l'examen">${ex.ids
    .map((id, i) => {
      const st = ex.results[i];
      const cls = i === ex.index ? 'current' : st ? `done ${st}` : '';
      return `<li class="${cls}"><span class="stepper-num">${st ? (st === 'success' ? '✓' : '✕') : i + 1}</span>${names[i] || ''}</li>`;
    })
    .join('')}</ol>`;
}

function kindOf(q) {
  if (!q.interaction) return 'text';
  if (q.interaction.mode === 'place') return 'place';
  if (q.interaction.mode === 'inspect') return 'inspect';
  return '3d';
}

function renderQuestion(q, ctx) {
  const kind = kindOf(q);
  const a = (app.attempt = { q, kind, step: 0, checked: new Set(), mistakes: 0, hint: false, done: false, result: null, inspecting: null });
  const cat = CATS[q.category];
  stage.innerHTML = `
    ${ctx.header || ''}
    <article class="card enter" data-kind="${kind}">
      <div class="card-head">
        <span class="tag" data-cat="${q.category}">${cat.long}</span>
        <span class="card-count">${esc(ctx.counter)}</span>
      </div>
      <h1 class="question">${esc(q.question)}</h1>
      <div id="body">${kind === 'text' ? answerBlock() : sceneBlock(q)}</div>
      <div class="actions" id="actions"></div>
      <section class="feedback" id="feedback" aria-live="polite" hidden></section>
    </article>`;
  if (kind === 'text') {
    viewer?.detach();
    setupText(a);
  } else {
    setupScene(a);
  }
  renderActions();
  updateChrome();
}

function sceneBlock(q) {
  const help = SCENE_HELP[q.interaction.scene] || 'Glissez pour tourner';
  return `
    <div class="scene">
      <div class="viewer-slot" id="viewerSlot">
        <div class="viewer-loading"><span class="spinner" aria-hidden="true"></span>Préparation de la vue 3D…</div>
      </div>
      <div class="viewer-tools">
        <button type="button" class="tool" data-tool="reset" title="Recentrer la vue" aria-label="Recentrer la vue">${ICON.reset}</button>
        <button type="button" class="tool" data-tool="in" title="Zoomer" aria-label="Zoomer">${ICON.plus}</button>
        <button type="button" class="tool" data-tool="out" title="Dézoomer" aria-label="Dézoomer">${ICON.minus}</button>
      </div>
      <div class="viewer-help" id="viewerHelp">${help}${q.interaction.mode === 'place' ? '' : ` · ${coarse ? 'touchez' : 'cliquez'} pour montrer`}</div>
    </div>
    <div class="task" id="task" aria-live="polite">
      <span class="task-dot" aria-hidden="true"></span>
      <span class="task-text" id="taskText"></span>
      <span class="task-meta" id="taskMeta"></span>
    </div>
    <p class="hint" id="hintBox" hidden></p>`;
}

function answerBlock(note = '') {
  return `
    ${note ? `<p class="notice">${esc(note)}</p>` : ''}
    <form class="answer" id="answerForm" autocomplete="off">
      <label class="sr-only" for="answerInput">Votre réponse</label>
      <textarea id="answerInput" rows="3" maxlength="${MAX_ANSWER}" placeholder="Répondez comme à l'examen, avec vos propres mots…"></textarea>
      <div class="answer-row">
        <span class="muted small answer-note"><span class="kbd-hint">Entrée pour valider · </span>Réponse analysée par l'IA Gemini (Google)</span>
        <button class="btn btn-primary" type="submit" id="submitBtn">Vérifier</button>
      </div>
    </form>`;
}

function renderActions() {
  const a = app.attempt;
  const box = $('#actions');
  if (!a || !box) return;
  if (a.done) {
    const linked = linkedQuestion(a.q);
    const isLastExam = app.mode === 'exam' && app.exam.index >= app.exam.ids.length - 1;
    const label = app.mode === 'exam' ? (isLastExam ? 'Voir mon résultat' : 'Question suivante') : 'Question suivante';
    box.innerHTML = `
      ${linked ? `<button type="button" class="btn btn-ghost" data-act="linked">Question liée : sécurité</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn btn-primary" data-act="next" id="nextBtn">${label} ${ICON.arrow}</button>`;
    if (!coarse) $('#nextBtn')?.focus({ preventScroll: true });
    return;
  }
  if (a.kind === 'text') {
    box.innerHTML = `
      <button type="button" class="btn btn-ghost" data-act="reveal">Je ne sais pas</button>
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-act="skip">Passer</button>`;
  } else if (a.kind === 'place') {
    box.innerHTML = `
      <button type="button" class="btn btn-ghost" data-act="hint"${a.hint ? ' disabled' : ''}>Indice</button>
      <button type="button" class="btn btn-ghost" data-act="reveal">Voir la réponse</button>
      <span class="spacer"></span>
      <button type="button" class="btn btn-primary" data-act="validate">Valider l'emplacement</button>`;
  } else if (a.kind === 'inspect' && a.inspecting) {
    box.innerHTML = `
      <button type="button" class="btn btn-ghost" data-act="hint"${a.hint ? ' disabled' : ''}>Indice</button>
      <button type="button" class="btn btn-ghost" data-act="reveal">Voir la réponse</button>
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost btn-verdict" data-act="diag-ok">✓ Bon état</button>
      <button type="button" class="btn btn-primary" data-act="diag-bad">Anomalie à signaler</button>`;
  } else {
    box.innerHTML = `
      <button type="button" class="btn btn-ghost" data-act="hint"${a.hint ? ' disabled' : ''}>Indice</button>
      <button type="button" class="btn btn-ghost" data-act="reveal">Voir la réponse</button>
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-act="skip">Passer</button>`;
  }
}

function linkedQuestion(q) {
  if (app.mode !== 'practice' || (q.category !== 'VI' && q.category !== 'VE')) return null;
  const f = app.fiches.find((x) => x.verif === q.id);
  const l = f && app.byId.get(f.qser);
  if (!l || app.deck[app.index + 1] === l.id) return null;
  return l;
}

// ------------------------------------------------------------------ free text
function setupText(a) {
  const form = $('#answerForm');
  const input = $('#answerInput');
  if (!coarse) input.focus({ preventScroll: true });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (a.done) return;
    const answer = input.value.trim();
    if (!answer) {
      input.focus();
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
      return;
    }
    const btn = $('#submitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner spinner-sm" aria-hidden="true"></span>Analyse…';
    input.readOnly = true;
    const result = await gradeAnswer(answer, a.q);
    if (app.attempt !== a) return;
    form.querySelector('.answer-row')?.remove();
    finish(a, result);
  });
}

// ------------------------------------------------------------------ 3D questions
async function setupScene(a) {
  updateTask();
  const slot = $('#viewerSlot');
  slot.addEventListener('pointerdown', () => $('#viewerHelp')?.classList.add('faded'), { once: true });
  try {
    const v = await getViewer();
    if (app.attempt !== a) return;
    v.attach(slot);
    const def = await v.show(a.q.interaction.scene);
    if (app.attempt !== a || !def) return;
    if (a.q.interaction.init) Object.assign(def.state, a.q.interaction.init);
    slot.classList.add('ready');
    if (a.kind === 'place') onDrag(def.state);
  } catch (err) {
    console.error(err);
    if (app.attempt !== a) return;
    a.kind = 'text';
    $('#body').innerHTML = answerBlock("La vue 3D n'est pas disponible sur cet appareil : répondez par écrit.");
    setupText(a);
    renderActions();
  }
}

function steps(a) {
  return a.q.interaction.steps || [];
}

function completedTargets(a) {
  return new Set(steps(a).slice(0, a.step).flatMap((s) => s.targets));
}

function canAct(partId) {
  const a = app.attempt;
  if (!a || a.done || a.kind !== '3d') return true;
  if (steps(a)[a.step]?.targets.includes(partId) && !a.checked.has(partId)) return true;
  return !(completedTargets(a).has(partId) || a.checked.has(partId));
}

function defaultPrompt(a) {
  return a.q.category === 'VI' ? "Montrez l'élément dans l'habitacle" : 'Montrez l’élément sur le véhicule';
}

function updateTask(text, tone = '') {
  const a = app.attempt;
  const box = $('#task');
  if (!a || !box || a.kind === 'text') return;
  let msg = text;
  let meta = '';
  if (a.done) {
    tone = a.result.status;
    msg = text || (a.result.status === 'error' ? 'Réponse affichée en vert dans la vue' : 'Vous pouvez continuer à explorer la scène');
  } else if (a.kind === 'inspect') {
    const p = a.inspecting && viewer?.def?.parts[a.inspecting];
    msg ||= p ? `${p.label} — quel est l'état du flanc ?` : a.q.interaction.prompt;
    if (p) meta = 'Zoomez pour bien voir';
  } else if (a.kind === 'place') {
    msg ||= a.q.interaction.prompt;
    const d = viewer?.def?.state?.distance;
    if (d != null) meta = `${Math.round(d)} m`;
  } else {
    const st = steps(a)[a.step];
    msg ||= st.prompt || defaultPrompt(a);
    if (st.all) meta = `${a.checked.size} / ${st.targets.length}`;
    else if (steps(a).length > 1) meta = `Étape ${a.step + 1} / ${steps(a).length}`;
  }
  box.dataset.tone = tone;
  $('#taskText').textContent = msg;
  $('#taskMeta').textContent = meta;
}

function onPick({ partId, part, message, state }) {
  const a = app.attempt;
  if (!a || a.kind === 'text' || !partId) return;
  if (a.kind === 'inspect') return onInspectPick(a, partId, part);
  const label = message ? `${part.label} · ${message}` : part.label;
  if (a.done || a.kind === 'place') {
    viewer.showTip(partId, label, 'info');
    return;
  }
  const st = steps(a)[a.step];
  if (a.checked.has(partId) || (completedTargets(a).has(partId) && !st.targets.includes(partId))) {
    viewer.showTip(partId, `${part.label} · déjà fait`, 'info');
    return;
  }
  if (st.targets.includes(partId)) {
    if (st.state && !Object.entries(st.state).every(([k, v]) => state[k] === v)) {
      viewer.showTip(partId, label, 'info');
      updateTask(`${message || part.label} — continuez jusqu'à la bonne position`, 'progress');
      return;
    }
    a.checked.add(partId);
    viewer.setHighlight(partId, 'correct');
    viewer.showTip(partId, label, 'correct');
    if (st.all && !st.targets.every((t) => a.checked.has(t))) {
      updateTask(`Oui : ${part.label.toLowerCase()}. Continuez.`, 'progress');
      return;
    }
    a.step += 1;
    a.checked = new Set();
    if (a.step >= steps(a).length) {
      finish(a, { status: a.mistakes === 0 && !a.hint ? 'success' : 'partial', mistakes: a.mistakes, hint: a.hint });
    } else {
      updateTask(undefined, 'progress');
    }
    return;
  }
  if (part.neutral) {
    viewer.showTip(partId, label, 'info');
    return;
  }
  a.mistakes += 1;
  viewer.showTip(partId, label, 'wrong');
  viewer.setHighlight(partId, 'wrong');
  setTimeout(() => {
    if (viewer.highlights.get(partId) === 'wrong') viewer.setHighlight(partId, null);
  }, 900);
  updateTask(`Non, c'est : ${part.label.charAt(0).toLowerCase()}${part.label.slice(1)}. Réessayez.`, 'bad');
}

// ------------------------------------------------------------------ tyre inspection
function tireState(id) {
  return viewer?.def?.state?.tires?.[id] || { anomaly: null };
}

function tireText(id) {
  const st = tireState(id);
  return st.anomaly ? TIRE_ANOMALIES[st.anomaly].name : 'flanc en bon état';
}

function inspectTire(a, id) {
  a.inspecting = id;
  viewer.noHover = id;
  viewer.focus(id, { tight: true });
  renderActions();
  updateTask(undefined, 'progress');
}

function onInspectPick(a, partId, part) {
  const isTire = a.q.interaction.targets.includes(partId);
  if (a.done) {
    viewer.showTip(partId, isTire ? `${part.label} · ${tireText(partId)}` : part.label, 'info', 3500);
    return;
  }
  if (!isTire) {
    viewer.showTip(partId, part.label, 'info');
    updateTask('Choisissez un pneu pour examiner son flanc');
    return;
  }
  viewer.showTip(partId, part.label, 'info', 1800);
  inspectTire(a, partId);
}

function diagnose(verdict) {
  const a = app.attempt;
  if (!a || a.done || a.kind !== 'inspect' || !a.inspecting) return;
  const { anomaly } = tireState(a.inspecting);
  const correct = (verdict === 'bad') === !!anomaly;
  const status = correct ? (a.hint ? 'partial' : 'success') : 'error';
  viewer.noHover = null;
  viewer.showTip(a.inspecting, `${viewer.def.parts[a.inspecting].label} · ${tireText(a.inspecting)}`, correct ? 'correct' : 'wrong', 5000);
  finish(a, { status, tire: a.inspecting, anomaly, verdict, hint: a.hint });
}

function onDrag(state, end) {
  const a = app.attempt;
  if (!a || a.kind !== 'place' || a.done) return;
  updateTask(undefined, end ? '' : 'progress');
}

function showHint() {
  const a = app.attempt;
  if (!a || a.done || a.hint || a.kind === 'text') return;
  a.hint = true;
  const box = $('#hintBox');
  box.textContent = a.q.interaction.hint || '';
  box.hidden = false;
  renderActions();
}

function reveal() {
  const a = app.attempt;
  if (!a || a.done) return;
  if (a.kind === 'text') return finish(a, { status: 'error', revealed: true, found: [], missing: [] });
  if (!viewer?.def) return;
  if (a.kind === 'place') {
    const s = viewer.def.state;
    viewer.def.drag.move({ x: s.triangleX + s.distance - 30 });
    viewer.focus('triangle');
    return finish(a, { status: 'error', revealed: true, distance: null });
  }
  if (a.kind === 'inspect') {
    const tires = a.q.interaction.targets;
    const id = a.inspecting || tires.find((t) => tireState(t).anomaly) || tires[0];
    viewer.noHover = null;
    viewer.focus(id, { tight: true });
    viewer.showTip(id, `${viewer.def.parts[id].label} · ${tireText(id)}`, 'correct', 5000);
    return finish(a, { status: 'error', revealed: true, tire: id, anomaly: tireState(id).anomaly });
  }
  const remaining = steps(a)
    .slice(a.step)
    .flatMap((s, i) => (i === 0 ? s.targets.filter((t) => !a.checked.has(t)) : s.targets));
  remaining.forEach((id) => viewer.setHighlight(id, 'reveal'));
  // When any one part is accepted, frame the first one rather than all of them
  const cur = steps(a)[a.step];
  viewer.focus(cur && !cur.all && steps(a).length === 1 ? remaining.slice(0, 1) : remaining);
  const first = viewer.def.parts[remaining[0]];
  if (first) viewer.showTip(remaining[0], first.label, 'correct', 4500);
  finish(a, { status: 'error', revealed: true });
}

function validatePlacement() {
  const a = app.attempt;
  if (!a || a.done || a.kind !== 'place' || !viewer?.def) return;
  const d = viewer.def.state.distance;
  const { range, tolerance } = a.q.interaction;
  let status = 'error';
  if (d >= range[0] && d <= range[1]) status = a.hint ? 'partial' : 'success';
  else if (d >= tolerance[0] && d <= tolerance[1]) status = 'partial';
  finish(a, { status, distance: d });
}

// ------------------------------------------------------------------ results
function finish(a, result) {
  a.done = true;
  a.result = result;
  progress.record(a.q.id, result.status);
  app.lastId = a.q.id;
  if (app.mode === 'exam') app.exam.results[app.exam.index] = result.status;
  else app.results.set(a.q.id, result.status);
  renderFeedback(a);
  renderActions();
  updateTask();
  updateChrome();
  renderFilters();
  const stepper = $('.stepper');
  if (stepper) stepper.outerHTML = examStepper();
}

function feedbackCopy(a) {
  const r = a.result;
  const s = r.status;
  if (a.kind === 'inspect') {
    const p = viewer?.def?.parts[r.tire];
    const what = `${p ? p.label : 'Ce pneu'} : ${r.anomaly ? `${TIRE_ANOMALIES[r.anomaly].name} — à signaler` : 'flanc en bon état'}.`;
    const detail = r.anomaly ? TIRE_ANOMALIES[r.anomaly].detail : null;
    if (r.revealed) return { title: 'Voici la réponse', sub: what, detail };
    if (s === 'error') return { title: r.anomaly ? 'Anomalie non repérée' : 'Ce pneu était en bon état', sub: what, detail };
    return { title: 'Bon diagnostic', sub: r.hint ? `${what} (avec un indice)` : what, detail };
  }
  if (r.revealed) return { title: 'Voici la réponse', sub: 'Elle sera reproposée dans « À revoir ».' };
  if (a.kind === '3d') {
    if (s === 'success') return { title: 'Bien vu !', sub: 'Trouvé du premier coup.' };
    const parts = [];
    if (r.mistakes) parts.push(`après ${r.mistakes} erreur${r.mistakes > 1 ? 's' : ''}`);
    if (r.hint) parts.push('avec un indice');
    return { title: 'Trouvé', sub: `${parts.join(' et ')}.`.replace(/^./, (c) => c.toUpperCase()) };
  }
  if (a.kind === 'place') {
    const d = Math.round(r.distance);
    if (s === 'success') return { title: 'Bien placé', sub: `Triangle à ${d} m du véhicule.` };
    if (s === 'partial') return { title: d < 30 ? 'Un peu trop près' : 'Un peu trop loin', sub: `Triangle à ${d} m — visez environ 30 m.` };
    return { title: d < 30 ? 'Trop près' : 'Trop loin', sub: `Triangle à ${d} m — visez environ 30 m.` };
  }
  if (s === 'success') return { title: 'Bonne réponse', sub: 'Les points essentiels sont là.' };
  if (s === 'partial') return { title: 'Réponse incomplète', sub: `${r.score ?? 0} % des notions attendues.` };
  return { title: 'À retravailler', sub: `${r.score ?? 0} % des notions attendues.` };
}

function renderFeedback(a) {
  const r = a.result;
  const q = a.q;
  const fb = $('#feedback');
  const copy = feedbackCopy(a);
  const icon = { success: '✓', partial: '~', error: '✕' }[r.status] || '•';
  const src = a.kind === 'text' && !r.revealed ? `<span class="fb-src">${r.source === 'gemini' ? 'Analyse IA' : 'Mots-clés'}</span>` : '';
  const chips =
    a.kind === 'text' && (r.found?.length || r.missing?.length)
      ? `<div class="fb-chips">${(r.found || []).map((x) => `<span class="pill ok">✓ ${esc(x)}</span>`).join('')}${(r.missing || [])
          .map((x) => `<span class="pill miss">${esc(x)}</span>`)
          .join('')}</div>`
      : '';
  fb.innerHTML = `
    <div class="fb" data-status="${r.status}">
      <div class="fb-head">
        <span class="fb-badge" aria-hidden="true">${icon}</span>
        <div class="fb-titles"><h2>${esc(copy.title)}</h2><p>${esc(copy.sub)}</p></div>
        ${src}
      </div>
      ${r.comment ? `<p class="fb-comment">${esc(r.comment)}</p>` : ''}
      ${chips}
      ${copy.detail ? `<div class="fb-block fb-anomaly"><span class="fb-label">Anomalie constatée</span><p>${esc(copy.detail)}</p></div>` : ''}
      <div class="fb-block"><span class="fb-label">Réponse attendue</span><p>${esc(q.expectedAnswer)}</p></div>
      ${q.explain ? `<div class="fb-block fb-explain"><span class="fb-label">À retenir</span><p>${esc(q.explain)}</p></div>` : ''}
    </div>`;
  fb.hidden = false;
  if (coarse) fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function next() {
  if (app.mode === 'exam') {
    app.exam.index += 1;
  } else {
    if (!app.attempt?.done && app.attempt) app.results.set(app.attempt.q.id, 'skipped');
    app.index += 1;
  }
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function skip() {
  const a = app.attempt;
  if (!a || a.done) return;
  if (app.mode === 'exam') {
    a.done = true;
    a.result = { status: 'error' };
    app.exam.results[app.exam.index] = 'error';
    progress.record(a.q.id, 'error');
  }
  next();
}

function goLinked() {
  const l = linkedQuestion(app.attempt.q);
  if (!l) return next();
  app.deck = app.deck.filter((id, i) => i <= app.index || id !== l.id);
  app.deck.splice(app.index + 1, 0, l.id);
  next();
}

function renderEmpty() {
  viewer?.detach();
  stage.innerHTML = `
    <article class="card card-center enter">
      <div class="empty-emoji" aria-hidden="true">✓</div>
      <h1 class="question">Rien à revoir</h1>
      <p class="muted">Toutes les questions travaillées ont été réussies lors de votre dernier essai.</p>
      <div class="actions actions-center"><button type="button" class="btn btn-primary" data-filter-go="all">Toutes les questions</button></div>
    </article>`;
}

function renderSummary() {
  viewer?.detach();
  const res = [...app.results.values()];
  const n = app.deck.length;
  const count = (s) => res.filter((x) => x === s).length;
  const ok = count('success');
  const rows = [
    ['success', 'Réussies', ok],
    ['partial', 'Partielles', count('partial')],
    ['error', 'Ratées', count('error')],
    ['skipped', 'Passées', count('skipped')],
  ];
  const review = progress.toReview(app.bank).length;
  stage.innerHTML = `
    <article class="card enter summary">
      <span class="tag">Série terminée</span>
      <div class="summary-score"><span class="summary-big">${ok}</span><span class="summary-of">/ ${n}<br>réussies</span></div>
      <div class="summary-bar">${rows
        .filter((r) => r[2] > 0)
        .map((r) => `<span class="seg ${r[0]}" style="flex:${r[2]}" title="${r[1]} : ${r[2]}"></span>`)
        .join('')}</div>
      <ul class="summary-legend">${rows.map((r) => `<li><span class="dot ${r[0]}"></span>${r[1]}<b>${r[2]}</b></li>`).join('')}</ul>
      <div class="actions">
        ${review ? `<button type="button" class="btn btn-ghost" data-filter-go="review">Revoir mes erreurs (${review})</button>` : ''}
        <span class="spacer"></span>
        <button type="button" class="btn btn-primary" data-act="restart">${ICON.shuffle} Nouvel ordre aléatoire</button>
      </div>
    </article>`;
  updateChrome();
}

function renderExamResult() {
  viewer?.detach();
  const ex = app.exam;
  const pts = ex.results.filter((s) => s === 'success').length;
  const verdict = pts === ex.ids.length ? 'Sans faute !' : pts >= 2 ? 'Bien joué' : 'À retravailler';
  stage.innerHTML = `
    ${examStepper()}
    <article class="card enter summary">
      <span class="tag">Examen blanc — fiche n° ${ex.fiche}</span>
      <div class="summary-score"><span class="summary-big">${pts}</span><span class="summary-of">/ ${ex.ids.length}<br>points</span></div>
      <p class="summary-verdict">${verdict}</p>
      <ul class="exam-list">${ex.ids
        .map((id, i) => {
          const q = app.byId.get(id);
          const st = ex.results[i] || 'error';
          return `<li><span class="dot ${st}"></span><div><span class="muted small">${CATS[q.category].long}</span><p>${esc(q.question)}</p></div></li>`;
        })
        .join('')}</ul>
      <div class="actions">
        <button type="button" class="btn btn-ghost" data-mode-go="practice">Retour à l'entraînement</button>
        <span class="spacer"></span>
        <button type="button" class="btn btn-primary" data-act="new-exam">${ICON.shuffle} Nouvelle fiche</button>
      </div>
    </article>`;
  updateChrome();
}

// ------------------------------------------------------------------ stats dialog
function renderStats() {
  const s = progress.stats(app.bank, CATS);
  const totals = Object.values(s).reduce((acc, x) => ({ total: acc.total + x.total, mastered: acc.mastered + x.mastered, seen: acc.seen + x.seen }), { total: 0, mastered: 0, seen: 0 });
  $('#statsBody').innerHTML = `
    <div class="stats-hero">
      <span class="summary-big">${Math.round((totals.mastered / Math.max(1, totals.total)) * 100)}<small>%</small></span>
      <span class="muted">maîtrisé · ${totals.seen} / ${totals.total} questions vues</span>
    </div>
    <ul class="stats-list">${Object.entries(s)
      .map(
        ([cat, x]) => `
      <li>
        <div class="stats-row"><span>${CATS[cat].long}</span><span class="muted">${x.mastered} / ${x.total}</span></div>
        <div class="meter"><span style="transform:scaleX(${x.mastered / Math.max(1, x.total)})"></span></div>
      </li>`,
      )
      .join('')}</ul>`;
}

// ------------------------------------------------------------------ events
function setMode(mode) {
  if (mode === app.mode) return;
  app.mode = mode;
  if (mode === 'exam' && (!app.exam || app.exam.index >= app.exam.ids.length)) startExam();
  render();
}

function setFilter(id) {
  app.filter = id;
  newDeck();
  renderFilters();
  if (app.mode !== 'practice') app.mode = 'practice';
  render();
}

function bindChrome() {
  $('#modeSwitch').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (b) setMode(b.dataset.mode);
  });
  $('#filters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (b && b.dataset.filter !== app.filter) setFilter(b.dataset.filter);
  });
  stage.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act],[data-tool],[data-filter-go],[data-mode-go]');
    if (!t) return;
    if (t.dataset.filterGo) return setFilter(t.dataset.filterGo);
    if (t.dataset.modeGo) return setMode(t.dataset.modeGo);
    if (t.dataset.tool) {
      if (!viewer) return;
      if (t.dataset.tool === 'reset') viewer.resetView();
      else viewer.zoom(t.dataset.tool === 'in' ? 1 : -1);
      return;
    }
    switch (t.dataset.act) {
      case 'next':
        return next();
      case 'skip':
        return skip();
      case 'hint':
        return showHint();
      case 'reveal':
        return reveal();
      case 'diag-ok':
        return diagnose('ok');
      case 'diag-bad':
        return diagnose('bad');
      case 'validate':
        return validatePlacement();
      case 'linked':
        return goLinked();
      case 'restart':
        newDeck();
        return render();
      case 'new-exam':
        startExam();
        return render();
    }
  });
  $('#themeBtn').addEventListener('click', toggleTheme);
  syncThemeButton();
  const dlg = $('#statsDialog');
  $('#statsBtn').addEventListener('click', () => {
    renderStats();
    dlg.showModal();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
  $('#resetProgress').addEventListener('click', () => {
    if (!confirm('Effacer toute votre progression enregistrée sur cet appareil ?')) return;
    progress.reset();
    renderStats();
    renderFilters();
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('textarea, input, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = app.attempt;
    if ((e.key === 'ArrowRight' || e.key === 'n') && a?.done) {
      e.preventDefault();
      next();
    } else if (e.key === 'h' && a && !a.done) {
      showHint();
    }
  });
}

async function init() {
  bindChrome();
  try {
    const res = await fetch('data/questions.json', { cache: 'no-cache' });
    const data = await res.json();
    app.bank = data.questions;
    app.fiches = data.fiches || [];
  } catch (err) {
    console.error(err);
    stage.innerHTML = `<article class="card card-center"><h1 class="question">Impossible de charger les questions</h1><p class="muted">Vérifiez votre connexion puis rechargez la page.</p></article>`;
    return;
  }
  app.bank.forEach((q) => app.byId.set(q.id, q));
  const params = new URLSearchParams(location.search);
  if (params.has('debug')) window.__permis = { app, getViewer };
  if (params.get('mode') === 'exam') app.mode = 'exam';
  newDeck({ first: params.get('q') });
  renderFilters();
  render();
  // Warm up the 3D engine and the most used scene while the user reads the first question
  idle(() =>
    getViewer()
      .then((v) => v.preload('cockpit'))
      .catch(() => {}),
  );
}

init();
