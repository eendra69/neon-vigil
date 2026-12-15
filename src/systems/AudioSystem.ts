/** Procedural Web Audio: every sound is synthesised at runtime (no external assets). */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicOn = false;
  private musicTimer = 0;
  private chord = 0;
  muted = false;
  musicVolume = 0.5;
  sfxVolume = 0.8;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.5;
    this.musicBus.connect(this.master);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 1;
    for (let i = 0; i < len; i += 1) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    if (this.ctx && this.musicBus && this.sfxBus) {
      this.musicBus.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.1);
      this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.1);
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, opts: { at?: number; slide?: number; attack?: number; filter?: number; bus?: GainNode | null } = {}): void {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + (opts.at ?? 0);
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node: AudioNode = o;
    if (opts.filter) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      node.connect(f);
      node = f;
    }
    node.connect(g).connect(opts.bus ?? this.sfxBus!);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  private burst(dur: number, vol: number, opts: { at?: number; type?: BiquadFilterType; freq?: number; q?: number; sweep?: number } = {}): void {
    const c = this.ctx;
    if (!c || !this.noise) return;
    const t0 = c.currentTime + (opts.at ?? 0);
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq ?? 2000, t0);
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.sweep, t0 + dur);
    f.Q.value = opts.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.sfxBus!);
    s.start(t0, Math.random());
    s.stop(t0 + dur + 0.05);
  }

  ui(): void { this.tone(1400, 0.06, 'triangle', 0.08); }
  hover(): void { this.tone(2200, 0.03, 'sine', 0.025); }
  draw(): void { this.burst(0.09, 0.12, { freq: 3500, q: 0.8, sweep: 6000 }); }
  shuffle(): void { for (let i = 0; i < 6; i += 1) this.burst(0.05, 0.08, { at: i * 0.04, freq: 4000, q: 1 }); }
  play(power: boolean): void {
    this.burst(0.14, 0.18, { freq: 1200, sweep: 5000, q: 0.7 });
    this.tone(power ? 660 : 440, 0.18, 'triangle', 0.08, { at: 0.03 });
    if (power) { this.tone(990, 0.3, 'sine', 0.08, { at: 0.08 }); this.tone(1320, 0.35, 'sine', 0.05, { at: 0.13 }); }
  }
  recruit(): void {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.09, { at: i * 0.05 }));
    this.burst(0.3, 0.06, { freq: 8000, q: 2, at: 0.05 });
  }
  hit(): void {
    this.tone(160, 0.32, 'sine', 0.55, { slide: 40 });
    this.burst(0.22, 0.4, { type: 'lowpass', freq: 3000, sweep: 300 });
    this.tone(1800, 0.12, 'square', 0.05, { slide: 300, filter: 4000 });
  }
  shatter(): void {
    for (let i = 0; i < 5; i += 1) this.tone(2000 + Math.random() * 3000, 0.25, 'sine', 0.04, { at: 0.05 + i * 0.03 });
    this.burst(0.5, 0.15, { freq: 6000, q: 0.5, at: 0.04 });
  }
  reveal(): void { this.burst(0.25, 0.12, { freq: 800, sweep: 3000, q: 1.2 }); this.tone(220, 0.4, 'sawtooth', 0.05, { filter: 900 }); }
  enter(): void { this.tone(110, 0.5, 'sawtooth', 0.12, { slide: 70, filter: 600 }); this.burst(0.3, 0.12, { type: 'lowpass', freq: 600 }); }
  strike(): void {
    this.burst(1.6, 0.6, { type: 'lowpass', freq: 1200, sweep: 80 });
    this.tone(55, 1.2, 'sawtooth', 0.3, { slide: 30, filter: 300 });
    this.burst(0.12, 0.5, { freq: 5000, q: 0.5 });
  }
  twist(): void {
    this.tone(440, 1.1, 'sawtooth', 0.12, { slide: 110, filter: 1500 });
    this.tone(466, 1.1, 'sawtooth', 0.1, { slide: 116, filter: 1500 });
    this.burst(1.0, 0.15, { freq: 400, sweep: 4000, q: 6 });
  }
  wound(): void { this.tone(311, 0.4, 'square', 0.1, { filter: 1200 }); this.tone(330, 0.4, 'square', 0.1, { filter: 1200 }); this.burst(0.2, 0.2, { type: 'lowpass', freq: 800 }); }
  escape(): void { for (let i = 0; i < 3; i += 1) { this.tone(880, 0.14, 'square', 0.07, { at: i * 0.2, filter: 2500 }); this.tone(660, 0.14, 'square', 0.07, { at: i * 0.2 + 0.1, filter: 2500 }); } }
  capture(): void { this.tone(520, 0.3, 'triangle', 0.08, { slide: 260 }); }
  rescue(): void { this.tone(880, 0.2, 'sine', 0.08); this.tone(1320, 0.3, 'sine', 0.07, { at: 0.08 }); }
  ko(): void { this.burst(0.35, 0.15, { freq: 1500, sweep: 200, q: 2 }); this.tone(300, 0.3, 'sawtooth', 0.05, { slide: 80, filter: 1000 }); }
  heal(): void { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.07, { at: i * 0.07 })); }
  mastermind(): void { this.hit(); this.tone(80, 1.4, 'sawtooth', 0.25, { slide: 40, filter: 500 }); this.burst(1.0, 0.3, { type: 'lowpass', freq: 2000, sweep: 100, at: 0.05 }); }
  denied(): void { this.tone(180, 0.15, 'square', 0.06, { filter: 900 }); this.tone(150, 0.18, 'square', 0.06, { at: 0.08, filter: 900 }); }
  turn(): void { this.tone(523, 0.12, 'triangle', 0.06); this.tone(784, 0.2, 'triangle', 0.06, { at: 0.07 }); }
  win(): void { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.9, 'triangle', 0.1, { at: i * 0.11 })); }
  /** Ice creeping over the HQ: brittle crackles plus glassy glints. */
  freeze(): void {
    for (let i = 0; i < 7; i += 1) this.burst(0.06, 0.1, { at: i * 0.055 + Math.random() * 0.02, freq: 5200 + Math.random() * 2500, q: 6 });
    [2637, 3136, 3951].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.035, { at: 0.12 + i * 0.09 }));
    this.tone(180, 0.6, 'triangle', 0.06, { slide: 120, filter: 700 });
  }
  /** Ice cracking open, then a short steam hiss. */
  thaw(): void {
    this.burst(0.08, 0.3, { freq: 2600, q: 3 });
    this.tone(1200, 0.12, 'square', 0.05, { slide: 300, filter: 3000 });
    this.burst(0.55, 0.09, { at: 0.08, type: 'highpass', freq: 3000, sweep: 6000 });
    this.tone(1568, 0.3, 'sine', 0.04, { at: 0.12 });
  }
  /** A card torn out of the deck: two fast ripping noise sweeps. */
  koRip(): void {
    this.burst(0.12, 0.22, { freq: 900, sweep: 4200, q: 1.5 });
    this.burst(0.16, 0.18, { at: 0.1, freq: 1400, sweep: 5200, q: 1.5 });
    this.tone(240, 0.25, 'sawtooth', 0.04, { at: 0.04, slide: 90, filter: 900 });
  }
  /** Superpower: a rising arpeggio whose interval depends on the hero class. */
  power(faction: string): void {
    const roots: Record<string, number[]> = {
      strength: [392, 523, 784], instinct: [440, 659, 880], covert: [466, 622, 932],
      tech: [523, 784, 1046], ranged: [587, 880, 1175], basic: [523, 659, 784],
    };
    (roots[faction] ?? roots.basic).forEach((f, i) => this.tone(f, 0.28, i === 2 ? 'sine' : 'triangle', 0.07, { at: 0.02 + i * 0.05 }));
    this.burst(0.18, 0.06, { at: 0.12, freq: 6000, q: 2 });
  }
  /** Master Strike deflected: an inharmonic metal clang with a long ring. */
  shield(): void {
    [523, 1243, 1897, 2681].forEach((f, i) => this.tone(f, 1.2 - i * 0.2, 'sine', 0.09 - i * 0.015));
    this.burst(0.06, 0.25, { freq: 3000, q: 2 });
    this.tone(110, 0.4, 'triangle', 0.12, { slide: 70 });
  }
  /** Villain sliding one space along the street. */
  slide(): void { this.burst(0.28, 0.08, { type: 'lowpass', freq: 400, sweep: 1400, q: 0.7 }); this.tone(90, 0.22, 'triangle', 0.06, { slide: 60 }); }
  /** An HQ hero burned by an escaping villain: fire whoosh and crackle. */
  burn(): void {
    this.burst(0.7, 0.22, { type: 'lowpass', freq: 300, sweep: 2400, q: 0.8 });
    for (let i = 0; i < 5; i += 1) this.burst(0.03, 0.12, { at: 0.15 + i * 0.09 + Math.random() * 0.04, freq: 3500, q: 4 });
  }
  lose(): void { [392, 349, 311, 233].forEach((f, i) => this.tone(f, 1.0, 'sawtooth', 0.08, { at: i * 0.3, filter: 1200 })); }

  startMusic(): void {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    // rain bed
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2500;
    f.Q.value = 0.4;
    const g = c.createGain();
    g.gain.value = 0.05;
    s.connect(f).connect(g).connect(this.musicBus!);
    s.start();
    const loop = () => {
      if (!this.musicOn || !this.ctx) return;
      const chords = [[110, 164.8, 220, 261.6], [87.3, 130.8, 174.6, 220], [98, 146.8, 196, 246.9], [82.4, 123.5, 164.8, 207.7]];
      const ch = chords[this.chord % chords.length];
      this.chord += 1;
      for (const fr of ch) {
        this.tone(fr, 7.5, 'sawtooth', 0.035, { attack: 2.5, filter: 700, bus: this.musicBus });
        this.tone(fr * 2.003, 7.5, 'sine', 0.02, { attack: 3, bus: this.musicBus });
      }
      // sparse arpeggio pluck
      for (let i = 0; i < 6; i += 1) {
        if (Math.random() > 0.55) this.tone(ch[i % 4] * 4, 0.6, 'triangle', 0.025, { at: 1 + i * 1.1, filter: 3000, bus: this.musicBus });
      }
      this.musicTimer = window.setTimeout(loop, 7000);
    };
    loop();
  }

  dispose(): void {
    this.musicOn = false;
    window.clearTimeout(this.musicTimer);
    void this.ctx?.close();
    this.ctx = null;
  }
}
