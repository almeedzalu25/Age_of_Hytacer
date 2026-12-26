// hudManager.js — HUD: HP, stamina, poise target, meter kombo massal, meter Serangan Langit,
// bar HP boss di bawah layar, kompas & penanda tujuan dunia, XP/level, dialog & event tempur.
import * as THREE from 'three';
import { hash2 } from '../world/worldSeed.js';
import { SKY_ATTACK_CONFIG } from '../../config/characterConfig.js';
import { wrapPi } from '../character/movement.js';

const $ = id => document.getElementById(id);
const SYL1 = ['Hel', 'Vor', 'Kar', 'Ysh', 'Dun', 'Orm', 'Thal', 'Brin', 'Skel', 'Aren', 'Mor', 'Fyr'];
const SYL2 = ['gard', 'heim', 'stad', 'vik', 'holm', 'wick', 'dal', 'mark'];
const TYPE_LABEL = { village: 'Desa', fort: 'Benteng Klan', tower: 'Menara Pengintai' };

// [PROPOSAL] nama permukiman bersifat desain game, bukan kanon.
export function siteName(site) {
  if (site.name) return site.name;
  const h = hash2(site.seed, 7, 9);
  return `${TYPE_LABEL[site.type]} ${SYL1[h % SYL1.length]}${SYL2[(h >> 8) % SYL2.length]}`;
}

export class HudManager {
  constructor() {
    this.el = {
      root: $('hud'), hp: $('hpFill'), hpText: $('hpText'), st: $('stFill'),
      flyWrap: $('flyWrap'), flyFill: $('flyFill'), flyText: $('flyText'), skyWrap: $('skyWrap'), skyFill: $('skyFill'), skyText: $('skyText'),
      comboBox: $('comboBox'), comboNum: $('comboNum'), comboSub: $('comboSub'),
      xpInfo: $('hudXp'),
      time: $('hudTime'), weather: $('hudWeather'), place: $('hudPlace'), kills: $('hudKills'),
      questHud: $('questHud'), questTitle: $('questTitle'), questObj: $('questObj'),
      compass: $('compass'), compassMark: $('compassMark'), compassLabel: $('compassLabel'),
      worldMark: $('worldMark'), worldMarkDist: $('worldMarkDist'),
      tBox: $('targetBox'), tName: $('targetName'), tFill: $('targetFill'), tPoise: $('targetPoiseFill'),
      bossBar: $('bossBar'), bossName: $('bossName'), bossEpithet: $('bossEpithet'), bossFill: $('bossFill'),
      bossPoiseFill: $('bossPoiseFill'), bossPhase: $('bossPhase'), bossTicks: $('bossTicks'),
      lock: $('lockMark'), prompt: $('prompt'), pKey: $('promptKey'), pLabel: $('promptLabel'),
      combat: $('combatText'), toast: $('toast'), dialog: $('dialog'), dName: $('dialogName'), dText: $('dialogText'),
      vig: $('vignette'), hints: $('hints'), cross: $('crosshair'),
    };
    this.toastT = 0; this.dialogT = 0; this.combatT = 0; this.recent = null; this.recentT = 0; this.hintT = 22;
    this.placeT = 0; this._v = new THREE.Vector3(); this._place = '';
  }

  show(b) { this.el.root.hidden = !b; if (b) { this.hintT = 22; if (this.el.hints) this.el.hints.classList.remove('fade'); } }
  toast(t, s = 3) { if (!this.el.toast) return; this.el.toast.textContent = t; this.el.toast.hidden = false; this.toastT = s; }
  dialog(n, t, s = 5) { if (!this.el.dialog) return; this.el.dName.textContent = n; this.el.dText.textContent = t; this.el.dialog.hidden = false; this.dialogT = s; }
  // Dialog misi diantrikan agar penutup misi tidak tertimpa pembuka misi berikutnya.
  queueDialog(n, t, s = 5) { if (this.dialogT > 0) (this.queue ||= []).push([n, t, s]); else this.dialog(n, t, s); }
  clearDialogs() { this.queue = []; this.dialogT = 0; if (this.el.dialog) this.el.dialog.hidden = true; }
  combatText(t, s = 0.75) { if (!this.el.combat) return; this.el.combat.textContent = t; this.el.combat.classList.add('show'); this.combatT = s; }
  setRecentTarget(ch) { this.recent = ch; this.recentT = 4; }
  hurt() { if (!this.el.vig) return; this.el.vig.classList.add('hurt'); setTimeout(() => this.el.vig.classList.remove('hurt'), 90); }

