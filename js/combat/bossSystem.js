// bossSystem.js — kerangka boss raja universal (dipakai seluruh 33 raja):
// fase & transisi, telegraf jelas, poise break opening, batas arena terlihat,
// pembatasan minion, AI berbobot dengan memori anti-pengulangan, save/load aman.
import * as THREE from 'three';
import { getBossForLevel, scaledBossStats } from '../../config/bosses.js';
import { getLevel } from '../../config/levels.js';
import { ATTACKS } from '../../config/characterConfig.js';
import { SeededRandom, hashString } from '../world/worldSeed.js';

const coordX = p => (Array.isArray(p) ? p[0] : p?.x ?? 0);
const coordZ = p => (Array.isArray(p) ? p[1] : p?.z ?? 0);

export class BossSystem {
  constructor(scene, world, cm, combat, audio, hud, missions) {
    this.scene = scene; this.world = world; this.cm = cm; this.combat = combat;
    this.audio = audio; this.hud = hud; this.missions = missions;
    this.active = null;      // { def, ch, level, arenaX, arenaZ, arenaR, phaseIdx, minions, lastKey, repeatCount, breathT, summonedPhases }
    this.arenaRing = null;
    this.rng = new SeededRandom(hashString('HYTACER-BOSS-AI'));
    this.onBossDefeated = null;
    this._buildArenaRing();
  }

  _buildArenaRing() {
    // Bangun annulus (cincin) via BufferGeometry agar tidak bergantung pada RingGeometry (tree-shaken di bundel lama).
    const segs = 48, rIn = 0.95, rOut = 1.0;
    const verts = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      verts.push(c * rIn, 0, s * rIn, c * rOut, 0, s * rOut);
      if (i < segs) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff6b57, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    this.arenaRing = new THREE.Mesh(geo, mat);
    this.arenaRing.visible = false;
    this.scene.add(this.arenaRing);
  }

  spawnBoss(levelNum, opts = {}) {
    const def = getBossForLevel(levelNum);
    const lv = getLevel(levelNum);
    if (!def || !lv) return null;
    if (this.active && this.active.ch && this.active.ch.alive) this.despawn();

    const stats = scaledBossStats(def);
    const ax = opts.x != null ? opts.x : coordX(lv.arena);
    const az = opts.z != null ? opts.z : coordZ(lv.arena);
    // Hapus jasad lama bila raja ini dipanggil ulang (replay) agar selalu hidup & segar
    const bossEntId = `boss_${def.id}`;
    const existing = this.cm.byId.get(bossEntId);
    if (existing) this.cm.remove(existing);
    const ch = this.cm.create(def.archetype || 'warrior', ax, az, {
      id: bossEntId,
      isBoss: true,
      isLeader: true,
      noAI: true,
      displayName: def.name,
      hp: stats.hp,
      maxPoise: stats.poise,
      xpValue: stats.xp,
      scale: def.rig && def.rig.scale ? def.rig.scale : 1.25,
      colors: def.rig && def.rig.colors ? def.rig.colors : null,
      home: [ax, az],
    });
    // Simpan pengali damage terpisah agar tidak memodifikasi cfg bersama
    ch.bossDmgMult = stats.damageMult;
    ch.hp = ch.maxHp = stats.hp;
    ch.fighter.maxPoise = ch.fighter.poise = stats.poise;
    ch.team = 'boss';
    ch.cfg = { ...ch.cfg, damageMult: ch.cfg.damageMult * stats.damageMult, hostile: true, aggro: 99, leash: 999, label: def.name };

    // Tekan spawn liar & reset kunci Serangan Langit untuk fase 1
    this.cm.suppressWildSpawns = true;
    this.combat.resetPhaseSkyLock();

    const arenaR = def.arenaRadius || lv.arenaRadius || 20;
    this.arenaRing.scale.setScalar(arenaR);
    this.world.toRender(ax, this.world.groundAt(ax, az) + 0.25, az, this.arenaRing.position);
    this.arenaRing.visible = true;

    this.active = {
      def, ch, level: levelNum, arenaX: ax, arenaZ: az, arenaR,
      phaseIdx: 0, minions: [], lastKey: null, repeatCount: 0,
      decisionT: 0.6, breathT: 0.4, summonedPhases: new Set(),
      transitionT: 0,
      // State mekanik khas boss (Tahap 4A: Lv.6–11)
      mechanicT: 2.2,
      mechanicCount: 0,
      lastMechanic: null,
      hazards: [],
    };

    if (this.hud) {
      this.hud.dialog(def.name, def.dialogIntro, 5.0);
      this.hud.toast(`BOSS: ${def.name} — ${def.epithet}`, 4.0);
    }
    if (this.audio) this.audio.bossPhase();
    return this.active;
  }

  despawn() {
    if (!this.active) return;
    if (this.active.ch) this.cm.remove(this.active.ch);
    for (const m of this.active.minions) if (m.alive) this.cm.remove(m);
    this.active = null;
    this.arenaRing.visible = false;
    this.cm.suppressWildSpawns = false;
  }

  // Dipanggil dari luar (mis. saat load game di tengah pertarungan boss)
  serialize() {
    if (!this.active || !this.active.ch || !this.active.ch.alive) return null;
    const b = this.active;
    return {
      level: b.level,
      hp: b.ch.hp,
      phaseIdx: b.phaseIdx,
      x: b.ch.pos.x,
      z: b.ch.pos.z,
      arenaX: b.arenaX,
      arenaZ: b.arenaZ,
      summonedPhases: [...b.summonedPhases],
      mechanicT: b.mechanicT,
      mechanicCount: b.mechanicCount,
    };
  }

  restore(data) {
    if (!data) return;
    const b = this.spawnBoss(data.level, { x: data.x, z: data.z });
    if (!b) return;
    b.ch.hp = Math.max(1, Math.min(b.ch.maxHp, data.hp || b.ch.maxHp));
    b.phaseIdx = Math.min(b.def.phases.length - 1, data.phaseIdx || 0);
    b.arenaX = data.arenaX ?? b.arenaX;
    b.arenaZ = data.arenaZ ?? b.arenaZ;
    if (Array.isArray(data.summonedPhases)) b.summonedPhases = new Set(data.summonedPhases);
    if (data.mechanicT != null) b.mechanicT = Math.max(0.2, data.mechanicT);
    if (data.mechanicCount != null) b.mechanicCount = data.mechanicCount;
  }

