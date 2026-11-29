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
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const ui = () => document.getElementById('ui');

// A binder sheet. Only the binder's own sections carry a section number.
export function sheet({ cls = '', sec, title, body, head = [] }) {
  return h(
    `section.sheet.${cls}.enter`,
    { role: 'region', 'aria-label': title },
    h('header.sheet-head', null, sec ? h('span.sec', null, sec) : null, h('h2', null, title), ...head),
    h('div.sheet-body', null, body),
  );
}

export function dismiss(el, after) {
  if (!el || !el.isConnected) {
    after?.();
    return;
  }
  el.classList.remove('enter');
  el.classList.add('leave');
  setTimeout(() => {
    el.remove();
    after?.();
  }, 140);
}

export function clearUI() {
  for (const el of [...ui().children]) dismiss(el);
  clearStrips();
}

export const kbd = key => h('span.kbd', { 'aria-hidden': 'true' }, key);

export function button(label, onClick, { cls = '', key, title, disabled, sound = 'tick' } = {}) {
  return h(
    `button.btn.${cls}`,
    {
      type: 'button',
      title,
      disabled,
      onclick: e => {
        if (sound) audio.ui(sound);
        onClick?.(e);
      },
    },
    label,
    key ? kbd(key) : null,
  );
}

// Telegram strips: one at a time, newest wins, the rest wait their turn.
const queue = [];
let showing = null,
  host = null;
export function toast(text, { level = 'info', sub, ms = 3200, urgent = false } = {}) {
  host ||= document.getElementById('toasts');
  const item = { text, level, sub, ms };
  if (urgent && showing) {
    queue.unshift(item);
    hideStrip();
  } else queue.push(item);
  if (queue.length > 4) queue.splice(1, queue.length - 4);
  if (!showing) nextStrip();
}
function nextStrip() {
  const item = queue.shift();
  if (!item) {
    showing = null;
    return;
  }
  const el = h(`div.strip.${item.level}`, { role: 'status' }, item.text, item.sub ? h('small', null, item.sub) : null);
  host.replaceChildren(el);
  showing = { el, timer: setTimeout(hideStrip, item.ms) };
}
function hideStrip() {
  if (!showing) return;
  clearTimeout(showing.timer);
  const el = showing.el;
  el.classList.add('out');
  showing = null;
  setTimeout(() => {
    el.remove();
    nextStrip();
  }, 200);
}
export function clearStrips() {
  queue.length = 0;
  if (showing) {
    clearTimeout(showing.timer);
    showing.el.remove();
    showing = null;
  }
}

// Types text in at roughly 60 characters a second.
export function typeInto(el, text, { cps = 60, reduced = false } = {}) {
  if (el._typing) clearInterval(el._typing);
  if (reduced) {
    el.textContent = text;
    return;
  }
  el.textContent = '';
  let i = 0;
  const step = Math.max(1, Math.round(cps / 30));
  el._typing = setInterval(() => {
    i = Math.min(text.length, i + step);
    el.textContent = text.slice(0, i);
    if (i >= text.length) {
      clearInterval(el._typing);
      el._typing = null;
    }
  }, 1000 / 30);
}

export function switchEl(checked, onChange, label) {
  const el = h('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(!!checked), 'aria-label': label });
  el.addEventListener('click', () => {
    const v = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(v));
    audio.ui('tick');
    onChange(v);
  });
  return el;
}

export function bandMarks(n, max = 3) {
  const el = h('span.bands', { role: 'img', 'aria-label': `${n} of ${max}` });
  for (let i = 1; i <= max; i++) el.append(h(`i${i <= n ? '.on' : ''}`));
  return el;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    ta.remove();
    return ok;
  }
}

// Survival as the forms print it: floored to a tenth, so 34.6% never shows as 35%.
export const pct = rate => (Math.floor(rate * 1000) / 10).toFixed(1) + '%';
