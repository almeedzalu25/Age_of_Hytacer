// proceduralAnimation.js — animasi prosedural untuk rig humanoid & quadruped.
// Gerak dibangun dari rotasi joint: locomotion (gait sinus), stance, serangan 6 fase (anticipation, windup, execute,
// impact, follow-through, recovery), block, parry, dodge, hit reaction, jatuh, mati.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) * (1 - t);
const easeIn = t => t * t;
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const smooth = t => t * t * (3 - 2 * t);
const Z3 = [0, 0, 0];

// ------------------------------------------------------------------ POSES HUMANOID
const H_JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'];
const Q_JOINTS = ['hips', 'spine', 'neck', 'head', 'jaw', 'tail1', 'tail2', 'shoulderL', 'elbowL', 'shoulderR', 'elbowR', 'hipL', 'kneeL', 'hipR', 'kneeR'];
const ROOTK = ['dip', 'pitch', 'roll', 'yaw'];

const READY = {
  spine: [.08, -.22, 0], chest: [.03, -.18, 0], head: [0, .3, 0], hips: [0, -.12, 0],
  shoulderR: [-.9, -.12, -.16], elbowR: [-1.2, 0, 0], wristR: [.5, 0, 0],
  shoulderL: [-.55, 0, .3], elbowL: [-1.0, 0, 0],
  hipL: [-.22, 0, .06], kneeL: [.22, 0, 0], hipR: [.28, 0, -.06], kneeR: [.34, 0, 0], dip: -.06,
};
const BLOCK = {
  spine: [.12, -.1, 0], chest: [.1, -.05, 0], head: [.12, .1, 0], hips: [0, -.05, 0],
  shoulderR: [-1.05, .6, -.1], elbowR: [-1.5, 0, 0], wristR: [.3, .9, 0],
  shoulderL: [-.95, .3, .35], elbowL: [-1.35, 0, 0],
  hipL: [-.28, 0, .1], kneeL: [.35, 0, 0], hipR: [.32, 0, -.1], kneeR: [.45, 0, 0], dip: -.12,
};
const PARRY_END = { ...BLOCK, shoulderR: [-1.25, -.55, .35], elbowR: [-.7, 0, 0], wristR: [.4, -.5, 0], chest: [.05, .35, 0], hips: [0, .2, 0], dip: -.08 };

