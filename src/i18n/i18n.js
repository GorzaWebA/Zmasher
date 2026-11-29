import en from './en.js';
import pl from './pl.js';
import de from './de.js';

const DICTS = { en, pl, de };
export const LANGS = Object.keys(DICTS).map(k => [k, DICTS[k]['lang.name']]);
let lang = 'en';

export function setLang(l) {
  lang = DICTS[l] ? l : 'en';
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}
export function getLang() {
  return lang;
}

// Instructions that say "tap" have a ".mouse" twin that says "click"; a mouse gets the twin.
const mouse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches;

export function t(key, params) {
  if (mouse() && en[key + '.mouse']) key += '.mouse';
  let s = DICTS[lang][key] ?? en[key];
  if (s == null) return key;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? (typeof params[k] === 'number' ? fmt(params[k]) : params[k]) : m));
  return s;
}

// Prose spells out one to nine where the language has the words; tables and stats keep digits.
export function words(n) {
  const w = DICTS[lang]['num.' + n];
  return w ?? fmt(n);
}

export function has(key) {
  return key in en;
}

// Thin space as thousands separator, as typed on the forms.
export function fmt(n) {
  if (!Number.isFinite(n)) return String(n);
  if (!Number.isInteger(n) && Math.abs(n) < 100) return String(Math.round(n * 10) / 10);
  const neg = n < 0,
    s = String(Math.round(Math.abs(n)));
  return (neg ? '-' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}

export function gridRef(x, y) {
  return String.fromCharCode(65 + Math.max(0, Math.floor(x / 100))) + (Math.max(0, Math.floor(y / 100)) + 1);
}