  hookCombat(combat) {
    combat.events.on('hit', e => {
      if (e.attacker.isPlayer) {
        this.setRecentTarget(e.victim);
        if (e.result === 'parried') this.combatText('PARRY');
        else if (e.sky) this.combatText('SERANGAN LANGIT!', 1.1);
        else if (e.brokePoise) this.combatText('POISE PECAH — FINISHER!', 0.95);
        else if (e.zone === 'head' && e.result !== 'blocked') this.combatText('KEPALA! ' + e.damage, 0.55);
        else if (e.backstab && e.result !== 'blocked') this.combatText('Serangan punggung', 0.7);
      }
      if (e.victim.isPlayer && (e.result === 'hit' || e.result === 'killed')) this.hurt();
      if (e.victim.isPlayer && e.result === 'blocked') this.combatText('BLOCK', 0.45);
      if (e.victim.isPlayer && e.result === 'parried') this.combatText('PARRY!', 0.8);
      if (e.attacker.isPlayer && e.result === 'parried') this.combatText('Ditangkis', 0.6);
    });
    combat.events.on('parry', (def) => { if (def.isPlayer) this.combatText('PARRY!', 0.85); });
    combat.events.on('perfectRoll', (ch) => { if (ch.isPlayer) this.combatText('GULING SEMPURNA!', 0.85); });
    combat.events.on('dodged', (v) => { if (v.isPlayer) this.combatText('Guling', 0.4); });
    combat.events.on('guardBreak', v => { if (v.isPlayer) this.combatText('Pertahanan jebol', 0.9); });
    combat.events.on('noStamina', c => { if (c.isPlayer) this.combatText('Stamina habis', 0.5); });
    combat.events.on('rollCooldown', c => { if (c.isPlayer) this.combatText('Guling jeda', 0.4); });
    combat.events.on('exhaustedNoRoll', c => { if (c.isPlayer) this.combatText('Lelah — tak bisa guling', 0.55); });
    combat.events.on('skyInterrupted', c => { if (c.isPlayer) this.combatText('Serangan Langit batal!', 0.9); });
    combat.events.on('skyExhausted', c => { if (c.isPlayer) this.combatText('Lelah sejenak', 0.8); });
    combat.events.on('death', (c, k, chain) => {
      if (!c.isPlayer && k && k.isPlayer) {
        this.combatText(chain >= 2 ? `${c.displayName || c.cfg.label} · CHAIN x${chain}!` : `${c.displayName || c.cfg.label} tumbang`, 1.0);
      }
    });
  }

