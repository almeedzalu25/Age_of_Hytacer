// characterManager.js — entitas karakter (manusia, serigala, werewolf, NPC, pemain): pembuatan, update, spawn deterministik per chunk.
import * as THREE from 'three';
import { CHARACTER_TYPES } from '../../config/characterConfig.js';
import { WORLD } from '../../config/worldConfig.js';
import { buildRig, attachGLB } from './proceduralRig.js';
import { createAnimator } from './proceduralAnimation.js';
import { updateMovement } from './movement.js';
import { Fighter } from '../combat/meleeCombat.js';
import { AIController } from './characterAI.js';

export class Character {
  constructor(id, typeId, cm, opts = {}) {
    const baseCfg = CHARACTER_TYPES[typeId];
    const cfg = opts.colors ? { ...baseCfg, colors: { ...baseCfg.colors, ...opts.colors } } : baseCfg;
    this.id = id; this.typeId = typeId; this.cfg = cfg; this.cm = cm;
    this.rig = buildRig(cfg); this.animator = createAnimator(this.rig);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.extra = new THREE.Vector3();
    this.vy = 0; this.yaw = 0; this.grounded = true; this.speed = 0; this.sprinting = false;
    this.hp = this.maxHp = cfg.hp; this.stamina = this.maxStamina = cfg.stamina;
    this.radius = cfg.radius; this.alive = true; this.team = cfg.team; this.isPlayer = false; this.collides = true;
    this.intent = { mx: 0, mz: 0, sprint: false, walk: false, jump: false, light: false, heavy: false, block: false, dodge: false, sky: false, faceYaw: null };
    this.fighter = new Fighter(this, cm.combat);
    this.ai = null; this.stanceT = 0; this.chunkKey = null; this.spawnId = null; this.deadAt = 0;
    this.isBoss = false; this.isLeader = false; this.xpValue = cfg.xp || 0; this.skillMods = {}; this.displayName = cfg.label;
    this.snareT = 0;
    this.animState = { speed: 0, airborne: false, stance: 0, action: null, wind: 0 };
    this._lastStep = 0; this.landed = 0; this.justJumped = false;
    this.rig.root.traverse(o => { if (o.isMesh) o.frustumCulled = true; });
  }

  syncRender(org) {
    this.rig.root.position.set(this.pos.x - org.x, this.pos.y, this.pos.z - org.z);
    this.rig.root.rotation.y = this.yaw;
  }

  update(dt, ctx) {
    const f = this.fighter;
    f.update(dt);
    updateMovement(this, dt, ctx.world);
    if (this.alive && this.hp < this.maxHp && !this.isPlayer && f.state === 'idle' && this.stanceT <= 0) this.hp = Math.min(this.maxHp, this.hp + 1.5 * dt);
    if (this.alive && this.isPlayer && f.state === 'idle' && this.stanceT <= 0) this.hp = Math.min(this.maxHp, this.hp + (0.4 + (this.skillMods.calmRegen || 0)) * dt);
    this.stanceT = Math.max(0, this.stanceT - dt);
    if (f.state !== 'idle' && f.state !== 'dead') this.stanceT = 3.5;
    const s = this.animState;
    s.speed = this.speed; s.airborne = !this.grounded; s.stance = this.stanceT > 0 ? 1 : 0; s.wind = ctx.wind; s.action = f.animAction();
    const far = ctx.playerDist > 130 && this.alive;
    if (!far) this.animator.update(dt, s);
    this.syncRender(ctx.world.origin);
    if (this.isPlayer && ctx.audio) {
      if (this.justJumped) this.justJumped = false;
      if (this.landed > 3) { ctx.audio.land(); } this.landed = 0;
      const st = Math.floor(this.animator.gait / Math.PI);
      if (st !== this._lastStep) { this._lastStep = st; if (this.grounded && this.speed > 1.2) ctx.audio.step(this.sprinting); }
    }
  }

  dispose(scene) {
    scene.remove(this.rig.root);
    this.rig.root.traverse(o => { if (o.geometry && !o.userData.sharedGeo) { /* geometri rig di-cache & dipakai bersama */ } });
  }
}