const J = (o) => o; // keterbacaan
const ATTACK_POSES = {
  slashRL: [
    J({ spine: [.05, -.4, 0], chest: [0, -.4, 0], shoulderR: [-1.0, -.3, -.3], hips: [0, -.2, 0], dip: -.1 }),
    J({ hips: [0, -.35, 0], spine: [0, -.55, 0], chest: [-.05, -.75, 0], head: [0, .6, 0], shoulderR: [-1.7, -.5, -.8], elbowR: [-.9, 0, 0], wristR: [.7, 0, 0], shoulderL: [-.3, 0, .5], hipL: [-.1, 0, .1], kneeL: [.15, 0, 0], hipR: [.5, 0, -.1], kneeR: [.6, 0, 0], pitch: -.08, dip: -.12 }),
    J({ hips: [0, .4, 0], spine: [.1, .35, 0], chest: [.1, .7, 0], head: [0, -.2, 0], shoulderR: [-1.25, .5, .55], elbowR: [-.35, 0, 0], wristR: [.15, 0, 0], shoulderL: [.3, 0, .45], elbowL: [-.5, 0, 0], hipL: [-.75, 0, .1], kneeL: [.45, 0, 0], hipR: [.35, 0, -.1], kneeR: [.15, 0, 0], pitch: .18, dip: -.2 }),
    J({ hips: [0, .45, 0], spine: [.1, .38, 0], chest: [.1, .8, 0], head: [0, -.25, 0], shoulderR: [-1.15, .62, .7], elbowR: [-.3, 0, 0], wristR: [.1, 0, 0], shoulderL: [.3, 0, .45], elbowL: [-.5, 0, 0], hipL: [-.78, 0, .1], kneeL: [.45, 0, 0], hipR: [.35, 0, -.1], kneeR: [.15, 0, 0], pitch: .2, dip: -.2 }),
    J({ hips: [0, .55, 0], spine: [.1, .45, 0], chest: [.1, 1.0, 0], shoulderR: [-.7, .9, 1.0], elbowR: [-.5, 0, 0], wristR: [.1, 0, 0], shoulderL: [.3, 0, .45], hipL: [-.7, 0, .1], kneeL: [.5, 0, 0], hipR: [.4, 0, -.1], kneeR: [.2, 0, 0], pitch: .2, dip: -.18 }),
    {},
  ],
  slashLR: [
    J({ spine: [.05, .1, 0], chest: [0, .2, 0], shoulderR: [-.95, .1, -.1], dip: -.08 }),
    J({ hips: [0, .35, 0], spine: [0, .4, 0], chest: [0, .7, 0], head: [0, -.5, 0], shoulderR: [-1.2, .9, .9], elbowR: [-.8, 0, 0], wristR: [.6, 0, 0], hipR: [-.1, 0, -.1], kneeR: [.15, 0, 0], hipL: [.45, 0, .1], kneeL: [.55, 0, 0], dip: -.12 }),
    J({ hips: [0, -.45, 0], spine: [.1, -.35, 0], chest: [.1, -.8, 0], head: [0, .4, 0], shoulderR: [-1.3, -.55, -.5], elbowR: [-.3, 0, 0], wristR: [.15, 0, 0], hipR: [-.75, 0, -.1], kneeR: [.45, 0, 0], hipL: [.35, 0, .1], kneeL: [.15, 0, 0], pitch: .18, dip: -.2 }),
    J({ hips: [0, -.5, 0], spine: [.1, -.4, 0], chest: [.1, -.9, 0], head: [0, .45, 0], shoulderR: [-1.2, -.7, -.6], elbowR: [-.3, 0, 0], hipR: [-.78, 0, -.1], kneeR: [.45, 0, 0], hipL: [.35, 0, .1], kneeL: [.15, 0, 0], pitch: .2, dip: -.2 }),
    J({ hips: [0, -.6, 0], spine: [.1, -.5, 0], chest: [.1, -1.1, 0], shoulderR: [-.9, -1.0, -.9], elbowR: [-.5, 0, 0], hipR: [-.7, 0, -.1], kneeR: [.5, 0, 0], hipL: [.4, 0, .1], kneeL: [.2, 0, 0], pitch: .2, dip: -.18 }),
    {},
  ],
  thrust: [
    J({ chest: [0, -.3, 0], shoulderR: [-.9, -.1, -.3], dip: -.1 }),
    J({ chest: [-.08, -.65, 0], spine: [0, -.4, 0], shoulderR: [-.5, -.2, -.7], elbowR: [-2.1, 0, 0], wristR: [1.0, 0, 0], shoulderL: [-.9, 0, .5], hipR: [.65, 0, -.06], kneeR: [.55, 0, 0], hipL: [-.2, 0, .06], kneeL: [.25, 0, 0], pitch: -.15, dip: -.18 }),
    J({ chest: [.1, .3, 0], spine: [.12, .2, 0], shoulderR: [-1.55, 0, -.1], elbowR: [-.08, 0, 0], wristR: [0, 0, 0], shoulderL: [.3, 0, .5], hipL: [-1.05, 0, .05], kneeL: [.6, 0, 0], hipR: [.75, 0, -.06], kneeR: [.1, 0, 0], pitch: .28, dip: -.3 }),
    J({ chest: [.12, .32, 0], spine: [.12, .2, 0], shoulderR: [-1.55, 0, -.1], elbowR: [-.05, 0, 0], wristR: [0, 0, 0], shoulderL: [.3, 0, .5], hipL: [-1.1, 0, .05], kneeL: [.62, 0, 0], hipR: [.78, 0, -.06], kneeR: [.1, 0, 0], pitch: .3, dip: -.32 }),
    J({ chest: [.1, .25, 0], spine: [.1, .15, 0], shoulderR: [-1.45, 0, -.1], elbowR: [-.15, 0, 0], shoulderL: [.2, 0, .5], hipL: [-1.0, 0, .05], kneeL: [.55, 0, 0], hipR: [.7, 0, -.06], pitch: .25, dip: -.28 }),
    {},
  ],
  overhead: [
    J({ chest: [-.1, 0, 0], shoulderR: [-1.4, 0, -.2], elbowR: [-1.2, 0, 0], shoulderL: [-1.2, 0, .3], dip: -.05 }),
    J({ chest: [-.45, 0, 0], spine: [-.2, 0, 0], head: [.3, 0, 0], shoulderR: [-2.75, 0, -.25], elbowR: [-.5, 0, 0], wristR: [.2, 0, 0], shoulderL: [-2.5, 0, .3], elbowL: [-.5, 0, 0], hipL: [-.2, 0, .06], hipR: [.2, 0, -.06], kneeL: [.2, 0, 0], kneeR: [.25, 0, 0], pitch: -.15, dip: -.05 }),
    J({ chest: [.7, 0, 0], spine: [.3, 0, 0], head: [-.3, 0, 0], shoulderR: [-1.45, 0, -.1], elbowR: [-.2, 0, 0], wristR: [.1, 0, 0], shoulderL: [-1.2, 0, .3], elbowL: [-.5, 0, 0], hipL: [-.9, 0, .06], kneeL: [.9, 0, 0], hipR: [.5, 0, -.06], kneeR: [.6, 0, 0], pitch: .3, dip: -.35 }),
    J({ chest: [.8, 0, 0], spine: [.32, 0, 0], head: [-.3, 0, 0], shoulderR: [-1.25, 0, -.1], elbowR: [-.15, 0, 0], shoulderL: [-1.05, 0, .3], elbowL: [-.4, 0, 0], hipL: [-.95, 0, .06], kneeL: [.95, 0, 0], hipR: [.5, 0, -.06], kneeR: [.6, 0, 0], pitch: .34, dip: -.4 }),
    J({ chest: [.85, 0, 0], spine: [.35, 0, 0], shoulderR: [-1.0, 0, -.1], elbowR: [-.2, 0, 0], shoulderL: [-.9, 0, .3], hipL: [-.9, 0, .06], kneeL: [.9, 0, 0], hipR: [.5, 0, -.06], kneeR: [.6, 0, 0], pitch: .36, dip: -.4 }),
    {},
  ],
  // cakar werewolf: kiri lalu kanan
  clawL: [
    J({ chest: [.05, .25, 0], shoulderL: [-.5, 0, .5], dip: -.08 }),
    J({ hips: [0, .3, 0], chest: [0, .75, 0], spine: [0, .3, 0], shoulderL: [-1.5, .6, 1.0], elbowL: [-.9, 0, 0], shoulderR: [-.4, 0, -.5], dip: -.15, pitch: -.08 }),
    J({ hips: [0, -.35, 0], chest: [.1, -.8, 0], spine: [.1, -.3, 0], shoulderL: [-1.2, -.7, -.3], elbowL: [-.2, 0, 0], shoulderR: [.3, 0, -.4], hipL: [-.5, 0, .1], hipR: [.4, 0, -.1], kneeL: [.4, 0, 0], pitch: .2, dip: -.22 }),
    J({ hips: [0, -.4, 0], chest: [.1, -.9, 0], spine: [.1, -.35, 0], shoulderL: [-1.1, -.9, -.4], elbowL: [-.2, 0, 0], shoulderR: [.3, 0, -.4], hipL: [-.5, 0, .1], hipR: [.4, 0, -.1], kneeL: [.4, 0, 0], pitch: .22, dip: -.22 }),
    J({ hips: [0, -.5, 0], chest: [.1, -1.0, 0], shoulderL: [-.7, -1.1, -.6], elbowL: [-.4, 0, 0], shoulderR: [.2, 0, -.4], pitch: .2, dip: -.2 }),
    {},
  ],
  clawR: [
    J({ chest: [.05, -.25, 0], shoulderR: [-.5, 0, -.5], dip: -.08 }),
    J({ hips: [0, -.3, 0], chest: [0, -.75, 0], spine: [0, -.3, 0], shoulderR: [-1.5, -.6, -1.0], elbowR: [-.9, 0, 0], shoulderL: [-.4, 0, .5], dip: -.15, pitch: -.08 }),
    J({ hips: [0, .35, 0], chest: [.1, .8, 0], spine: [.1, .3, 0], shoulderR: [-1.2, .7, .3], elbowR: [-.2, 0, 0], shoulderL: [.3, 0, .4], hipR: [-.5, 0, -.1], hipL: [.4, 0, .1], kneeR: [.4, 0, 0], pitch: .2, dip: -.22 }),
    J({ hips: [0, .4, 0], chest: [.1, .9, 0], spine: [.1, .35, 0], shoulderR: [-1.1, .9, .4], elbowR: [-.2, 0, 0], shoulderL: [.3, 0, .4], hipR: [-.5, 0, -.1], hipL: [.4, 0, .1], kneeR: [.4, 0, 0], pitch: .22, dip: -.22 }),
    J({ hips: [0, .5, 0], chest: [.1, 1.0, 0], shoulderR: [-.7, 1.1, .6], elbowR: [-.4, 0, 0], shoulderL: [.2, 0, .4], pitch: .2, dip: -.2 }),
    {},
  ],
  // kombo massal: tebasan lebar & putar
  sweepRL: [
    J({ hips: [0, -.5, 0], spine: [.08, -.55, 0], chest: [0, -.65, 0], shoulderR: [-1.5, -.7, -.95], elbowR: [-.4, 0, 0], dip: -.12 }),
    J({ hips: [0, -.65, 0], spine: [.08, -.65, 0], chest: [0, -.85, 0], shoulderR: [-1.5, -.95, -1.1], elbowR: [-.25, 0, 0], dip: -.18 }),
    J({ hips: [0, .65, 0], spine: [.12, .55, 0], chest: [.1, .95, 0], shoulderR: [-1.45, .85, .85], elbowR: [-.15, 0, 0], shoulderL: [.2, 0, .6], pitch: .14, dip: -.22 }),
    J({ hips: [0, .75, 0], spine: [.12, .6, 0], chest: [.1, 1.05, 0], shoulderR: [-1.35, .95, 1.0], elbowR: [-.2, 0, 0], pitch: .16, dip: -.22 }),
    J({ hips: [0, .85, 0], chest: [.1, 1.15, 0], shoulderR: [-1.0, 1.1, 1.2], dip: -.18 }),
    {},
  ],
  sweepLR: [
    J({ hips: [0, .5, 0], spine: [.08, .55, 0], chest: [0, .65, 0], shoulderR: [-1.5, .95, 1.0], elbowR: [-.35, 0, 0], dip: -.12 }),
    J({ hips: [0, .65, 0], spine: [.08, .65, 0], chest: [0, .85, 0], shoulderR: [-1.5, 1.05, 1.1], elbowR: [-.25, 0, 0], dip: -.18 }),
    J({ hips: [0, -.65, 0], spine: [.12, -.55, 0], chest: [.1, -.95, 0], shoulderR: [-1.45, -.85, -.85], elbowR: [-.15, 0, 0], pitch: .14, dip: -.22 }),
    J({ hips: [0, -.75, 0], spine: [.12, -.6, 0], chest: [.1, -1.05, 0], shoulderR: [-1.35, -.95, -1.0], elbowR: [-.2, 0, 0], pitch: .16, dip: -.22 }),
    J({ hips: [0, -.85, 0], chest: [.1, -1.15, 0], shoulderR: [-1.0, -1.1, -1.2], dip: -.18 }),
    {},
  ],
  spin: [
    J({ hips: [0, -.7, 0], chest: [.08, -.7, 0], shoulderR: [-1.5, -.8, -1.1], elbowR: [-.2, 0, 0], shoulderL: [-.8, 0, .9], dip: -.22 }),
    J({ hips: [0, -1.1, 0], chest: [.1, -1.0, 0], shoulderR: [-1.5, -.9, -1.2], elbowR: [-.15, 0, 0], yaw: -.7, dip: -.26 }),
    J({ hips: [0, .8, 0], chest: [.14, .8, 0], shoulderR: [-1.55, .95, 1.15], elbowR: [-.1, 0, 0], yaw: 2.8, pitch: .15, dip: -.28 }),
    J({ hips: [0, 1.0, 0], chest: [.16, 1.0, 0], shoulderR: [-1.45, 1.1, 1.2], yaw: 5.5, pitch: .18, dip: -.28 }),
    J({ hips: [0, .2, 0], chest: [.08, .3, 0], shoulderR: [-1.1, .7, .8], yaw: 6.28, dip: -.18 }),
    {},
  ],
};

