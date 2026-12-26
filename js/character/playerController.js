// playerController.js — menerjemahkan input menjadi intent karakter pemain (relatif kamera),
// lock-on, Serangan Langit (F), guling panjang (Shift+Q), dan stance.
export class PlayerController {
  constructor(player, input, camera, cm) {
    this.player = player; this.input = input; this.cam = camera; this.cm = cm;
    this.enabled = true;
  }
  setPlayer(p) { this.player = p; }

  update(dt) {
    const p = this.player, it = p.intent, inp = this.input;
    it.mx = 0; it.mz = 0; it.sprint = false; it.walk = false; it.block = false; it.faceYaw = null;
    if (!p.alive || !this.enabled) return;
    const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const ay = inp.axis('back', 'forward'), ax = inp.axis('left', 'right');
    let wx = fx * ay + rx * ax, wz = fz * ay + rz * ax;
    const m = Math.hypot(wx, wz);
    if (m > 1) { wx /= m; wz /= m; }
    it.mx = wx; it.mz = wz;
    it.sprint = inp.down('sprint');
    const flying = p.flight && p.flight.mode !== 'off';
    it.jump = !flying && inp.pressed('jump');
    it.up = flying && inp.down('jump');
    it.down = flying && inp.down('flyDown');
    if (!flying && inp.pressed('lightAttack')) it.light = true;
    if (!flying && inp.pressed('heavyAttack')) it.heavy = true;
    if (!flying && inp.pressed('dodge')) it.dodge = true;
    if (!flying && inp.pressed('skyAttack')) it.sky = true;
    it.block = !flying && inp.down('block');
    if (inp.pressed('lockOn')) this.cm.toggleLock(p, yaw);
    const lt = this.cm.lockTarget;
    if (lt) it.faceYaw = Math.atan2(lt.pos.x - p.pos.x, lt.pos.z - p.pos.z);
    else if (it.block || p.fighter.state === 'block') it.faceYaw = yaw;
    const e = this.cm.nearestHostile(p, 16);
    if (e && e.ai && e.ai.target) p.stanceT = Math.max(p.stanceT, 1.0);
  }
}