export class CharacterManager {
  constructor(scene, world, assets) {
    this.scene = scene; this.world = world; this.assets = assets;
    this.combat = null; this.audio = null;
    this.list = []; this.byId = new Map();
    this.player = null; this.lockTarget = null;
    this.queue = []; this.maxActive = 14; this.windRef = null;
    this.time = 0;
    this.onKill = null;
    this.suppressWildSpawns = false;
  }

  setCombat(c) { this.combat = c; }

  hostileTo(a, b) {
    if (a === b || !a.alive || !b.alive) return false;
    if (a.team === b.team) return false;
    if (a.team === 'player') return b.cfg.hostile || b.team === 'clan' || b.team === 'wild';
    if (b.team === 'player') return a.cfg.hostile;
    return false;
  }

  create(typeId, x, z, opts = {}) {
    if (opts.id && this.byId.has(opts.id)) return this.byId.get(opts.id);
    const id = opts.id || `c${this.time.toFixed(2)}_${this.list.length}`;
    const ch = new Character(id, typeId, this, opts);
    ch.pos.set(x, this.world.groundAt(x, z), z);
    ch.yaw = opts.yaw ?? 0;
    ch.spawnId = opts.spawnId || null; ch.chunkKey = opts.chunkKey || null;
    if (opts.player) { ch.isPlayer = true; ch.team = 'player'; }
    else if (ch.cfg.id !== 'lucan' && !opts.noAI) ch.ai = new AIController(ch, this, opts);
    if (opts.isLeader) ch.isLeader = true;
    if (opts.isBoss) ch.isBoss = true;
    if (opts.displayName) ch.displayName = opts.displayName;
    if (opts.hp) ch.hp = ch.maxHp = opts.hp;
    if (opts.maxPoise) { ch.fighter.maxPoise = ch.fighter.poise = opts.maxPoise; }
    if (opts.xpValue != null) ch.xpValue = opts.xpValue;
    if (opts.scale) ch.rig.root.scale.setScalar(opts.scale);
    this.scene.add(ch.rig.root);
    ch.syncRender(this.world.origin);
    this.list.push(ch); this.byId.set(id, ch);
    if (opts.player) this.player = ch;
    return ch;
  }

  createPlayer(x, z) { return this.create('lucan', x, z, { player: true, id: 'player' }); }

  remove(ch) {
    const i = this.list.indexOf(ch); if (i >= 0) this.list.splice(i, 1);
    this.byId.delete(ch.id); this.scene.remove(ch.rig.root);
    if (this.combat) this.combat.fx.dropTrail(ch.id);
    if (this.lockTarget === ch) this.lockTarget = null;
  }

  clearAll(keepPlayer = true) {
    for (const ch of [...this.list]) if (!(keepPlayer && ch === this.player)) this.remove(ch);
    this.queue.length = 0; this.lockTarget = null;
  }

  // ---------------------------------------------------------------- spawn per chunk (deterministik)
  wildSpawns(chunk) {
    const W = this.world, out = [], { cx, cz } = chunk;
    const size = WORLD.chunkSize, ox = cx * size, oz = cz * size;
    const rng = W.seed.chunkRandom('spawn', cx, cz);
    const roll = rng.next();
    const px = ox + rng.range(12, size - 12), pz = oz + rng.range(12, size - 12);
    const kind = rng.next(), n = rng.int(2, 4);
    const okSpot = (x, z) => {
      const h = W.heightAt(x, z);
      return h > 1.5 && W.terrain.slopeAt(x, z) < 0.45 && !W.structures.inSite(x, z, 14) && Math.hypot(x, z) > 75;
    };
    if (cx === -1 && cz === 2) { // encounter pengantar: sepasang serigala di dekat desa awal
      out.push({ id: 'tut_w0', type: 'wolf', x: -36, z: 150, homeX: -36, homeZ: 150, wander: 8 }, { id: 'tut_w1', type: 'wolf', x: -30, z: 156, homeX: -36, homeZ: 150, wander: 8 });
    }
    if (roll < 0.34 && okSpot(px, pz)) {
      if (kind < 0.72) for (let i = 0; i < n; i++) out.push({ id: `w${cx}_${cz}_${i}`, type: 'wolf', x: px + rng.range(-5, 5), z: pz + rng.range(-5, 5), homeX: px, homeZ: pz, wander: 14, pack: i });
      else if (kind < 0.92) out.push({ id: `w${cx}_${cz}_ww`, type: 'werewolf', x: px, z: pz, homeX: px, homeZ: pz, wander: 10 });
      else { out.push({ id: `w${cx}_${cz}_ww`, type: 'werewolf', x: px, z: pz, homeX: px, homeZ: pz, wander: 10 }, { id: `w${cx}_${cz}_w0`, type: 'wolf', x: px + 3, z: pz + 2, homeX: px, homeZ: pz, wander: 10, pack: 0 }); }
    }
    return out;
  }