// ------------------------------------------------------------------ POSES QUADRUPED
const QATTACK = {
  bite: [
    J({ dip: -.06, neck: [-.2, 0, 0], jaw: [.3, 0, 0] }),
    J({ dip: -.1, pitch: -.12, neck: [-.55, 0, 0], head: [-.15, 0, 0], jaw: [.75, 0, 0], spine: [-.08, 0, 0], hipL: [.2, 0, 0], hipR: [.2, 0, 0], kneeL: [.4, 0, 0], kneeR: [.4, 0, 0], shoulderL: [.35, 0, 0], shoulderR: [.35, 0, 0] }),
    J({ dip: -.14, pitch: .18, neck: [.55, 0, 0], head: [.1, 0, 0], jaw: [.05, 0, 0], spine: [.12, 0, 0], shoulderL: [-.7, 0, 0], shoulderR: [-.7, 0, 0], elbowL: [.3, 0, 0], elbowR: [.3, 0, 0], hipL: [-.2, 0, 0], hipR: [-.2, 0, 0] }),
    J({ dip: -.14, pitch: .2, neck: [.6, 0, 0], jaw: [0, 0, 0], spine: [.14, 0, 0], shoulderL: [-.75, 0, 0], shoulderR: [-.75, 0, 0], elbowL: [.3, 0, 0], elbowR: [.3, 0, 0], hipL: [-.2, 0, 0], hipR: [-.2, 0, 0] }),
    J({ dip: -.1, pitch: .1, neck: [.4, .55, 0], jaw: [.3, 0, 0], shoulderL: [-.4, 0, 0], shoulderR: [-.4, 0, 0] }),
    {},
  ],
  pounce: [
    J({ dip: -.18, pitch: .05, neck: [-.2, 0, 0], hipL: [.3, 0, 0], hipR: [.3, 0, 0], kneeL: [.8, 0, 0], kneeR: [.8, 0, 0], shoulderL: [.5, 0, 0], shoulderR: [.5, 0, 0] }),
    J({ dip: -.3, pitch: .1, neck: [.1, 0, 0], jaw: [.4, 0, 0], hipL: [.5, 0, 0], hipR: [.5, 0, 0], kneeL: [1.2, 0, 0], kneeR: [1.2, 0, 0], shoulderL: [.7, 0, 0], shoulderR: [.7, 0, 0], elbowL: [.6, 0, 0], elbowR: [.6, 0, 0], tail1: [.4, 0, 0] }),
    J({ dip: .1, pitch: -.4, neck: [.2, 0, 0], jaw: [.9, 0, 0], shoulderL: [-1.2, 0, 0], shoulderR: [-1.2, 0, 0], elbowL: [-.2, 0, 0], elbowR: [-.2, 0, 0], hipL: [.9, 0, 0], hipR: [.9, 0, 0], kneeL: [.1, 0, 0], kneeR: [.1, 0, 0], spine: [-.1, 0, 0] }),
    J({ dip: 0, pitch: -.1, neck: [.6, 0, 0], jaw: [0, 0, 0], shoulderL: [-1.0, 0, 0], shoulderR: [-1.0, 0, 0], hipL: [.6, 0, 0], hipR: [.6, 0, 0] }),
    J({ dip: -.15, pitch: .1, neck: [.3, 0, 0], jaw: [.3, 0, 0], shoulderL: [-.3, 0, 0], shoulderR: [-.3, 0, 0], hipL: [-.2, 0, 0], hipR: [-.2, 0, 0] }),
    {},
  ],
};

