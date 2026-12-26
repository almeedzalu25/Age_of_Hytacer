// combatManager.js — koordinator pertarungan: hit sweep, proyektil, hit-stop, slow-mo,
// meter kombo massal & kill chain, meter & cooldown Serangan Langit, camera shake, event ke HUD/misi/boss.
import * as THREE from 'three';
import { HitDetection } from './hitDetection.js';
import { DamageSystem } from './damageSystem.js';
import { ReactionSystem } from './reactionSystem.js';
import { CombatEffects } from './combatEffects.js';
import { COMBAT, ROLL_CONFIG, MASS_COMBO_CONFIG, SKY_ATTACK_CONFIG, ATTACKS } from '../../config/characterConfig.js';
import { wrapPi } from '../character/movement.js';

class Emitter {
  constructor() { this.m = new Map(); }
  on(n, f) { if (!this.m.has(n)) this.m.set(n, []); this.m.get(n).push(f); }
  emit(n, ...a) { const l = this.m.get(n); if (l) for (const f of l) f(...a); }
}

export class CombatManager {
  constructor(scene, world, characters, audio) {
    this.scene = scene; this.world = world; this.cm = characters; this.audio = audio;
    this.events = new Emitter();
    this.damage = new DamageSystem();
    this.reaction = new ReactionSystem();
    this.detection = new HitDetection(world, characters);
    this.fx = new CombatEffects(scene, audio, world);
    this.camFx = null;
    this.time = 0; this.hitStopT = 0;
    this.slowMoT = 0; this.slowMoScale = 1;
    this._out = { hits: [], props: [] };
    this.kills = 0;
    // Meter kombo massal (Mode 3.2)
    this.comboMeter = 0;
    this.comboDecayT = 0;
    this.killChain = 0;
    this.killChainT = 0;
    // Meter Serangan Langit (Mode 3.3) — TIDAK terisi dari pasif
    this.skyMeter = 0;
    this.skyCooldown = 0;
    this.skyUsedThisPhase = false;
    // Proyektil sederhana (panah/es/dll untuk guling menghindar)
    this.projectiles = [];
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3();
    this.inCombat = false;
    this.onXpGain = null;
  }

  get timeScale() {
    if (this.hitStopT > 0) return COMBAT.hitStopScale;
    if (this.slowMoT > 0) return this.slowMoScale;
    return 1;
  }
  get skyReady() {
    return this.skyMeter >= SKY_ATTACK_CONFIG.maxMeter && this.skyCooldown <= 0 && !this.skyUsedThisPhase;
  }
  get skyCooldownMax() {
    const p = this.cm.player;
    const mod = p && p.skillMods ? (p.skillMods.skyCooldownAdd || 0) : 0;
    return Math.max(25, SKY_ATTACK_CONFIG.cooldown + mod);
  }
  hitStop(d) { this.hitStopT = Math.max(this.hitStopT, d); }
  setSlowMo(dur, scale) { this.slowMoT = Math.max(this.slowMoT, dur); this.slowMoScale = scale; }
  setWorld(world) { this.world = world; this.detection.world = world; this.fx.setWorld(world); }

  comboRegenBonus() {
    return Math.min(MASS_COMBO_CONFIG.maxRegenBonus, this.comboMeter * MASS_COMBO_CONFIG.regenBonusPerHit);
  }
  resetPhaseSkyLock() { this.skyUsedThisPhase = false; }

  addSkyMeter(amount) {
    const p = this.cm.player;
    const mult = p && p.skillMods ? (1 + (p.skillMods.skyGainMult || 0)) : 1;
    this.skyMeter = Math.min(SKY_ATTACK_CONFIG.maxMeter, this.skyMeter + amount * mult);
  }
  canTriggerSky(ch) {
    return ch.isPlayer && this.skyReady;
  }

  countHostilesNear(ch, range) {
    let n = 0;
    for (const e of this.cm.list) {
      if (e === ch || !e.alive || !this.cm.hostileTo(ch, e)) continue;
      if (Math.hypot(e.pos.x - ch.pos.x, e.pos.z - ch.pos.z) <= range) n++;
    }
    return n;
  }
  findPoiseBrokenNear(ch, range) {
    for (const e of this.cm.list) {
      if (e === ch || !e.alive || !this.cm.hostileTo(ch, e) || !e.fighter || e.fighter.poiseBrokenT <= 0) continue;
      if (Math.hypot(e.pos.x - ch.pos.x, e.pos.z - ch.pos.z) <= range) return e;
    }
    return null;
  }

