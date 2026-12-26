// cameraEffects.js — camera shake berbasis trauma (proporsional, dibatasi) dan FOV kick.
import * as THREE from 'three';

export class CameraEffects {
  constructor() {
    this.trauma = 0; this.t = 0; this.fovKick = 0; this.maxTrauma = 0.75;
    this.offset = new THREE.Vector3(); this.rot = new THREE.Euler(); this.enabled = true; this.intensity = 1;
  }
  shake(a) { if (this.enabled) this.trauma = Math.min(this.maxTrauma, this.trauma + a); }
  kick(f) { this.fovKick = Math.max(this.fovKick, f); }
  update(dt) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    this.fovKick = Math.max(0, this.fovKick - dt * 22);
    const s = this.trauma * this.trauma * this.intensity, t = this.t;
    const n = (f, p) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 2.3 + p * 1.7) * 0.4;
    this.offset.set(n(41, 1) * 0.07 * s, n(37, 2) * 0.07 * s, 0);
    this.rot.set(n(33, 3) * 0.035 * s, n(29, 4) * 0.035 * s, n(31, 5) * 0.05 * s);
  }
}