const PHASE_EASE = [easeOut, easeInOut, easeIn, t => t, easeOut, easeInOut];
const PHASES = ['anticipation', 'windup', 'execute', 'impact', 'follow', 'recovery'];

class BaseAnimator {
  constructor(rig, names) {
    this.rig = rig; this.J = rig.joints; this.names = names;
    this.t = 0; this.gait = 0; this.moveW = 0; this.airW = 0; this.stanceW = 0; this.blockW = 0;
    this.cur = {}; this.tgt = {}; this.root = { dip: 0, pitch: 0, roll: 0, yaw: 0 };
    for (const n of names) { this.cur[n] = [0, 0, 0]; this.tgt[n] = [0, 0, 0]; }
    this.hipH = rig.hipHeight;
    this.rest = rig.rest || {};
  }
  _zero() { for (const n of this.names) { const a = this.tgt[n]; a[0] = a[1] = a[2] = 0; } this.rootT = { dip: 0, pitch: 0, roll: 0, yaw: 0 }; }
  _put(pose, w = 1, into = this.tgt) {      // tambahkan pose (partial) berbobot ke target
    for (const k in pose) {
      if (ROOTK.includes(k)) { this.rootT[k] += pose[k] * w; continue; }
      const a = into[k]; if (!a) continue; const p = pose[k];
      a[0] += p[0] * w; a[1] += p[1] * w; a[2] += p[2] * w;
    }
  }
  _blendPose(p0, p1, u) {                  // interpolasi dua pose (union kunci) -> objek pose baru
    const out = {};
    const keys = new Set([...Object.keys(p0), ...Object.keys(p1)]);
    for (const k of keys) {
      if (ROOTK.includes(k)) out[k] = lerp(p0[k] || 0, p1[k] || 0, u);
      else { const a = p0[k] || Z3, b = p1[k] || Z3; out[k] = [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; }
    }
    return out;
  }
  _attackPose(act, base) {
    const keys = (this.rig.type === 'quadruped' ? QATTACK : ATTACK_POSES)[act.attack.pose] || [];
    const full = i => ({ ...base, ...(keys[i] || {}) });
    const i = clamp(act.phaseIdx, 0, 5);
    const from = i === 0 ? base : full(i - 1), to = i === 5 ? base : full(i);
    const u = PHASE_EASE[i](clamp(act.phaseT, 0, 1));
    return this._blendPose(from, to, u);
  }
  _apply(dt, k = 34) {
    const f = 1 - Math.exp(-dt * k), J = this.J;
    for (const n of this.names) {
      const j = J[n]; if (!j) continue;
      const c = this.cur[n], t = this.tgt[n], r = this.rest[n] || Z3;
      c[0] += (t[0] - c[0]) * f; c[1] += (t[1] - c[1]) * f; c[2] += (t[2] - c[2]) * f;
      j.rotation.set(c[0] + r[0], c[1] + r[1], c[2] + r[2]);
    }
    const R = this.root, T = this.rootT;
    for (const q of ROOTK) R[q] += (T[q] - R[q]) * f;
    J.body.position.y = this.hipH + R.dip;
    J.body.rotation.set(R.pitch, R.yaw, R.roll);
  }
}

// ======================================================================= HUMANOID
export class HumanoidAnimator extends BaseAnimator {
  constructor(rig) { super(rig, H_JOINTS); this.armedR = !!rig.weapon; }