  getHudState() {
    if (!this.active || !this.active.ch || !this.active.ch.alive) return null;
    const b = this.active, ch = b.ch;
    return {
      name: b.def.name,
      epithet: b.def.epithet,
      level: b.level,
      hp: ch.hp,
      maxHp: ch.maxHp,
      poise: ch.fighter.poise,
      maxPoise: ch.fighter.maxPoise,
      poiseBroken: ch.fighter.poiseBrokenT > 0,
      phaseIdx: b.phaseIdx,
      phases: b.def.phases.length,
      phaseLabel: b.def.phases[b.phaseIdx]?.label || '',
      thresholds: b.def.phases.map(p => p.threshold),
      mechanic: b.def.mechanic,
      mechanicCount: b.mechanicCount,
    };
  }

  // Trigger mekanik khas berdasarkan def.mechanic (dapat dipanggil otomatis atau uji headless)
  triggerMechanic(player) {
    const b = this.active;
    if (!b || !b.ch || !b.ch.alive || !player) return false;
    const mech = b.def.mechanic;
    const cfg = b.def.mechanicConfig || {};
    const phaseIdx = b.phaseIdx;
    const p2 = phaseIdx >= 1;
    const p3 = phaseIdx >= 2;
    const ch = b.ch;
    const fx = this.combat && this.combat.fx;

    if (mech === 'avalanche_boulders') {
      const count = p2 ? (cfg.phase2Count || 4) : (cfg.count || 2);
      const radius = cfg.radius || 3.4;
      const delay = cfg.delay || 1.05;
      const dmg = Math.round((cfg.damage || 18) * (ch.bossDmgMult || 1));
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.5 : (1.5 + this.rng.next() * 6.5);
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 5.5, color: 0xff6b57, label: 'Longsoran' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xff7b66);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('AWAS! Longsoran batu menuju posisimu!', 2.0);
      return true;
    }

