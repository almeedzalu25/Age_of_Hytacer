// input.js — input keyboard/mouse dengan binding yang dapat dikonfigurasi dan pointer lock.
export class Input {
  constructor(canvas, controls) {
    this.canvas = canvas; this.controls = controls;
    this.downSet = new Set(); this.pressedSet = new Set(); this.releasedSet = new Set();
    this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0;
    this.enabled = false; this.captureCb = null;
    this.sensitivity = 1.0;
    this.onLockChange = null;
    this._bind();
  }

  _bind() {
    const pd = e => { if (this.enabled) e.preventDefault(); };
    window.addEventListener('keydown', e => {
      if (this.captureCb) { e.preventDefault(); const cb = this.captureCb; this.captureCb = null; cb(e.code); return; }
      if (e.code === 'Tab' || e.code === 'F3' || (this.enabled && e.code === 'Space')) e.preventDefault();
      if (!this.enabled) return;
      if (!e.repeat) this.pressedSet.add(e.code);
      this.downSet.add(e.code);
    });
    window.addEventListener('keyup', e => { if (this.downSet.delete(e.code)) this.releasedSet.add(e.code); });
    this.canvas.addEventListener('mousedown', e => {
      if (this.captureCb) { e.preventDefault(); const cb = this.captureCb; this.captureCb = null; cb('Mouse' + e.button); return; }
      if (!this.enabled) return; pd(e);
      const c = 'Mouse' + e.button; this.pressedSet.add(c); this.downSet.add(c);
    });
    window.addEventListener('mouseup', e => { const c = 'Mouse' + e.button; if (this.downSet.delete(c)) this.releasedSet.add(c); });
    window.addEventListener('mousemove', e => {
      if (this.enabled && document.pointerLockElement === this.canvas) { this.mouseDX += e.movementX; this.mouseDY += e.movementY; }
    });
    window.addEventListener('wheel', e => { if (this.enabled) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('blur', () => this.downSet.clear());
    document.addEventListener('pointerlockchange', () => { if (this.onLockChange) this.onLockChange(document.pointerLockElement === this.canvas); });
  }

  setControls(map) { this.controls = map; }
  lock() { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* diabaikan */ } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  get locked() { return document.pointerLockElement === this.canvas; }

  down(action) { return this.downSet.has(this.controls[action]); }
  pressed(action) { return this.pressedSet.has(this.controls[action]); }
  released(action) { return this.releasedSet.has(this.controls[action]); }
  axis(neg, pos) { return (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0); }
  captureNext(cb) { this.captureCb = cb; }

  endFrame() { this.pressedSet.clear(); this.releasedSet.clear(); this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; }
  clear() { this.downSet.clear(); this.pressedSet.clear(); this.releasedSet.clear(); this.mouseDX = this.mouseDY = 0; }
}