  update(dt, s) {
    this.t += dt;
    const sp = s.speed, run = clamp(sp / 6, 0, 1.3);
    this.moveW += (clamp(sp / 0.8, 0, 1) - this.moveW) * Math.min(1, dt * 10);
    this.airW += ((s.airborne ? 1 : 0) - this.airW) * Math.min(1, dt * 12);
    this.stanceW += (s.stance - this.stanceW) * Math.min(1, dt * 6);
    this.gait += dt * (7.5 + sp * 0.9) * this.moveW;
    this._zero();
    const g = this.gait, mw = this.moveW, A = lerp(0.38, 0.95, clamp(run, 0, 1)), aw = this.airW, st = this.stanceW;
    // --- dasar locomotion
    const L = {
      hipL: [-Math.sin(g) * A * mw, 0, .03], hipR: [Math.sin(g) * A * mw, 0, -.03],
      kneeL: [(Math.max(0, Math.cos(g)) * (0.5 + run * 0.9) + 0.05) * mw, 0, 0], kneeR: [(Math.max(0, -Math.cos(g)) * (0.5 + run * 0.9) + 0.05) * mw, 0, 0],
      ankleL: [Math.max(0, Math.cos(g)) * -.2 * mw, 0, 0], ankleR: [Math.max(0, -Math.cos(g)) * -.2 * mw, 0, 0],
      shoulderL: [Math.sin(g) * A * 0.75 * mw, 0, .1], elbowL: [-(0.2 + 0.7 * run * mw), 0, 0],
      shoulderR: [-Math.sin(g) * A * (this.armedR ? 0.3 : 0.75) * mw - (this.armedR ? .15 : 0), 0, -.1], elbowR: [-(0.25 + (this.armedR ? .5 : .7 * run * mw)), 0, 0], wristR: [this.armedR ? .6 : 0, 0, 0],
      spine: [.04 + .22 * clamp(run, 0, 1.2) * mw + Math.sin(this.t * 1.6) * .012, Math.sin(g) * .12 * mw, 0],
      chest: [Math.sin(this.t * 1.6) * .014, -Math.sin(g) * .1 * mw, 0],
      head: [-.05 - .12 * run * mw, 0, 0], hips: [0, -Math.sin(g) * .1 * mw, Math.sin(g) * .035 * mw],
      dip: -Math.abs(Math.cos(g)) * .05 * run * mw,
    };
    this._put(L);
    // --- stance siaga (menimpa lengan/torso bila tidak sedang berlari kencang)
    if (st > 0.01) {
      const w = st * (1 - clamp(run - 0.55, 0, 0.45) / 0.45 * 0.6);
      const sub = {};
      for (const k in READY) sub[k] = READY[k];
      for (const n of ['shoulderL', 'elbowL', 'shoulderR', 'elbowR', 'wristR', 'spine', 'chest', 'head', 'hips']) {
        const a = this.tgt[n], r = READY[n] || Z3;
        a[0] = lerp(a[0], r[0], w); a[1] = lerp(a[1], r[1], w); a[2] = lerp(a[2], r[2], w);
      }
      const lw = w * (1 - mw);
      for (const n of ['hipL', 'kneeL', 'hipR', 'kneeR']) { const a = this.tgt[n], r = READY[n]; a[0] = lerp(a[0], r[0], lw); a[2] = lerp(a[2], r[2], lw); }
      this.rootT.dip = lerp(this.rootT.dip, READY.dip, lw);
    }
    // --- di udara
    if (aw > 0.01) {
      this._put({ hipL: [-.7, 0, 0], kneeL: [1.0, 0, 0], hipR: [-.1, 0, 0], kneeR: [.6, 0, 0], shoulderL: [-.6, 0, .6], shoulderR: [-.6, 0, -.6], elbowL: [-.5, 0, 0], elbowR: [-.5, 0, 0] }, aw * 0.9);
    }
    // --- aksi
    const act = s.action;
    let aw2 = 0;
    const base = {}; // pose dasar saat aksi (READY)
    if (act.kind === 'attack') {
      const el = act.elapsed, dur = act.dur;
      aw2 = Math.min(1, el / 0.05) * clamp((dur - el) / 0.14, 0, 1);
      const pose = this._attackPose(act, READY);
      this._overlay(pose, aw2);
    } else if (act.kind === 'block') {
      this.blockW += (1 - this.blockW) * Math.min(1, dt * 18);
      const flash = act.flash || 0;
      const pose = { ...BLOCK, pitch: -flash * .22, shoulderR: [BLOCK.shoulderR[0] + flash * .2, BLOCK.shoulderR[1], BLOCK.shoulderR[2]] };
      this._overlay(pose, this.blockW);
    } else if (act.kind === 'parry') {
      const u = easeOut(clamp(act.elapsed / act.dur, 0, 1));
      this._overlay(this._blendPose(BLOCK, PARRY_END, u), 1);
    } else if (act.kind === 'dodge') this._dodge(act);
    else if (act.kind === 'sky') this._sky(act);
    else if (act.kind === 'hit' || act.kind === 'dead') this._hit(act);
    if (act.kind !== 'block') this.blockW = 0;
    // --- jubah
    if (this.J.cloak) {
      const wind = s.wind || 0;
      const skyFlare = act.kind === 'sky' ? 0.55 : 0;
      this.J.cloak.rotation.x = clamp(0.1 + sp * 0.075 + wind * 0.02 + Math.sin(this.t * 2.1 + wind) * 0.04 + aw * 0.4 + skyFlare, 0, 1.25);
    }
    this._apply(dt, act.kind === 'attack' || act.kind === 'sky' ? 46 : 30);
  }