  pickSkyTarget(ch) {
    let best = this.cm.lockTarget;
    if (!best || !best.alive) {
      let bd = 14;
      for (const e of this.cm.list) {
        if (!e.alive || !this.cm.hostileTo(ch, e)) continue;
        const d = Math.hypot(e.pos.x - ch.pos.x, e.pos.z - ch.pos.z);
        if (d < bd) { bd = d; best = e; }
      }
    }
    if (best) return { x: best.pos.x, z: best.pos.z };
    const dist = 5.5;
    return { x: ch.pos.x + Math.sin(ch.yaw) * dist, z: ch.pos.z + Math.cos(ch.yaw) * dist };
  }

  onPerfectRoll(ch, attacker) {
    this.setSlowMo(ROLL_CONFIG.perfectSlowMo, ROLL_CONFIG.perfectSlowScale);
    this.addSkyMeter(SKY_ATTACK_CONFIG.gainPerfectRoll);
    if (this.camFx) this.camFx.kick(5);
    this.fx.onPerfectRoll(ch);
    this.events.emit('perfectRoll', ch, attacker);
  }

  onSkyStart(ch, sky) {
    this.skyMeter = 0;
    this.skyCooldown = this.skyCooldownMax;
    this.skyUsedThisPhase = true;
    this.fx.onSkyPrep(ch);
    this.events.emit('skyStart', ch, sky);
  }

  onSkyInterrupted(ch) {
    this.skyMeter = Math.max(0, SKY_ATTACK_CONFIG.maxMeter - SKY_ATTACK_CONFIG.interruptMeterLoss);
    this.skyCooldown = Math.min(this.skyCooldown, 12);
    this.skyUsedThisPhase = false;
    this.fx.hideSkyMarker();
    this.events.emit('skyInterrupted', ch);
  }

  executeSkyImpact(ch, tx, ty, tz) {
    const S = SKY_ATTACK_CONFIG;
    this.hitStop(S.hitstop);
    this._shake(S.shake, true, ch);
    this.fx.onSkyImpact(tx, ty, tz, S.radius);
    const def = ATTACKS.skyDive;
    let hits = 0;
    for (const v of [...this.cm.list]) {
      if (v === ch || !v.alive || !this.cm.hostileTo(ch, v)) continue;
      const dx = v.pos.x - tx, dz = v.pos.z - tz, d = Math.hypot(dx, dz);
      if (d > S.radius + v.radius) continue;
      const inv = 1 / Math.max(0.01, d);
      const ndx = d > 0.05 ? dx * inv : Math.sin(ch.yaw);
      const ndz = d > 0.05 ? dz * inv : Math.cos(ch.yaw);
      const pt = this.world.toRender(v.pos.x, v.pos.y + 1.0, v.pos.z, new THREE.Vector3());
      const calc = this.damage.compute(ch, def, v, ndx, ndz, pt, { comboCount: this.comboMeter });
      const res = v.fighter.receiveHit({
        attacker: ch, def, dirX: ndx, dirZ: ndz,
        damage: calc.damage, poiseDamage: calc.poiseDamage, point: pt,
        backstab: false, zone: 'torso', angle: 'sky',
      });
      if (v.ai) v.ai.provoke(ch);
      if (res.result === 'hit' || res.result === 'killed') hits++;
      this.events.emit('hit', { attacker: ch, victim: v, result: res.result, damage: res.damage, def, backstab: false, zone: 'torso', sky: true });
    }
    this.events.emit('skyImpact', ch, hits, { x: tx, y: ty, z: tz });
  }

