// engine.js — loop utama, resize, daftar sistem yang di-update.
import * as THREE from 'three';
import { createRenderer, applyRendererQuality } from './renderer.js';
import { createScene, createCamera } from './scene.js';

export class Engine {
  constructor(canvas, graphics) {
    this.canvas = canvas; this.graphics = graphics;
    this.renderer = createRenderer(canvas, graphics);
    this.scene = createScene();
    this.camera = createCamera();
    this.clock = new THREE.Clock(false);
    this.running = false;
    this.updaters = [];            // fn(dt, rawDt)
    this.frame = 0; this.fps = 60; this._fpsAcc = 0; this._fpsN = 0;
    this.onFrameEnd = [];
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  applyGraphics(g) { this.graphics = g; applyRendererQuality(this.renderer, g); this.resize(); }
  add(fn) { this.updaters.push(fn); return fn; }

  start() {
    if (this.running) return;
    this.running = true; this.clock.start();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const raw = Math.min(this.clock.getDelta(), 0.05);
      this.frame++;
      this._fpsAcc += raw; this._fpsN++;
      if (this._fpsAcc >= 0.5) { this.fps = this._fpsN / this._fpsAcc; this._fpsAcc = 0; this._fpsN = 0; }
      for (const u of this.updaters) u(raw);
      this.camera.updateMatrixWorld();
      this.renderer.render(this.scene, this.camera);
      for (const f of this.onFrameEnd) f(raw);
    };
    requestAnimationFrame(loop);
  }
  stop() { this.running = false; }
}