    if (mech === 'crystal_shards') {
      const count = p2 ? (cfg.phase2ShardCount || 5) : (cfg.shardCount || 3);
      const spread = cfg.spreadRad || 0.52;
      const dmg = Math.round((cfg.damage || 16) * (ch.bossDmgMult || 1));
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.8, poiseDmg: 20, dmg: 16 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2 * spread;
        const a = baseAng + off;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(a), dirZ: Math.cos(a), speed: 18, color: 0x62f0ff, radius: 0.24, dmg });
        }
      }
      if (fx) fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.6, 5.2, 0.45, 0x62f0ff);
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Semburan pecahan kristal!', 1.8);
      return true;
    }

    if (mech === 'seismic_shockwave') {
      const rIn = cfg.innerRadius || 5.5;
      const rOut = cfg.outerRadius || 11.5;
      const band = cfg.bandWidth || 2.2;
      const delay = cfg.delay || 0.9;
      const gap = cfg.waveGap || 0.55;
      const dmg = Math.round((cfg.damage || 20) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rIn, band, t: delay, dmg, knock: 7.2, color: 0xf39c12, label: 'Gelombang Seismik I' });
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rOut, band, t: delay + gap, dmg, knock: 7.2, color: 0xff6b35, label: 'Gelombang Seismik II' });
      if (fx) {
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rIn, delay, 0xf39c12);
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, rIn, rOut, delay + gap, 0xff6b35);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Gelombang seismik ganda!', 2.0);
      return true;
    }

    if (mech === 'blizzard_gust') {
      const force = p2 ? (cfg.phase2PushForce || 19.0) : (cfg.pushForce || 14.5);
      const count = cfg.shardCount || 3;
      const dmg = Math.round((cfg.damage || 14) * (ch.bossDmgMult || 1));
      // Dorong pemain menjauh dari pusat badai (boss) kecuali saat i-frame guling/sky
      if (player.fighter && !player.fighter.iframes) {
        let dx = player.pos.x - ch.pos.x, dz = player.pos.z - ch.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        dx /= d; dz /= d;
        player.extra.x += dx * force * 0.55;
        player.extra.z += dz * force * 0.55;
      }
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.8, poiseDmg: 18, dmg: 14 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.7;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: 15, color: 0xcbeeff, radius: 0.25, dmg });
        }
      }
      if (fx) fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.8, 12.0, 0.65, 0xbfdfff);
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Hembusan badai putih!', 1.8);
      return true;
    }

    if (mech === 'thorn_snare') {
      const radius = cfg.radius || 3.6;
      const delay = cfg.delay || 0.95;
      const snare = cfg.snareDuration || 1.6;
      const dmg = Math.round((cfg.damage || 18) * (ch.bossDmgMult || 1));
      const hy = this.world.groundAt(player.pos.x, player.pos.z);
      b.hazards.push({ kind: 'snare', x: player.pos.x, y: hy, z: player.pos.z, r: radius, t: delay, dmg, snare, knock: 2.2, color: 0x7ae582, label: 'Akar Duri' });
      if (fx) fx.spawnRing(player.pos.x, hy, player.pos.z, 0.5, radius, delay, 0x7ae582);
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Akar duri muncul di bawah kakimu!', 1.9);
      return true;
    }

    if (mech === 'temple_guardian_trials') {
      const dmg = Math.round((cfg.damage || 22) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      if (p3) {
        // Fase 3: gelombang seismik ganda + dorongan energi kuil
        const rIn = cfg.innerRadius || 5.8, rOut = cfg.outerRadius || 12.2, band = cfg.bandWidth || 2.4;
        const delay = cfg.delay || 0.9, gap = cfg.waveGap || 0.55;
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rIn, band, t: delay, dmg, knock: 7.5, color: 0xf6d365, label: 'Murka Kuil I' });
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rOut, band, t: delay + gap, dmg, knock: 7.5, color: 0xff6b57, label: 'Murka Kuil II' });
        if (fx) {
          fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rIn, delay, 0xf6d365);
          fx.spawnRing(ch.pos.x, cy, ch.pos.z, rIn, rOut, delay + gap, 0xff6b57);
        }
        if (player.fighter && !player.fighter.iframes) {
          let dx = player.pos.x - ch.pos.x, dz = player.pos.z - ch.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          player.extra.x += (dx / d) * 6.5; player.extra.z += (dz / d) * 6.5;
        }
        if (this.hud) this.hud.toast('UJIAN III: Murka Penjaga Kuil!', 2.2);
      } else {
        // Fase 1 & 2: pilar energi emas bertelegraf di sekitar pemain
        const count = p2 ? 3 : 2;
        const radius = cfg.radius || 4.0;
        const delay = cfg.delay || 0.9;
        for (let i = 0; i < count; i++) {
          const ang = this.rng.next() * Math.PI * 2;
          const dist = i === 0 ? 0.3 : (3.0 + this.rng.next() * 4.5);
          const hx = player.pos.x + Math.cos(ang) * dist;
          const hz = player.pos.z + Math.sin(ang) * dist;
          const hy = this.world.groundAt(hx, hz);
          b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 5.8, color: 0xf6d365, label: 'Pilar Kuil' });
          if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xf6d365);
        }
        if (this.hud) this.hud.toast(p2 ? 'UJIAN II: Pilar & Pengawal Kuil!' : 'UJIAN I: Pilar Gerbang Kuil!', 2.0);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      return true;
    }

    // ==================== MEKANIK BABAK II (LV.12–22) [PROPOSAL] ====================
    if (mech === 'stampede_charge') {
      const count = p2 ? (cfg.phase2Count || 5) : (cfg.count || 3);
      const radius = cfg.radius || 3.1;
      const baseDelay = cfg.delay || 0.85;
      const stagger = cfg.stagger || 0.25;
      const dmg = Math.round((cfg.damage || 17) * (ch.bossDmgMult || 1));
      const ang = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const dx = Math.sin(ang), dz = Math.cos(ang);
      for (let i = 0; i < count; i++) {
        const dist = (i - Math.floor(count / 2)) * 3.6;
        const hx = player.pos.x + dx * dist;
        const hz = player.pos.z + dz * dist;
        const hy = this.world.groundAt(hx, hz);
        const delay = baseDelay + i * stagger;
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 5.5, color: 0xf4c95d, label: 'Derap Kawanan' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xf4c95d);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Serbuan kawanan meluncur di jalurmu!', 1.9);
      return true;
    }

    if (mech === 'tax_guard_rally') {
      const radius = cfg.radius || 3.6;
      const delay = cfg.delay || 0.95;
      const dmg = Math.round((cfg.damage || 18) * (ch.bossDmgMult || 1));
      const hy = this.world.groundAt(player.pos.x, player.pos.z);
      b.hazards.push({ kind: 'circle', x: player.pos.x, y: hy, z: player.pos.z, r: radius, t: delay, dmg, knock: 5.0, color: 0xe6b85c, label: 'Lonceng Upeti' });
      if (fx) fx.spawnRing(player.pos.x, hy, player.pos.z, 0.5, radius, delay, 0xe6b85c);
      if (p2) {
        const rr = cfg.ringRadius || 6.2;
        const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rr, band: 2.2, t: delay + 0.35, dmg, knock: 6.2, color: 0xd63031, label: 'Titah Darah' });
        if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rr, delay + 0.35, 0xd63031);
      }
      if (b.minions.filter(m => m.alive).length < (b.def.minionCap || 3)) {
        this._spawnMinions(b, { type: 'warrior', count: 1, maxActive: b.def.minionCap || 3 });
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Lonceng upeti memanggil pengawal!', 1.9);
      return true;
    }

    if (mech === 'bridge_sweep_wave') {
      const rIn = cfg.innerRadius || 5.2, rOut = cfg.outerRadius || 10.8, band = cfg.bandWidth || 2.2;
      const delay = cfg.delay || 0.9, gap = cfg.waveGap || 0.52;
      const dmg = Math.round((cfg.damage || 19) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rIn, band, t: delay, dmg, knock: 6.8, color: 0x6dd5fa, label: 'Arus I' });
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rOut, band, t: delay + gap, dmg, knock: 6.8, color: 0x2980b9, label: 'Arus II' });
      if (fx) {
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.7, rIn, delay, 0x6dd5fa);
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, rIn, rOut, delay + gap, 0x2980b9);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Gelombang sungai ganda menerjang jembatan!', 2.0);
      return true;
    }

    if (mech === 'mire_pool_snare') {
      const count = p2 ? (cfg.phase2Count || 3) : (cfg.count || 2);
      const radius = cfg.radius || 3.7;
      const delay = cfg.delay || 0.95;
      const snare = cfg.snareDuration || 1.7;
      const dmg = Math.round((cfg.damage || 18) * (ch.bossDmgMult || 1));
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.2 : (2.8 + this.rng.next() * 4.5);
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        b.hazards.push({ kind: 'snare', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, snare, knock: 2.0, color: 0x9be564, label: 'Kolam Lumpur' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0x9be564);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Kolam lumpur hisap mendidih di dekatmu!', 1.9);
      return true;
    }

    if (mech === 'cannon_barrage') {
      const count = p2 ? (cfg.phase2Count || 5) : (cfg.count || 3);
      const radius = cfg.radius || 3.2;
      const baseDelay = cfg.delay || 0.95;
      const stagger = cfg.stagger || 0.28;
      const dmg = Math.round((cfg.damage || 19) * (ch.bossDmgMult || 1));
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.4 : (1.8 + this.rng.next() * 5.8);
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        const delay = baseDelay + i * stagger;
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 6.2, color: 0xff9f43, label: 'Meriam Dermaga' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xff9f43);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Rentetan meriam dermaga ditembakkan!', 2.0);
      return true;
    }

    if (mech === 'anchor_pull_volley') {
      const pull = cfg.pullForce || 13.5;
      const count = p2 ? (cfg.phase2ShardCount || 5) : (cfg.shardCount || 3);
      const dmg = Math.round((cfg.damage || 17) * (ch.bossDmgMult || 1));
      // Tarik pemain ke arah boss bila tidak i-frame guling/sky
      if (player.fighter && !player.fighter.iframes) {
        let dx = ch.pos.x - player.pos.x, dz = ch.pos.z - player.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d > 2.2) {
          player.extra.x += (dx / d) * pull * 0.55;
          player.extra.z += (dz / d) * pull * 0.55;
        }
      }
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.8, poiseDmg: 20, dmg: 17 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.85;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: 17.5, color: 0xf6b93b, radius: 0.25, dmg });
        }
      }
      if (fx) fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.8, 9.5, 0.5, 0xf6b93b);
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Rantai jangkar menarikmu!', 1.9);
      return true;
    }

    if (mech === 'reef_dart_fan') {
      const count = p2 ? (cfg.phase2ShardCount || 6) : (cfg.shardCount || 4);
      const spread = cfg.spreadRad || 0.44;
      const speed = cfg.speed || 21;
      const dmg = Math.round((cfg.damage || 15) * (ch.bossDmgMult || 1));
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.4, poiseDmg: 18, dmg: 15 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2 * spread;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed, color: 0x48dbfb, radius: 0.20, dmg });
        }
      }
      if (fx) fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.5, 4.5, 0.38, 0x48dbfb);
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Kipas duri karang melesat cepat!', 1.7);
      return true;
    }

    if (mech === 'shadow_ambush_blink') {
      const dist = cfg.blinkDist || 5.2;
      const count = p2 ? (cfg.phase2ShardCount || 4) : (cfg.shardCount || 3);
      const dmg = Math.round((cfg.damage || 17) * (ch.bossDmgMult || 1));
      // Pindah ke sisi samping/belakang pemain sambil tetap berada di dalam radius arena
      const backAng = player.yaw + Math.PI + (this.rng.next() - 0.5) * 1.1;
      let nx = player.pos.x + Math.sin(backAng) * dist;
      let nz = player.pos.z + Math.cos(backAng) * dist;
      const adx = nx - b.arenaX, adz = nz - b.arenaZ, ad = Math.hypot(adx, adz);
      if (ad > b.arenaR - 1.5) {
        nx = b.arenaX + (adx / ad) * (b.arenaR - 1.5);
        nz = b.arenaZ + (adz / ad) * (b.arenaR - 1.5);
      }
      if (fx) fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.4, 2.8, 0.32, 0xc77dff);
      ch.pos.set(nx, this.world.groundAt(nx, nz), nz);
      ch.yaw = Math.atan2(player.pos.x - nx, player.pos.z - nz);
      if (fx) fx.spawnRing(nx, ch.pos.y, nz, 0.4, 3.2, 0.38, 0xc77dff);
      const baseAng = ch.yaw;
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.5, poiseDmg: 18, dmg: 17 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.72;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: 19, color: 0xc77dff, radius: 0.21, dmg });
        }
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Saudagar Bayangan melangkah ke belakangmu!', 1.9);
      return true;
    }

    if (mech === 'fort_shield_salvo') {
      const rr = cfg.ringRadius || 6.4, band = cfg.bandWidth || 2.3;
      const count = p2 ? (cfg.phase2Count || 3) : (cfg.count || 2);
      const radius = cfg.radius || 3.3, delay = cfg.delay || 0.9;
      const dmg = Math.round((cfg.damage || 20) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rr, band, t: delay, dmg, knock: 6.8, color: 0xee5253, label: 'Gelombang Benteng' });
      if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rr, delay, 0xee5253);
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.3 : (2.6 + this.rng.next() * 4.5);
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay + 0.3 + i * 0.2, dmg, knock: 5.8, color: 0xff9f43, label: 'Mortir Benteng' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay + 0.3 + i * 0.2, 0xff9f43);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Formasi benteng & mortir ditembakkan!', 2.0);
      return true;
    }

    if (mech === 'elder_pack_howl') {
      const rr = cfg.ringRadius || 7.5, band = cfg.bandWidth || 2.4;
      const delay = cfg.delay || 0.9, push = cfg.pushForce || 11.5;
      const dmg = Math.round((cfg.damage || 19) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rr, band, t: delay, dmg, knock: 6.5, color: 0xffeaa7, label: 'Lolongan Purba' });
      if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rr, delay, 0xffeaa7);
      if (player.fighter && !player.fighter.iframes) {
        let dx = player.pos.x - ch.pos.x, dz = player.pos.z - ch.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        player.extra.x += (dx / d) * push * 0.45;
        player.extra.z += (dz / d) * push * 0.45;
      }
      if (p2) {
        const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
        const count = cfg.shardCount || 3;
        const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.5, poiseDmg: 18, dmg: 16 };
        for (let i = 0; i < count; i++) {
          const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.65;
          if (this.combat && this.combat.spawnProjectile) {
            this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: 18, color: 0xffeaa7, radius: 0.24, dmg });
          }
        }
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Lolongan Tetua Serigala mengguncang kabut!', 2.0);
      return true;
    }

    if (mech === 'black_knight_gauntlet') {
      const dmg = Math.round((cfg.damage || 22) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      if (p3) {
        const rIn = cfg.innerRadius || 5.8, rOut = cfg.outerRadius || 12.0, band = cfg.bandWidth || 2.4;
        const delay = cfg.delay || 0.88, gap = cfg.waveGap || 0.52;
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rIn, band, t: delay, dmg, knock: 7.5, color: 0xff4757, label: 'Sumpah Hitam I' });
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rOut, band, t: delay + gap, dmg, knock: 7.5, color: 0x8e44ad, label: 'Sumpah Hitam II' });
        if (fx) {
          fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rIn, delay, 0xff4757);
          fx.spawnRing(ch.pos.x, cy, ch.pos.z, rIn, rOut, delay + gap, 0x8e44ad);
        }
        const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
        const count = cfg.shardCount || 4;
        const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.8, poiseDmg: 22, dmg: 18 };
        for (let i = 0; i < count; i++) {
          const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.78;
          if (this.combat && this.combat.spawnProjectile) {
            this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: 19.5, color: 0xff4757, radius: 0.24, dmg: Math.round(dmg * 0.8) });
          }
        }
        if (this.hud) this.hud.toast('UJIAN III: Sumpah Ksatria Terakhir!', 2.2);
      } else {
        const count = p2 ? 3 : 2;
        const radius = cfg.radius || 3.8, delay = cfg.delay || 0.88;
        if (p2 && player.fighter && !player.fighter.iframes) {
          let dx = ch.pos.x - player.pos.x, dz = ch.pos.z - player.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d > 2.4) {
            player.extra.x += (dx / d) * (cfg.pullForce || 10.5) * 0.45;
            player.extra.z += (dz / d) * (cfg.pullForce || 10.5) * 0.45;
          }
        }
        for (let i = 0; i < count; i++) {
          const ang = this.rng.next() * Math.PI * 2;
          const dist = i === 0 ? 0.3 : (2.8 + this.rng.next() * 4.5);
          const hx = player.pos.x + Math.cos(ang) * dist;
          const hz = player.pos.z + Math.sin(ang) * dist;
          const hy = this.world.groundAt(hx, hz);
          b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 6.0, color: 0xff4757, label: 'Pilar Besi Hitam' });
          if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xff4757);
        }
        if (this.hud) this.hud.toast(p2 ? 'UJIAN II: Legiun & Tarikan Gelap!' : 'UJIAN I: Pilar Besi Hitam!', 2.0);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      return true;
    }

    // ==================== MEKANIK BABAK III (LV.23–33) [PROPOSAL] ====================
    if (mech === 'gale_dive_feathers') {
      const push = cfg.pushForce || 14.0;
      const count = p2 ? (cfg.phase2ShardCount || 6) : (cfg.shardCount || 4);
      const speed = cfg.speed || 20;
      const dmg = Math.round((cfg.damage || 18) * (ch.bossDmgMult || 1));
      if (player.fighter && !player.fighter.iframes) {
        let dx = player.pos.x - ch.pos.x, dz = player.pos.z - ch.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        player.extra.x += (dx / d) * push * 0.5;
        player.extra.z += (dz / d) * push * 0.5;
      }
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.6, poiseDmg: 20, dmg: 18 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.9;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed, color: 0x74b9ff, radius: 0.22, dmg });
        }
      }
      if (fx) fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.7, 10.5, 0.55, 0x74b9ff);
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Hembusan sayap & bulu perak Elang Gunung!', 1.9);
      return true;
    }

    if (mech === 'chasm_tremor_push') {
      const rr = cfg.ringRadius || 6.4, band = cfg.bandWidth || 2.3, delay = cfg.delay || 0.9;
      const push = cfg.pushForce || 15.5;
      const dmg = Math.round((cfg.damage || 20) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rr, band, t: delay, dmg, knock: 7.5, color: 0xa29bfe, label: 'Guncangan Jurang' });
      if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rr, delay, 0xa29bfe);
      if (player.fighter && !player.fighter.iframes) {
        let dx = player.pos.x - ch.pos.x, dz = player.pos.z - ch.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        player.extra.x += (dx / d) * push * 0.55;
        player.extra.z += (dz / d) * push * 0.55;
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Guncangan mendorongmu ke tepi jurang!', 1.9);
      return true;
    }

    if (mech === 'forge_magma_slag') {
      const count = p2 ? (cfg.phase2Count || 5) : (cfg.count || 3);
      const radius = cfg.radius || 3.4, baseDelay = cfg.delay || 0.9, stagger = cfg.stagger || 0.24;
      const dmg = Math.round((cfg.damage || 21) * (ch.bossDmgMult || 1));
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.3 : (2.0 + this.rng.next() * 5.6);
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        const delay = baseDelay + i * stagger;
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 6.0, color: 0xff6b35, label: 'Lelehan Bara' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xff6b35);
      }
      if (p2) {
        const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
        const rr = cfg.ringRadius || 6.8;
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rr, band: 2.3, t: baseDelay + 0.35, dmg, knock: 6.8, color: 0xff3b2f, label: 'Cincin Magma' });
        if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rr, baseDelay + 0.35, 0xff3b2f);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Lelehan bara meletus dari lantai!', 1.9);
      return true;
    }

    if (mech === 'ancient_quake_pillars') {
      const rIn = cfg.innerRadius || 5.4, rOut = cfg.outerRadius || 11.4, band = cfg.bandWidth || 2.3;
      const delay = cfg.delay || 0.92, gap = cfg.waveGap || 0.54;
      const count = cfg.count || 2, radius = cfg.radius || 3.6;
      const dmg = Math.round((cfg.damage || 22) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rIn, band, t: delay, dmg, knock: 7.5, color: 0x55efc4, label: 'Gempa Kuno I' });
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rOut, band, t: delay + gap, dmg, knock: 7.5, color: 0x00b894, label: 'Gempa Kuno II' });
      if (fx) {
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rIn, delay, 0x55efc4);
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, rIn, rOut, delay + gap, 0x00b894);
      }
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.3 : 3.8;
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay + 0.25, dmg, knock: 6.2, color: 0x81ecec, label: 'Pilar Batu' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay + 0.25, 0x81ecec);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Gempa kuno & pilar batu mengguncang arena!', 2.0);
      return true;
    }

    if (mech === 'abyss_shadow_snare') {
      const dist = cfg.blinkDist || 5.0, radius = cfg.radius || 3.6, delay = cfg.delay || 0.9, snare = cfg.snareDuration || 1.75;
      const dmg = Math.round((cfg.damage || 20) * (ch.bossDmgMult || 1));
      const backAng = player.yaw + Math.PI + (this.rng.next() - 0.5) * 0.9;
      let nx = player.pos.x + Math.sin(backAng) * dist;
      let nz = player.pos.z + Math.cos(backAng) * dist;
      const adx = nx - b.arenaX, adz = nz - b.arenaZ, ad = Math.hypot(adx, adz);
      if (ad > b.arenaR - 1.5) {
        nx = b.arenaX + (adx / ad) * (b.arenaR - 1.5);
        nz = b.arenaZ + (adz / ad) * (b.arenaR - 1.5);
      }
      if (fx) fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.4, 2.8, 0.3, 0x9b59b6);
      ch.pos.set(nx, this.world.groundAt(nx, nz), nz);
      ch.yaw = Math.atan2(player.pos.x - nx, player.pos.z - nz);
      const hy = this.world.groundAt(player.pos.x, player.pos.z);
      b.hazards.push({ kind: 'snare', x: player.pos.x, y: hy, z: player.pos.z, r: radius, t: delay, dmg, snare, knock: 2.2, color: 0x9b59b6, label: 'Jerat Kegelapan' });
      if (fx) fx.spawnRing(player.pos.x, hy, player.pos.z, 0.5, radius, delay, 0x9b59b6);
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Jerat kegelapan muncul dari bayangan!', 1.9);
      return true;
    }

    if (mech === 'warlord_siege_command') {
      const count = p2 ? (cfg.phase2Count || 4) : (cfg.count || 3);
      const radius = cfg.radius || 3.4, delay = cfg.delay || 0.9;
      const dmg = Math.round((cfg.damage || 21) * (ch.bossDmgMult || 1));
      if (b.minions.filter(m => m.alive).length < (b.def.minionCap || 3)) {
        this._spawnMinions(b, { type: 'warrior', count: 1, maxActive: b.def.minionCap || 3 });
      }
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.3 : (2.4 + this.rng.next() * 5.0);
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay + i * 0.18, dmg, knock: 6.0, color: 0xf1c40f, label: 'Gempuran Kepung' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay + i * 0.18, 0xf1c40f);
      }
      if (p2) {
        const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
        const rr = cfg.ringRadius || 6.8;
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rr, band: 2.3, t: delay + 0.35, dmg, knock: 6.8, color: 0xe74c3c, label: 'Komando Perang' });
        if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rr, delay + 0.35, 0xe74c3c);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Komando pengepungan Panglima Perang!', 2.0);
      return true;
    }

    if (mech === 'cinder_ring_storm') {
      const rr = cfg.ringRadius || 7.2, band = cfg.bandWidth || 2.4, delay = cfg.delay || 0.9;
      const count = p2 ? (cfg.phase2ShardCount || 6) : (cfg.shardCount || 4);
      const speed = cfg.speed || 19.5;
      const dmg = Math.round((cfg.damage || 20) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rr, band, t: delay, dmg, knock: 6.8, color: 0xff7f50, label: 'Cincin Abu' });
      if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rr, delay, 0xff7f50);
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.6, poiseDmg: 20, dmg: 19 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 1.0;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed, color: 0xff7f50, radius: 0.24, dmg });
        }
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Badai cincin abu & bara menyala!', 1.9);
      return true;
    }

    if (mech === 'twin_blade_crossfire') {
      const count = p2 ? (cfg.phase2ShardCount || 6) : (cfg.shardCount || 4);
      const pCount = cfg.count || 2, radius = cfg.radius || 3.3, delay = cfg.delay || 0.9, speed = cfg.speed || 20;
      const dmg = Math.round((cfg.damage || 21) * (ch.bossDmgMult || 1));
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.6, poiseDmg: 20, dmg: 19 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.95;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed, color: 0xf6d365, radius: 0.23, dmg });
        }
      }
      for (let i = 0; i < pCount; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.3 : 3.6;
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 5.8, color: 0xf6d365, label: 'Tebasan Silang' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xf6d365);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Formasi silang Pengawal Kerajaan!', 1.9);
      return true;
    }

    if (mech === 'eclipse_curse_pull') {
      const pull = cfg.pullForce || 14.5, radius = cfg.radius || 3.8, delay = cfg.delay || 0.9, snare = cfg.snareDuration || 1.65;
      const count = cfg.shardCount || 4;
      const dmg = Math.round((cfg.damage || 21) * (ch.bossDmgMult || 1));
      if (player.fighter && !player.fighter.iframes) {
        let dx = ch.pos.x - player.pos.x, dz = ch.pos.z - player.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d > 2.2) {
          player.extra.x += (dx / d) * pull * 0.52;
          player.extra.z += (dz / d) * pull * 0.52;
        }
      }
      const hy = this.world.groundAt(player.pos.x, player.pos.z);
      b.hazards.push({ kind: 'snare', x: player.pos.x, y: hy, z: player.pos.z, r: radius, t: delay, dmg, snare, knock: 2.0, color: 0xe056fd, label: 'Kutukan Gerhana' });
      if (fx) fx.spawnRing(player.pos.x, hy, player.pos.z, 0.5, radius, delay, 0xe056fd);
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.6, poiseDmg: 20, dmg: 18 };
      for (let i = 0; i < count; i++) {
        const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.85;
        if (this.combat && this.combat.spawnProjectile) {
          this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: 18.5, color: 0xe056fd, radius: 0.23, dmg });
        }
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Tarikan gerhana & kutukan Aula Istana!', 2.0);
      return true;
    }

    if (mech === 'sovereign_decree_waves') {
      const rIn = cfg.innerRadius || 5.8, rOut = cfg.outerRadius || 12.2, band = cfg.bandWidth || 2.4;
      const delay = cfg.delay || 0.88, gap = cfg.waveGap || 0.52;
      const count = cfg.count || 2, radius = cfg.radius || 3.6, sCount = cfg.shardCount || 4;
      const dmg = Math.round((cfg.damage || 23) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rIn, band, t: delay, dmg, knock: 7.4, color: 0xffd700, label: 'Kedaulatan I' });
      b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rOut, band, t: delay + gap, dmg, knock: 7.4, color: 0xff9f43, label: 'Kedaulatan II' });
      if (fx) {
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rIn, delay, 0xffd700);
        fx.spawnRing(ch.pos.x, cy, ch.pos.z, rIn, rOut, delay + gap, 0xff9f43);
      }
      for (let i = 0; i < count; i++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = i === 0 ? 0.3 : 3.8;
        const hx = player.pos.x + Math.cos(ang) * dist;
        const hz = player.pos.z + Math.sin(ang) * dist;
        const hy = this.world.groundAt(hx, hz);
        b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay + 0.2, dmg, knock: 6.0, color: 0xffd700, label: 'Pilar Kedaulatan' });
        if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay + 0.2, 0xffd700);
      }
      if (p2) {
        const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
        const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.6, poiseDmg: 22, dmg: 20 };
        for (let i = 0; i < sCount; i++) {
          const off = sCount === 1 ? 0 : (i / (sCount - 1) - 0.5) * 0.82;
          if (this.combat && this.combat.spawnProjectile) {
            this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: 19.5, color: 0xffd700, radius: 0.24, dmg });
          }
        }
      }
      b.mechanicCount++; b.lastMechanic = mech;
      if (this.hud) this.hud.toast('Titah kedaulatan Singgasana!', 2.0);
      return true;
    }

    if (mech === 'final_king_trilogy') {
      const dmg = Math.round((cfg.damage || 24) * (ch.bossDmgMult || 1));
      const cy = this.world.groundAt(ch.pos.x, ch.pos.z);
      const baseAng = Math.atan2(player.pos.x - ch.pos.x, player.pos.z - ch.pos.z);
      const shotDef = ATTACKS.bossShot || { power: 2, knock: 2.8, poiseDmg: 24, dmg: 20 };
      if (p3) {
        // Fase III — Ujian Serangan Langit: gelombang seismik ganda + pilar + kipas 5 proyektil mahkota
        const rIn = cfg.innerRadius || 6.0, rOut = cfg.outerRadius || 12.8, band = cfg.bandWidth || 2.5;
        const delay = cfg.delay || 0.86, gap = cfg.waveGap || 0.50;
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rIn, band, t: delay, dmg, knock: 8.0, color: 0x7fd4ff, label: 'Langit Retak I' });
        b.hazards.push({ kind: 'ring', x: ch.pos.x, y: cy, z: ch.pos.z, r: rOut, band, t: delay + gap, dmg, knock: 8.0, color: 0xffd700, label: 'Langit Retak II' });
        if (fx) {
          fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, rIn, delay, 0x7fd4ff);
          fx.spawnRing(ch.pos.x, cy, ch.pos.z, rIn, rOut, delay + gap, 0xffd700);
        }
        const count = cfg.count || 3, radius = cfg.radius || 3.8;
        for (let i = 0; i < count; i++) {
          const ang = this.rng.next() * Math.PI * 2;
          const dist = i === 0 ? 0.2 : (3.0 + this.rng.next() * 4.5);
          const hx = player.pos.x + Math.cos(ang) * dist;
          const hz = player.pos.z + Math.sin(ang) * dist;
          const hy = this.world.groundAt(hx, hz);
          b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay + 0.25, dmg, knock: 6.5, color: 0x9be8ff, label: 'Pilar Puncak' });
          if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay + 0.25, 0x9be8ff);
        }
        const sCount = cfg.shardCount || 5;
        for (let i = 0; i < sCount; i++) {
          const off = sCount === 1 ? 0 : (i / (sCount - 1) - 0.5) * 0.92;
          if (this.combat && this.combat.spawnProjectile) {
            this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: cfg.speed || 20.5, color: 0x7fd4ff, radius: 0.25, dmg: Math.round(dmg * 0.85) });
          }
        }
        if (this.hud) this.hud.toast('FASE III: Ujian Serangan Langit!', 2.3);
      } else if (p2) {
        // Fase II — Ujian Kombo Massal: pilar emas + pengawal
        const count = cfg.count || 3, radius = cfg.radius || 3.8, delay = cfg.delay || 0.86;
        for (let i = 0; i < count; i++) {
          const ang = this.rng.next() * Math.PI * 2;
          const dist = i === 0 ? 0.3 : (2.8 + this.rng.next() * 4.8);
          const hx = player.pos.x + Math.cos(ang) * dist;
          const hz = player.pos.z + Math.sin(ang) * dist;
          const hy = this.world.groundAt(hx, hz);
          b.hazards.push({ kind: 'circle', x: hx, y: hy, z: hz, r: radius, t: delay, dmg, knock: 6.2, color: 0xffd700, label: 'Pilar Legiun' });
          if (fx) fx.spawnRing(hx, hy, hz, 0.5, radius, delay, 0xffd700);
        }
        if (this.hud) this.hud.toast('FASE II: Ujian Kombo Massal!', 2.1);
      } else {
        // Fase I — Ujian Guling: kipas cepat proyektil perak + hembusan angin
        const sCount = cfg.shardCount || 5;
        for (let i = 0; i < sCount; i++) {
          const off = sCount === 1 ? 0 : (i / (sCount - 1) - 0.5) * 0.85;
          if (this.combat && this.combat.spawnProjectile) {
            this.combat.spawnProjectile(ch, shotDef, { dirX: Math.sin(baseAng + off), dirZ: Math.cos(baseAng + off), speed: cfg.speed || 20.5, color: 0xe6f4ff, radius: 0.24, dmg: Math.round(dmg * 0.8) });
          }
        }
        if (player.fighter && !player.fighter.iframes) {
          let dx = player.pos.x - ch.pos.x, dz = player.pos.z - ch.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          player.extra.x += (dx / d) * (cfg.pushForce || 13.0) * 0.45;
          player.extra.z += (dz / d) * (cfg.pushForce || 13.0) * 0.45;
        }
        if (fx) fx.spawnRing(ch.pos.x, cy, ch.pos.z, 0.8, 11.0, 0.55, 0x7fd4ff);
        if (this.hud) this.hud.toast('FASE I: Ujian Guling Puncak!', 2.0);
      }
      b.mechanicCount++; b.lastMechanic = mech;
      return true;
    }

    return false;
  }

  _updateHazards(b, dt, player) {
    if (!b.hazards.length) return;
    const fx = this.combat && this.combat.fx;
    for (let i = b.hazards.length - 1; i >= 0; i--) {
      const h = b.hazards[i];
      h.t -= dt;
      if (h.t > 0) continue;
      b.hazards.splice(i, 1);
      if (fx) fx.spawnRing(h.x, h.y, h.z, Math.max(0.4, h.r - 1.2), h.r + 0.8, 0.32, h.color || 0xff6b57);
      if (!player || !player.alive || !player.fighter) continue;
      const d = Math.hypot(player.pos.x - h.x, player.pos.z - h.z);
      const hit = h.kind === 'ring' ? Math.abs(d - h.r) <= (h.band || 2.2) : d <= h.r;
      if (!hit) continue;
      let dx = player.pos.x - h.x, dz = player.pos.z - h.z;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const def = { power: 2, knock: h.knock || 4.0, unblockable: true, unrollable: false, aoe: true };
      const res = player.fighter.receiveHit({
        attacker: b.ch, def, dirX: dx, dirZ: dz, damage: h.dmg, poiseDamage: 24, point: null, backstab: false, zone: 'torso', angle: 'hazard',
      });
      if (h.kind === 'snare' && res.result === 'hit') {
        player.snareT = Math.max(player.snareT || 0, h.snare || 1.6);
        if (this.hud) this.hud.toast('Terjepit akar duri!', 1.4);
      }
    }
  }

  _pickAttack(b, phase) {
    const list = phase.attacks || [{ key: 'bossSweep', w: 1 }];
    // Anti-pengulangan: tolak serangan yang sama bila sudah dipakai 2 kali berturut-turut
    const pool = list.filter(a => !(a.key === b.lastKey && b.repeatCount >= 2));
    const finalPool = pool.length ? pool : list;
    let total = 0; for (const a of finalPool) total += (a.w || 1);
    let r = this.rng.next() * total;
    let picked = finalPool[0].key;
    for (const a of finalPool) { r -= (a.w || 1); if (r <= 0) { picked = a.key; break; } }
    if (picked === b.lastKey) b.repeatCount++; else { b.lastKey = picked; b.repeatCount = 1; }
    return picked;
  }

  _spawnMinions(b, spec) {
    if (!spec) return;
    b.minions = b.minions.filter(m => m.alive);
    const cap = Math.min(b.def.minionCap || 3, spec.maxActive || 3);
    const need = Math.min(spec.count || 1, Math.max(0, cap - b.minions.length));
    for (let i = 0; i < need; i++) {
      const a = (i / Math.max(1, need)) * Math.PI * 2 + b.phaseIdx;
      const mx = b.ch.pos.x + Math.cos(a) * 5.5;
      const mz = b.ch.pos.z + Math.sin(a) * 5.5;
      const m = this.cm.create(spec.type || 'wolf', mx, mz, {
        home: [b.arenaX, b.arenaZ],
        wander: b.arenaR - 2,
      });
      b.minions.push(m);
    }
    if (need > 0 && this.hud) this.hud.toast(`${b.def.name} memanggil ${need} bala bantuan!`, 2.5);
  }

  update(dt, player) {
    if (!this.active) return;
    const b = this.active, ch = b.ch, f = ch.fighter;
    if (!ch.alive) {
      this._finishBoss(b);
      return;
    }
    // Selaraskan posisi visual cincin arena dengan floating origin
    this.world.toRender(b.arenaX, this.world.groundAt(b.arenaX, b.arenaZ) + 0.25, b.arenaZ, this.arenaRing.position);
    this.arenaRing.visible = true;

    // Jaga agar boss tetap di dalam arena
    const adx = ch.pos.x - b.arenaX, adz = ch.pos.z - b.arenaZ, ad = Math.hypot(adx, adz);
    if (ad > b.arenaR) {
      ch.pos.x = b.arenaX + (adx / ad) * b.arenaR;
      ch.pos.z = b.arenaZ + (adz / ad) * b.arenaR;
    }

    // Cek transisi fase
    const hpRatio = ch.hp / ch.maxHp;
    const nextIdx = b.phaseIdx + 1;
    if (nextIdx < b.def.phases.length && hpRatio <= b.def.phases[nextIdx].threshold) {
      b.phaseIdx = nextIdx;
      b.transitionT = 1.1;
      this.combat.resetPhaseSkyLock(); // Serangan Langit bisa dipakai 1x lagi di fase baru
      const phase = b.def.phases[nextIdx];
      this.combat.fx.spawnRing(ch.pos.x, ch.pos.y, ch.pos.z, 0.8, 9.0, 0.7, 0xff5a45);
      if (this.audio) this.audio.bossPhase();
      if (this.hud && phase.line) this.hud.dialog(b.def.name, phase.line, 4.0);
      if (phase.summon && !b.summonedPhases.has(nextIdx)) {
        b.summonedPhases.add(nextIdx);
        this._spawnMinions(b, phase.summon);
      }
      // Picu mekanik khas seketika saat memasuki fase baru untuk Lv.6–11
      if (b.def.mechanicConfig && player && player.alive) {
        this.triggerMechanic(player);
        b.mechanicT = Math.max(1.8, (b.def.mechanicConfig.phase2Interval || b.def.mechanicConfig.interval || 4.0) * 0.8);
      }
      return;
    }

    // Perbarui hazard tertunda (longsoran, gelombang seismik, akar duri, pilar kuil)
    this._updateHazards(b, dt, player);

    // Fase 1 summon bila ada
    if (b.phaseIdx === 0 && b.def.phases[0].summon && !b.summonedPhases.has(0) && hpRatio < 0.92) {
      b.summonedPhases.add(0);
      this._spawnMinions(b, b.def.phases[0].summon);
    }

    if (b.transitionT > 0) {
      b.transitionT -= dt;
      ch.intent.mx = 0; ch.intent.mz = 0;
      return;
    }

    if (!player || !player.alive) {
      ch.intent.mx = 0; ch.intent.mz = 0;
      return;
    }

    // Jalankan jadwal mekanik khas boss (Lv.6–11)
    const mc = b.def.mechanicConfig;
    if (mc) {
      b.mechanicT -= dt;
      if (b.mechanicT <= 0) {
        this.triggerMechanic(player);
        b.mechanicT = b.phaseIdx >= 2 ? (mc.phase3Interval || 2.8)
          : b.phaseIdx >= 1 ? (mc.phase2Interval || 3.4)
          : (mc.interval || 4.8);
      }
    }

    // AI Boss dengan jeda napas yang adil
    const it = ch.intent;
    it.mx = 0; it.mz = 0; it.sprint = false; it.walk = false; it.block = false;
    const dx = player.pos.x - ch.pos.x, dz = player.pos.z - ch.pos.z, d = Math.hypot(dx, dz) || 0.001;
    it.faceYaw = Math.atan2(dx, dz);
    ch.stanceT = 3.5;
    b.breathT = Math.max(0, b.breathT - dt);
    b.decisionT = Math.max(0, b.decisionT - dt);

    if (f.state !== 'idle' || f.poiseBrokenT > 0) return;
    if (b.breathT > 0) {
      // mengitari pelan saat jeda napas
      it.mx = -dz / d * 0.5; it.mz = dx / d * 0.5; it.walk = true;
      return;
    }
    const phase = b.def.phases[b.phaseIdx];
    if (d > 4.2) {
      it.mx = dx / d; it.mz = dz / d; it.sprint = d > 9;
      if (b.decisionT <= 0 && d < 14 && phase.attacks.some(a => a.key === 'bossShot' || a.key === 'bossRush')) {
        const key = this._pickAttack(b, phase);
        if (key === 'bossShot' || key === 'bossRush') {
          ch.fighter._startAttack(key);
          b.breathT = 0.85; b.decisionT = 1.6;
        }
      }
    } else if (b.decisionT <= 0) {
      const key = this._pickAttack(b, phase);
      ch.fighter._startAttack(key);
      b.breathT = 0.72;
      b.decisionT = 1.25;
    }
  }

  _finishBoss(b) {
    this.arenaRing.visible = false;
    this.cm.suppressWildSpawns = false;
    if (this.missions) {
      this.missions.onEvent('defeatBoss', { bossId: b.def.id });
      if (b.def.clue) this.missions.addClue(b.def.clue);
    }
    if (this.hud) {
      this.hud.dialog(b.def.name, b.def.dialogDefeat, 5.5);
      this.hud.toast(`RAJA TUMBANG: ${b.def.name}!`, 4.5);
    }
    if (this.audio) this.audio.questComplete();
    const defeated = b.def;
    this.active = null;
    if (this.onBossDefeated) this.onBossDefeated(defeated);
  }
}
