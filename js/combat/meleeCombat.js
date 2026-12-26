// meleeCombat.js — mesin keadaan pertarungan per karakter (Fighter):
// - Serangan 6 fase, combo fokus & kombo massal (3+ musuh -> sweep), finisher beragam
// - Guling menghindar (roll) penuh: backstep/roll/long-roll, middle 60% i-frames, escalating cost,
//   2-roll cooldown, perfect roll (slow-mo + stamina restore + counter), roll attack cancel
// - Poise bar terlihat & jendela finisher/Sky opening
// - Serangan Langit (sky_prep -> sky_leap -> sky_hover -> sky_dive -> sky_impact -> exhausted)
// - Indikator telegraf serangan musuh (normal / unblockable / grab)
import * as THREE from 'three';
import { ATTACKS, ATTACK_SETS, COMBAT, ROLL_CONFIG, MASS_COMBO_CONFIG, SKY_ATTACK_CONFIG } from '../../config/characterConfig.js';

const PH = ['anticipation', 'windup', 'execute', 'impact', 'follow', 'recovery'];
const SPEED_MUL = [0.55, 0.3, 0.15, 0.1, 0.22, 0.55];
const TURN_MUL = [1.4, 0.9, 0.12, 0.1, 0.3, 0.7];

export class Fighter {
  constructor(ch, combat) {
    this.ch = ch; this.combat = combat;
    this.set = ATTACK_SETS[ch.cfg.attackSet];
    this.state = 'idle';
    this.attack = null; this.comboTimer = 0; this.comboKey = null; this.comboCount = 0;
    this.counterTimer = 0; this.staminaDelay = 0; this.reactGrace = 0;
    this.buffer = { type: null, t: 0 }; this.dodgeBuf = 0;
    this.block = { t: 0, flash: 0 }; this.parry = { t: 0, dur: 0.26 };
    this.dodge = {
      t: 0, dur: 0.42, dirX: 0, dirZ: 1, speed: 0,
      iframeStart: 0.08, iframeEnd: 0.32, kind: 'roll', // 'roll' | 'long' | 'backstep'
      perfectTriggered: false,
    };
    this.rollChain = 0; this.rollChainT = 0; this.rollCooldown = 0;
    this.hit = { kind: 'stagger', t: 0, dur: 0.3, dirX: 0, dirZ: 0, strength: 1 };
    this.dodgeVel = new THREE.Vector3();
    this.canMove = true; this.canJump = true; this.speedMul = 1; this.turnMul = 1; this.lungeSpeed = 0; this.faceOverride = null;
    this.lastAttacker = null; this.lastHitT = -99;
    this.attackYaw = null;
    // Poise bar (Gelombang 1 #7)
    this.maxPoise = ch.cfg.maxPoise || 60;
    this.poise = this.maxPoise;
    this.poiseBrokenT = 0;
    this.poiseRegenDelay = 0;
    // Serangan Langit (Mode 3.3)
    this.sky = {
      phase: null, t: 0, startY: 0, apexY: 0, targetX: 0, targetY: 0, targetZ: 0,
      startX: 0, startZ: 0, impacted: false,
    };
    this.exhaustT = 0;
    this._dwx = 0; this._dwz = 1;
    this._shotFired = false;
  }

