/**
 * Free-text grading.
 * 1) Gemini via the Netlify function (contextual, tolerant to rephrasing)
 * 2) Local fallback: tolerant keyword matching (accents, plurals/verb endings, small typos)
 */

export const MAX_ANSWER = 500;

const STOP = new Set(
  'le la les l un une des de du d et ou a au aux en pour par sur dans ne pas que qui se s sa son ses il elle on est sont avec plus tres ce cette ces y me te nous vous leur leurs lui ca c n'.split(' '),
);

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SUFFIXES = ['issements', 'issement', 'ements', 'ement', 'ations', 'ation', 'ances', 'ance', 'euses', 'euse', 'eurs', 'eur', 'ees', 'ee', 'es', 'er', 'ez', 'ent', 'ir', 'e', 's', 'x'];

function stem(w) {
  if (/^\d+$/.test(w)) return w;
  for (const s of SUFFIXES) {
    if (w.length - s.length >= 4 && w.endsWith(s)) return w.slice(0, -s.length);
  }
  return w;
}

function tokens(text) {
  return normalize(text)
    .split(' ')
    .filter((w) => w && !STOP.has(w));
}

function lev(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

function tokenFound(t, answerStems) {
  const st = stem(t);
  for (const a of answerStems) {
    if (a === st) return true;
    if (st.length >= 5 && a.length >= 5 && (a.startsWith(st) || st.startsWith(a))) return true;
    if (st.length >= 5 && lev(a, st, 1) <= 1) return true;
  }
  return false;
}

export function gradeLocally(answer, question) {
  const keyPoints = question.keyPoints || [];
  const answerStems = tokens(answer).map(stem);
  if (!keyPoints.length) {
    const ok = answerStems.length >= 3;
    return { status: ok ? 'success' : 'error', score: ok ? 100 : 0, found: [], missing: [], source: 'keywords' };
  }
  const found = [];
  const missing = [];
  for (const kp of keyPoints) {
    const kt = tokens(kp);
    if (!kt.length) continue;
    const hits = kt.filter((t) => tokenFound(t, answerStems)).length;
    (hits >= Math.ceil(kt.length * 0.7) ? found : missing).push(kp);
  }
  // `need`: questions such as "citez deux exemples" only require part of the listed points
  const need = Math.min(question.need || found.length + missing.length, found.length + missing.length);
  const score = Math.round((Math.min(found.length, need) / Math.max(1, need)) * 100);
  const status = score >= 70 ? 'success' : score >= 40 ? 'partial' : 'error';
  return { status, score, found, missing, source: 'keywords' };
}

async function gradeWithGemini(answer, question) {
  if (location.protocol === 'file:') return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch('/.netlify/functions/analyze-gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId: question.id, userAnswer: answer.slice(0, MAX_ANSWER) }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data !== 'object' || !data.status) return null;
    return {
      status: ['success', 'partial', 'error'].includes(data.status) ? data.status : 'error',
      score: typeof data.score === 'number' ? data.score : 0,
      found: Array.isArray(data.found) ? data.found : [],
      missing: Array.isArray(data.missing) ? data.missing : [],
      comment: typeof data.feedback === 'string' ? data.feedback : '',
      source: 'gemini',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Once the function is known to be absent (local dev), stop calling it.
let geminiAvailable = true;

export async function gradeAnswer(answer, question) {
  if (geminiAvailable) {
    const r = await gradeWithGemini(answer, question);
    if (r) return r;
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') geminiAvailable = false;
  }
  return gradeLocally(answer, question);
}
