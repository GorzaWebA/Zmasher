import { audio } from '../audio/audio.js';
import { t, getLang } from '../i18n/i18n.js';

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

// Telegram strips. The newest message takes the strip once the current one has been up long enough to read;
// at most one waits behind it, and a message whose moment has passed (its stale() says so) is dropped, not shown late.
const MIN_READ = 900;
let waiting = null,
  showing = null,
  leaving = false,
  host = null;
export function toast(text, { level = 'info', sub, ms = 3200, urgent = false, stale } = {}) {
  host ||= document.getElementById('toasts');
  const item = { text, level, sub, ms, stale };
  if (leaving) {
    waiting = item;
    return;
  }
  if (!showing) return showStrip(item);
  waiting = item;
  const shown = performance.now() - showing.at;
  clearTimeout(showing.timer);
  if (urgent || shown >= MIN_READ) hideStrip();
  else showing.timer = setTimeout(hideStrip, MIN_READ - shown);
}
function showStrip(item) {
  const el = h(`div.strip.${item.level}`, { role: 'status' }, item.text, item.sub ? h('small', null, item.sub) : null);
  host.replaceChildren(el);
  showing = { el, at: performance.now(), timer: setTimeout(hideStrip, item.ms) };
}
function hideStrip() {
  if (!showing) return;
  clearTimeout(showing.timer);
  const el = showing.el;
  el.classList.add('out');
  showing = null;
  leaving = true;
  setTimeout(() => {
    el.remove();
    leaving = false;
    const next = waiting;
    waiting = null;
    if (next && !next.stale?.()) showStrip(next);
  }, 200);
}
export function clearStrips() {
  waiting = null;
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
  const el = h('button.switch', {
    type: 'button',
    role: 'switch',
    'aria-checked': String(!!checked),
    'aria-label': label,
    'data-on': t('misc.on'),
    'data-off': t('misc.off'),
  });
  el.addEventListener('click', () => {
    const v = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(v));
    audio.ui('tick');
    onChange(v);
  });
  return el;
}

export function bandMarks(n, max = 3) {
  const el = h('span.bands', { role: 'img', 'aria-label': t('misc.ofN', { n, max }) });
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
export const pct = rate => {
  const s = (Math.floor(rate * 1000) / 10).toFixed(1) + '%';
  return getLang() === 'en' ? s : s.replace('.', ',');
};
