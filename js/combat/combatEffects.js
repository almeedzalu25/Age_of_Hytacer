// combatEffects.js — partikel benturan, jejak senjata (trail), kilatan, cincin gelombang kejut,
// penanda hantam Serangan Langit, retakan tanah, telegraf musuh (emas / merah tak terblokir), & kill chain.
import * as THREE from 'three';

const VERT = /* glsl */`
attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
varying vec3 vC; varying float vA; uniform float uScale;
void main(){
  vC = aColor; vA = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aAlpha > 0.001 ? aSize * uScale / max(0.3, -mv.z) : 0.0;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
varying vec3 vC; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, d) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vC, a);
}`;

const COLORS = {
  spark: [1.0, 0.82, 0.45], dust: [0.86, 0.92, 1.0], wood: [0.5, 0.35, 0.2], fur: [0.62, 0.64, 0.68], ember: [1.0, 0.55, 0.2],
  clang: [1.0, 0.95, 0.75], snow: [0.95, 0.97, 1.0], sky: [0.55, 0.84, 1.0], crimson: [1.0, 0.28, 0.22], gold: [1.0, 0.86, 0.35],
};

class Trail {
  constructor(scene, n = 16) {
    this.n = n; this.pts = []; this.active = false; this.fade = 0;
    const pos = new Float32Array((n + 1) * 2 * 3), col = new Float32Array((n + 1) * 2 * 4), idx = [];
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.tint = new THREE.Color(0.7, 0.85, 1.0);
  }
  push(a, b) {
    const l = this.pts[0];
    if (l && l[1].distanceToSquared(b) < 0.0016) return;
    this.pts.unshift([a.clone(), b.clone()]); if (this.pts.length > this.n + 1) this.pts.pop();
  }
  update(dt) {
    if (!this.active) { this.fade = Math.max(0, this.fade - dt * 7); if (this.fade <= 0) { this.mesh.visible = false; this.pts.length = 0; return; } }
    else this.fade = 1;
    const pos = this.mesh.geometry.attributes.position, col = this.mesh.geometry.attributes.color, N = this.pts.length;
    for (let i = 0; i <= this.n; i++) {
      const p = this.pts[Math.min(i, N - 1)]; if (!p) continue;
      const k = (1 - i / (this.n + 1)) * this.fade * (i >= N ? 0 : 1);
      pos.setXYZ(i * 2, p[0].x, p[0].y, p[0].z); pos.setXYZ(i * 2 + 1, p[1].x, p[1].y, p[1].z);
      col.setXYZW(i * 2, this.tint.r, this.tint.g, this.tint.b, 0);
      col.setXYZW(i * 2 + 1, this.tint.r, this.tint.g, this.tint.b, k * 0.3);
    }
    pos.needsUpdate = true; col.needsUpdate = true; this.mesh.visible = N > 1;
  }
}

