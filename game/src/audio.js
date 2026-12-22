// All sound is synthesised with WebAudio: engine hum, item jingles,
// countdown beeps and a bouncy little race tune. No audio files at all.

export class RaceAudio {
  constructor() { this.ctx = null; this.muted = false; this.musicTimer = null; this.step = 0; }

  ensure() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // engine: two detuned saws through a lowpass, pitch follows speed
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = "square";
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  engine(speedRatio, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 55 + speedRatio * 165;
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 : 0, t, 0.1);
  }

  tone(freq, dur = 0.15, type = "sine", vol = 0.18, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  beep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, "square", 0.16); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.12, "triangle", 0.2, i * 0.07)); }
  boost() { this.tone(300, 0.45, "sawtooth", 0.14, 0, 1200); }
  zap() { this.tone(1400, 0.25, "square", 0.14, 0, 180); }
  spin() { this.tone(700, 0.5, "triangle", 0.2, 0, 140); }
  bump() { this.tone(120, 0.16, "sine", 0.3, 0, 60); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.28, "triangle", 0.22, i * 0.14)); }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const bass = [131, 131, 165, 196, 147, 147, 175, 220];
    const lead = [523, 0, 659, 784, 0, 659, 587, 523, 440, 0, 523, 659, 784, 0, 880, 784];
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const i = this.step++;
      if (i % 2 === 0) this.tone(bass[(i / 2) % bass.length | 0], 0.22, "triangle", 0.12);
      const note = lead[i % lead.length];
      if (note) this.tone(note, 0.16, "square", 0.045);
    }, 165);
  }

  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; } }
}
