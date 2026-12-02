/**
 * Per-question progress kept on this device (localStorage).
 * Every access is guarded: private browsing or blocked storage simply disables persistence.
 */

const KEY = 'permisB.progress.v2';
let cache = null;

function read() {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    cache = {};
  }
  return cache;
}

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage unavailable: keep in memory only */
  }
}

export function record(id, status) {
  const data = read();
  const e = (data[id] ??= { attempts: 0, success: 0 });
  e.attempts += 1;
  if (status === 'success') e.success += 1;
  e.last = status;
  e.at = Date.now();
  write();
}

export function get(id) {
  return read()[id] || null;
}

/** Questions answered at least once whose last result was not a success. */
export function toReview(bank) {
  const data = read();
  return bank.filter((q) => data[q.id] && data[q.id].last !== 'success');
}

export function stats(bank, categories) {
  const data = read();
  const out = {};
  for (const cat of Object.keys(categories)) out[cat] = { total: 0, seen: 0, mastered: 0 };
  for (const q of bank) {
    const s = out[q.category];
    if (!s) continue;
    s.total += 1;
    const e = data[q.id];
    if (e) {
      s.seen += 1;
      if (e.last === 'success') s.mastered += 1;
    }
  }
  return out;
}

export function reset() {
  cache = {};
  write();
}