export class CombatEffects {
  constructor(scene, audio, world) {
    this.scene = scene; this.audio = audio; this.world = world;
    this.max = 520; this.cursor = 0;
    this.pos = new Float32Array(this.max * 3); this.col = new Float32Array(this.max * 3);
    this.size = new Float32Array(this.max); this.alpha = new Float32Array(this.max);
    this.vel = new Float32Array(this.max * 3); this.life = new Float32Array(this.max); this.maxLife = new Float32Array(this.max);
    this.grav = new Float32Array(this.max); this.baseSize = new Float32Array(this.max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.uniforms = { uScale: { value: 500 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false; this.points.renderOrder = 20; scene.add(this.points);
    this.trails = new Map();
    // kilatan sprite
    this.flashes = [];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const flashTex = new THREE.CanvasTexture(cv);
    const fm = new THREE.SpriteMaterial({ map: flashTex, color: 0xfff1c0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(fm.clone()); s.visible = false; s.userData.t = 0; scene.add(s); this.flashes.push(s); }

    // cincin gelombang kejut / telegraf / reticle tanah Serangan Langit
    this.rings = [];
    const ringGeo = new THREE.PlaneGeometry(2, 2);
    ringGeo.rotateX(-Math.PI / 2);
    const rcv = document.createElement('canvas'); rcv.width = rcv.height = 128;
    const rx = rcv.getContext('2d');
    const rg = rx.createRadialGradient(64, 64, 34, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.55, 'rgba(255,255,255,0.9)');
    rg.addColorStop(0.85, 'rgba(255,255,255,0.35)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    rx.fillStyle = rg; rx.fillRect(0, 0, 128, 128);
    this._ringTex = new THREE.CanvasTexture(rcv);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: this._ringTex, color: 0x99d8ff, transparent: true, depthWrite: false, opacity: 0 }));
      m.visible = false; m.renderOrder = 18;
      scene.add(m);
      this.rings.push({ mesh: m, t: 0, dur: 0.5, r0: 0.5, r1: 6, active: false });
    }

    // reticle tanah Serangan Langit (persisten selama fase hover)
    this.skyMarker = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ map: this._ringTex, color: 0x7fd4ff, transparent: true, depthWrite: false, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    this.skyMarker.visible = false; this.skyMarker.renderOrder = 19;
    scene.add(this.skyMarker);

    // decal retakan tanah (sederhana, memudar)
    this.cracks = [];
    const ccv = document.createElement('canvas'); ccv.width = ccv.height = 128;
    const ctx = ccv.getContext('2d');
    ctx.strokeStyle = 'rgba(20,30,45,0.9)'; ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(64, 64);
      const m1 = 22 + (i % 3) * 6;
      ctx.lineTo(64 + Math.cos(a + 0.1) * m1, 64 + Math.sin(a + 0.1) * m1);
      ctx.lineTo(64 + Math.cos(a - 0.08) * 58, 64 + Math.sin(a - 0.08) * 58);
      ctx.stroke();
    }
    const crackTex = new THREE.CanvasTexture(ccv);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, opacity: 0 }));
      m.visible = false; m.renderOrder = 5;
      scene.add(m);
      this.cracks.push({ mesh: m, t: 0, dur: 12, active: false });
    }

    this.camFx = null; this.screenH = 720;
    this._rngSeed = 42;
  }

  _rand() { this._rngSeed = (this._rngSeed * 1664525 + 1013904223) >>> 0; return this._rngSeed / 4294967296; }

  setWorld(world) { this.world = world; }
  shift(dx, dz) {
    for (let i = 0; i < this.max; i++) { this.pos[i * 3] -= dx; this.pos[i * 3 + 2] -= dz; }
    for (const t of this.trails.values()) for (const p of t.pts) for (const v of p) { v.x -= dx; v.z -= dz; }
    for (const r of this.rings) if (r.active) { r.mesh.position.x -= dx; r.mesh.position.z -= dz; }
    for (const c of this.cracks) if (c.active) { c.mesh.position.x -= dx; c.mesh.position.z -= dz; }
    if (this.skyMarker.visible) { this.skyMarker.position.x -= dx; this.skyMarker.position.z -= dz; }
  }

  spawnRing(wx, wy, wz, r0, r1, dur, color = 0x99d8ff) {
    const r = this.rings.find(x => !x.active) || this.rings[0];
    this.world.toRender(wx, wy + 0.12, wz, r.mesh.position);
    r.mesh.material.color.setHex(color); r.mesh.material.opacity = 0.9;
    r.mesh.scale.setScalar(r0); r.mesh.visible = true;
    r.r0 = r0; r.r1 = r1; r.t = 0; r.dur = dur; r.active = true;
  }

  spawnCrack(wx, wy, wz, radius) {
    const c = this.cracks.find(x => !x.active) || this.cracks[0];
    this.world.toRender(wx, wy + 0.08, wz, c.mesh.position);
    c.mesh.scale.setScalar(radius * 0.85); c.mesh.material.opacity = 0.85; c.mesh.visible = true;
    c.t = 0; c.dur = 14; c.active = true;
  }

  showSkyMarker(wx, wy, wz, radius) {
    this.world.toRender(wx, wy + 0.18, wz, this.skyMarker.position);
    this.skyMarker.scale.setScalar(radius);
    this.skyMarker.visible = true;
  }
  hideSkyMarker() { this.skyMarker.visible = false; }

  emit(p, n, type, o = {}) {
    const c = COLORS[type] || COLORS.dust, speed = o.speed ?? 4, sp = o.spread ?? 1, life = o.life ?? 0.5, size = o.size ?? 0.14, grav = o.gravity ?? 9;
    for (let k = 0; k < n; k++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
      const rx = this._rand() * 2 - 1, ry = this._rand(), rz = this._rand() * 2 - 1, s = speed * (0.4 + this._rand() * 0.8);
      const d = o.dir;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.vel[i * 3] = (d ? d.x : 0) * s + rx * s * sp * 0.5; this.vel[i * 3 + 1] = (d ? d.y : 0) * s + ry * s * sp * 0.7; this.vel[i * 3 + 2] = (d ? d.z : 0) * s + rz * s * sp * 0.5;
      this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
      this.baseSize[i] = size * (0.6 + this._rand() * 0.8); this.life[i] = this.maxLife[i] = life * (0.6 + this._rand() * 0.7); this.grav[i] = grav; this.alpha[i] = 1;
    }
  }

  flash(p, size = 1.2, color = 0xfff1c0) {
    const s = this.flashes.find(f => !f.visible) || this.flashes[0];
    s.position.copy(p); s.scale.setScalar(size); s.material.color.setHex(color); s.material.opacity = 1; s.visible = true; s.userData.t = 0; s.userData.size = size;
  }

  update(dt, screenH, rawDt = dt) {
    this.uniforms.uScale.value = screenH * 0.5;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.vel[i * 3] *= 1 - dt * 1.2; this.vel[i * 3 + 2] *= 1 - dt * 1.2;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.alpha[i] = Math.min(1, k * 1.6); this.size[i] = this.baseSize[i] * (0.5 + k);
    }
    const g = this.points.geometry; for (const a of ['position', 'aColor', 'aSize', 'aAlpha']) g.attributes[a].needsUpdate = true;
    for (const f of this.flashes) if (f.visible) {
      f.userData.t += rawDt * 5.5; f.material.opacity = Math.max(0, 1 - f.userData.t); f.scale.setScalar(f.userData.size * (1 + f.userData.t * 0.8));
      if (f.userData.t >= 1) f.visible = false;
    }
    for (const r of this.rings) if (r.active) {
      r.t += rawDt;
      const u = Math.min(1, r.t / r.dur);
      const ease = 1 - Math.pow(1 - u, 3);
      r.mesh.scale.setScalar(r.r0 + (r.r1 - r.r0) * ease);
      r.mesh.material.opacity = (1 - u) * 0.85;
      if (u >= 1) { r.active = false; r.mesh.visible = false; }
    }
    for (const c of this.cracks) if (c.active) {
      c.t += rawDt;
      const u = Math.min(1, c.t / c.dur);
      c.mesh.material.opacity = u > 0.7 ? (1 - (u - 0.7) / 0.3) * 0.85 : 0.85;
      if (u >= 1) { c.active = false; c.mesh.visible = false; }
    }
    for (const t of this.trails.values()) t.update(dt);
  }

  trailFor(ch) { let t = this.trails.get(ch.id); if (!t) { t = new Trail(this.scene); this.trails.set(ch.id, t); } return t; }
  dropTrail(id) { const t = this.trails.get(id); if (t) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); this.trails.delete(id); } }
  _render(ch) { return this.world.toRender(ch.pos.x, ch.pos.y, ch.pos.z, new THREE.Vector3()); }

  onSwing(ch, def) { if (this.audio) { this.audio.swoosh(def.power); if (ch.cfg.rig === 'quadruped' && this._rand() < 0.5) this.audio.bark(); else if (ch.cfg.beast) this.audio.growl(true); } }
  onTelegraph(ch, def) {
    const p = this._render(ch); p.y += ch.cfg.height * 0.78;
    const red = !!(def.unblockable || def.unrollable);
    this.flash(p, red ? 1.5 : 0.9, red ? 0xff3b2f : 0xffdf7a);
    this.emit(p, red ? 10 : 5, red ? 'crimson' : 'gold', { speed: 2.2, life: 0.3, size: 0.14, gravity: 0 });
    if (def.aoeRadius || def.isGrab) this.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.5, def.aoeRadius || 2.2, 0.45, red ? 0xff4238 : 0xffd56a);
  }
  onGroundSlam(ch, radius) {
    this.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.6, radius, 0.38, 0x99d8ff);
    const p = this._render(ch); p.y += 0.2;
    this.emit(p, 22, 'snow', { speed: 5.5, life: 0.6, size: 0.24, gravity: 7 });
  }
  onDodge(ch, kind = 'roll') {
    if (this.audio) this.audio.dodge();
    const p = this._render(ch); p.y += 0.1;
    this.emit(p, kind === 'long' ? 14 : 8, 'snow', { speed: kind === 'long' ? 3.5 : 2.5, life: 0.5, size: 0.24, gravity: 2 });
  }
  onPerfectRoll(ch) {
    const p = this._render(ch); p.y += 1.0;
    this.flash(p, 2.0, 0x8fd6ff);
    this.emit(p, 20, 'sky', { speed: 6, life: 0.45, size: 0.14, spread: 1.8, gravity: 1 });
    this.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.4, 2.8, 0.35, 0x8fd6ff);
    if (this.audio) this.audio.clang(false);
  }
  onSkyPrep(ch) {
    const p = this._render(ch); p.y += 0.6;
    this.emit(p, 28, 'sky', { speed: 5, life: 0.65, size: 0.22, gravity: -3 });
    this.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 3.2, 0.6, 0.5, 0x8fd6ff);
    if (this.audio) this.audio.skyCharge && this.audio.skyCharge();
  }
  onSkyLeap(ch) {
    const p = this._render(ch); p.y += 0.3;
    this.emit(p, 30, 'snow', { speed: 6.5, life: 0.7, size: 0.28, gravity: 4 });
    this.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.8, 4.2, 0.45, 0xffffff);
  }
  onSkyDive(ch) {
    const p = this._render(ch);
    this.emit(p, 22, 'sky', { speed: 4, life: 0.35, size: 0.2, gravity: -1 });
  }
  onSkyImpact(wx, wy, wz, radius) {
    const p = this.world.toRender(wx, wy + 0.3, wz, new THREE.Vector3());
    this.emit(p, 65, 'snow', { speed: 10.5, life: 0.95, size: 0.32, spread: 1.8, gravity: 9 });
    this.emit(p, 36, 'sky', { speed: 8.5, life: 0.55, size: 0.22, spread: 1.7, gravity: 3 });
    this.emit(p, 24, 'gold', { speed: 7.5, life: 0.45, size: 0.16, spread: 1.9, gravity: 6 });
    this.flash(p.clone().setY(p.y + 0.8), 4.6, 0xc8eeff);
    this.spawnRing(wx, wy, wz, 0.8, radius * 1.15, 0.65, 0x99e0ff);
    this.spawnRing(wx, wy, wz, 0.5, radius * 0.85, 0.48, 0xffffff);
    this.spawnCrack(wx, wy, wz, radius);
    if (this.audio) { this.audio.skyImpact ? this.audio.skyImpact() : this.audio.hit(3); }
  }
  onKillChain(ch, chain) {
    const p = this._render(ch); p.y += 1.1;
    this.emit(p, Math.min(28, 10 + chain * 4), 'gold', { speed: 5, life: 0.55, size: 0.16, spread: 1.5, gravity: 2 });
  }
  onHit(victim, attacker, point, def, kind, zone) {
    const pt = point || this._render(victim).setY(victim.pos.y + victim.cfg.height * 0.55);
    const dir = new THREE.Vector3(victim.pos.x - attacker.pos.x, 0.4, victim.pos.z - attacker.pos.z).normalize();
    const furry = victim.cfg.rig === 'quadruped' || victim.cfg.beast;
    this.emit(pt, 8 + Math.min(4, def.power) * 5, furry ? 'fur' : 'dust', { speed: 2.5 + def.power, dir, life: 0.45, size: 0.18, gravity: 6 });
    this.emit(pt, 3 + def.power * 2, zone === 'head' ? 'gold' : 'spark', { speed: 4, dir, life: 0.25, size: zone === 'head' ? 0.13 : 0.09 });
    if (this.audio) { this.audio.hit(def.power); if (victim.isPlayer) this.audio.hurtPlayer(); }
    this.flash(pt, 0.5 + Math.min(4, def.power) * 0.25, zone === 'head' ? 0xffe97a : 0xffe0a0);
  }
  onBlock(ch, attacker, point, def) {
    const pt = point || this._render(ch).setY(ch.pos.y + 1.2);
    this.emit(pt, 12, 'spark', { speed: 5, life: 0.3, size: 0.1 });
    if (this.audio) { this.audio.block(); this.audio.clang(false); }
    this.flash(pt, 0.8);
  }
  onParry(ch, attacker, point) {
    const p = point || this._render(ch).setY(ch.pos.y + 1.3);
    this.emit(p, 26, 'clang', { speed: 7, life: 0.4, size: 0.12, spread: 1.6 }); if (this.audio) this.audio.clang(true); this.flash(p, 2.2, 0xffffff);
  }
  onProp(prop, point) { this.emit(point, 14, 'wood', { speed: 4, life: 0.7, size: 0.16, gravity: 12 }); if (this.audio) this.audio.breakProp(); }
  onDeath(ch) { const p = this._render(ch); p.y += 0.5; this.emit(p, 18, ch.cfg.rig === 'quadruped' ? 'fur' : 'dust', { speed: 3, life: 0.9, size: 0.25, gravity: 3 }); if (this.audio) this.audio.death(!!ch.cfg.beast); }
}

export { Trail };
