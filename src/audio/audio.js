// All sound is synthesised (DESIGN.md section 7). The alert is the rising-and-falling wail and the
// all-clear is a steady tone, which is how civil-defence sirens actually signalled.
export class Audio {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.55, effects: 0.85 };
    this.recent = [];
    this.tension = 0;
    this.musicOn = false;
    this.lastClick = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 10;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.connect(this.comp);
    this.comp.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.uiBus = ctx.createGain();
    this.music = ctx.createGain();
    this.duck = ctx.createGain();
    this.sfx.connect(this.master);
    this.uiBus.connect(this.master);
    this.music.connect(this.duck);
    this.duck.connect(this.master);
    this.uiBus.gain.value = 0.4;
    this.white = this.noiseBuffer(2, 'white');
    this.brown = this.noiseBuffer(3, 'brown');
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.23;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const ef = ctx.createBiquadFilter();
    ef.type = 'lowpass';
    ef.frequency.value = 1600;
    this.echo.connect(ef);
    ef.connect(fb);
    fb.connect(this.echo);
    ef.connect(this.sfx);
    this.applyVolumes();
  }

  setVolumes(v) {
    Object.assign(this.vol, v);
    this.applyVolumes();
  }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.vol.effects, t, 0.05);
    this.uiBus.gain.setTargetAtTime(this.vol.effects * 0.4, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * 0.18, t, 0.05);
  }

  noiseBuffer(sec, kind) {
    const ctx = this.ctx,
      n = Math.floor(ctx.sampleRate * sec),
      buf = ctx.createBuffer(1, n, ctx.sampleRate),
      d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  noise(buf = this.white, offset = Math.random()) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.loopStart = 0;
    s.loopEnd = buf.duration;
    s._offset = offset * buf.duration * 0.8;
    return s;
  }

  env(g, t, a, peak, d, end = 0.0001) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(end, t + a + d);
  }

  chain(...nodes) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
  }

  panner(pan) {
    if (!this.ctx.createStereoPanner) return this.ctx.createGain();
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan || 0));
    return p;
  }

  ok() {
    return this.ctx && this.ctx.state === 'running';
  }

  // Typebar: a key striking paper.
  typebar(level = 1) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    if (t - this.lastClick < 0.025) return;
    this.lastClick = t;
    const n = this.noise();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400 * this.vary(0.18);
    bp.Q.value = 6;
    const g = ctx.createGain();
    this.chain(n, hp, bp, g, this.uiBus);
    this.env(g, t, 0.001, 0.9 * level, 0.035);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 180 + Math.random() * 30;
    const og = ctx.createGain();
    this.chain(o, og, this.uiBus);
    this.env(og, t, 0.001, 0.25 * level, 0.03);
    n.start(t, n._offset);
    n.stop(t + 0.06);
    o.start(t);
    o.stop(t + 0.05);
  }

  // Stamp: rubber stamp on a desk.
  stamp(pan = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    const pitch = this.vary(0.07);
    o.frequency.setValueAtTime(96 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(48 * pitch, t + 0.12);
    const g = ctx.createGain();
    const p = this.panner(pan);
    this.chain(o, g, p, this.uiBus);
    this.env(g, t, 0.003, 1.4, 0.18);
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.9;
    const ng = ctx.createGain();
    this.chain(n, bp, ng, p);
    this.env(ng, t, 0.002, 0.8, 0.06);
    o.start(t);
    o.stop(t + 0.25);
    n.start(t, n._offset);
    n.stop(t + 0.1);
  }

  // Interface sounds, one per job: a soft key for small presses, a page turn for changing screens,
  // a stapler for committing to something, a pencil for drawing, two knocks on wood for "no".
  ui(kind = 'tick') {
    if (!this.ok()) return;
    if (kind === 'tick') return this.typebar(0.55);
    if (kind === 'page') return this.page();
    if (kind === 'staple') return this.staple();
    if (kind === 'knock') return this.deny();
  }

  page() {
    const ctx = this.ctx,
      t = ctx.currentTime;
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(3800, t + 0.22);
    const g = ctx.createGain();
    this.chain(n, bp, g, this.uiBus);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    n.start(t, n._offset);
    n.stop(t + 0.3);
  }

  staple() {
    const ctx = this.ctx,
      t = ctx.currentTime;
    for (const [dt, f, a] of [
      [0, 2600, 0.6],
      [0.045, 1700, 0.9],
    ]) {
      const n = this.noise();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * this.vary(0.08);
      bp.Q.value = 9;
      const g = ctx.createGain();
      this.chain(n, bp, g, this.uiBus);
      this.env(g, t + dt, 0.001, a, 0.05);
      n.start(t + dt, n._offset);
      n.stop(t + dt + 0.07);
    }
  }

  scratch(level = 1) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    if (t - (this.lastScratch || 0) < 0.07) return;
    this.lastScratch = t;
    const n = this.noise();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000 * this.vary(0.2);
    const g = ctx.createGain();
    this.chain(n, hp, g, this.uiBus);
    this.env(g, t, 0.01, 0.16 * level, 0.07);
    n.start(t, n._offset);
    n.stop(t + 0.1);
  }

  deny() {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    for (const dt of [0, 0.09]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(240, t + dt);
      o.frequency.exponentialRampToValueAtTime(150, t + dt + 0.05);
      const g = ctx.createGain();
      this.chain(o, g, this.uiBus);
      this.env(g, t + dt, 0.002, 0.7, 0.07);
      o.start(t + dt);
      o.stop(t + dt + 0.09);
    }
  }

  vary(spread) {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  // Siren. mode 'alert' wails up and down; 'clear' is the steady all-clear; 'lost' winds down.
  siren(mode = 'alert') {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    lp.Q.value = 2;
    const shaper = ctx.createWaveShaper();
    shaper.curve = softClip();
    this.chain(lp, shaper, out, this.sfx);
    const dur = mode === 'alert' ? 8.5 : mode === 'clear' ? 4 : 5;
    const oscs = [-7, 7].map(cents => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = cents;
      o.connect(lp);
      return o;
    });
    for (const o of oscs) {
      const f = o.frequency;
      if (mode === 'alert') {
        f.setValueAtTime(190, t);
        for (let k = 0; k < 2; k++) {
          f.exponentialRampToValueAtTime(610, t + k * 4 + 2.1);
          f.exponentialRampToValueAtTime(240, t + k * 4 + 4);
        }
      } else if (mode === 'clear') {
        f.setValueAtTime(200, t);
        f.exponentialRampToValueAtTime(468, t + 0.9);
        f.setValueAtTime(468, t + 3.2);
        f.exponentialRampToValueAtTime(300, t + 4);
      } else {
        f.setValueAtTime(520, t);
        f.exponentialRampToValueAtTime(90, t + 5);
      }
      o.start(t);
      o.stop(t + dur);
    }
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.32, t + 0.6);
    out.gain.setValueAtTime(0.32, t + dur - 1);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  // Report: gunfire. Sniper gets a long tail into the echo.
  report(kind, pan, dist) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    this.recent = this.recent.filter(x => t - x < 0.1);
    if (this.recent.length >= 6) return;
    this.recent.push(t);
    const v = Math.max(0.08, 1 - dist) * (kind === 'hotbox' || kind === 'rotor' ? 0.45 : 0.7);
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (kind === 'hotbox' || kind === 'rotor' ? 2600 : kind === 'longwatch' ? 1300 : 1800) * this.vary(0.12);
    bp.Q.value = 0.7 + Math.random() * 0.5;
    const g = ctx.createGain(),
      p = this.panner(pan);
    this.chain(n, bp, g, p, this.sfx);
    const decay = kind === 'longwatch' ? 0.09 : kind === 'hotbox' ? 0.03 : 0.05;
    this.env(g, t, 0.0015, v, decay);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150 * this.vary(0.15), t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    const og = ctx.createGain();
    this.chain(o, og, p);
    this.env(og, t, 0.002, v * 0.8 * this.vary(0.2), 0.06);
    n.start(t, n._offset);
    n.stop(t + 0.15);
    o.start(t);
    o.stop(t + 0.1);
    if (kind === 'longwatch') {
      const tn = this.noise(this.brown);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const tg = ctx.createGain();
      this.chain(tn, lp, tg, p);
      tg.connect(this.echo);
      this.env(tg, t + 0.01, 0.01, v * 0.9, 0.7);
      tn.start(t, tn._offset);
      tn.stop(t + 0.9);
    }
  }

  // Thud: explosions. size 0..1.
  thud(size, pan = 0, dist = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const v = Math.max(0.15, 1 - dist) * (0.5 + size * 0.6);
    const len = 0.45 + size * 0.9;
    const n = this.noise(this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(1800, t);
    lp.frequency.exponentialRampToValueAtTime(70, t + len);
    const g = ctx.createGain(),
      p = this.panner(pan);
    this.chain(n, lp, g, p, this.sfx);
    g.connect(this.echo);
    this.env(g, t, 0.004, v * 1.6, len);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(28, t + len);
    const og = ctx.createGain();
    this.chain(o, og, p);
    this.env(og, t, 0.005, v * 1.2, len * 0.8);
    n.start(t, n._offset);
    n.stop(t + len + 0.1);
    o.start(t);
    o.stop(t + len);
    this.duckMusic(0.5, 0.4);
  }

  // A helicopter: low noise chopped by the blades, swelling in and fading out over a few seconds.
  chop(pan = 0, dist = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime,
      len = 4.5;
    const v = Math.max(0.1, 1 - dist) * 0.5;
    const n = this.noise(this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const blades = ctx.createGain();
    blades.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 11;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth);
    depth.connect(blades.gain);
    const g = ctx.createGain(),
      p = this.panner(pan);
    this.chain(n, lp, blades, g, p, this.sfx);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 1.2);
    g.gain.setValueAtTime(v, t + len - 1.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.start(t, n._offset);
    n.stop(t + len + 0.1);
    lfo.start(t);
    lfo.stop(t + len + 0.1);
  }

  // Radio: every call-in opens with a squelch and a chirp.
  radio() {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2300;
    bp.Q.value = 3;
    const g = ctx.createGain();
    this.chain(n, bp, g, this.sfx);
    this.env(g, t, 0.005, 0.25, 0.16);
    n.start(t, n._offset);
    n.stop(t + 0.2);
    for (let k = 0; k < 2; k++) {
      const o = ctx.createOscillator();
      o.type = 'square';
      const tt = t + 0.18 + k * 0.11;
      o.frequency.setValueAtTime(1700, tt);
      o.frequency.exponentialRampToValueAtTime(1100, tt + 0.07);
      const b2 = ctx.createBiquadFilter();
      b2.type = 'bandpass';
      b2.frequency.value = 1400;
      b2.Q.value = 8;
      const og = ctx.createGain();
      this.chain(o, b2, og, this.sfx);
      this.env(og, tt, 0.003, 0.3, 0.07);
      o.start(tt);
      o.stop(tt + 0.09);
    }
  }

  clank(pan = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime,
      p = this.panner(pan);
    for (const [f, a] of [
      [223, 0.3],
      [347, 0.22],
      [571, 0.12],
    ]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const g = ctx.createGain();
      this.chain(o, lp, g, p, this.sfx);
      this.env(g, t, 0.002, a, 0.22);
      o.start(t);
      o.stop(t + 0.26);
    }
  }

  crash(pan = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const n = this.noise();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(300, t + 0.5);
    const g = ctx.createGain(),
      p = this.panner(pan);
    this.chain(n, lp, g, p, this.sfx);
    this.env(g, t, 0.003, 0.7, 0.5);
    n.start(t, n._offset);
    n.stop(t + 0.6);
  }

  collapse(pan = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime,
      p = this.panner(pan);
    const r = this.noise(this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const rg = ctx.createGain();
    this.chain(r, lp, rg, p, this.sfx);
    this.env(rg, t, 0.05, 1.6, 2.6);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 1.4);
    const ol = ctx.createBiquadFilter();
    ol.type = 'lowpass';
    ol.frequency.value = 500;
    const og = ctx.createGain();
    this.chain(o, ol, og, p);
    this.env(og, t, 0.1, 0.25, 1.3);
    const s = this.noise();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2200;
    const sg = ctx.createGain();
    this.chain(s, hp, sg, p);
    this.env(sg, t + 0.9, 0.05, 0.5, 1.2);
    r.start(t, r._offset);
    r.stop(t + 3);
    o.start(t);
    o.stop(t + 1.6);
    s.start(t + 0.9, s._offset);
    s.stop(t + 2.3);
    this.duckMusic(0.35, 1.2);
  }

  bite(pan = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    if (t - (this.lastBite || 0) < 0.12) return;
    this.lastBite = t;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(420, t);
    o.frequency.exponentialRampToValueAtTime(190, t + 0.09);
    const g = ctx.createGain(),
      p = this.panner(pan);
    this.chain(o, g, p, this.sfx);
    this.env(g, t, 0.004, 0.12, 0.1);
    o.start(t);
    o.stop(t + 0.12);
  }

  duckMusic(level, sec) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setTargetAtTime(level, t, 0.01);
    this.duck.gain.setTargetAtTime(1, t + sec, 0.15);
  }

  // Bed: a drone that opens up as cases rise, and a four-note figure on a soft organ.
  startBed() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const bus = (this.bedBus = ctx.createGain());
    bus.gain.value = 0.0001;
    bus.connect(this.music);
    bus.gain.exponentialRampToValueAtTime(1, t + 3);
    const lp = (this.bedFilter = ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    lp.Q.value = 3;
    lp.connect(bus);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lg = ctx.createGain();
    lg.gain.value = 120;
    lfo.connect(lg);
    lg.connect(lp.frequency);
    lfo.start();
    this.bedNodes = [lfo];
    for (const [f, d] of [
      [55, -6],
      [55, 7],
      [82.4, -4],
      [110.0, 3],
    ]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = d;
      const g = ctx.createGain();
      g.gain.value = f > 100 ? 0.12 : 0.3;
      o.connect(g);
      g.connect(lp);
      o.start();
      this.bedNodes.push(o);
    }
    const pulse = ctx.createOscillator();
    pulse.type = 'sine';
    pulse.frequency.value = 41;
    const pg = (this.pulseGain = ctx.createGain());
    pg.gain.value = 0;
    const am = ctx.createOscillator();
    am.frequency.value = 1.15;
    const amg = ctx.createGain();
    amg.gain.value = 0;
    this.pulseDepth = amg;
    am.connect(amg);
    amg.connect(pg.gain);
    pulse.connect(pg);
    pg.connect(bus);
    pulse.start();
    am.start();
    this.bedNodes.push(pulse, am);
  }

  // The figure answers what happens: it states itself when the siren goes, turns hopeful when a
  // shelter fills, sours when one is breached, and resolves on the all-clear. Silence otherwise.
  motif(kind = 'state') {
    if (!this.ok() || (!this.musicOn && kind !== 'clear')) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    if (t - (this.lastMotif || -99) < 6 && kind !== 'clear') return;
    this.lastMotif = t;
    const PHRASES = {
      state: [220, 261.63, 246.94, 164.81],
      full: [220, 246.94, 261.63, 329.63],
      breach: [220, 207.65, 174.61, 164.81],
      clear: [164.81, 220, 277.18, 329.63],
    };
    const notes = PHRASES[kind] || PHRASES.state;
    const bus = this.bedBus || this.music;
    notes.forEach((f, i) => {
      const tt = t + i * 1.25;
      for (const [mul, a] of [
        [1, 0.16],
        [2, 0.05],
        [3, 0.02],
      ]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * mul;
        const g = ctx.createGain();
        o.connect(g);
        g.connect(bus);
        g.connect(this.echo);
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.exponentialRampToValueAtTime(a, tt + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 1.4);
        o.start(tt);
        o.stop(tt + 1.5);
      }
    });
  }

  setTension(x) {
    this.tension = x;
    if (!this.bedFilter || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.bedFilter.frequency.setTargetAtTime(320 + x * 900, t, 1.5);
    this.pulseDepth.gain.setTargetAtTime(x > 0.25 ? 0.5 * x : 0, t, 1);
    this.pulseGain.gain.setTargetAtTime(x > 0.25 ? 0.35 * x : 0, t, 1);
  }

  stopBed() {
    if (!this.musicOn) return;
    this.musicOn = false;
    const t = this.ctx.currentTime;
    this.bedBus.gain.setTargetAtTime(0.0001, t, 0.6);
    const nodes = this.bedNodes;
    setTimeout(
      () =>
        nodes.forEach(n => {
          try {
            n.stop();
          } catch {}
        }),
      3000,
    );
  }
}

function softClip() {
  const n = 1024,
    c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * 1.8);
  }
  return c;
}

export const audio = new Audio();