  _sky(act) {
    const ph = act.skyPhase, e = act.elapsed;
    if (ph === 'prep') {
      const u = clamp(e / 0.55, 0, 1);
      this._put({ spine: [.35, 0, 0], chest: [.25, 0, 0], head: [-.4, 0, 0], hipL: [-.7, 0, .12], hipR: [.4, 0, -.12], kneeL: [.95, 0, 0], kneeR: [.85, 0, 0], shoulderR: [-2.2, -.4, -.6], shoulderL: [-1.4, 0, .8], dip: -.38 * u }, 1);
    } else if (ph === 'leap') {
      this._put({ spine: [-.25, 0, 0], chest: [-.2, 0, 0], head: [.25, 0, 0], hipL: [-.6, 0, .06], kneeL: [1.1, 0, 0], hipR: [.25, 0, -.06], kneeR: [.5, 0, 0], shoulderR: [-2.8, 0, -.3], shoulderL: [-2.4, 0, .5], dip: 0 }, 1);
    } else if (ph === 'hover') {
      this._put({ spine: [-.3, 0, 0], chest: [-.35, 0, 0], head: [.45, 0, 0], shoulderR: [-2.95, 0, -.25], elbowR: [-.3, 0, 0], shoulderL: [-2.6, 0, .4], hipL: [-.5, 0, .12], hipR: [.1, 0, -.12], kneeL: [.9, 0, 0], kneeR: [.7, 0, 0], pitch: .25 }, 1);
    } else if (ph === 'dive') {
      this._put({ spine: [.55, 0, 0], chest: [.45, 0, 0], head: [-.5, 0, 0], shoulderR: [-1.8, 0, -.1], elbowR: [-.1, 0, 0], shoulderL: [.3, 0, .7], hipL: [-.9, 0, .1], kneeL: [.8, 0, 0], pitch: .75 }, 1);
    } else if (ph === 'impact') {
      const k = clamp(1 - e / 0.55, 0, 1);
      this._put({ spine: [.75, 0, 0], chest: [.55, 0, 0], head: [-.5, 0, 0], shoulderR: [-1.1, 0, -.1], elbowR: [-.2, 0, 0], shoulderL: [-.9, 0, .7], hipL: [-1.1, 0, .15], kneeL: [1.3, 0, 0], hipR: [.5, 0, -.15], kneeR: [1.1, 0, 0], pitch: .35 * k + .1, dip: -.48 }, 1);
    }
  }

  _overlay(pose, w) {
    // joint bagian atas mendapat bobot penuh; kaki sedikit lebih rendah agar footwork locomotion tetap terbaca
    for (const n of H_JOINTS) {
      const p = pose[n]; if (!p) continue;
      const lower = n.startsWith('hip') && n !== 'hips' || n.startsWith('knee') || n.startsWith('ankle');
      const ww = lower ? Math.min(1, w * 0.85) : w, a = this.tgt[n];
      a[0] = lerp(a[0], p[0], ww); a[1] = lerp(a[1], p[1], ww); a[2] = lerp(a[2], p[2], ww);
    }
    for (const k of ROOTK) this.rootT[k] = lerp(this.rootT[k], pose[k] || 0, w);
  }

