// damageSystem.js — kalkulasi damage: bagian tubuh (head/torso/legs), sudut kena (backstab/flank),
// bonus kombo, bonus pohon skill, dan pembatas Serangan Langit pada boss.
import { HIT_ZONES, MASS_COMBO_CONFIG, SKY_ATTACK_CONFIG } from '../../config/characterConfig.js';

export class DamageSystem {
  constructor() { this.playerTakenScale = 1.0; }

  hitZone(victim, point) {
    if (!point || !victim.cfg) return { id: 'torso', ...HIT_ZONES.torso };
    const h = Math.max(0.4, victim.cfg.height || 1.8);
    const frac = Math.max(0, Math.min(1, (point.y - victim.pos.y) / h));
    if (frac >= HIT_ZONES.head.minFrac) return { id: 'head', ...HIT_ZONES.head };
    if (frac >= HIT_ZONES.torso.minFrac) return { id: 'torso', ...HIT_ZONES.torso };
    return { id: 'legs', ...HIT_ZONES.legs };
  }

  compute(attacker, def, victim, dirX, dirZ, point = null, ctx = {}) {
    const f = attacker.fighter;
    let dmg = (def.isSkyAttack ? SKY_ATTACK_CONFIG.damage : def.dmg) * attacker.cfg.damageMult;
    // bonus skill pemain
    if (attacker.isPlayer && attacker.skillMods) {
      dmg *= 1 + (attacker.skillMods.dmgMult || 0);
      if (def.isSkyAttack) dmg *= 1 + (attacker.skillMods.skyDmgMult || 0);
    }
    // bonus kombo internal + meter kombo massal
    const combo = f.attack ? f.attack.comboCount : 0;
    dmg *= 1 + Math.min(4, combo) * 0.05;
    if (attacker.isPlayer && ctx.comboCount > 0) {
      const bonus = Math.min(MASS_COMBO_CONFIG.maxDmgBonus, ctx.comboCount * MASS_COMBO_CONFIG.dmgBonusPerHit);
      dmg *= 1 + bonus;
    }
    // bagian tubuh (#1) & sudut kena (#2)
    const zone = def.aoe || def.isSkyAttack ? { id: 'torso', ...HIT_ZONES.torso } : this.hitZone(victim, point);
    dmg *= zone.dmgMult;

    const vfx = Math.sin(victim.yaw), vfz = Math.cos(victim.yaw);
    const dot = vfx * dirX + vfz * dirZ;
    let angle = 'front';
    let backstab = false;
    if (dot > 0.55 && !def.isSkyAttack) { dmg *= 1.3; backstab = true; angle = 'back'; }
    else if (Math.abs(dot) < 0.45 && !def.isSkyAttack) { dmg *= 1.12; angle = 'flank'; }

    // musuh goyah (poise break) menerima ekstra damage
    if (victim.fighter && victim.fighter.poiseBrokenT > 0) dmg *= 1.35;

    // damage poise
    let poiseDmg = (def.isSkyAttack ? SKY_ATTACK_CONFIG.poiseDamage : (def.poiseDmg || def.power * 14)) * zone.poiseMult;
    if (attacker.isPlayer && attacker.skillMods) poiseDmg *= 1 + (attacker.skillMods.poiseDmgMult || 0);

    // pembatas agar boss tidak langsung mati oleh Serangan Langit
    if (def.isSkyAttack && victim.isBoss) {
      const cap = Math.max(1, Math.round(victim.maxHp * SKY_ATTACK_CONFIG.bossMaxHpFraction));
      dmg = Math.min(dmg, cap);
    }

    if (victim.isPlayer) dmg *= this.playerTakenScale;
    return {
      damage: Math.max(1, Math.round(dmg)),
      poiseDamage: Math.max(0, Math.round(poiseDmg)),
      backstab,
      angle,
      zone: zone.id,
      zoneLabel: zone.label,
    };
  }
}
