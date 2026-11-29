import { h, sheet, button, dismiss, switchEl, toast, copyText, ui } from './dom.js';
import { t, LANGS, fmt } from '../i18n/i18n.js';
import { load, save, exportCode, importCode, resetAll } from '../game/save.js';
import { ACHIEVEMENTS } from '../game/achievements.js';
import { CITIES } from '../game/campaign.js';
import { audio } from '../audio/audio.js';

function field(label, control, value) {
  return h('div.field', null, h('label', null, label), control, value || h('span'));
}

function slider(val, min, max, step, onInput, label) {
  const out = h('span.v', null, String(Math.round(val * 100)) + '%');
  const el = h('input', { type: 'range', min, max, step, value: val, 'aria-label': label });
  el.addEventListener('input', () => {
    const v = parseFloat(el.value);
    out.textContent = Math.round(v * 100) + '%';
    onInput(v);
  });
  return [el, out];
}

export class SettingsForm {
  constructor(app, onClose) {
    this.app = app;
    this.onClose = onClose;
  }
  mount() {
    const d = load(),
      st = d.settings;
    const set = (k, v) => {
      st[k] = v;
      save();
      this.app.applySettings();
    };
    const lang = h(
      'select',
      { 'aria-label': t('set.language') },
      LANGS.map(([k, n]) => h('option', { value: k, selected: (st.lang || this.app.lang) === k ? true : null }, n)),
    );
    lang.addEventListener('change', () => {
      set('lang', lang.value);
      this.close();
      this.app.reloadScreen();
      this.app.openSettings();
    });
    const vols = ['master', 'music', 'effects'].map(k => {
      const [el, out] = slider(
        st[k],
        0,
        1,
        0.05,
        v => {
          set(k, v);
        },
        t('set.' + k),
      );
      return field(t('set.' + k), el, out);
    });
    const [scaleEl, scaleOut] = slider(st.uiScale, 0.85, 1.3, 0.05, v => set('uiScale', v), t('set.uiScale'));
    const exportBox = h('textarea', { readonly: true, rows: 3, 'aria-label': t('set.export'), hidden: true });
    exportBox.value = exportCode();
    const showCode = button(t('set.showCode'), () => {
      exportBox.hidden = false;
      showCode.remove();
    });
    const importBox = h('textarea', { rows: 2, 'aria-label': t('set.import'), placeholder: 'ZM1.' });
    importBox.addEventListener('keydown', e => e.stopPropagation());
    let armed = false;
    const reset = button(t('set.reset'), () => {
      if (!armed) {
        armed = true;
        reset.textContent = t('set.resetConfirm');
        reset.classList.add('go');
        return;
      }
      resetAll();
      toast(t('set.resetDone'), { level: 'bad' });
      exportBox.value = exportCode();
      armed = false;
      reset.textContent = t('set.reset');
      reset.classList.remove('go');
    });
    const keys = h(
      'table.keys',
      null,
      h(
        'tbody',
        null,
        [
          [t('keys.pan'), t('keys.mouse.pan'), t('keys.touch.pan'), '← ↑ → ↓'],
          [t('keys.zoom'), t('keys.mouse.zoom'), t('keys.touch.zoom'), '+ −'],
          [t('keys.place'), t('keys.mouse.place'), t('keys.touch.place') + ' ×2', ''],
          [t('keys.inspect'), t('keys.mouse.inspect'), t('keys.touch.inspect'), 'Del'],
          [t('keys.tools'), '', '', '1–9, C, H'],
          [t('keys.callins'), '', '', 'Q W E R T Y'],
          [t('keys.undo'), '', '', 'Ctrl+Z / Ctrl+Y'],
          [t('keys.go'), '', '', 'Enter'],
          [t('keys.pause'), '', '', 'Space'],
          [t('keys.speed'), '', '', ', .'],
          [t('keys.restart'), '', '', 'R'],
          [t('keys.cancel'), t('keys.mouse.inspect'), '', 'Esc'],
        ].map(([a, m, tc, k]) => h('tr', null, h('td', null, k), h('td', null, a), h('td', null, [m, tc].filter(Boolean).join(', ')))),
      ),
    );
    const body = [
      h('fieldset.fieldset', null, h('legend', null, '§6.1 ' + t('set.language')), field(t('set.language'), lang)),
      h('fieldset.fieldset', null, h('legend', null, '§6.2 ' + t('set.sound')), vols),
      h(
        'fieldset.fieldset',
        null,
        h('legend', null, '§6.3 ' + t('set.display')),
        field(
          t('set.cb'),
          switchEl(st.cb, v => set('cb', v), t('set.cb')),
        ),
        h('p.note', null, t('set.cbNote')),
        field(
          t('set.reduced'),
          switchEl(this.app.reduced, v => set('reduced', v), t('set.reduced')),
        ),
        field(t('set.uiScale'), scaleEl, scaleOut),
      ),
      h(
        'fieldset.fieldset',
        null,
        h('legend', null, '§6.4 ' + t('set.save')),
        h('p.note', null, t('set.exportNote')),
        exportBox,
        h(
          'div.row',
          { style: { margin: '6px 0 12px' } },
          showCode,
          button(t('set.copy'), async () => {
            if (await copyText(exportBox.value)) toast(t('set.copied'), { ms: 1400 });
          }),
        ),
        importBox,
        h(
          'div.row',
          { style: { marginTop: '6px' } },
          button(t('set.importBtn'), () => {
            if (importCode(importBox.value)) {
              toast(t('set.importOk'), { level: 'good' });
              exportBox.value = exportCode();
              importBox.value = '';
            } else {
              audio.deny();
              toast(t('set.importBad'), { level: 'bad' });
            }
          }),
          h('span.spacer'),
          reset,
        ),
      ),
      h('fieldset.fieldset', null, h('legend', null, '§6.5 ' + t('set.controls')), keys),
      h(
        'div.row.end',
        null,
        button(t('set.close'), () => this.close(), { cls: 'primary', key: 'Esc' }),
      ),
    ];
    this.dim = h('div.dim', { onclick: () => this.close() });
    this.el = sheet({ cls: 'form', sec: '§6', title: t('set.title'), body });
    ui().append(this.dim, this.el);
  }
  close() {
    dismiss(this.dim);
    dismiss(this.el);
    this.onClose?.();
  }
}