  _dodge(act) {
    const p = clamp(act.elapsed / act.dur, 0, 1), s = Math.sin(Math.PI * p);
    const kind = act.dodgeKind || 'roll';
    if (kind === 'backstep') {
      // Lompat mundur ringkas saat diam
      this._put({ spine: [-.25, 0, 0], chest: [-.15, 0, 0], hipL: [-.45, 0, .08], kneeL: [.65, 0, 0], hipR: [.35, 0, -.08], kneeR: [.4, 0, 0], shoulderL: [-.6, 0, .6], shoulderR: [-.7, 0, -.5], dip: .08 * s - .12 * (1 - s) }, s);
      this.rootT.pitch = -.35 * s;
      return;
    }
    // Guling bahu penuh: tunduk -> putar bahu -> bangun
    const tuck = Math.sin(Math.PI * clamp(p * 1.15 - 0.05, 0, 1));
    const sx = act.dirX, sz = act.dirZ;
    const isLong = kind === 'long';
    this._put({
      spine: [1.05, sx * 0.25, 0], chest: [.65, sx * 0.3, 0], head: [.55, 0, 0],
      hipL: [-1.45, 0, 0], hipR: [-1.45, 0, 0], kneeL: [1.9, 0, 0], kneeR: [1.9, 0, 0],
      shoulderL: [-1.1, 0, .35], shoulderR: [-1.1, 0, -.35], elbowL: [-1.6, 0, 0], elbowR: [-1.6, 0, 0],
      dip: isLong ? -.48 : -.42,
    }, tuck);
    const spinDir = sz >= -0.25 ? 1 : -1;
    this.rootT.pitch = easeInOut(p) * Math.PI * 2 * spinDir * (Math.abs(sx) > 0.75 ? 0.55 : 1.0);
    this.rootT.roll = -sx * easeInOut(p) * Math.PI * 2 * (Math.abs(sx) > 0.5 ? 0.75 : 0.2);
    this.rootT.dip -= (isLong ? 0.18 : 0.14) * tuck;
    this.root.pitch = this.rootT.pitch;
    this.root.roll = this.rootT.roll;
  }

  _hit(act) {
    const dur = act.dur, e = act.elapsed, p = clamp(e / dur, 0, 1);
    const str = act.strength, dx = act.dirX, dz = act.dirZ;
    if (act.hitKind === 'fall' || act.kind === 'dead') {
      const fallT = act.kind === 'dead' ? Math.min(1, e / 0.55) : Math.min(1, e / 0.45);
      let down = easeIn(fallT);
      if (act.kind !== 'dead') { const up = clamp((e - (dur - 0.75)) / 0.75, 0, 1); down *= 1 - easeInOut(up); }
      const back = dz <= 0 ? -1 : 1;
      this.rootT.pitch = back * (Math.PI / 2) * down * (Math.abs(dx) > 0.75 ? 0.3 : 1);
      this.rootT.roll = -Math.sign(dx || 0.0001) * (Math.abs(dx) > 0.75 ? Math.PI / 2 : 0.3) * down;
      this.rootT.dip = -(this.hipH - 0.2) * down;
      this._put({ shoulderL: [-.4, 0, 1.0], shoulderR: [-.4, 0, -1.0], hipL: [-.3, 0, .3], hipR: [-.1, 0, -.3], kneeL: [.6, 0, 0], kneeR: [.3, 0, 0], head: [-.3 * back, 0, 0] }, down);
      return;
    }
    const spring = Math.cos(p * Math.PI * 2.2) * Math.pow(1 - p, 1.4);
    const amp = str * (p < 0.12 ? p / 0.12 : 1) * Math.pow(1 - p, 1.2);
    const pitch = dz * amp * 0.55, roll = -dx * amp * 0.5;
    this.rootT.pitch = pitch; this.rootT.roll = roll; this.rootT.yaw = -dx * amp * 0.5; this.rootT.dip = -amp * 0.16 - Math.abs(spring) * 0.03;
    this._put({
      chest: [pitch * 0.9, -dx * amp * 0.5, 0], head: [-pitch * 1.4, dx * amp * 0.6, 0],
      shoulderL: [amp * 0.5, 0, amp * 0.6], shoulderR: [amp * 0.5, 0, -amp * 0.6], elbowL: [-amp * 0.4, 0, 0], elbowR: [-amp * 0.4, 0, 0],
      hipL: [-amp * 0.25 * Math.sign(dz || 1), 0, amp * 0.2], hipR: [amp * 0.3 * Math.sign(dz || 1), 0, -amp * 0.2], kneeL: [amp * 0.4, 0, 0], kneeR: [amp * 0.5, 0, 0],
    }, 1);
  }
}

// ======================================================================= QUADRUPED
export class QuadrupedAnimator extends BaseAnimator {
  constructor(rig) { super(rig, Q_JOINTS); }

