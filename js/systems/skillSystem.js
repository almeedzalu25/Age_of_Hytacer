// skillSystem.js — XP, level pemain, poin skill, dan pohon skill [Gelombang 1 #66].
import { SKILL_TREE } from '../../config/characterConfig.js';

export class SkillSystem {
  constructor() {
    this.xp = 0;
    this.level = 1;
    this.points = 0;
    this.unlocked = new Set();
    this.onLevelUp = null;
  }

  xpForNext(lv = this.level) {
    return Math.round(140 + (lv - 1) * 95);
  }

  addXp(amount) {
    if (!amount || amount <= 0) return false;
    this.xp += Math.round(amount);
    let leveled = false;
    while (this.xp >= this.xpForNext()) {
      this.xp -= this.xpForNext();
      this.level++;
      this.points++;
      leveled = true;
      if (this.onLevelUp) this.onLevelUp(this.level, this.points);
    }
    return leveled;
  }

  canUnlock(id) {
    const sk = SKILL_TREE.find(s => s.id === id);
    if (!sk || this.unlocked.has(id) || this.points < sk.cost) return false;
    if (sk.req && !this.unlocked.has(sk.req)) return false;
    return true;
  }

  unlock(id, player = null) {
    if (!this.canUnlock(id)) return false;
    const sk = SKILL_TREE.find(s => s.id === id);
    this.points -= sk.cost;
    this.unlocked.add(id);
    if (player) this.applyToPlayer(player);
    return true;
  }

  computeMods() {
    const m = {
      maxHp: 0, calmRegen: 0, maxStamina: 0, rollCostMult: 0,
      perfectWindowAdd: 0, staminaRegenMult: 0, dmgMult: 0,
      poiseDmgMult: 0, sweepBonus: 0, skyGainMult: 0,
      skyCooldownAdd: 0, skyDmgMult: 0,
    };
    for (const sk of SKILL_TREE) {
      if (!this.unlocked.has(sk.id) || !sk.apply) continue;
      for (const k in sk.apply) m[k] = (m[k] || 0) + sk.apply[k];
    }
    return m;
  }

  applyToPlayer(player) {
    if (!player) return;
    const m = this.computeMods();
    const baseHp = player.cfg.hp;
    const baseSt = player.cfg.stamina;
    const prevMaxHp = player.maxHp || baseHp;
    const newMaxHp = baseHp + m.maxHp;
    player.maxHp = newMaxHp;
    if (newMaxHp > prevMaxHp) player.hp = Math.min(newMaxHp, player.hp + (newMaxHp - prevMaxHp));
    player.maxStamina = baseSt + m.maxStamina;
    player.skillMods = m;
  }

  serialize() {
    return { xp: this.xp, level: this.level, points: this.points, unlocked: [...this.unlocked] };
  }

  deserialize(data) {
    if (!data) { this.xp = 0; this.level = 1; this.points = 0; this.unlocked.clear(); return; }
    this.xp = data.xp || 0;
    this.level = Math.max(1, data.level || 1);
    this.points = data.points || 0;
    this.unlocked = new Set(Array.isArray(data.unlocked) ? data.unlocked : []);
  }
}
