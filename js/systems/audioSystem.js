// audioSystem.js — audio prosedural (WebAudio): tanpa file eksternal, sehingga ZIP tetap mandiri.
// Efek: ayunan, benturan, clang/parry, block, dodge, langkah salju, geraman, lolongan, angin, api, UI.
export class AudioSystem {
  constructor() {
    this.ctx = null; this.master = null; this.volume = 0.7; this.sfxVolume = 1.0; this.ambVolume = 0.8;
    this.windGain = null; this.howlTimer = 12; this.muted = false;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      let s = 12345; for (let i = 0; i < len; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
      this.noiseBuf = buf;
      // angin ambient
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.6;
      this.windFilter = lp;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0.0;
      src.connect(lp); lp.connect(this.windGain); this.windGain.connect(this.master); src.start();
    } catch (e) { console.warn('[audio] tidak tersedia', e); this.ctx = null; }
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = this.muted ? 0 : v; }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : this.volume; }
  get ok() { return !!this.ctx && !this.muted; }

  _noise(dur, { type = 'bandpass', f0 = 1000, f1 = null, q = 1, gain = 0.3, attack = 0.004, delay = 0 } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * this.sfxVolume, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  _tone(freq, endFreq, dur, { type = 'sine', gain = 0.3, attack = 0.004, delay = 0, lp = 0 } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * this.sfxVolume, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
    node.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }

  swoosh(power = 1) { this._noise(0.16 + power * 0.05, { type: 'bandpass', f0: 700 + power * 100, f1: 2600, q: 0.9, gain: 0.16 + power * 0.05, attack: 0.05 }); }
  hit(power = 1) {
    this._tone(150, 48, 0.16 + power * 0.04, { type: 'sine', gain: 0.45 + power * 0.1 });
    this._noise(0.1, { type: 'lowpass', f0: 1800, f1: 300, gain: 0.35 + power * 0.08 });
    if (power >= 2) this._tone(90, 38, 0.28, { type: 'triangle', gain: 0.3 });
  }
  clang(big = false) {
    const g = big ? 0.3 : 0.2;
    this._tone(1800, 1750, 0.35, { type: 'triangle', gain: g }); this._tone(2650, 2600, 0.28, { type: 'square', gain: g * 0.35, lp: 5000 });
    this._tone(3420, 3400, 0.22, { type: 'triangle', gain: g * 0.4 }); this._noise(0.05, { type: 'highpass', f0: 3000, gain: 0.2 });
  }
  block() { this._tone(900, 820, 0.2, { type: 'triangle', gain: 0.25 }); this._noise(0.08, { type: 'bandpass', f0: 2200, q: 2, gain: 0.25 }); this._tone(110, 60, 0.12, { gain: 0.25 }); }
  dodge() { this._noise(0.2, { type: 'highpass', f0: 1400, f1: 400, gain: 0.12, attack: 0.05 }); }
  step(sprint) { this._noise(0.07, { type: 'bandpass', f0: 2400 + Math.random() * 600, q: 1.2, gain: sprint ? 0.11 : 0.07 }); this._noise(0.09, { type: 'lowpass', f0: 500, gain: 0.05 }); }
  land() { this._noise(0.14, { type: 'lowpass', f0: 700, gain: 0.2 }); }
  growl(big = false) {
    const f = big ? 55 : 95;
    this._tone(f * 1.6, f, 0.55, { type: 'sawtooth', gain: 0.22, lp: 420, attack: 0.08 });
    this._noise(0.5, { type: 'bandpass', f0: 380, q: 1.5, gain: 0.12, attack: 0.1 });
  }
  bark() { this._tone(520, 260, 0.14, { type: 'sawtooth', gain: 0.2, lp: 900 }); this._noise(0.1, { type: 'bandpass', f0: 800, q: 1, gain: 0.12 }); }
  howl() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'triangle'; o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(560, t + 0.9); o.frequency.linearRampToValueAtTime(430, t + 2.8);
    f.type = 'lowpass'; f.frequency.value = 1100;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.1 * this.ambVolume, t + 0.8); g.gain.linearRampToValueAtTime(0.0001, t + 3.2);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + 3.3);
  }
  death(big = false) { this._tone(big ? 120 : 260, 40, 0.7, { type: 'sawtooth', gain: 0.25, lp: 500 }); this._noise(0.4, { type: 'lowpass', f0: 900, f1: 120, gain: 0.25 }); }
  breakProp() { this._noise(0.22, { type: 'bandpass', f0: 1200, f1: 300, q: 0.8, gain: 0.35 }); for (let i = 0; i < 3; i++) this._tone(300 + Math.random() * 300, 150, 0.08, { type: 'square', gain: 0.08, delay: i * 0.05, lp: 1500 }); }
  heal() { [523, 659, 784].forEach((f, i) => this._tone(f, f, 0.35, { type: 'sine', gain: 0.18, delay: i * 0.09 })); }
  ui() { this._tone(660, 880, 0.07, { type: 'sine', gain: 0.1 }); }
  hurtPlayer() { this._tone(180, 90, 0.22, { type: 'sawtooth', gain: 0.18, lp: 700 }); }
  skyCharge() {
    this._tone(180, 520, 0.55, { type: 'triangle', gain: 0.24, attack: 0.1 });
    this._noise(0.55, { type: 'bandpass', f0: 400, f1: 1800, q: 1.4, gain: 0.22, attack: 0.15 });
  }
  skyImpact() {
    this._tone(95, 28, 0.7, { type: 'sawtooth', gain: 0.5, lp: 340 });
    this._tone(62, 24, 0.85, { type: 'sine', gain: 0.55 });
    this._noise(0.55, { type: 'lowpass', f0: 1400, f1: 180, gain: 0.45 });
  }
  bossPhase() {
    this._tone(110, 82, 0.9, { type: 'sawtooth', gain: 0.28, lp: 650, attack: 0.06 });
    this._tone(220, 165, 0.9, { type: 'triangle', gain: 0.22, attack: 0.1, delay: 0.08 });
  }
  questComplete() {
    [440, 554, 659, 880].forEach((f, i) => this._tone(f, f, 0.45, { type: 'triangle', gain: 0.18, delay: i * 0.1 }));
  }

  // Gelombang 1 #76: Audio spasial 3D sederhana (panning + atenuasi jarak + oklusi)
  playSpatial(worldPos, listenerPos, listenerYaw, fn, occluded = false) {
    if (!this.ok || !listenerPos) { fn(1); return; }
    const dx = worldPos.x - listenerPos.x, dz = worldPos.z - listenerPos.z;
    const dist = Math.hypot(dx, dz);
    const att = Math.max(0, 1 - dist / 48) * (occluded ? 0.5 : 1);
    if (att < 0.03) return;
    const rx = Math.cos(listenerYaw), rz = -Math.sin(listenerYaw);
    const panVal = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / Math.max(1, dist)));
    const prevSfx = this.sfxVolume;
    this.sfxVolume = prevSfx * att;
    if (this.ctx.createStereoPanner && !this._panNode) {
      this._panNode = this.ctx.createStereoPanner();
      this._panNode.connect(this.master);
    }
    if (this._panNode) this._panNode.pan.setValueAtTime(panVal, this.ctx.currentTime);
    fn(att);
    this.sfxVolume = prevSfx;
  }

  // Gelombang 1 #75: Musik adaptif (eksplorasi / tempur / boss) — sintetis WebAudio tanpa file eksternal
  _initMusic() {
    if (!this.ctx || this.musicReady) return;
    this.musicReady = true;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.0;
    this.musicGain.connect(this.master);
    // Drone nordik rendah
    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 55;
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 180;
    this.droneOsc.connect(this.droneFilter);
    this.droneFilter.connect(this.musicGain);
    this.droneOsc.start();
    // Echo/reverb ringan (delay feedback) untuk atmosfer lembah es
    this.echo = this.ctx.createDelay(0.5);
    this.echo.delayTime.value = 0.28;
    const fb = this.ctx.createGain(); fb.gain.value = 0.25;
    this.echo.connect(fb); fb.connect(this.echo);
    this.echo.connect(this.master);
    this.beatT = 0;
  }

  update(dt, weather, isNight, musicState = 'explore') {
    if (!this.ctx) return;
    if (!this.musicReady) this._initMusic();
    const w = weather ? weather.windStrength : 1;
    const target = (0.05 + Math.min(1, w / 9) * 0.35) * this.ambVolume * (this.muted ? 0 : 1);
    this.windGain.gain.value += (target - this.windGain.gain.value) * Math.min(1, dt * 0.8);
    this.windFilter.frequency.value = 350 + Math.min(1, w / 9) * 900;
    if (isNight) { this.howlTimer -= dt; if (this.howlTimer <= 0) { this.howl(); this.howlTimer = 25 + Math.random() * 40; } }

    // Lapisan musik adaptif
    if (this.musicGain) {
      const mTarget = musicState === 'boss' ? 0.085 : musicState === 'combat' ? 0.055 : 0.024;
      this.musicGain.gain.value += (mTarget * this.ambVolume - this.musicGain.gain.value) * Math.min(1, dt * 1.4);
      const freqTarget = musicState === 'boss' ? 49 : musicState === 'combat' ? 58.27 : 55;
      this.droneOsc.frequency.value += (freqTarget - this.droneOsc.frequency.value) * Math.min(1, dt * 2);
      const filtTarget = musicState === 'boss' ? 420 : musicState === 'combat' ? 290 : 155;
      this.droneFilter.frequency.value += (filtTarget - this.droneFilter.frequency.value) * Math.min(1, dt * 2);
      if (musicState === 'boss' || musicState === 'combat') {
        this.beatT -= dt;
        if (this.beatT <= 0) {
          this.beatT = musicState === 'boss' ? 0.48 : 0.65;
          this._tone(musicState === 'boss' ? 74 : 66, 36, 0.22, { type: 'sine', gain: musicState === 'boss' ? 0.14 : 0.08 });
        }
      }
    }
  }
}