  // Proyektil untuk serangan jarak jauh boss/musuh
  spawnProjectile(ch, def, opts = {}) {
    const speed = opts.speed || def.projectileSpeed || 16;
    let dx, dz;
    if (opts.dirX != null && opts.dirZ != null) {
      dx = opts.dirX; dz = opts.dirZ;
    } else {
      const tx = opts.tx != null ? opts.tx : (ch.ai && ch.ai.target ? ch.ai.target.pos.x : ch.pos.x + Math.sin(ch.yaw) * 10);
      const tz = opts.tz != null ? opts.tz : (ch.ai && ch.ai.target ? ch.ai.target.pos.z : ch.pos.z + Math.cos(ch.yaw) * 10);
      dx = tx - ch.pos.x; dz = tz - ch.pos.z;
    }
    const l = Math.hypot(dx, dz) || 1;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(opts.radius || 0.22, 8, 6),
      new THREE.MeshBasicMaterial({ color: opts.color != null ? opts.color : 0xff9a52 })
    );
    const pr = {
      owner: ch, def: opts.dmg != null ? { ...def, dmg: opts.dmg } : def,
      x: ch.pos.x + (dx / l) * 0.9, y: ch.pos.y + 1.25, z: ch.pos.z + (dz / l) * 0.9,
      vx: (dx / l) * speed, vz: (dz / l) * speed, life: opts.life || 2.8, mesh, hit: false,
    };
    this.world.toRender(pr.x, pr.y, pr.z, mesh.position);
    this.scene.add(mesh);
    this.projectiles.push(pr);
    return pr;
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt; pr.z += pr.vz * dt;
      this.world.toRender(pr.x, pr.y, pr.z, pr.mesh.position);
      let done = pr.life <= 0 || pr.hit;
      if (!done) {
        for (const v of this.cm.list) {
          if (v === pr.owner || !v.alive || !this.cm.hostileTo(pr.owner, v)) continue;
          const d = Math.hypot(v.pos.x - pr.x, v.pos.z - pr.z);
          if (d < v.radius + 0.45) {
            const sp = Math.hypot(pr.vx, pr.vz) || 1;
            const dx = pr.vx / sp, dz = pr.vz / sp;
            const calc = this.damage.compute(pr.owner, pr.def, v, dx, dz, pr.mesh.position);
            const res = v.fighter.receiveHit({
              attacker: pr.owner, def: pr.def, dirX: dx, dirZ: dz,
              damage: calc.damage, poiseDamage: calc.poiseDamage, point: pr.mesh.position.clone(),
              backstab: false, zone: 'torso', angle: 'front',
            });
            this.events.emit('hit', { attacker: pr.owner, victim: v, result: res.result, damage: res.damage, def: pr.def, backstab: false });
            done = true; break;
          }
        }
      }
      if (done) {
        this.scene.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        pr.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  update(dt, rawDt, screenH) {
    this.time += dt;
    this.hitStopT = Math.max(0, this.hitStopT - rawDt);
    this.slowMoT = Math.max(0, this.slowMoT - rawDt);
    if (this.slowMoT <= 0) this.slowMoScale = 1;
    this.skyCooldown = Math.max(0, this.skyCooldown - rawDt);

    // Decay kombo & kill chain
    if (this.comboMeter > 0) {
      this.comboDecayT -= rawDt;
      if (this.comboDecayT <= 0) { this.comboMeter = 0; this.killChain = 0; }
    }
    if (this.killChainT > 0) {
      this.killChainT -= rawDt;
      if (this.killChainT <= 0) this.killChain = 0;
    }

    this._updateProjectiles(dt);

    // jejak senjata
    const a = this._v, b = this._w;
    let hostileEngaged = false;
    for (const ch of this.cm.list) {
      if (ch.alive && ch.ai && ch.ai.target && ch.ai.target.isPlayer) hostileEngaged = true;
      const f = ch.fighter, rig = ch.rig;
      if (!rig.weaponTip) continue;
      const on = (f.state === 'attack' && f.attack.phaseIdx >= 1 && f.attack.phaseIdx <= 4 || f.state === 'sky') && ch.alive;
      let t = this.fx.trails.get(ch.id);
      if (on && !t) t = this.fx.trailFor(ch);
      if (!t) continue;
      t.active = on;
      if (on) {
        rig.weaponBase.getWorldPosition(a); rig.weaponTip.getWorldPosition(b); a.lerp(b, 0.55); t.push(a, b);
      }
    }
    this.inCombat = hostileEngaged;
    this.fx.update(dt, screenH, rawDt);
  }

  _shake(amount, involvesPlayer, ch) {
    if (!this.camFx) return;
    if (!involvesPlayer) {
      const p = this.cm.player; if (!p) return;
      const d = Math.hypot(ch.pos.x - p.pos.x, ch.pos.z - p.pos.z);
      amount *= Math.max(0, 1 - d / 22) * 0.5;
    }
    if (amount > 0.01) this.camFx.shake(amount);
  }

  sweep(ch, attack) {
    const out = this.detection.sweep(ch, attack, this._out);
    const def = attack.def;
    for (const { victim, point } of out.hits) {
      let dx = victim.pos.x - ch.pos.x, dz = victim.pos.z - ch.pos.z;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const calc = this.damage.compute(ch, def, victim, dx, dz, point, { comboCount: this.comboMeter });
      const res = victim.fighter.receiveHit({
        attacker: ch, def, dirX: dx, dirZ: dz,
        damage: calc.damage, poiseDamage: calc.poiseDamage, point,
        backstab: calc.backstab, zone: calc.zone, angle: calc.angle,
      });
      const player = ch.isPlayer || victim.isPlayer;
      if (res.result === 'hit' || res.result === 'killed') {
        attack.connected = true;
        if (ch.isPlayer) {
          this.comboMeter = Math.min(MASS_COMBO_CONFIG.maxCombo, this.comboMeter + 1);
          this.comboDecayT = MASS_COMBO_CONFIG.comboDecayTime;
          if (this.comboMeter >= 3) this.addSkyMeter(SKY_ATTACK_CONFIG.gainComboHit);
        }
        if (victim.isPlayer) {
          this.comboMeter = Math.max(0, this.comboMeter - 4);
          this.killChain = 0;
        }
        if (player) this.hitStop(def.hitstop * (res.result === 'killed' ? 1.4 : 1));
        this._shake(def.shake * (victim.isPlayer ? 1.1 : 1), player, ch);
        if (victim.ai) victim.ai.provoke(ch);
      } else if (res.result === 'blocked') {
        if (player) this.hitStop(0.04); this._shake(0.15, player, ch);
        ch.extra.x -= dx * 2.2; ch.extra.z -= dz * 2.2;
        if (victim.ai) victim.ai.provoke(ch);
      } else if (res.result === 'parried') {
        if (player) this.hitStop(0.11); this._shake(0.32, player, ch);
      }
      this.events.emit('hit', {
        attacker: ch, victim, result: res.result, damage: res.damage,
        def, backstab: calc.backstab, zone: calc.zone, zoneLabel: calc.zoneLabel,
        angle: calc.angle, brokePoise: !!res.brokePoise, combo: this.comboMeter,
      });
    }
    for (const { prop, point } of out.props) {
      if (this.world.destroyProp(prop)) {
        this.fx.onProp(prop, point);
        if (ch.isPlayer) this.hitStop(0.03);
        this.events.emit('propDestroyed', prop, ch);
      }
    }
  }

  // arah hadap saat menyerang + auto target-switch dalam kerucut gerak (Mode 3.2)
  pickAttackFacing(ch, def) {
    if (ch.ai && ch.ai.target) { const t = ch.ai.target; return Math.atan2(t.pos.x - ch.pos.x, t.pos.z - ch.pos.z); }
    let base = ch.intent.faceYaw != null ? ch.intent.faceYaw : (Math.hypot(ch.intent.mx, ch.intent.mz) > 0.1 ? Math.atan2(ch.intent.mx, ch.intent.mz) : ch.yaw);
    if (ch.isPlayer) {
      let best = null, bd = Infinity;
      const lt = this.cm.lockTarget;
      const range = Math.max(def.reach + 2.4, MASS_COMBO_CONFIG.autoTargetRange);
      for (const e of this.cm.list) {
        if (!e.alive || !this.cm.hostileTo(ch, e)) continue;
        const dx = e.pos.x - ch.pos.x, dz = e.pos.z - ch.pos.z, d = Math.hypot(dx, dz);
        if (d > range) continue;
        const ang = Math.atan2(dx, dz), diff = Math.abs(wrapPi(ang - base));
        if (diff > MASS_COMBO_CONFIG.autoTargetCone) continue;
        const score = d + diff * 1.4 - (e === lt ? 2.5 : 0);
        if (score < bd) { bd = score; best = ang; }
      }
      if (best != null) return best;
    }
    return base;
  }

  onDeath(ch, killer) {
    this.fx.onDeath(ch);
    if (ch.spawnId && ch.chunkKey) this.world.markKilled(ch.chunkKey, ch.spawnId);
    if (killer && killer.isPlayer) {
      this.kills++;
      this.killChain++;
      this.killChainT = MASS_COMBO_CONFIG.killChainWindow;
      const strong = !!(ch.cfg.strong || ch.isLeader || ch.isBoss);
      this.addSkyMeter(strong ? SKY_ATTACK_CONFIG.gainStrongKill : SKY_ATTACK_CONFIG.gainNormalKill);
      const baseXp = ch.xpValue || ch.cfg.xp || 20;
      const chainMult = 1 + Math.max(0, this.killChain - 1) * MASS_COMBO_CONFIG.killChainXpBonus;
      const xp = Math.round(baseXp * chainMult);
      if (this.killChain >= 2) this.fx.onKillChain(ch, this.killChain);
      if (this.onXpGain) this.onXpGain(xp, ch, this.killChain);
    }
    // Gelombang 1 #55: Moral musuh — kabur saat pemimpin/alfa tewas
    if (ch.isLeader) {
      for (const e of this.cm.list) {
        if (e.alive && e !== ch && e.team === ch.team && e.ai && Math.hypot(e.pos.x - ch.pos.x, e.pos.z - ch.pos.z) < 28) {
          e.ai.onLeaderKilled();
        }
      }
    }
    ch.deadAt = this.time;
    this.events.emit('death', ch, killer, this.killChain);
  }
}
