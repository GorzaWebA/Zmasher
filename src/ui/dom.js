import { audio } from '../audio/audio.js';

export function h(tag, attrs, ...kids) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const ui = () => document.getElementById('ui');

export function sheet({ cls = '', sec, title, body, head = [] }) {
  return h(`section.sheet.${cls}.enter`, { role: 'region', 'aria-label': title },
    h('header.sheet-head', null, sec ? h('span.sec', null, sec) : null, h('h2', null, title), ...head),
    h('div.sheet-body', null, body));
}

// Removes elements with the leave animation instead of yanking them.
export function dismiss(el, after) {
  if (!el || !el.isConnected) { after?.(); return; }
  el.classList.remove('enter');
  el.classList.add('leave');
  setTimeout(() => { el.remove(); after?.(); }, 140);
}

export function clearUI() {
  for (const el of [...ui().children]) dismiss(el);
}

export function button(label, onClick, { cls = '', key, title, disabled, sound = true } = {}) {
  return h(`button.btn.${cls}`, {
    type: 'button', title, disabled,
    onclick: e => { if (sound) audio.typebar(); onClick?.(e); },
  }, label, key ? h('span.key', null, key) : null);
}

let toastHost = null;
export function toast(text, { level = 'info', sub, ms = 3400 } = {}) {
  toastHost ||= document.getElementById('toasts');
  while (toastHost.children.length > 2) toastHost.firstChild.remove();
  const el = h(`div.toast.${level}`, { role: 'status' }, text, sub ? h('small', null, sub) : null);
  toastHost.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, ms);
  return el;
}

// Types text into an element at roughly 60 characters a second with the typebar sound.
export function typeInto(el, text, { cps = 60, sound = true, reduced = false } = {}) {
  if (el._typing) clearInterval(el._typing);
  if (reduced) { el.textContent = text; return; }
  el.textContent = '';
  let i = 0;
  const step = Math.max(1, Math.round(cps / 30));
  el._typing = setInterval(() => {
    i = Math.min(text.length, i + step);
    el.textContent = text.slice(0, i);
    if (sound && i % 3 === 0) audio.typebar(0.5);
    if (i >= text.length) { clearInterval(el._typing); el._typing = null; }
  }, 1000 / 30);
}

export function switchEl(checked, onChange, label) {
  const el = h('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(!!checked), 'aria-label': label });
  el.addEventListener('click', () => {
    const v = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(v));
    audio.typebar();
    onChange(v);
  });
  return el;
}

export function bandMarks(n, max = 3) {
  const el = h('span.bands', { 'aria-label': `${n} of ${max}` });
  for (let i = 1; i <= max; i++) el.append(h(`i${i <= n ? '.on' : ''}`));
  return el;
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
  }
}
