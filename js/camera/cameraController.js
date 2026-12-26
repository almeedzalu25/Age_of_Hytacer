// cameraController.js — kamera orbit orang ketiga: mouse look, tabrakan terrain, lock-on, framing pertarungan.
import * as THREE from 'three';
import { CameraEffects } from './cameraEffects.js';
import { wrapPi } from '../character/movement.js';
import { ROLL_CONFIG } from '../../config/characterConfig.js';

export class CameraController {
  constructor(camera, input, world, cm) {
    this.camera = camera; this.input = input; this.world = world; this.cm = cm;
    this.fx = new CameraEffects();
    this.yaw = 0.55; this.pitch = 0.32; this.dist = 4.6; this.baseFov = 62;
    this.sens = 1.0; this.invertY = false;
    this.target = new THREE.Vector3(); this.smooth = new THREE.Vector3(); this.init = false;
    this.idleLook = 0; this.curDist = 4.6; this.shoulder = 0.45;
    this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._t = new THREE.Vector3();
    this.cinematic = null;
  }
  setWorld(w) { this.world = w; }
  snap() { this.init = false; }

  // kamera menu utama: orbit lambat mengelilingi titik pandang
  updateCinematic(dt, center, t) {
    const R = 22, a = t * 0.06;
    const wx = center.x + Math.sin(a) * R, wz = center.z + Math.cos(a) * R;
    const wy = Math.max(this.world.groundAt(wx, wz) + 4.5, this.world.groundAt(center.x, center.z) + 6);
    const cam = this.camera, org = this.world.origin;
    cam.position.set(wx - org.x, wy, wz - org.z);
    cam.lookAt(center.x - org.x, this.world.groundAt(center.x, center.z) + 3, center.z - org.z);
    cam.fov = 58; cam.updateProjectionMatrix();
  }

  update(dt, player, playing) {
    const inp = this.input, cm = this.cm, cam = this.camera, org = this.world.origin;
    if (playing && inp.locked) {
      const dx = inp.mouseDX, dy = inp.mouseDY;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) this.idleLook = 0;
      this.yaw -= dx * 0.0022 * this.sens;
      this.pitch += dy * 0.0020 * this.sens * (this.invertY ? -1 : 1);
      this.dist = Math.min(7.5, Math.max(2.4, this.dist + inp.wheel * 0.4));
    }
    this.idleLook += dt;
    this.pitch = Math.min(1.2, Math.max(-0.3, this.pitch));
    const combat = player.stanceT > 0;
    // lock-on / boss arena framing lebih lebar
    const lt = cm.lockTarget;
    const isBossFight = !!(this.bossActive);
    const isSky = player.fighter.state === 'sky';
    const isRolling = player.fighter.state === 'dodge';
    let desiredDist = this.dist + (combat ? 0.9 : 0) + (isBossFight ? 2.2 : 0) + (isSky ? 4.8 : 0);
    if (lt && player.alive) {
      const dx = lt.pos.x - player.pos.x, dz = lt.pos.z - player.pos.z, d = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      this.yaw = wrapPi(this.yaw + wrapPi(ang - this.yaw) * Math.min(1, dt * 5.5));
      this.pitch += (0.26 + Math.min(0.2, d * 0.01) - this.pitch) * Math.min(1, dt * 3);
      desiredDist += Math.min(2.5, d * 0.18);
    } else if (combat && player.alive && this.idleLook > 0.9) {
      const e = cm.nearestHostile(player, 11);
      if (e) { const ang = Math.atan2(e.pos.x - player.pos.x, e.pos.z - player.pos.z); this.yaw = wrapPi(this.yaw + wrapPi(ang - this.yaw) * Math.min(1, dt * 0.9)); }
    }
    this.curDist += (desiredDist - this.curDist) * Math.min(1, dt * 3.5);
    // titik bidik (sedikit menunduk saat guling, meninggi aman saat Serangan Langit)
    const rollDip = isRolling ? -ROLL_CONFIG.cameraDip * Math.sin(Math.PI * Math.min(1, player.fighter.dodge.t / Math.max(0.01, player.fighter.dodge.dur))) : 0;
    const skyPitchAdd = isSky ? 0.35 : 0;
    const h = 1.45 * player.cfg.scale + rollDip + (player.fighter.state === 'dead' ? -1.0 : 0);
    this._t.set(player.pos.x, player.pos.y + h, player.pos.z);
    if (!this.init) { this.smooth.copy(this._t); this.init = true; }
    const k = 1 - Math.exp(-dt * 14);
    this.smooth.x += (this._t.x - this.smooth.x) * k; this.smooth.z += (this._t.z - this.smooth.z) * k;
    this.smooth.y += (this._t.y - this.smooth.y) * (1 - Math.exp(-dt * (isSky ? 12 : 8)));
    // posisi kamera (koordinat dunia)
    const effPitch = Math.min(1.25, Math.max(-0.28, this.pitch + skyPitchAdd));
    const vx = Math.sin(this.yaw), vz = Math.cos(this.yaw), cp = Math.cos(effPitch), sp = Math.sin(effPitch);
    const rx = -vz, rz = vx;
    const sh = this.shoulder * (lt ? 0.5 : 1);
    const tx = this.smooth.x + rx * -sh * -1 * 1, tz = this.smooth.z + rz * -sh * -1 * 1;
    let D = this.curDist;
    // kolisi terrain sepanjang ray
    const steps = 10;
    let safe = D;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps, dd = D * f;
      const x = tx - vx * dd * cp, z = tz - vz * dd * cp, y = this.smooth.y + sp * dd;
      if (y < this.world.groundAt(x, z) + 0.45) { safe = Math.max(1.2, D * (i - 1) / steps); break; }
    }
    D = safe;
    let cx = tx - vx * D * cp, cz = tz - vz * D * cp, cy = this.smooth.y + sp * D;
    cy = Math.max(cy, this.world.groundAt(cx, cz) + 0.5);
    this.fx.update(dt);
    cam.position.set(cx - org.x + this.fx.offset.x, cy + this.fx.offset.y, cz - org.z);
    cam.lookAt(tx - org.x, this.smooth.y, tz - org.z);
    this._e.copy(this.fx.rot); this._q.setFromEuler(this._e); cam.quaternion.multiply(this._q);
    // FOV (melebar saat sprint, guling, dan Serangan Langit)
    const sprint = player.sprinting ? 7 : 0;
    const dodge = isRolling ? ROLL_CONFIG.cameraFovAdd : 0;
    const skyFov = isSky ? 12 : 0;
    const target = this.baseFov + sprint + dodge + skyFov + this.fx.fovKick;
    cam.fov += (target - cam.fov) * Math.min(1, dt * 6.5);
    cam.updateProjectionMatrix();
  }
}
