// characterAI.js — AI musuh/NPC: mendekat, menjaga jarak serang, mengitari (strafe/flank), menyerang, bertahan,
// menghindar, bereaksi terhadap serangan, dan memilih aksi berdasarkan kondisi (stamina, hp, jumlah penyerang).
import { ATTACKS, ATTACK_SETS, MASS_COMBO_CONFIG } from '../../config/characterConfig.js';
import { SeededRandom, hashString } from '../world/worldSeed.js';
import { wrapPi } from './movement.js';

export class AIController {
  constructor(ch, cm, opts = {}) {
    this.ch = ch; this.cm = cm;
    this.rng = new SeededRandom(hashString(ch.id));
    this.home = opts.home ? { x: opts.home[0], z: opts.home[1] } : { x: ch.pos.x, z: ch.pos.z };
    this.wanderR = opts.wander || 10;
    this.target = null; this.mode = 'idle'; this.provokedT = 0; this.alertT = 0;
    this.decisionT = this.rng.range(0.2, 1); this.wanderT = this.rng.range(0, 3); this.goal = null;
    this.strafe = this.rng.sign(); this.flank = (opts.pack || 0) * 1.4 + this.rng.range(-0.4, 0.4);
    this.holdT = 0; this.reacted = false; this.reactDelay = 0; this.fleeT = 0; this.threat = null;
    this.growled = false; this.set = ATTACK_SETS[ch.cfg.attackSet];
    this.attackRange = ATTACKS[this.set.light].reach + 0.2;
  }

  provoke(attacker) {
    this.provokedT = 12;
    if (this.ch.cfg.hostile) { if (!this.target) this.target = attacker; }
    else { this.threat = attacker; this.fleeT = 9; }
  }

  onLeaderKilled() {
    if (this.ch.isBoss) return;
    this.moraleBrokenT = 8.0;
    this.mode = 'retreat';
    this.target = null;
  }

  update(dt) {
    const ch = this.ch, cfg = ch.cfg, it = ch.intent, cm = this.cm, p = cm.player;
    it.mx = 0; it.mz = 0; it.sprint = false; it.walk = false; it.block = false; it.faceYaw = null;
    if (!ch.alive) return;
    this.provokedT = Math.max(0, this.provokedT - dt);
    if (!cfg.hostile) return this._civilian(dt, p);
    if (!p || !p.alive) { this.target = null; return this._wander(dt); }
    // Moral hancur (#55): kabur sementara saat pemimpin/alfa tumbang
    if (this.moraleBrokenT > 0) {
      this.moraleBrokenT -= dt;
      const dx = ch.pos.x - p.pos.x, dz = ch.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
      it.mx = dx / l; it.mz = dz / l; it.sprint = true;
      return;
    }
    const night = cm.world.timeIsNight ? 1.2 : 1.0;
    const d = Math.hypot(p.pos.x - ch.pos.x, p.pos.z - ch.pos.z);
    const hd = Math.hypot(ch.pos.x - this.home.x, ch.pos.z - this.home.z);
    if (!this.target && (d < cfg.aggro * night || this.provokedT > 0)) {
      this.target = p; this.growled = false;
    }
    if (this.target && (!this.target.alive || d > cfg.leash * 1.6 || hd > cfg.leash * 1.8)) { this.target = null; this.mode = 'idle'; }
    if (!this.target) return this._wander(dt);
    this._engage(dt, this.target, d);
  }