export class RecordsForm {
  constructor(app, onClose) {
    this.app = app;
    this.onClose = onClose;
    this.tab = 'ach';
    this.city = CITIES[0].id;
  }
  mount() {
    this.body = h('div');
    this.dim = h('div.dim', { onclick: () => this.close() });
    this.el = sheet({ cls: 'form', sec: '§5', title: t('rec.title'), body: [this.body] });
    ui().append(this.dim, this.el);
    this.render();
  }
  render() {
    const d = load();
    const tabs = h(
      'div.tabs',
      null,
      [
        ['ach', t('rec.ach')],
        ['boards', t('rec.boards')],
      ].map(([k, l]) =>
        h(
          `button${this.tab === k ? '.on' : ''}`,
          {
            type: 'button',
            onclick: () => {
              audio.typebar();
              this.tab = k;
              this.render();
            },
          },
          l,
        ),
      ),
    );
    let content;
    if (this.tab === 'ach') {
      content = ACHIEVEMENTS.map(id => {
        const got = d.achievements[id];
        return h(
          `div.ach${got ? '.got' : ''}`,
          null,
          h('span.tick'),
          h(
            'b',
            null,
            t('ach.' + id),
            got ? h('span.mono', { style: { fontWeight: 400, marginLeft: '8px', color: 'var(--graphite)', fontSize: '12px' } }, got) : null,
          ),
          h('small', null, t('achd.' + id)),
        );
      });
    } else {
      const keys = [
        ...CITIES.map(c => [c.id, c.name]),
        ...Object.keys(d.boards)
          .filter(k => !CITIES.some(c => c.id === k))
          .map(k => [k, k.replace(/^any:/, '').split(':')[0]]),
      ];
      const cityTabs = h(
        'div.tabs',
        null,
        keys.map(([k, n]) =>
          h(
            `button${this.city === k ? '.on' : ''}`,
            {
              type: 'button',
              onclick: () => {
                audio.typebar();
                this.city = k;
                this.render();
              },
            },
            n,
          ),
        ),
      );
      const rows = d.boards[this.city] || [];
      content = [
        cityTabs,
        rows.length
          ? h(
              'table.scores',
              null,
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', null, t('rec.rank')),
                  h('th.r', null, t('rec.score')),
                  h('th.r', null, t('rec.rate')),
                  h('th', { style: { paddingLeft: '12px' } }, t('rec.rules')),
                  h('th.r', null, t('rec.date')),
                ),
              ),
              h(
                'tbody',
                null,
                rows.map((r, i) =>
                  h(
                    'tr',
                    null,
                    h('td', null, String(i + 1).padStart(2, '0')),
                    h('td.r', null, fmt(r.score)),
                    h('td.r', null, r.rate.toFixed(1) + '%'),
                    h(
                      'td',
                      { style: { paddingLeft: '12px' } },
                      [r.coop ? 'II' : '', ...r.mut.map(m => t('mut.' + m))].filter(Boolean).join(', ') || t('misc.none'),
                    ),
                    h('td.r', null, r.date),
                  ),
                ),
              ),
            )
          : h('p.empty', null, t('rec.noScores')),
      ];
    }
    this.body.replaceChildren(
      tabs,
      h('div', null, content),
      h(
        'div.row.end',
        { style: { marginTop: '12px' } },
        button(t('misc.close'), () => this.close(), { cls: 'primary', key: 'Esc' }),
      ),
    );
  }
  close() {
    dismiss(this.dim);
    dismiss(this.el);
    this.onClose?.();
  }
}
