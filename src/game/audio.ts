/** Semua suara disintesis langsung dengan WebAudio — tanpa berkas audio. */
export class Sfx {
  muted = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private echoIn!: GainNode;
  private noise!: AudioBuffer;
  private whooshGain: GainNode | null = null;
  private whooshFilter: BiquadFilterNode | null = null;
  private birdTimer = 0;

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      const comp = ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(ctx.destination);

      // derau putih 2 detik, dipakai ulang oleh semua efek
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      // gema lembah
      this.echoIn = ctx.createGain();
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.34;
      const fb = ctx.createGain();
      fb.gain.value = 0.42;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 950;
      const wet = ctx.createGain();
      wet.gain.value = 0.55;
      this.echoIn.connect(delay);
      delay.connect(lp).connect(fb).connect(delay);
      lp.connect(wet).connect(this.master);

      // angin latar
      const wind = ctx.createBufferSource();
      wind.buffer = this.noise;
      wind.loop = true;
      const wf = ctx.createBiquadFilter();
      wf.type = "lowpass";
      wf.frequency.value = 420;
      const wg = ctx.createGain();
      wg.gain.value = 0.05;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.13;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 0.025;
      lfo.connect(lfoG).connect(wg.gain);
      wind.connect(wf).connect(wg).connect(this.master);
      wind.start();
      lfo.start();

      // desing peluru (dipakai kamera peluru)
      const wh = ctx.createBufferSource();
      wh.buffer = this.noise;
      wh.loop = true;
      this.whooshFilter = ctx.createBiquadFilter();
      this.whooshFilter.type = "bandpass";
      this.whooshFilter.frequency.value = 500;
      this.whooshFilter.Q.value = 0.8;
      this.whooshGain = ctx.createGain();
      this.whooshGain.gain.value = 0;
      wh.connect(this.whooshFilter).connect(this.whooshGain).connect(this.master);
      wh.start();

      this.birdTimer = window.setInterval(() => this.bird(), 2600);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  suspend(s: boolean) {
    if (!this.ctx) return;
    if (s) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  dispose() {
    window.clearInterval(this.birdTimer);
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }

  private burst(
    type: BiquadFilterType,
    f0: number,
    f1: number,
    dur: number,
    gain: number,
    delay = 0,
    echo = 0,
    q = 0.7,
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(g).connect(this.master);
    if (echo > 0) {
      const e = ctx.createGain();
      e.gain.value = echo;
      g.connect(e).connect(this.echoIn);
    }
    src.start(t, Math.random() * 1.2, dur + 0.05);
  }

  private tone(f0: number, f1: number, dur: number, gain: number, delay = 0, type: OscillatorType = "sine") {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  shot() {
    this.burst("lowpass", 5200, 260, 0.55, 1.1, 0, 0.7);
    this.burst("highpass", 1800, 900, 0.09, 0.6);
    this.tone(150, 38, 0.32, 0.9);
  }

  bolt(delay = 0.25) {
    this.burst("highpass", 2400, 1800, 0.035, 0.28, delay);
    this.burst("bandpass", 1300, 900, 0.07, 0.22, delay + 0.16, 0, 3);
    this.burst("bandpass", 1500, 1000, 0.07, 0.22, delay + 0.46, 0, 3);
    this.burst("highpass", 2600, 2000, 0.04, 0.3, delay + 0.62);
  }

  dry() {
    this.burst("highpass", 3000, 2400, 0.03, 0.22);
  }

  reload() {
    this.burst("bandpass", 900, 700, 0.06, 0.25, 0.1, 0, 2);
    for (let i = 0; i < 4; i++) this.burst("highpass", 2200, 1700, 0.035, 0.2, 0.55 + i * 0.32);
    this.bolt(2.0);
  }

  flesh() {
    this.tone(110, 46, 0.22, 0.8);
    this.burst("lowpass", 700, 200, 0.14, 0.5);
  }

  ground() {
    this.burst("bandpass", 900, 300, 0.2, 0.45, 0, 0.15, 1.2);
  }

  splash() {
    this.burst("bandpass", 2200, 700, 0.35, 0.3, 0, 0, 0.9);
  }

  boom() {
    this.tone(62, 30, 1.3, 0.75);
  }

  heartbeat() {
    this.tone(68, 42, 0.12, 0.5);
    this.tone(58, 38, 0.14, 0.38, 0.17);
  }

  click() {
    this.burst("highpass", 3200, 2600, 0.02, 0.12);
  }

  /** level 0..1 — makin lambat waktu, makin rendah nadanya */
  whoosh(level: number, pitch = 1) {
    if (!this.ctx || !this.whooshGain || !this.whooshFilter) return;
    const t = this.ctx.currentTime;
    this.whooshGain.gain.setTargetAtTime(level * 0.42, t, 0.06);
    this.whooshFilter.frequency.setTargetAtTime(220 + 900 * pitch, t, 0.08);
  }

  private bird() {
    if (!this.ctx || this.ctx.state !== "running" || Math.random() > 0.55) return;
    const n = 2 + Math.floor(Math.random() * 3);
    const base = 2600 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const up = Math.random() < 0.5;
      this.tone(base * (up ? 0.9 : 1.15), base * (up ? 1.2 : 0.85), 0.07, 0.022, i * 0.11);
    }
  }
}