  get isAttacking() { return this.state === 'attack'; }
  get isSkyAttacking() { return this.state === 'sky'; }
  get isRolling() { return this.state === 'dodge'; }
  get isExhausted() { return this.exhaustT > 0; }
  get iframes() {
    if (this.state === 'sky') return this.sky.phase === 'leap' || this.sky.phase === 'hover' || this.sky.phase === 'dive';
    if (this.state !== 'dodge') return false;
    return this.dodge.t >= this.dodge.iframeStart && this.dodge.t <= this.dodge.iframeEnd;
  }
  get isBlocking() { return this.state === 'block'; }
  get canBlock() { return this.ch.cfg.blockReduction > 0; }
  get attackPhase() { return this.attack ? PH[this.attack.phaseIdx] : null; }
  get hitActive() { return this.state === 'attack' && (this.attack.phaseIdx === 2 || this.attack.phaseIdx === 3); }
  get isTelegraphing() {
    return this.state === 'attack' && (this.attack.phaseIdx === 0 || this.attack.phaseIdx === 1);
  }
  get telegraphInfo() {
    if (!this.isTelegraphing) return null;
    const def = this.attack.def;
    return {
      unblockable: !!def.unblockable,
      unrollable: !!def.unrollable,
      isGrab: !!def.isGrab,
      isArea: !!(def.aoe || def.aoeRadius),
      progress: Math.min(1, this.attack.elapsed / Math.max(0.01, this.attack.cum[1])),
    };
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    const ch = this.ch, it = ch.intent, cfg = ch.cfg;
    this.canMove = true; this.canJump = true; this.speedMul = 1; this.turnMul = 1; this.lungeSpeed = 0; this.faceOverride = null;
    this.staminaDelay = Math.max(0, this.staminaDelay - dt);
    this.counterTimer = Math.max(0, this.counterTimer - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.reactGrace = Math.max(0, this.reactGrace - dt);
    this.buffer.t -= dt; if (this.buffer.t <= 0) this.buffer.type = null;
    this.dodgeBuf = Math.max(0, this.dodgeBuf - dt);
    this.block.flash = Math.max(0, this.block.flash - dt * 4);
    this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    this.rollChainT = Math.max(0, this.rollChainT - dt);
    if (this.rollChainT <= 0) this.rollChain = 0;
    this.exhaustT = Math.max(0, this.exhaustT - dt);
    this.poiseRegenDelay = Math.max(0, this.poiseRegenDelay - dt);
    if (this.poiseBrokenT > 0) {
      this.poiseBrokenT = Math.max(0, this.poiseBrokenT - dt);
      if (this.poiseBrokenT <= 0) this.poise = this.maxPoise;
    } else if (this.poiseRegenDelay <= 0 && this.poise < this.maxPoise) {
      this.poise = Math.min(this.maxPoise, this.poise + this.maxPoise * 0.22 * dt);
    }
    if (this.comboTimer <= 0) { this.comboKey = null; this.comboCount = 0; }

    if (it.light) { this.buffer.type = 'light'; this.buffer.t = 0.34; it.light = false; }
    if (it.heavy) { this.buffer.type = 'heavy'; this.buffer.t = 0.34; it.heavy = false; }
    if (it.dodge) { this.dodgeBuf = 0.24; it.dodge = false; }
    if (it.sky) {
      it.sky = false;
      if (ch.isPlayer && this.state !== 'dead' && this.state !== 'sky' && this.exhaustT <= 0) {
        if (this.combat.canTriggerSky(ch)) this._startSkyAttack();
      }
    }

    if (this.state === 'dead') { this.canMove = false; this.canJump = false; this.hit.t += dt; return; }

    switch (this.state) {
      case 'idle': this._idle(dt); break;
      case 'block': this._block(dt); break;
      case 'attack': this._attack(dt); break;
      case 'dodge': this._dodge(dt); break;
      case 'parry': this._parry(dt); break;
      case 'hit': this._hit(dt); break;
      case 'sky': this._sky(dt); break;
    }

    // regenerasi / drain stamina (boost dari meter kombo & skill)
    const regenMult = ch.isPlayer ? (1 + this.combat.comboRegenBonus() + ((ch.skillMods && ch.skillMods.staminaRegenMult) || 0)) : 1;
    const exhaustPenalty = this.exhaustT > 0 ? 0.4 : 1;
    const regenOK = this.staminaDelay <= 0 && (this.state === 'idle' || this.state === 'block' || this.state === 'parry');
    if (ch.sprinting && this.state === 'idle' && this.exhaustT <= 0) {
      ch.stamina = Math.max(0, ch.stamina - 9 * dt);
      this.staminaDelay = 0.7;
    } else if (regenOK) {
      ch.stamina = Math.min(ch.maxStamina, ch.stamina + cfg.staminaRegen * regenMult * exhaustPenalty * (this.state === 'block' ? 0.35 : 1) * dt);
    }
    if (this.exhaustT > 0) this.speedMul *= 0.62;
  }

  _pickLightKey() {
    const ch = this.ch;
    // Finisher bila di dekat musuh dengan poise pecah (Gelombang 1 #7)
    if (ch.isPlayer && this.set.finisher) {
      const broken = this.combat.findPoiseBrokenNear(ch, 3.0);
      if (broken) return this.set.finisher;
    }
    if (this.counterTimer > 0) return this.set.counter;
    if (this.comboTimer > 0 && this.comboKey) return this.comboKey;
    // Kombo kontekstual massal (Mode 3.2): 3+ musuh -> sweep
    if (ch.isPlayer && this.set.sweep) {
      const crowd = this.combat.countHostilesNear(ch, MASS_COMBO_CONFIG.detectRange);
      if (crowd >= MASS_COMBO_CONFIG.crowdThreshold) return this.set.sweep;
    }
    return this.set.light;
  }

  _consumeInputs() {
    if (this.dodgeBuf > 0 && this._startDodge()) return true;
    const b = this.buffer.type;
    if (b) {
      let key;
      if (b === 'heavy') key = this.set.heavy;
      else key = this._pickLightKey();
      this.buffer.type = null;
      if (this._startAttack(key)) return true;
    }
    return false;
  }

  _idle(dt) {
    if (this._consumeInputs()) return;
    if (this.canBlock && this.ch.intent.block && this.ch.stamina > 3) { this.state = 'block'; this.block.t = 0; }
  }

  _block(dt) {
    this.block.t += dt;
    this.speedMul = 0.45; this.turnMul = 0.8;
    if (this.dodgeBuf > 0 && this._startDodge()) return;
    if (this.buffer.type && this._consumeInputs()) return;
    if (!this.ch.intent.block || this.ch.stamina <= 0) { this.state = 'idle'; this.staminaDelay = 0.3; }
  }

  _parry(dt) {
    this.parry.t += dt; this.canMove = false;
    if (this.parry.t >= this.parry.dur) this.state = 'idle';
  }

  _dodge(dt) {
    const d = this.dodge; d.t += dt; this.canMove = false; this.canJump = false;
    const p = Math.min(1, d.t / d.dur);
    const sp = d.speed * (d.kind === 'backstep' ? (1 - 0.72 * p) : (0.95 + 0.15 * Math.sin(p * Math.PI) - 0.65 * p * p));
    this.dodgeVel.set(this._dwx * sp, 0, this._dwz * sp);
    // Roll attack cancel pada akhir guling (Mode 3.1)
    if (d.t >= d.dur * ROLL_CONFIG.cancelAttackFrac && this.buffer.type === 'light') {
      const key = this.counterTimer > 0 ? this.set.counter : (this.set.rollAttack || this.set.light);
      this.buffer.type = null;
      this.state = 'idle';
      if (this._startAttack(key)) return;
    }
    if (d.t >= d.dur) { this.state = 'idle'; this.staminaDelay = 0.32; }
  }

  _hit(dt) {
    const h = this.hit; h.t += dt; this.canMove = false; this.canJump = false;
    if (h.t >= h.dur) { this.state = 'idle'; this.reactGrace = 0.3; }
  }

  _attack(dt) {
    const a = this.attack, def = a.def;
    a.elapsed += dt;
    while (a.phaseIdx < 5 && a.elapsed >= a.cum[a.phaseIdx]) { a.phaseIdx++; this._onPhase(a.phaseIdx); }
    const start = a.phaseIdx === 0 ? 0 : a.cum[a.phaseIdx - 1];
    a.phaseT = Math.min(1, (a.elapsed - start) / Math.max(0.0001, a.durs[a.phaseIdx]));
    this.canJump = false;
    this.speedMul = SPEED_MUL[a.phaseIdx]; this.turnMul = TURN_MUL[a.phaseIdx];
    if (this.attackYaw != null && a.phaseIdx <= 1) this.faceOverride = this.attackYaw;
    else if (a.phaseIdx >= 2 && this.attackYaw != null) this.faceOverride = this.attackYaw;
    if (a.phaseIdx === 2 || a.phaseIdx === 3) {
      this.lungeSpeed = def.lunge / (a.durs[2] + a.durs[3]) * (a.phaseIdx === 2 ? 1.15 : 0.6);
    }
    if (this.hitActive) this.combat.sweep(this.ch, a);

    // pembatalan / sambungan
    if (a.phaseIdx >= 4 && this.dodgeBuf > 0 && this._startDodge()) return;
    if (a.phaseIdx >= 3 && this.buffer.type === 'light' && def.next && !a.isCounter) {
      if (a.phaseIdx >= 5 || a.elapsed >= a.cum[3]) {
        this.buffer.type = null;
        // Jika musuh sudah >= 3 saat menyambung kombo fokus, pindah halus ke sweep2
        let nextKey = def.next;
        if (this.ch.isPlayer && (nextKey === 'light2' || nextKey === 'light3') && this.combat.countHostilesNear(this.ch, MASS_COMBO_CONFIG.detectRange) >= MASS_COMBO_CONFIG.crowdThreshold) {
          nextKey = 'sweep2';
        }
        this._startAttack(nextKey, a.comboCount + 1);
        return;
      }
    }
    if (a.phaseIdx >= 5 && this.buffer.type === 'heavy') { this._consumeInputs(); return; }
    if (a.phaseIdx >= 5 && this.canBlock && this.ch.intent.block && this.ch.stamina > 3 && a.phaseT > 0.4) {
      this.state = 'block'; this.block.t = 0; this.attack = null; return;
    }
    if (a.elapsed >= a.dur) {
      this.state = 'idle'; this.comboCount = a.comboCount + 1; this.attack = null;
      if (def.next) { this.comboKey = def.next; this.comboTimer = COMBAT.comboWindow; } else { this.comboKey = null; }
      this.staminaDelay = 0.48;
    }
  }

  _onPhase(idx) {
    const def = this.attack.def;
    if (idx === 1) {
      // Telegraf visual saat windup (Gelombang 1 #14)
      if (!this.ch.isPlayer) this.combat.fx.onTelegraph(this.ch, def);
    }
    if (idx === 2) {
      this.combat.fx.onSwing(this.ch, def);
      if (def.isProjectile) this.combat.spawnProjectile(this.ch, def);
      if (def.finisher === 'slam') this.combat.fx.onGroundSlam(this.ch, def.aoeRadius || 3.4);
    }
  }

  // ------------------------------------------------------------------ Serangan Langit (Mode 3.3)
  _startSkyAttack() {
    const ch = this.ch, S = SKY_ATTACK_CONFIG;
    this.state = 'sky';
    this.attack = null;
    this.buffer.type = null; this.dodgeBuf = 0;
    const target = this.combat.pickSkyTarget(ch);
    const groundY = this.combat.world.groundAt(target.x, target.z);
    const apexY = Math.max(ch.pos.y, groundY) + S.leapHeight;
    this.sky = {
      phase: 'prep', t: 0,
      startX: ch.pos.x, startY: ch.pos.y, startZ: ch.pos.z,
      apexY,
      targetX: target.x, targetY: groundY, targetZ: target.z,
      impacted: false,
    };
    ch.yaw = Math.atan2(target.x - ch.pos.x, target.z - ch.pos.z);
    ch.vy = 0; ch.grounded = true;
    this.combat.onSkyStart(ch, this.sky);
  }

  _sky(dt) {
    const ch = this.ch, k = this.sky, S = SKY_ATTACK_CONFIG;
    k.t += dt; this.canMove = false; this.canJump = false;

    if (k.phase === 'prep') {
      // Efek angin & jubah selama persiapan singkat
      if (k.t >= S.prepDuration) {
        k.phase = 'leap'; k.t = 0; ch.grounded = false;
        k.startX = ch.pos.x; k.startY = ch.pos.y; k.startZ = ch.pos.z;
        this.combat.fx.onSkyLeap(ch);
      }
    } else if (k.phase === 'leap') {
      const u = Math.min(1, k.t / S.leapDuration);
      const ease = 1 - Math.pow(1 - u, 3);
      ch.pos.x = k.startX + (k.targetX - k.startX) * u * 0.45;
      ch.pos.z = k.startZ + (k.targetZ - k.startZ) * u * 0.45;
      ch.pos.y = k.startY + (k.apexY - k.startY) * ease;
      if (u >= 1) {
        k.phase = 'hover'; k.t = 0;
        this.combat.setSlowMo(S.hoverDuration * 1.1, S.hoverSlowScale);
        this.combat.fx.showSkyMarker(k.targetX, k.targetY, k.targetZ, S.radius);
      }
    } else if (k.phase === 'hover') {
      // Perbarui target sedikit selama melayang agar akurat
      ch.pos.y = k.apexY + Math.sin(k.t * 8) * 0.15;
      const gy = this.combat.world.groundAt(k.targetX, k.targetZ);
      k.targetY = gy;
      this.combat.fx.showSkyMarker(k.targetX, k.targetY, k.targetZ, S.radius);
      if (k.t >= S.hoverDuration) {
        k.phase = 'dive'; k.t = 0;
        k.startX = ch.pos.x; k.startY = ch.pos.y; k.startZ = ch.pos.z;
        this.combat.fx.onSkyDive(ch);
      }
    } else if (k.phase === 'dive') {
      const u = Math.min(1, k.t / S.diveDuration);
      const ease = u * u;
      ch.pos.x = k.startX + (k.targetX - k.startX) * ease;
      ch.pos.z = k.startZ + (k.targetZ - k.startZ) * ease;
      const gy = this.combat.world.groundAt(ch.pos.x, ch.pos.z);
      ch.pos.y = Math.max(gy, k.startY + (k.targetY - k.startY) * ease);
      if (u >= 1 || ch.pos.y <= gy + 0.05) {
        ch.pos.y = gy; ch.grounded = true; ch.vy = 0;
        k.phase = 'impact'; k.t = 0;
        if (!k.impacted) {
          k.impacted = true;
          this.combat.fx.hideSkyMarker();
          this.combat.executeSkyImpact(ch, k.targetX, gy, k.targetZ);
        }
      }
    } else if (k.phase === 'impact') {
      const gy = this.combat.world.groundAt(ch.pos.x, ch.pos.z);
      ch.pos.y = gy; ch.grounded = true;
      if (k.t >= S.impactDuration) {
        this.state = 'idle';
        k.phase = null;
        this.exhaustT = S.exhaustDuration;
        ch.stamina = Math.min(ch.stamina, S.exhaustStaminaFloor);
        this.staminaDelay = 1.6;
        this.combat.events.emit('skyExhausted', ch);
      }
    }
  }

  // ------------------------------------------------------------------ aksi
  _startAttack(key, comboCount = 0) {
    const def = ATTACKS[key]; if (!def) return false;
    const ch = this.ch;
    if (ch.stamina < def.stamina * 0.3) { this.combat.events.emit('noStamina', ch); return false; }
    ch.stamina = Math.max(0, ch.stamina - def.stamina); this.staminaDelay = 0.9;
    const durs = [def.phases.anticipation, def.phases.windup, def.phases.execute, def.phases.impact, def.phases.follow, def.phases.recovery];
    const cum = []; let s = 0; for (const d of durs) { s += d; cum.push(s); }
    this.attack = { key, def, elapsed: 0, dur: s, durs, cum, phaseIdx: 0, phaseT: 0, hitSet: new Set(), connected: false, comboCount, isCounter: def === ATTACKS[this.set.counter] && this.counterTimer > 0, prev: null };
    if (this.attack.isCounter) this.counterTimer = 0;
    this.state = 'attack';
    this.attackYaw = this.combat.pickAttackFacing(ch, def);
    this.combat.events.emit('attackStart', ch, def);
    return true;
  }

  _startDodge() {
    const ch = this.ch, cfg = ch.cfg.dodge, R = ROLL_CONFIG;
    if (!cfg || !ch.grounded) return false;
    if (this.exhaustT > 0) { this.combat.events.emit('exhaustedNoRoll', ch); return false; }
    if (ch.isPlayer && this.rollCooldown > 0) { this.combat.events.emit('rollCooldown', ch); return false; }

    let dx = ch.intent.mx, dz = ch.intent.mz;
    const hasDir = Math.hypot(dx, dz) >= 0.15;
    const wantsLong = ch.isPlayer && hasDir && ch.intent.sprint;
    let kind = 'roll', dur = R.duration, speed = R.speed, cost = R.staminaCost;
    if (!hasDir) {
      kind = 'backstep'; dur = R.backstepDuration; speed = R.backstepSpeed; cost = R.backstepCost;
      dx = -Math.sin(ch.yaw); dz = -Math.cos(ch.yaw);
    } else if (wantsLong) {
      kind = 'long'; dur = R.longDuration; speed = R.longSpeed; cost = R.longStaminaCost;
    }
    if (!ch.isPlayer) { dur = cfg.time; speed = cfg.speed; cost = cfg.cost; }
    // Eskalasi biaya untuk guling beruntun + diskon skill
    const skillDisc = ch.isPlayer && ch.skillMods ? (1 + (ch.skillMods.rollCostMult || 0)) : 1;
    if (ch.isPlayer && this.rollChain >= 1) cost *= R.chainCostMult;
    cost = Math.max(4, Math.round(cost * skillDisc));

    if (ch.stamina < cost * 0.45) { this.combat.events.emit('noStamina', ch); return false; }
    ch.stamina = Math.max(0, ch.stamina - cost); this.staminaDelay = 0.95;

    if (ch.isPlayer) {
      this.rollChain++;
      this.rollChainT = R.chainWindow;
      if (this.rollChain >= R.chainMaxBeforeCooldown) {
        this.rollCooldown = R.chainCooldown;
        this.rollChain = 0;
      }
    }

    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const c = Math.cos(ch.yaw), s = Math.sin(ch.yaw);
    const d = this.dodge;
    d.t = 0; d.dur = dur; d.speed = speed; d.kind = kind; d.perfectTriggered = false;
    // I-frame HANYA di bagian tengah (±60% durasi)
    d.iframeStart = dur * R.iframeStartFrac;
    d.iframeEnd = dur * R.iframeEndFrac;
    d.dirX = dx * c - dz * s; d.dirZ = dx * s + dz * c;
    this._dwx = dx; this._dwz = dz;
    this.state = 'dodge'; this.attack = null; this.dodgeBuf = 0; this.buffer.type = null;
    this.combat.fx.onDodge(ch, kind);
    return true;
  }

  // ------------------------------------------------------------------ menerima serangan
  receiveHit(info) {
    const ch = this.ch, cfg = ch.cfg, def = info.def;
    if (this.state === 'dead') return { result: 'ignored', damage: 0 };
    const dx = info.dirX, dz = info.dirZ;

    // ---- Pembatalan Serangan Langit saat prep bila terkena serangan kuat
    if (this.state === 'sky' && this.sky.phase === 'prep') {
      if (def.power >= SKY_ATTACK_CONFIG.interruptPower) {
        this.state = 'hit'; this.sky.phase = null;
        this.combat.onSkyInterrupted(ch);
        this.hit = this.combat.reaction.make('stagger', info, ch);
      } else {
        // serangan ringan tidak membatalkan prep
        ch.hp = Math.max(1, ch.hp - Math.round(info.damage * 0.5));
        return { result: 'hit', damage: Math.round(info.damage * 0.5) };
      }
    }

    // ---- Guling / dodge i-frames (grab tidak bisa dihindari guling!)
    if (this.iframes && !def.unrollable) {
      const perfectWin = ROLL_CONFIG.perfectWindow + (ch.isPlayer && ch.skillMods ? (ch.skillMods.perfectWindowAdd || 0) : 0);
      const isPerfect = this.state === 'dodge' && this.dodge.t <= perfectWin && !this.dodge.perfectTriggered;
      if (isPerfect) {
        this.dodge.perfectTriggered = true;
        this.counterTimer = COMBAT.counterWindow * 1.3;
        ch.stamina = Math.min(ch.maxStamina, ch.stamina + ROLL_CONFIG.perfectStaminaRestore);
        if (ch.isPlayer) this.combat.onPerfectRoll(ch, info.attacker);
        return { result: 'perfectRoll', damage: 0 };
      }
      this.counterTimer = COMBAT.counterWindow;
      this.combat.events.emit('dodged', ch, info.attacker);
      return { result: 'dodged', damage: 0 };
    }

    // ---- block / parry (unblockable tidak bisa diblok)
    const fx = Math.sin(ch.yaw), fz = Math.cos(ch.yaw);
    const frontal = (fx * -dx + fz * -dz) > 0.3;
    if (this.state === 'block' && frontal && this.canBlock && !def.unblockable) {
      if (cfg.parryWindow > 0 && this.block.t <= cfg.parryWindow) {
        this.state = 'parry'; this.parry.t = 0; this.counterTimer = COMBAT.counterWindow * 1.3; this.block.flash = 1;
        const af = info.attacker.fighter; af.getParried();
        this.combat.fx.onParry(ch, info.attacker, info.point);
        if (ch.isPlayer) this.combat.addSkyMeter(SKY_ATTACK_CONFIG.gainParry);
        this.combat.events.emit('parry', ch, info.attacker);
        return { result: 'parried', damage: 0 };
      }
      const dmg = Math.round(info.damage * (1 - cfg.blockReduction));
      const cost = cfg.blockCost * def.power;
      ch.stamina = Math.max(0, ch.stamina - cost); this.staminaDelay = 1.1; this.block.flash = 1;
      ch.hp = Math.max(1, ch.hp - dmg);
      ch.extra.x += dx * def.knock * 1.1; ch.extra.z += dz * def.knock * 1.1;
      this.combat.fx.onBlock(ch, info.attacker, info.point, def);
      if (ch.stamina <= 0 || def.power >= COMBAT.blockStaggerThreshold) {
        this.state = 'hit'; this.hit = this.combat.reaction.make('recoil', info, ch); this.attack = null;
        this.combat.events.emit('guardBreak', ch);
      }
      this.combat.events.emit('blocked', ch, info.attacker, dmg);
      return { result: 'blocked', damage: dmg };
    }

    // ---- kena
    const dmg = info.damage;
    ch.hp = Math.max(0, ch.hp - dmg);
    this.lastAttacker = info.attacker; this.lastHitT = this.combat.time;
    // Poise bar (Gelombang 1 #7)
    const pd = info.poiseDamage || def.power * 14;
    this.poise = Math.max(0, this.poise - pd);
    this.poiseRegenDelay = 2.4;
    let brokePoise = false;
    if (this.poise <= 0 && this.poiseBrokenT <= 0 && ch.hp > 0) {
      this.poiseBrokenT = COMBAT.poiseBreakTime;
      brokePoise = true;
      this.combat.events.emit('poiseBreak', ch, info.attacker);
    }

    const r = this.combat.reaction.decide(this, info, dmg);
    if (brokePoise) { r.kind = 'knock'; r.knockMul = 1.25; }
    this.combat.fx.onHit(ch, info.attacker, info.point, def, r.kind, info.zone);
    ch.extra.x += dx * def.knock * r.knockMul * 2.4; ch.extra.z += dz * def.knock * r.knockMul * 2.4;
    if (ch.hp <= 0) { this.die(info.attacker, r); return { result: 'killed', damage: dmg, brokePoise }; }
    if (r.kind !== 'flinch' || brokePoise) {
      this.state = 'hit';
      this.hit = this.combat.reaction.make(brokePoise ? 'knock' : r.kind, info, ch);
      if (brokePoise) this.hit.dur = Math.max(this.hit.dur, COMBAT.poiseBreakTime * 0.72);
      this.attack = null; this.block.t = 0;
    }
    return { result: 'hit', damage: dmg, brokePoise };
  }

  getParried() {
    const ch = this.ch;
    this.state = 'hit'; this.attack = null;
    this.poise = Math.max(0, this.poise - this.maxPoise * 0.55);
    this.poiseRegenDelay = 2.5;
    this.hit = { kind: 'recoil', t: 0, dur: COMBAT.parryStagger, dirX: 0, dirZ: -1, strength: 1.1 };
    ch.extra.x -= Math.sin(ch.yaw) * 4; ch.extra.z -= Math.cos(ch.yaw) * 4;
  }

  die(killer, r) {
    const ch = this.ch;
    ch.alive = false; ch.hp = 0; this.state = 'dead'; this.attack = null; this.sky.phase = null;
    this.hit = { kind: 'fall', t: 0, dur: 99, dirX: r ? r.dirX : 0, dirZ: r ? r.dirZ : -1, strength: 1.4 };
    this.combat.onDeath(ch, killer);
  }

  reset() {
    this.state = 'idle'; this.attack = null; this.comboTimer = 0; this.comboKey = null; this.comboCount = 0;
    this.counterTimer = 0; this.staminaDelay = 0; this.reactGrace = 0.5; this.buffer.type = null; this.dodgeBuf = 0;
    this.block.t = 0; this.block.flash = 0; this.dodgeVel.set(0, 0, 0); this.attackYaw = null;
    this.rollChain = 0; this.rollChainT = 0; this.rollCooldown = 0;
    this.poise = this.maxPoise; this.poiseBrokenT = 0; this.poiseRegenDelay = 0;
    this.sky.phase = null; this.sky.impacted = false; this.exhaustT = 0;
  }

  animAction() {
    const A = this._anim || (this._anim = { kind: 'none', elapsed: 0, dur: 1, attack: null, phaseIdx: 0, phaseT: 0, dirX: 0, dirZ: 1, strength: 1, hitKind: 'stagger', flash: 0, dodgeKind: 'roll', skyPhase: null });
    A.kind = 'none'; A.flash = this.block.flash; A.dodgeKind = this.dodge.kind; A.skyPhase = this.sky.phase;
    switch (this.state) {
      case 'attack': { const a = this.attack; A.kind = 'attack'; A.attack = a.def; A.phaseIdx = a.phaseIdx; A.phaseT = a.phaseT; A.elapsed = a.elapsed; A.dur = a.dur; break; }
      case 'block': A.kind = 'block'; break;
      case 'parry': A.kind = 'parry'; A.elapsed = this.parry.t; A.dur = this.parry.dur; break;
      case 'dodge': A.kind = 'dodge'; A.elapsed = this.dodge.t; A.dur = this.dodge.dur; A.dirX = this.dodge.dirX; A.dirZ = this.dodge.dirZ; break;
      case 'sky': A.kind = 'sky'; A.skyPhase = this.sky.phase; A.elapsed = this.sky.t; A.dur = 0.6; break;
      case 'hit': case 'dead': {
        const h = this.hit; A.kind = this.state === 'dead' ? 'dead' : 'hit'; A.hitKind = h.kind; A.elapsed = h.t; A.dur = h.dur;
        A.dirX = h.dirX; A.dirZ = h.dirZ; A.strength = h.strength; break;
      }
    }
    return A;
  }
}
