// movement.js — fisika gerak karakter: akselerasi, gravitasi (1,0 g = 9,81 m/s² sesuai kanon),
// inersia & momentum belokan (#22), tabrakan, ground detection, & keselamatan Serangan Langit.
import * as THREE from 'three';
import { updateFlight } from './flight.js';
import { updateFlight } from './flight.js';

export const GRAVITY = 9.81;                 // [CANON] Hytacer 1,0 g
const wrapPi = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export { wrapPi };

export function updateMovement(ch, dt, world) {
  const cfg = ch.cfg, it = ch.intent, f = ch.fighter;
  // Selama Serangan Langit, posisi vertikal/horizontal dikendalikan langsung oleh state machine sky (aman groundAt)
  if (f.state === 'sky') {
    world.clampToBounds(ch.pos);
    const gy = world.groundAt(ch.pos.x, ch.pos.z);
    if (ch.pos.y < gy) ch.pos.y = gy;
    ch.speed = Math.hypot(ch.vel.x, ch.vel.z);
    return;
  }

  if (ch.flight && updateFlight(ch, dt, world)) return;

  const canMove = ch.alive && f.canMove;
  if (ch.snareT > 0) ch.snareT = Math.max(0, ch.snareT - dt);
  let mx = canMove ? it.mx : 0, mz = canMove ? it.mz : 0;
  const mag = Math.min(1, Math.hypot(mx, mz));
  let speed = 0, sprinting = false;
  if (mag > 0.01) {
    mx /= Math.max(mag, 0.0001); mz /= Math.max(mag, 0.0001);
    sprinting = it.sprint && ch.stamina > 4 && f.state === 'idle' && !f.isExhausted && ch.snareT <= 0;
    speed = (sprinting ? cfg.sprint : cfg.run) * mag;
    if (it.walk) speed = cfg.walk * mag;
    speed *= f.speedMul * (ch.snareT > 0 ? 0.55 : 1.0);
  }
  ch.sprinting = sprinting && speed > cfg.run * 0.9;
  const onIce = ch.grounded && world.isIce(ch.pos.x, ch.pos.z);

  // Inersia & momentum belokan (#22): berbelok tajam saat berlari melambat sedikit & butuh waktu
  const curSp = Math.hypot(ch.vel.x, ch.vel.z);
  let turnDrag = 1.0;
  if (curSp > 2.2 && mag > 0.1) {
    const dot = (ch.vel.x * mx + ch.vel.z * mz) / (curSp * mag);
    if (dot < 0.25) turnDrag = 0.68; // gesekan momentum saat berbalik arah
  }
  const accel = (ch.grounded ? cfg.accel * turnDrag : cfg.accel * 0.25) * (onIce ? 0.3 : 1);
  const tx = mx * speed, tz = mz * speed;
  const dvx = tx - ch.vel.x, dvz = tz - ch.vel.z, dl = Math.hypot(dvx, dvz), step = accel * dt;
  if (dl <= step || dl < 1e-5) { ch.vel.x = tx; ch.vel.z = tz; } else { ch.vel.x += dvx / dl * step; ch.vel.z += dvz / dl * step; }

  // lompat
  if (ch.alive && it.jump && ch.grounded && f.canJump) { ch.vy = cfg.jump * 0.78; ch.grounded = false; ch.justJumped = true; }
  // impuls tambahan (lunge/dodge/knockback)
  const ex = ch.extra;
  let exX = ex.x, exZ = ex.z;
  if (f.lungeSpeed > 0) { exX += Math.sin(ch.yaw) * f.lungeSpeed; exZ += Math.cos(ch.yaw) * f.lungeSpeed; }
  if (f.state === 'dodge') { exX = f.dodgeVel.x; exZ = f.dodgeVel.z; }
  const decay = Math.exp(-dt * (ch.grounded ? 9 : 2.5) * (onIce ? 0.35 : 1));
  if (f.state !== 'dodge') { ex.x *= decay; ex.z *= decay; }

  const ox = ch.pos.x, oz = ch.pos.z;
  const nx = ox + (ch.vel.x + exX) * dt, nz = oz + (ch.vel.z + exZ) * dt;
  const dist = Math.hypot(nx - ox, nz - oz);
  let ok = true;
  if (dist > 1e-5 && ch.grounded) {
    const g0 = world.groundAt(ox, oz), g1 = world.groundAt(nx, nz);
    if (g1 - g0 > 1.15 * dist + 0.04) ok = false;
  }
  if (ok) { ch.pos.x = nx; ch.pos.z = nz; }
  else {
    const gx = world.groundAt(nx, oz) - world.groundAt(ox, oz), gz = world.groundAt(ox, nz) - world.groundAt(ox, oz);
    if (gx <= 1.15 * Math.abs(nx - ox) + 0.04) ch.pos.x = nx;
    if (gz <= 1.15 * Math.abs(nz - oz) + 0.04) ch.pos.z = nz;
    ch.vel.x *= 0.5; ch.vel.z *= 0.5;
  }
  if (ch.collides) { for (let i = 0; i < 2; i++) if (!world.resolve(ch.pos, ch.radius)) break; }
  world.clampToBounds(ch.pos);

  // vertikal
  const gy = world.groundAt(ch.pos.x, ch.pos.z);
  if (ch.grounded) {
    ch.vy = 0;
    if (gy - ch.pos.y > 0.0) ch.pos.y = Math.min(gy, ch.pos.y + 12 * dt + 0.35);
    else if (ch.pos.y - gy > 0.0) {
      if (ch.pos.y - gy < 0.55) ch.pos.y = Math.max(gy, ch.pos.y - 16 * dt);
      else { ch.grounded = false; }
    }
    if (Math.abs(ch.pos.y - gy) < 0.02) ch.pos.y = gy;
  }
  if (!ch.grounded) {
    ch.vy -= GRAVITY * dt;
    ch.pos.y += ch.vy * dt;
    if (ch.pos.y <= gy) { const impact = -ch.vy; ch.pos.y = gy; ch.vy = 0; ch.grounded = true; ch.landed = impact; }
  }
  ch.speed = Math.hypot(ch.vel.x, ch.vel.z);

  // orientasi
  let target = ch.yaw;
  const lookAt = it.faceYaw;
  if (f.faceOverride != null && canMoveFace(f)) target = f.faceOverride;
  else if (lookAt != null) target = lookAt;
  else if (ch.speed > 0.4 && canMove) target = Math.atan2(ch.vel.x, ch.vel.z);
  const turnRate = (cfg.turn * f.turnMul) * (ch.grounded ? 1 : 0.6);
  const dy = wrapPi(target - ch.yaw), maxStep = turnRate * dt * (Math.abs(dy) > 0.3 ? 1.0 : 0.7);
  ch.yaw = wrapPi(ch.yaw + Math.max(-maxStep, Math.min(maxStep, dy)));
}
function canMoveFace(f) { return f.state !== 'dead' && f.state !== 'hit' && f.state !== 'dodge'; }