  update(dt, c) {
    const e = this.el, p = c.player, cb = c.combat;
    e.hp.style.width = Math.max(0, p.hp / p.maxHp * 100) + '%';
    e.hpText.textContent = Math.ceil(p.hp) + ' / ' + p.maxHp;
    e.st.style.width = Math.max(0, p.stamina / p.maxStamina * 100) + '%';
    e.vig.classList.toggle('low', p.alive && p.hp / p.maxHp < 0.28);

    // Meter Serangan Langit
    if (e.skyFill && cb) {
      const pct = Math.max(0, Math.min(100, cb.skyMeter / SKY_ATTACK_CONFIG.maxMeter * 100));
      e.skyFill.style.width = pct + '%';
      const ready = cb.skyReady;
      e.skyWrap.classList.toggle('ready', ready);
      if (cb.skyCooldown > 0) e.skyText.textContent = `LANGIT ${Math.ceil(cb.skyCooldown)}d`;
      else if (ready) e.skyText.textContent = `LANGIT SIAP [${c.skyKey || 'F'}]`;
      else if (cb.skyUsedThisPhase) e.skyText.textContent = `LANGIT (1×/FASE)`;
      else e.skyText.textContent = `LANGIT ${Math.floor(pct)}%`;
    }

    // Meter kombo massal
    if (e.comboBox && cb) {
      e.comboBox.hidden = cb.comboMeter < 2;
      if (cb.comboMeter >= 2) {
        e.comboNum.textContent = `${cb.comboMeter} HIT`;
        e.comboSub.textContent = cb.killChain >= 2 ? `CHAIN x${cb.killChain}` : (p.fighter.exhaustT > 0 ? 'LELAH' : 'KOMBO');
      }
    }

    // Bar energi terbang
    if (e.flyFill && p.flight) {
      const en = p.flight.energy;
      e.flyFill.style.width = en + '%';
      e.flyText.textContent = p.flight.mode === 'fly' ? `TERBANG ${Math.round(en)}%` : p.flight.mode === 'glide' ? 'MELUNCUR TURUN' : en < 100 ? `MENGISI ${Math.round(en)}%` : 'TERBANG [G] SIAP';
      e.flyWrap.classList.toggle('low', en < 25);
    }

    // Info XP & level
    if (e.xpInfo && c.skills) {
      e.xpInfo.textContent = `Lv.${c.skills.level} · XP ${c.skills.xp}/${c.skills.xpForNext()}${c.skills.points ? ` · ${c.skills.points} pt` : ''}`;
    }

    e.time.textContent = `Hari ${c.time.day} · ${c.time.label}`;
    e.weather.textContent = c.weather.label;
    e.kills.textContent = c.kills ? `Tumbang: ${c.kills}` : '';
    this.placeT -= dt;
    if (this.placeT <= 0) {
      this.placeT = 0.8;
      const n = c.world.nearestSite(p.pos.x, p.pos.z);
      this._place = n && n.dist < n.site.r + 40 ? siteName(n.site) : 'Frost Valley — lembah sub-arktik';
      e.place.textContent = this._place;
    }

    // Misi aktif & penanda tujuan (kompas + ikon dunia)
    const ms = c.missions;
    if (ms && e.questHud) {
      const m = ms.activeMission;
      e.questHud.hidden = !m;
      if (m) {
        e.questTitle.textContent = `Lv.${m.level} · ${m.title}`;
        e.questObj.innerHTML = ms.activeObjectives().map(o =>
          `<div class="${o.done ? 'done' : ''}">${o.done ? '✓' : '▸'} ${o.label} (${Math.floor(o.current)}/${o.target})</div>`
        ).join('');
      }
      const tgt = ms.activeTarget();
      if (tgt && e.compass) {
        e.compass.hidden = false;
        const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z;
        const dist = Math.hypot(dx, dz);
        const bearing = Math.atan2(dx, dz);
        const rel = wrapPi(bearing - (c.camYaw ?? p.yaw));
        const pct = Math.max(4, Math.min(96, 50 + (rel / 1.4) * 44));
        e.compassMark.style.left = pct + '%';
        e.compassLabel.textContent = `${tgt.label} · ${Math.round(dist)} m`;

        if (e.worldMark && c.camera) {
          const gy = c.world.groundAt(tgt.x, tgt.z);
          this._v.set(tgt.x - c.world.origin.x, gy + 3.2, tgt.z - c.world.origin.z).project(c.camera);
          const vis = this._v.z < 1 && Math.abs(this._v.x) < 0.98 && Math.abs(this._v.y) < 0.98 && dist > 6 && dist < 500;
          e.worldMark.hidden = !vis;
          if (vis) {
            e.worldMark.style.left = ((this._v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
            e.worldMark.style.top = ((-this._v.y * 0.5 + 0.5) * window.innerHeight) + 'px';
            e.worldMarkDist.textContent = `${Math.round(dist)} m`;
          }
        }
      } else if (e.compass) {
        e.compass.hidden = true;
        if (e.worldMark) e.worldMark.hidden = true;
      }
    }

    // Bar HP Boss di bawah layar
    const bs = c.boss && c.boss.getHudState ? c.boss.getHudState() : null;
    if (e.bossBar) {
      e.bossBar.hidden = !bs;
      if (bs) {
        e.bossName.textContent = bs.name;
        e.bossEpithet.textContent = `Lv.${bs.level} · ${bs.epithet}`;
        e.bossFill.style.width = Math.max(0, bs.hp / bs.maxHp * 100) + '%';
        e.bossPoiseFill.style.width = bs.poiseBroken ? '100%' : Math.max(0, bs.poise / bs.maxPoise * 100) + '%';
        e.bossPoiseFill.classList.toggle('broken', bs.poiseBroken);
        e.bossPhase.textContent = bs.poiseBroken ? 'GOYAH — SERANG SEKARANG!' : `Fase ${bs.phaseIdx + 1}/${bs.phases} · ${bs.phaseLabel}`;
        if (e.bossTicks) {
          e.bossTicks.innerHTML = bs.thresholds.slice(1).map(th => `<i style="left:${Math.round(th * 100)}%"></i>`).join('');
        }
      }
    }

    // target biasa + poise bar (#7)
    this.recentT -= dt;
    const lt = c.cm.lockTarget;
    const tgt = lt || (this.recentT > 0 && this.recent && this.recent.alive ? this.recent : null);
    const showSmall = tgt && !tgt.isBoss;
    e.tBox.hidden = !showSmall;
    if (showSmall) {
      e.tName.textContent = tgt.displayName || tgt.cfg.label;
      e.tFill.style.width = Math.max(0, tgt.hp / tgt.maxHp * 100) + '%';
      if (e.tPoise) {
        const broken = tgt.fighter.poiseBrokenT > 0;
        e.tPoise.style.width = broken ? '100%' : Math.max(0, tgt.fighter.poise / tgt.fighter.maxPoise * 100) + '%';
        e.tPoise.classList.toggle('broken', broken);
      }
    }
    if (lt) {
      this._v.set(lt.pos.x - c.world.origin.x, lt.pos.y + lt.cfg.height * 0.6, lt.pos.z - c.world.origin.z).project(c.camera);
      const vis = this._v.z < 1 && Math.abs(this._v.x) < 1.1 && Math.abs(this._v.y) < 1.1;
      e.lock.hidden = !vis;
      if (vis) { e.lock.style.left = ((this._v.x * 0.5 + 0.5) * window.innerWidth) + 'px'; e.lock.style.top = ((-this._v.y * 0.5 + 0.5) * window.innerHeight) + 'px'; }
    } else e.lock.hidden = true;
    e.cross.style.display = lt ? 'none' : '';

    // interaksi
    const it = c.interaction.current;
    e.prompt.hidden = !it;
    if (it) { e.pKey.textContent = c.interactKey; e.pLabel.textContent = it.label; }

    // timer pesan
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) e.toast.hidden = true;
    if (this.dialogT > 0 && (this.dialogT -= dt) <= 0) {
      e.dialog.hidden = true;
      const next = this.queue && this.queue.shift();
      if (next) this.dialog(...next);
    }
    if (this.combatT > 0 && (this.combatT -= dt) <= 0) e.combat.classList.remove('show');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0 && e.hints) e.hints.classList.add('fade');
  }
}