  update(dt, s) {
    this.t += dt;
    const sp = s.speed, run = clamp(sp / 8, 0, 1.3);
    this.moveW += (clamp(sp / 0.7, 0, 1) - this.moveW) * Math.min(1, dt * 10);
    this.airW += ((s.airborne ? 1 : 0) - this.airW) * Math.min(1, dt * 12);
    this.stanceW += (s.stance - this.stanceW) * Math.min(1, dt * 6);
    this.gait += dt * (8 + sp * 1.25) * this.moveW;
    this._zero();
    const g = this.gait, mw = this.moveW, A = lerp(0.35, 0.85, clamp(run, 0, 1)), B = 0.5 + run * 0.9, st = this.stanceW;
    const idle = 1 - mw;
    const L = {
      shoulderL: [-Math.sin(g) * A * mw, 0, 0], hipR: [-Math.sin(g) * A * 0.9 * mw, 0, 0],
      shoulderR: [Math.sin(g) * A * mw, 0, 0], hipL: [Math.sin(g) * A * 0.9 * mw, 0, 0],
      elbowL: [Math.max(0, Math.cos(g)) * B * mw, 0, 0], kneeR: [Math.max(0, Math.cos(g)) * B * mw + .15, 0, 0],
      elbowR: [Math.max(0, -Math.cos(g)) * B * mw, 0, 0], kneeL: [Math.max(0, -Math.cos(g)) * B * mw + .15, 0, 0],
      spine: [Math.sin(2 * g) * .03 * mw + Math.sin(this.t * 1.5) * .012, Math.sin(g) * .08 * run * mw, 0],
      hips: [0, -Math.sin(g) * .08 * run * mw, 0],
      neck: [.1 - run * .1 * mw + st * .22, Math.sin(g) * -.05 * mw, 0],
      head: [-.05 + Math.sin(this.t * .8) * .05 * idle, Math.sin(this.t * .7) * .25 * idle * (1 - st), 0],
      tail1: [-.2 - run * .3 * mw + st * .2, Math.sin(this.t * 2.2) * .28 + Math.sin(g) * .15 * mw, 0],
      tail2: [-.1, Math.sin(this.t * 2.6 + 1) * .3, 0],
      dip: Math.cos(2 * g) * .025 * run * mw - st * .05, pitch: 0,
    };
    this._put(L);
    if (this.airW > 0.01) this._put({ shoulderL: [-1.0, 0, 0], shoulderR: [-1.0, 0, 0], hipL: [.8, 0, 0], hipR: [.8, 0, 0], neck: [.1, 0, 0] }, this.airW * 0.9);
    const act = s.action;
    if (act.kind === 'attack') {
      const el = act.elapsed, dur = act.dur, w = Math.min(1, el / 0.05) * clamp((dur - el) / 0.14, 0, 1);
      const pose = this._attackPose(act, {});
      for (const n of Q_JOINTS) { const a = this.tgt[n], p = pose[n] || Z3; a[0] = lerp(a[0], p[0] + 0, w); a[1] = lerp(a[1], p[1], w); a[2] = lerp(a[2], p[2], w); }
      for (const k of ROOTK) this.rootT[k] = lerp(this.rootT[k], pose[k] || 0, w);
    } else if (act.kind === 'dodge') {
      const p = clamp(act.elapsed / act.dur, 0, 1), sn = Math.sin(Math.PI * p);
      this.rootT.roll = -act.dirX * .5 * sn; this.rootT.pitch = act.dirZ * .3 * sn; this.rootT.dip -= .1 * sn;
      this._put({ shoulderL: [-.6, 0, 0], shoulderR: [-.6, 0, 0], hipL: [.6, 0, 0], hipR: [.6, 0, 0] }, sn);
    } else if (act.kind === 'hit' || act.kind === 'dead') this._hit(act);
    this._apply(dt, act.kind === 'attack' ? 46 : 30);
  }

  _hit(act) {
    const dur = act.dur, e = act.elapsed, p = clamp(e / dur, 0, 1), str = act.strength, dx = act.dirX, dz = act.dirZ;
    if (act.hitKind === 'fall' || act.kind === 'dead') {
      let down = easeIn(Math.min(1, e / (act.kind === 'dead' ? 0.5 : 0.4)));
      if (act.kind !== 'dead') { const up = clamp((e - (dur - 0.7)) / 0.7, 0, 1); down *= 1 - easeInOut(up); }
      this.rootT.roll = (dx >= 0 ? -1 : 1) * (Math.PI / 2) * down;
      this.rootT.dip = -(this.hipH - 0.2) * down;
      this._put({ shoulderL: [-.5, 0, 0], shoulderR: [-.9, 0, 0], hipL: [.5, 0, 0], hipR: [.2, 0, 0], neck: [-.3, .3, 0], jaw: [.5, 0, 0], tail1: [.4, 0, 0] }, down);
      return;
    }
    const amp = str * (p < 0.12 ? p / 0.12 : 1) * Math.pow(1 - p, 1.2);
    this.rootT.pitch = dz * amp * .5; this.rootT.roll = -dx * amp * .4; this.rootT.dip = -amp * .14; this.rootT.yaw = -dx * amp * .4;
    this._put({ neck: [-dz * amp * 1.0, -dx * amp * .6, 0], jaw: [amp * .6, 0, 0], shoulderL: [amp * .4, 0, 0], shoulderR: [amp * .4, 0, 0], hipL: [-amp * .2, 0, 0], hipR: [-amp * .2, 0, 0], tail1: [amp * .6, 0, 0] }, 1);
  }
}

export function createAnimator(rig) { return rig.type === 'quadruped' ? new QuadrupedAnimator(rig) : new HumanoidAnimator(rig); }
export { PHASES };