  // ------------------------------------------------------------------ non-combat
  _wander(dt) {
    const ch = this.ch, it = ch.intent;
    this.wanderT -= dt;
    if (!this.goal || this.wanderT <= 0) {
      this.wanderT = this.rng.range(3, 8);
      if (this.rng.chance(0.55)) { const a = this.rng.range(0, 6.283), r = this.rng.range(0, this.wanderR); this.goal = { x: this.home.x + Math.sin(a) * r, z: this.home.z + Math.cos(a) * r }; }
      else this.goal = null;
    }
    if (this.goal) {
      const dx = this.goal.x - ch.pos.x, dz = this.goal.z - ch.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.2) { it.mx = dx / d; it.mz = dz / d; it.walk = true; } else this.goal = null;
    }
  }

  _civilian(dt, p) {
    const ch = this.ch, it = ch.intent;
    if (p && p.alive) {
      const d = Math.hypot(p.pos.x - ch.pos.x, p.pos.z - ch.pos.z);
      const cm = this.cm; let danger = this.threat && this.threat.alive ? this.threat : null;
      if (!danger) { const h = cm.nearestHostile(ch.team === 'villager' ? p : ch, 0); }
      for (const e of cm.list) if (e.cfg.hostile && e.alive && e.ai && e.ai.target && Math.hypot(e.pos.x - ch.pos.x, e.pos.z - ch.pos.z) < 11) { danger = e; this.fleeT = 3; break; }
      if (this.fleeT > 0 && danger) {
        this.fleeT -= dt;
        const dx = ch.pos.x - danger.pos.x, dz = ch.pos.z - danger.pos.z, l = Math.hypot(dx, dz) || 1;
        it.mx = dx / l; it.mz = dz / l; it.sprint = true; return;
      }
      // menoleh ke pemain saat dekat
      if (d < 4 && d > 0.5) it.faceYaw = Math.atan2(p.pos.x - ch.pos.x, p.pos.z - ch.pos.z);
    }
    this._wander(dt);
  }

  // ------------------------------------------------------------------ combat
  _attackersOn(t) {
    let n = 0;
    for (const e of this.cm.list) if (e !== this.ch && e.alive && e.ai && e.ai.target === t && (e.fighter.state === 'attack' || e.ai.mode === 'attack')) n++;
    return n;
  }

  _engage(dt, t, d) {
    const ch = this.ch, cfg = ch.cfg, it = ch.intent, f = ch.fighter, tf = t.fighter;
    const dx = t.pos.x - ch.pos.x, dz = t.pos.z - ch.pos.z, inv = 1 / Math.max(d, 0.001);
    const ndx = dx * inv, ndz = dz * inv;
    const toT = Math.atan2(dx, dz);
    it.faceYaw = toT;
    ch.stanceT = 3.5;
    if (!this.growled) { this.growled = true; if (this.cm.audio) { cfg.rig === 'quadruped' ? this.cm.audio.growl(false) : (cfg.beast ? this.cm.audio.growl(true) : 0); } }
    const range = this.attackRange + t.radius * 0.5;
    this.decisionT -= dt; this.holdT = Math.max(0, this.holdT - dt); this.reactDelay = Math.max(0, this.reactDelay - dt);

    // ----- bereaksi terhadap serangan lawan
    const threatening = tf.isAttacking && d < ATTACKS[tf.attack.key].reach + 2.4 && tf.attack.phaseIdx <= 2;
    if (threatening && !this.reacted && f.state !== 'hit' && f.state !== 'attack') {
      this.reacted = true; this.reactDelay = this.rng.range(0.1, 0.28);
      const r = this.rng.next();
      const lowSta = ch.stamina < 18;
      if (cfg.blockReduction > 0 && (r < 0.45 || lowSta) && ch.stamina > 6) { this.mode = 'block'; this.holdT = this.rng.range(0.5, 1.0); this.decisionT = this.holdT; }
      else if (r < 0.85 && ch.stamina > cfg.dodge.cost) { this.mode = 'dodge'; this.decisionT = 0.5; this._dodgeNow = true; }
      else this.mode = 'circle';
    }
    if (!tf.isAttacking) this.reacted = false;

    if (this.mode === 'dodge' && this._dodgeNow && this.reactDelay <= 0) {
      this._dodgeNow = false;
      const s = this.strafe; it.mx = -ndz * s; it.mz = ndx * s;     // menyamping terhadap lawan
      if (this.rng.chance(0.35)) { it.mx = -ndx; it.mz = -ndz; }
      it.dodge = true;
    }
    if (this.mode === 'block') {
      it.block = true; it.mx = -ndx * 0.15; it.mz = -ndz * 0.15;
      if (this.holdT <= 0) this.mode = 'idle';
    }

    // ----- keputusan berkala
    if (this.decisionT <= 0 && f.state === 'idle') {
      this.decisionT = this.rng.range(0.25, 0.8) * (cfg.rig === 'quadruped' ? 0.8 : 1);
      const lowHp = ch.hp / ch.maxHp < 0.2;
      const lowSta = ch.stamina < ch.maxStamina * 0.25;
      const maxSim = cfg.rig === 'quadruped' ? MASS_COMBO_CONFIG.maxWolfAttackers : MASS_COMBO_CONFIG.maxSimultaneousAttackers;
      if (cfg.rig === 'quadruped' && lowHp && this.rng.chance(0.5)) this.mode = 'retreat';
      else if (d > range + 0.6) this.mode = d < 9 && this._attackersOn(t) >= maxSim ? 'circle' : 'approach';
      else if (lowSta) { this.mode = this.rng.chance(0.5) ? 'block' : 'circle'; this.holdT = 0.7; if (this.mode === 'circle') this.decisionT = 0.6; }
      else {
        const crowd = this._attackersOn(t) >= maxSim;
        const r = this.rng.next();
        if (crowd || r > 0.78) { this.mode = 'circle'; this.strafe = this.rng.sign(); }
        else this.mode = 'attack';
      }
    }

    // ----- eksekusi mode
    switch (this.mode) {
      case 'approach': {
        let gx = ndx, gz = ndz;
        if (cfg.rig === 'quadruped' && d < 14 && d > range + 1) {      // kawanan mengitari sebelum menerkam
          const a = this.flank + Math.atan2(-dx, -dz);
          const R = range + 1.6, tx = t.pos.x + Math.sin(a) * R - ch.pos.x, tz = t.pos.z + Math.cos(a) * R - ch.pos.z, tl = Math.hypot(tx, tz) || 1;
          gx = tx / tl; gz = tz / tl;
        }
        it.mx = gx; it.mz = gz; it.sprint = d > 9;
        break;
      }
      case 'circle': {
        const R = range + 1.5, rad = (d - R) * 0.35;
        it.mx = -ndz * this.strafe + ndx * rad; it.mz = ndx * this.strafe + ndz * rad; it.walk = true;
        break;
      }
      case 'retreat': it.mx = -ndx; it.mz = -ndz; it.sprint = true; if (d > 18) this.mode = 'circle'; break;
      case 'attack': {
        if (d > range + 0.2) { it.mx = ndx; it.mz = ndz; it.sprint = d > 6; }
        else if (f.state === 'idle' && this.reactDelay <= 0) {
          const heavyOK = ch.stamina > ch.maxStamina * 0.4 && this.rng.chance(cfg.rig === 'quadruped' ? 0.3 : 0.28);
          if (heavyOK) it.heavy = true; else it.light = true;
          this.mode = 'idle'; this.decisionT = this.rng.range(0.15, 0.45);
        }
        break;
      }
      default: {
        // idle dalam pertarungan: dekati pelan / jaga jarak
        if (f.state === 'idle') { if (d > range + 2.5) { it.mx = ndx; it.mz = ndz; } else { it.mx = -ndz * this.strafe * 0.6; it.mz = ndx * this.strafe * 0.6; it.walk = true; } }
      }
    }
    // sambung combo
    if (f.state === 'attack' && f.attack.phaseIdx >= 3 && f.attack.def.next && this.rng.chance(dt * 4)) it.light = true;
    // counter setelah parry/dodge sukses
    if (f.counterTimer > 0 && f.state === 'idle' && d < range + 0.8 && this.rng.chance(dt * 5)) it.light = true;
  }
}
