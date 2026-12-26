// hitDetection.js — deteksi tabrakan senjata/cakar/gigitan terhadap hurtbox kapsul vertikal,
// mendukung tebasan AoE (sweep/spin/slam), tusukan menembus (pierce), dan proyektil.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3();

export class HitDetection {
  constructor(world, characters) {
    this.world = world; this.cm = characters;
    this.segs = [];
    this._pool = Array.from({ length: 4 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.2, pa: new THREE.Vector3(), pb: new THREE.Vector3(), has: false }));
  }

  segmentsFor(ch, def, attack) {
    const rig = ch.rig, J = rig.joints; let n = 0;
    const put = (a, b, r) => {
      const s = this._pool[n++];
      s.a.copy(a); s.b.copy(b); s.r = r;
      const prev = attack.prev && attack.prev[n - 1];
      s.has = !!prev; if (prev) { s.pa.copy(prev.a); s.pb.copy(prev.b); }
      return s;
    };
    const sc = ch.cfg.scale;
    if (rig.weaponTip) {
      rig.weaponBase.getWorldPosition(_a); rig.weaponTip.getWorldPosition(_b);
      const extraR = def.aoe ? 0.42 : 0.26;
      put(_a, _b, extraR + (ch.skillMods && def.aoe ? (ch.skillMods.sweepBonus || 0) * 0.4 : 0));
    } else if (rig.type === 'quadruped') {
      J.neck.getWorldPosition(_a);
      _b.set(0, 0, 0.26).applyMatrix4(J.head.matrixWorld);
      if (def.pose === 'pounce') { J.hips.getWorldPosition(_a); put(_a, _b, 0.52); } else put(_a, _b, 0.32);
    } else {
      const both = def.pose === 'smash' || def.pose === 'overhead';
      if (def.pose === 'clawL' || both) { J.elbowL.getWorldPosition(_a); J.wristL.getWorldPosition(_b); put(_a, _b, 0.34 * sc); }
      if (def.pose === 'clawR' || both || n === 0) { J.elbowR.getWorldPosition(_a); J.wristR.getWorldPosition(_b); put(_a, _b, 0.34 * sc); }
    }
    return n;
  }

  _segPointDist2(seg, bx, y0, y1, bz, out) {
    let best = Infinity;
    const test = (P) => {
      const cy = Math.min(y1, Math.max(y0, P.y)), dx = P.x - bx, dy = P.y - cy, dz = P.z - bz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < best) { best = d2; out.copy(P); }
    };
    for (let i = 0; i <= 5; i++) { _p.lerpVectors(seg.a, seg.b, i / 5); test(_p); }
    if (seg.has) for (let i = 1; i <= 2; i++) { _p.lerpVectors(seg.pb, seg.b, i / 3); test(_p); _p.lerpVectors(seg.pa, seg.a, i / 3); test(_p); }
    return best;
  }

  sweep(ch, attack, out) {
    out.hits.length = 0; out.props.length = 0;
    const def = attack.def, org = this.world.origin;
    if (def.isProjectile) return out; // ditangani proyektil di CombatManager
    const n = this.segmentsFor(ch, def, attack);
    if (!attack.prev) attack.prev = Array.from({ length: 4 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }));
    const segs = this._pool;
    const fx = Math.sin(ch.yaw), fz = Math.cos(ch.yaw);
    const sweepBonus = ch.isPlayer && ch.skillMods && def.aoe ? (ch.skillMods.sweepBonus || 0) : 0;
    const reach = (def.aoeRadius || def.reach) + ch.radius + 0.9 + sweepBonus;
    const maxTargets = def.maxTargets || (def.aoe ? 6 : def.pierce ? 4 : 3);
    const arcCos = def.arc ? Math.cos(def.arc * 0.5) : -0.25;
    const pt = new THREE.Vector3();

    for (const v of this.cm.list) {
      if (out.hits.length >= maxTargets) break;
      if (v === ch || !v.alive || !this.cm.hostileTo(ch, v) || attack.hitSet.has(v.id)) continue;
      const dx = v.pos.x - ch.pos.x, dz = v.pos.z - ch.pos.z, d = Math.hypot(dx, dz);
      if (d > reach + v.radius) continue;
      const dirDot = (dx * fx + dz * fz) / Math.max(d, 0.001);
      // Serangan AoE lingkaran penuh tidak menolak musuh di belakang
      if (!def.aoeRadius && def.arc < 6.0 && dirDot < arcCos && d > v.radius + 0.45) continue;

      const bx = v.pos.x - org.x, bz = v.pos.z - org.z;
      const y0 = v.pos.y + v.radius * 0.5, y1 = Math.max(y0, v.pos.y + v.cfg.height - v.radius * 0.3);

      // AoE radius (slam/spin/sweep): cek radius langsung agar kombo massal terasa responsif
      if (def.aoeRadius && d <= def.aoeRadius + v.radius + sweepBonus) {
        attack.hitSet.add(v.id);
        pt.set(bx, v.pos.y + v.cfg.height * 0.55, bz);
        out.hits.push({ victim: v, point: pt.clone() });
        continue;
      }
      if (def.aoe && d <= def.reach + v.radius + 0.55 + sweepBonus && (def.arc >= 6.0 || dirDot >= arcCos)) {
        attack.hitSet.add(v.id);
        pt.set(bx, v.pos.y + v.cfg.height * 0.62, bz);
        out.hits.push({ victim: v, point: pt.clone() });
        continue;
      }
      for (let i = 0; i < n; i++) {
        const s = segs[i], lim = s.r + v.radius;
        if (this._segPointDist2(s, bx, y0, y1, bz, pt) <= lim * lim) {
          attack.hitSet.add(v.id); out.hits.push({ victim: v, point: pt.clone() }); break;
        }
      }
    }

    const near = this.world.propsNear(ch.pos.x, ch.pos.z, def.reach + 2.4);
    for (const p of near) {
      if (!p.breakable || attack.hitSet.has(p.id)) continue;
      const bx = p.x - org.x, bz = p.z - org.z;
      for (let i = 0; i < n; i++) {
        const lim = segs[i].r + 0.55;
        if (this._segPointDist2(segs[i], bx, p.y + 0.1, p.y + 0.9, bz, pt) <= lim * lim) {
          attack.hitSet.add(p.id); out.props.push({ prop: p, point: pt.clone() }); break;
        }
      }
    }
    for (let i = 0; i < n; i++) { attack.prev[i].a.copy(segs[i].a); attack.prev[i].b.copy(segs[i].b); }
    return out;
  }
}