  onChunkLoad(chunk) {
    const all = [...chunk.spawns, ...this.wildSpawns(chunk)];
    for (const s of all) {
      if (this.world.isKilled(chunk.key, s.id)) continue;
      this.queue.push({ ...s, chunkKey: chunk.key });
    }
  }

  onChunkUnload(chunk) {
    this.queue = this.queue.filter(q => q.chunkKey !== chunk.key);
    for (const ch of [...this.list]) if (ch.chunkKey === chunk.key && ch !== this.player) this.remove(ch);
  }

  hostileCount() { let n = 0; for (const c of this.list) if (c.alive && c.cfg.hostile) n++; return n; }

  nearestHostile(ch, range) {
    let best = null, bd = range;
    for (const e of this.list) {
      if (!this.hostileTo(ch, e)) continue;
      const d = Math.hypot(e.pos.x - ch.pos.x, e.pos.z - ch.pos.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  toggleLock(player, viewYaw) {
    if (this.lockTarget) { this.lockTarget = null; return null; }
    let best = null, bs = Infinity;
    for (const e of this.list) {
      if (!this.hostileTo(player, e)) continue;
      const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d > 28) continue;
      let diff = Math.abs(((Math.atan2(dx, dz) - viewYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > 1.5) continue;
      const s = d + diff * 6; if (s < bs) { bs = s; best = e; }
    }
    this.lockTarget = best; return best;
  }

  // ---------------------------------------------------------------- update
  update(dt, graphics, wind) {
    this.time += dt;
    this.maxActive = graphics.maxActiveEnemies;
    // spawn bertahap (nonaktifkan spawn liar saat pertarungan boss aktif)
    if (this.queue.length && this.player && !this.suppressWildSpawns) {
      const cap = this.hostileCount() < this.maxActive;
      for (let i = 0; i < this.queue.length && i < 2; i++) {
        const s = this.queue[i];
        const hostile = s.type !== 'villager';
        if (hostile && !cap) continue;
        this.queue.splice(i, 1); i--;
        this.create(s.type, s.x, s.z, { id: s.id, spawnId: s.id, chunkKey: s.chunkKey, yaw: (s.x * 0.37 + s.z * 0.11) % 6.28, home: [s.homeX, s.homeZ], wander: s.wander, pack: s.pack || 0 });
      }
    }
    const p = this.player;
    for (const ch of [...this.list]) {
      const pd = p ? Math.hypot(ch.pos.x - p.pos.x, ch.pos.z - p.pos.z) : 0;
      if (!ch.isPlayer && ch.alive && pd > 160) { ch.syncRender(this.world.origin); continue; }   // simulasi dihentikan jauh dari pemain
      if (ch.ai && ch.alive) ch.ai.update(dt);
      ch.update(dt, { world: this.world, audio: this.audio, wind, playerDist: pd });
      if (!ch.alive && !ch.isPlayer && this.combat && this.combat.time - ch.deadAt > 40) this.remove(ch);
    }
    if (this.lockTarget && (!this.lockTarget.alive || !p || Math.hypot(this.lockTarget.pos.x - p.pos.x, this.lockTarget.pos.z - p.pos.z) > 38)) this.lockTarget = null;
  }
}
