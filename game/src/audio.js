// audio.js — every Lanternfall sound is synthesised live with WebAudio:
// soft footsteps, a brass key chime, a gate clunk, a warden sting and the
// exit arpeggio. No audio files, no network.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type, gain, delay = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noiseBurst(dur, gain, filterFreq, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
  }

  footstep() { this.noiseBurst(0.07, 0.10, 700); }
  bump() { this.tone(95, 0.12, 'sine', 0.22, 0, 60); this.noiseBurst(0.06, 0.08, 400); }
  lockedRattle() { this.noiseBurst(0.05, 0.16, 2400); this.noiseBurst(0.05, 0.14, 2000, 0.09); this.tone(220, 0.1, 'square', 0.05); }
  keyPickup() { this.tone(1318, 0.16, 'triangle', 0.20); this.tone(1760, 0.22, 'triangle', 0.18, 0.08); }
  oilPickup() { this.tone(523, 0.18, 'sine', 0.18, 0, 784); this.noiseBurst(0.15, 0.05, 1200); }
  gateOpen() { this.tone(147, 0.35, 'sawtooth', 0.10, 0, 98); this.noiseBurst(0.3, 0.10, 500); this.tone(880, 0.2, 'triangle', 0.12, 0.22); }
  compassPing() { this.tone(1568, 0.5, 'sine', 0.14); this.tone(1568, 0.4, 'sine', 0.08, 0.35); }
  caught() { this.tone(392, 0.3, 'sawtooth', 0.16, 0, 185); this.tone(185, 0.45, 'sawtooth', 0.14, 0.12, 92); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.20, i * 0.11)); }
  click() { this.tone(740, 0.07, 'triangle', 0.12); }
}
