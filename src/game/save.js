import { hashString } from '../core/rng.js';

const KEY = 'zmasher.binder.v1';

export const DEFAULT_SETTINGS = { lang: null, master: 0.8, music: 0.55, effects: 0.85, cb: false, reduced: null, uiScale: 1 };

function fresh() {
  return {
    v: 1,
    progress: {},
    upgrades: [],
    spentPoints: 0,
    settings: { ...DEFAULT_SETTINGS },
    achievements: {},
    boards: {},
    plans: {},
    counters: { runs: 0, restarts: 0, editorTests: 0 },
    customMaps: [],
  };
}

let data = null;
let storageOk = true;

export function load() {
  if (data) return data;
  data = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) data = migrate(JSON.parse(raw));
  } catch {
    storageOk = false;
  }
  return data;
}

function migrate(d) {
  const base = fresh();
  if (!d || typeof d !== 'object') return base;
  return { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) }, counters: { ...base.counters, ...(d.counters || {}) } };
}

export function save() {
  if (!data) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    storageOk = true;
  } catch {
    storageOk = false;
  }
}
export const canStore = () => storageOk;

// A campaign town is worth its best rating in points. Typed, real-street and drawn towns earn records, not points.
export function points() {
  const d = load();
  let earned = 0;
  for (const [key, p] of Object.entries(d.progress)) if (!key.includes(':')) earned += p.band || 0;
  return earned - d.spentPoints;
}

export function recordResult(key, result, band, extra = {}) {
  const d = load();
  const p = d.progress[key] || (d.progress[key] = { best: 0, band: 0, plays: 0, cleared: false });
  p.plays++;
  const before = { best: p.best, band: p.band };
  if (result.state === 'won') p.cleared = true;
  if (band > p.band) p.band = band;
  if (result.score > p.best) p.best = result.score;
  const board = d.boards[key] || (d.boards[key] = []);
  if (result.state === 'won') {
    board.push({
      score: result.score,
      rate: Math.round(result.rate * 1000) / 10,
      date: new Date().toISOString().slice(0, 10),
      mut: extra.mutators || [],
      coop: !!extra.coop,
    });
    board.sort((a, b) => b.score - a.score);
    board.length = Math.min(board.length, 10);
  }
  d.counters.runs++;
  save();
  return {
    // Only campaign towns pay points (see points()); a typed, drawn or exercise town reports none.
    pointsGained: key.includes(':') ? 0 : Math.max(0, band - before.band),
    newBest: result.score > before.best && result.state === 'won',
    prevBest: before.best,
  };
}

function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// Save codes stand in for cloud saves: everything in one string, with a checksum so typos are caught.
export function exportCode() {
  const d = load();
  const body = b64urlEncode(JSON.stringify({ ...d, settings: undefined }));
  return `ZM1.${body}.${hashString(body).toString(36)}`;
}
export function importCode(code) {
  const m = /^ZM1\.([A-Za-z0-9_-]+)\.([a-z0-9]+)$/.exec((code || '').trim());
  if (!m || hashString(m[1]).toString(36) !== m[2]) return false;
  try {
    const parsed = JSON.parse(b64urlDecode(m[1]));
    const settings = load().settings;
    data = migrate({ ...parsed, settings });
    save();
    return true;
  } catch {
    return false;
  }
}
export function resetAll() {
  const settings = load().settings;
  data = fresh();
  data.settings = settings;
  save();
}

export { b64urlEncode, b64urlDecode };
