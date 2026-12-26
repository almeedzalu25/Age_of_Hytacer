// proceduralRig.js — rig prosedural humanoid & quadruped dari primitif Three.js (tanpa Blender/GLB).
// Setiap joint adalah THREE.Group; animasi menulis rotation joint. Jika model GLB tersedia, attachGLB() menyalin
// pemetaan joint berdasarkan nama tulang (opsional) — rig prosedural dipakai sebagai cadangan.
import * as THREE from 'three';

const matCache = new Map();
function mat(color, o = {}) {
  const k = color + '|' + (o.rough ?? 0.85) + '|' + (o.emissive ?? 0);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0.05, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.emissive ? 1.4 : 0 }));
  return matCache.get(k);
}
const geoCache = new Map();
function geo(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
const capsule = (r, l) => geo(`cap${r}_${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 8));
const box = (w, h, d) => geo(`box${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
const sphere = r => geo(`sph${r}`, () => new THREE.SphereGeometry(r, 12, 10));
const cone = (r, h, s = 6) => geo(`cone${r}_${h}_${s}`, () => new THREE.ConeGeometry(r, h, s));

function mesh(g, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = false; return o;
}
const joint = (name, parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g; };

export function buildHumanoid(cfg) {
  const C = cfg.colors, beast = !!cfg.beast;
  const root = new THREE.Group(); root.name = cfg.id + '_root';
  const hipH = 0.97;
  const body = joint('body', root, 0, hipH, 0);
  const hips = joint('hips', body);
  const J = { body, hips };
  const skin = mat(beast ? C.skin : C.skin), cloth = mat(C.cloth), armor = mat(C.armor, { rough: 0.6, metal: 0.15 });
  const bulk = beast ? 1.35 : 1.0, arm = beast ? 1.2 : 1.0;

  hips.add(mesh(capsule(0.15 * bulk, 0.1), cloth, 0, 0.0, 0));
  J.spine = joint('spine', hips, 0, 0.06, 0);
  J.spine.add(mesh(capsule(0.14 * bulk, 0.1), cloth, 0, 0.1, 0));
  J.chest = joint('chest', J.spine, 0, 0.18, 0);
  J.chest.add(mesh(capsule(0.17 * bulk, 0.12), beast ? mat(C.fur) : armor, 0, 0.14, 0));
  J.chest.add(mesh(box(0.38 * bulk, 0.07, 0.24 * bulk), cloth, 0, -0.04, 0));      // sabuk/perut
  J.neck = joint('neck', J.chest, 0, 0.40, 0);
  J.neck.add(mesh(capsule(0.05, 0.05), skin, 0, 0.03, 0));
  J.head = joint('head', J.neck, 0, 0.11, 0);
  J.head.add(mesh(sphere(beast ? 0.13 : 0.115), beast ? mat(C.fur) : skin, 0, 0.04, 0.0));
  if (beast) {
    J.head.add(mesh(box(0.1, 0.09, 0.17), mat(C.fur), 0, 0.0, 0.14));                  // moncong
    J.head.add(mesh(box(0.08, 0.025, 0.12), mat(0xe8e0d0), 0, -0.05, 0.14));           // rahang/taring
    for (const s of [-1, 1]) {
      J.head.add(mesh(cone(0.045, 0.14), mat(C.hair), s * 0.075, 0.17, -0.02));       // telinga
      J.head.add(mesh(box(0.025, 0.02, 0.02), mat(C.accent, { emissive: C.accent }), s * 0.055, 0.07, 0.115, false));
    }
  } else {
    J.head.add(mesh(sphere(0.122), mat(C.hair), 0, 0.075, -0.02));                       // rambut
    J.head.add(mesh(box(0.1, 0.18, 0.06), mat(C.hair), 0, 0.0, -0.1));
    for (const s of [-1, 1]) J.head.add(mesh(box(0.022, 0.016, 0.01), mat(0x1c1c20), s * 0.04, 0.05, 0.112, false));
  }
  // lengan
  for (const s of [-1, 1]) {
    const L = s > 0 ? 'L' : 'R';
    const sh = joint('shoulder' + L, J.chest, s * 0.215 * bulk, 0.34, 0);
    sh.add(mesh(sphere(0.07 * arm), beast ? mat(C.fur) : armor, 0, 0, 0));
    sh.add(mesh(capsule(0.052 * arm, 0.16 * arm), beast ? mat(C.fur) : cloth, 0, -0.15 * arm, 0));
    const el = joint('elbow' + L, sh, 0, -0.29 * arm, 0);
    el.add(mesh(capsule(0.046 * arm, 0.15 * arm), beast ? mat(C.fur) : skin, 0, -0.14 * arm, 0));
    if (!beast) el.add(mesh(capsule(0.052, 0.1), armor, 0, -0.1, 0));                    // bracer
    const wr = joint('wrist' + L, el, 0, -0.27 * arm, 0);
    wr.add(mesh(sphere(0.05 * arm), skin, 0, -0.03, 0));
    if (beast) for (let i = -1; i <= 1; i++) wr.add(mesh(cone(0.014, 0.1), mat(0xe8e0d0), i * 0.025, -0.13, 0.015));  // cakar
    J['shoulder' + L] = sh; J['elbow' + L] = el; J['wrist' + L] = wr;
  }
  // kaki
  for (const s of [-1, 1]) {
    const L = s > 0 ? 'L' : 'R';
    const hp = joint('hip' + L, hips, s * 0.105 * bulk, -0.03, 0);
    hp.add(mesh(capsule(0.075 * bulk, 0.26), cloth, 0, -0.22, 0));
    const kn = joint('knee' + L, hp, 0, -0.44, 0);
    kn.add(mesh(capsule(0.06 * bulk, 0.26), beast ? mat(C.fur) : mat(C.cloth), 0, -0.21, 0));
    const an = joint('ankle' + L, kn, 0, -0.42, 0);
    an.add(mesh(box(0.09 * bulk, 0.07, 0.2 * bulk), mat(0x2a211b), 0, -0.035, 0.05));
    J['hip' + L] = hp; J['knee' + L] = kn; J['ankle' + L] = an;
  }
  // jubah (hanya non-beast yang punya warna cloak)
  if (!beast && C.cloak) {
    J.cloak = joint('cloak', J.chest, 0, 0.38, -0.15);
    const cm = mesh(box(0.42, 0.82, 0.03), mat(C.cloak, { rough: 1 }), 0, -0.4, -0.01);
    J.cloak.add(cm);
    J.cloak.add(mesh(box(0.5, 0.1, 0.2), mat(C.cloak, { rough: 1 }), 0, 0.0, 0.1));    // kerah
  }
  if (beast) J.tailMesh = hips.add(mesh(cone(0.05, 0.4), mat(C.fur), 0, -0.1, -0.22));
  // senjata
  let weapon = null, weaponBase = null, weaponTip = null;
  if (cfg.weapon === 'sword') {
    weapon = new THREE.Group(); weapon.name = 'sword';
    const steel = mat(0xdfe8f2, { rough: 0.35, metal: 0.2 }), gold = mat(0xb08a42, { rough: 0.5, metal: 0.2 }), leather = mat(0x2a1d14);
    weapon.add(mesh(box(0.035, 0.035, 0.2), leather, 0, 0, 0.05));
    weapon.add(mesh(box(0.05, 0.27, 0.045), gold, 0, 0, 0.17));
    weapon.add(mesh(sphere(0.032), gold, 0, 0, -0.06));
    weapon.add(mesh(box(0.028, 0.085, 0.96), steel, 0, 0, 0.67));
    weapon.add(mesh(box(0.012, 0.012, 0.96), mat(0xffffff, { rough: 0.3, metal: 0.1 }), 0, 0.0, 0.67, false));
    weapon.add(mesh(cone(0.043, 0.12, 4), steel, 0, 0, 1.2));
    weapon.children[weapon.children.length - 1].rotation.x = Math.PI / 2;
    weaponBase = new THREE.Object3D(); weaponBase.position.set(0, 0, 0.25); weapon.add(weaponBase);
    weaponTip = new THREE.Object3D(); weaponTip.position.set(0, 0, 1.22); weapon.add(weaponTip);
    J.wristR.add(weapon); weapon.position.set(0, -0.05, 0.0);
  }
  root.scale.setScalar(cfg.scale);
  const rest = {};
  if (beast) { rest.spine = [0.28, 0, 0]; rest.chest = [0.1, 0, 0]; rest.neck = [-0.25, 0, 0]; rest.hipL = [0.0, 0, 0]; }
  return { type: 'humanoid', root, joints: J, weapon, weaponBase, weaponTip, rest, hipHeight: hipH, cfg };
}

export function buildQuadruped(cfg) {
  const C = cfg.colors;
  const root = new THREE.Group(); root.name = cfg.id + '_root';
  const hipH = 0.64;
  const body = joint('body', root, 0, hipH, 0);
  const hips = joint('hips', body, 0, 0, -0.28);
  const J = { body, hips };
  const fur = mat(C.fur, { rough: 1 }), dark = mat(C.furDark, { rough: 1 }), belly = mat(C.belly, { rough: 1 });
  const hm = mesh(capsule(0.15, 0.18), fur, 0, 0, 0.12); hm.rotation.x = Math.PI / 2; hips.add(hm);
  J.spine = joint('spine', hips, 0, 0.02, 0.3);
  const sm = mesh(capsule(0.17, 0.2), fur, 0, 0.02, 0.0); sm.rotation.x = Math.PI / 2; J.spine.add(sm);
  const back = mesh(capsule(0.1, 0.5), dark, 0, 0.1, -0.15); back.rotation.x = Math.PI / 2; J.spine.add(back);
  const bl = mesh(capsule(0.1, 0.3), belly, 0, -0.08, -0.1); bl.rotation.x = Math.PI / 2; J.spine.add(bl);
  J.neck = joint('neck', J.spine, 0, 0.1, 0.26);
  const nm = mesh(capsule(0.1, 0.12), fur, 0, 0.03, 0.06); nm.rotation.x = Math.PI / 2 - 0.5; J.neck.add(nm);
  J.head = joint('head', J.neck, 0, 0.07, 0.14);
  J.head.add(mesh(sphere(0.115), fur, 0, 0, 0));
  J.head.add(mesh(box(0.1, 0.08, 0.17), fur, 0, -0.025, 0.14));
  J.head.add(mesh(box(0.045, 0.03, 0.04), mat(0x0d0d10), 0, 0.005, 0.23));
  J.jaw = joint('jaw', J.head, 0, -0.055, 0.07);
  J.jaw.add(mesh(box(0.085, 0.03, 0.15), belly, 0, -0.005, 0.07));
  J.jaw.add(mesh(box(0.07, 0.025, 0.02), mat(0xf0ece0), 0, 0.02, 0.12, false));
  for (const s of [-1, 1]) {
    J.head.add(mesh(cone(0.04, 0.12, 4), dark, s * 0.07, 0.12, -0.03));
    J.head.add(mesh(box(0.025, 0.02, 0.02), mat(C.eye, { emissive: C.eye }), s * 0.055, 0.035, 0.09, false));
  }
  J.tail1 = joint('tail1', hips, 0, 0.05, -0.2);
  const t1 = mesh(capsule(0.06, 0.16), fur, 0, 0, -0.1); t1.rotation.x = Math.PI / 2 + 0.3; J.tail1.add(t1);
  J.tail2 = joint('tail2', J.tail1, 0, -0.03, -0.26);
  const t2 = mesh(capsule(0.055, 0.14), dark, 0, 0, -0.08); t2.rotation.x = Math.PI / 2 + 0.2; J.tail2.add(t2);
  for (const s of [-1, 1]) {
    const L = s > 0 ? 'L' : 'R';
    // kaki depan
    const sh = joint('shoulder' + L, J.spine, s * 0.12, -0.04, 0.08);
    sh.add(mesh(capsule(0.065, 0.2), fur, 0, -0.15, 0));
    const el = joint('elbow' + L, sh, 0, -0.3, 0);
    el.add(mesh(capsule(0.045, 0.2), dark, 0, -0.15, 0)); el.add(mesh(box(0.07, 0.05, 0.12), dark, 0, -0.31, 0.03));
    // kaki belakang
    const hp = joint('hip' + L, hips, s * 0.12, -0.02, 0.02);
    hp.add(mesh(capsule(0.08, 0.2), fur, 0, -0.15, 0));
    const kn = joint('knee' + L, hp, 0, -0.3, 0);
    kn.add(mesh(capsule(0.045, 0.2), dark, 0, -0.15, 0)); kn.add(mesh(box(0.07, 0.05, 0.12), dark, 0, -0.31, 0.03));
    J['shoulder' + L] = sh; J['elbow' + L] = el; J['hip' + L] = hp; J['knee' + L] = kn;
  }
  root.scale.setScalar(cfg.scale);
  return { type: 'quadruped', root, joints: J, weapon: null, weaponBase: null, weaponTip: null, rest: {}, hipHeight: hipH, cfg };
}

export function buildRig(cfg) { return cfg.rig === 'quadruped' ? buildQuadruped(cfg) : buildHumanoid(cfg); }

// Opsional: gunakan model GLB (jika ada di assets/manifest.json). Rig prosedural disembunyikan, skeleton GLB ditempel.
export function attachGLB(rig, gltf) {
  if (!gltf || !gltf.scene) return false;
  const model = gltf.scene.clone(true);
  rig.root.add(model);
  rig.glb = { model, animations: gltf.animations || [] };
  rig.body = rig.joints.body; rig.joints.body.visible = false;
  return true;
}
