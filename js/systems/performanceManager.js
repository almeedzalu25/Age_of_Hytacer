// performanceManager.js — pengaturan kualitas grafis, monitor FPS, dan penurunan kualitas adaptif.
import { GRAPHICS_PRESETS, DEFAULT_QUALITY } from '../../config/graphicsConfig.js';

const ORDER = ['ultra', 'high', 'medium', 'low'];

export class PerformanceManager {
  constructor(engine) {
    this.engine = engine;
    this.quality = DEFAULT_QUALITY;
    this.overrides = {};
    this.adaptive = true;
    this.lowT = 0; this.graceT = 8;
    this.listeners = [];
    this.stats = { drawCalls: 0, triangles: 0, geometries: 0, textures: 0 };
    this._statT = 0;
  }
  get graphics() { return { ...GRAPHICS_PRESETS[this.quality], ...this.overrides }; }
  onChange(fn) { this.listeners.push(fn); }
  setQuality(name, keepOverrides = false) {
    if (!GRAPHICS_PRESETS[name]) return;
    this.quality = name; if (!keepOverrides) this.overrides = {};
    this._apply();
  }
  setOverride(key, value) { this.overrides[key] = value; this._apply(); }
  _apply() { const g = this.graphics; this.engine.applyGraphics(g); for (const f of this.listeners) f(g); }

  update(dt) {
    const e = this.engine;
    this._statT += dt;
    if (this._statT > 0.5) {
      this._statT = 0; const i = e.renderer.info;
      this.stats.drawCalls = i.render.calls; this.stats.triangles = i.render.triangles; this.stats.geometries = i.memory.geometries; this.stats.textures = i.memory.textures;
    }
    this.graceT = Math.max(0, this.graceT - dt);
    if (!this.adaptive || this.graceT > 0) return;
    if (e.fps < 27) this.lowT += dt; else this.lowT = Math.max(0, this.lowT - dt * 2);
    if (this.lowT > 4) {
      this.lowT = 0; this.graceT = 10;
      const i = ORDER.indexOf(this.quality);
      if (i < ORDER.length - 1) { this.setQuality(ORDER[i + 1], false); if (this.onAdaptive) this.onAdaptive(ORDER[i + 1]); }
    }
  }
}
