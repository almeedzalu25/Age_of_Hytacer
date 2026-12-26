// flight.js — kemampuan terbang dengan energi yang harus diisi ulang di darat.
// Angka keseimbangan bisa diubah di FLIGHT.
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));

export const FLIGHT = {
  max: 100,
  drain: 10,        // per detik (100 energi = ±10 detik)
  boostDrain: 16,   // per detik saat sprint (Shift)
  refill: 20,       // per detik di darat (penuh ±5 detik)
  refillDelay: 1.5, // jeda setelah mendarat sebelum mengisi
  minTakeoff: 20,
  speed: 11, boost: 17, climb: 7, glide: 4, maxHeight: 30,
  clearHeight: 10,  // di atas ini melewati pohon & bangunan
};

export function createFlight() { return { mode: 'off', energy: FLIGHT.max, wait: 0 }; }

export function toggleFlight(ch, world) {
  const f = ch.flight;
  if (f.mode === 'fly') { f.mode = 'glide'; return 'glide'; }
  if (!ch.alive || ch.fighter.state !== 'idle') return 'busy';
  if (f.energy < FLIGHT.minTakeoff) return 'empty';
  if (f.mode === 'off') ch.pos.y = Math.max(ch.pos.y, world.groundAt(ch.pos.x, ch.pos.z)) + 1.2;
  f.mode = 'fly'; ch.grounded = false; ch.vy = 0;
  return 'fly';
}

export function resetFlight(ch) { if (ch.flight) { ch.flight.mode = 'off'; ch.vy = 0; } }

// Isi ulang saat di darat. Mengembalikan true bila gerak karakter diambil alih mode terbang.
export function updateFlight(ch, dt, world) {
  const f = ch.flight, it = ch.intent;
  if (!ch.alive) f.mode = 'off';
  if (f.mode === 'off') {
    if (ch.grounded) {
      if (f.wait > 0) f.wait -= dt;
      else f.energy = Math.min(FLIGHT.max, f.energy + FLIGHT.refill * dt);
    }
    return false;
  }
  const boost = f.mode === 'fly' && it.sprint;
  if (f.mode === 'fly') {
    f.energy = Math.max(0, f.energy - (boost ? FLIGHT.boostDrain : FLIGHT.drain) * dt);
    if (f.energy <= 0) f.mode = 'glide';
  }
  const speed = boost ? FLIGHT.boost : FLIGHT.speed, k = Math.min(1, dt * 5);
  ch.vel.x += (it.mx * speed - ch.vel.x) * k;
  ch.vel.z += (it.mz * speed - ch.vel.z) * k;
  const decay = Math.exp(-dt * 4);
  ch.pos.x += (ch.vel.x + ch.extra.x) * dt; ch.pos.z += (ch.vel.z + ch.extra.z) * dt;
  ch.extra.x *= decay; ch.extra.z *= decay;

  let gy = world.groundAt(ch.pos.x, ch.pos.z);
  if (ch.pos.y - gy < FLIGHT.clearHeight) { world.resolve(ch.pos, ch.radius); gy = world.groundAt(ch.pos.x, ch.pos.z); }
  world.clampToBounds(ch.pos);

  const vy = f.mode === 'glide' ? -FLIGHT.glide : ((it.up ? 1 : 0) - (it.down ? 1 : 0)) * FLIGHT.climb;
  ch.pos.y = Math.min(ch.pos.y + vy * dt, gy + FLIGHT.maxHeight);
  if (ch.pos.y <= gy + 0.05) {
    ch.pos.y = gy;
    if (vy < 0) { f.mode = 'off'; f.wait = FLIGHT.refillDelay; ch.grounded = true; }
  }
  ch.vy = 0;
  ch.speed = Math.hypot(ch.vel.x, ch.vel.z);
  ch.sprinting = boost;
  const face = it.faceYaw != null ? it.faceYaw : (ch.speed > 0.4 ? Math.atan2(ch.vel.x, ch.vel.z) : ch.yaw);
  ch.yaw = wrapPi(ch.yaw + wrapPi(face - ch.yaw) * Math.min(1, dt * 8));
  return true;
}
