// reactionSystem.js — memilih reaksi terhadap serangan berdasarkan arah dan kekuatan:
// flinch (poise), stagger, recoil, knockback, fall; menghitung arah dorongan dalam koordinat lokal korban.
import { COMBAT } from '../../config/characterConfig.js';

export class ReactionSystem {
  localDir(ch, dx, dz) {
    const c = Math.cos(ch.yaw), s = Math.sin(ch.yaw);
    return [dx * c - dz * s, dx * s + dz * c];
  }

  decide(fighter, info, dmg) {
    const ch = fighter.ch, cfg = ch.cfg, def = info.def, power = def.power;
    const [lx, lz] = this.localDir(ch, info.dirX, info.dirZ);
    const out = { kind: 'stagger', knockMul: 1, dirX: lx, dirZ: lz };
    const hpRatio = ch.hp / ch.maxHp;
    if (ch.hp <= 0) { out.kind = 'fall'; out.knockMul = 1.4; return out; }
    // anti stun-lock & super armor
    if (fighter.reactGrace > 0 && power < 3) { out.kind = 'flinch'; out.knockMul = 0.35; return out; }
    if (fighter.state === 'attack' && fighter.attack.phaseIdx >= 2 && power <= 1) { out.kind = 'flinch'; out.knockMul = 0.35; return out; }
    if (power <= (cfg.poise || 0) && fighter.state !== 'hit') { out.kind = 'flinch'; out.knockMul = 0.4; return out; }
    if (power >= 3) {
      out.kind = (hpRatio < 0.35 || ch.stamina < 8) ? 'fall' : 'knock'; out.knockMul = 1.3;
    } else if (power === 2) { out.kind = 'recoil'; out.knockMul = 1.0; }
    else { out.kind = 'stagger'; out.knockMul = 0.8; }
    return out;
  }

  // Buat objek state 'hit' untuk Fighter.
  make(kind, info, ch) {
    const [lx, lz] = this.localDir(ch, info.dirX, info.dirZ);
    const table = {
      stagger: { dur: COMBAT.staggerTimes[1], strength: 0.55 },
      recoil: { dur: COMBAT.staggerTimes[2], strength: 0.85 },
      knock: { dur: COMBAT.staggerTimes[3], strength: 1.2 },
      fall: { dur: 1.9, strength: 1.4 },
    };
    const t = table[kind] || table.stagger;
    return { kind, t: 0, dur: t.dur, dirX: lx, dirZ: lz, strength: t.strength };
  }
}
