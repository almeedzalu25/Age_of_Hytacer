// structureGenerator.js — permukiman, benteng, menara pengintai, jalan, dan prop.
// Deterministik per sel 384 m. Skala disesuaikan dengan baseline: Hytacer Tier 4 (feodal), distrik beratus ribu km²
// berpopulasi jarang (1,3 jiwa/km²) -> hanya desa kecil, benteng klan kecil, dan menara; tidak ada kota besar.
import * as THREE from 'three';
import { WORLD } from '../../config/worldConfig.js';
import { hash01, hash2, SeededRandom } from './worldSeed.js';
import { MeshBuilder, structureMaterials } from './meshBuilder.js';

const COL = {
  wood: [0.30, 0.21, 0.15], woodLight: [0.46, 0.34, 0.23], woodDark: [0.19, 0.13, 0.09],
  stone: [0.46, 0.47, 0.51], stoneDark: [0.33, 0.34, 0.38], roof: [0.27, 0.17, 0.12],
  snow: [0.92, 0.95, 1.0], red: [0.58, 0.12, 0.12], blue: [0.14, 0.28, 0.52], glow: [1.0, 0.72, 0.32],
  iron: [0.22, 0.23, 0.26],
};

const toWorld = (site, lx, lz) => {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
  return [site.x + lx * c + lz * s, site.z - lx * s + lz * c];
};

export class StructureGenerator {
  constructor(seed, terrain) {
    this.seed = seed; this.terrain = terrain;
    this.cellCache = new Map(); this.nearCache = new Map();
    terrain.setSiteProvider((x, z) => this.sitesNear(x, z));
  }

  siteForCell(ci, cj) {
    const key = ci + ',' + cj;
    if (this.cellCache.has(key)) return this.cellCache.get(key);
    const S = this.seed.structure, cell = WORLD.siteCell, T = this.terrain;
    let site = null;
    if (ci === 0 && cj === 0) {
      site = { type: 'village', x: 70, z: 110, name: 'Desa Frost Valley (titik awal)' };
    } else if (hash01(S, ci, cj) < 0.62) {
      const x = (ci + 0.2 + 0.6 * hash01(S + 1, ci, cj)) * cell;
      const z = (cj + 0.2 + 0.6 * hash01(S + 2, ci, cj)) * cell;
      const bh = T.baseHeight(x, z);
      if (Math.abs(T.valleyU(x, z)) < 0.55 && T.lakeMask(x, z) < 0.04 && bh > 1.5 && bh < 28) {
        const t = hash01(S + 3, ci, cj);
        site = { type: t < 0.6 ? 'village' : t < 0.88 ? 'fort' : 'tower', x, z };
      }
    }
    if (site) {
      const defs = { village: [40, 30], fort: [46, 30], tower: [15, 14] };
      const [r, blend] = defs[site.type];
      site.id = `s${ci}_${cj}`; site.r = r; site.blend = blend; site.road = true;
      site.y = Math.max(2.0, T.baseHeight(site.x, site.z));
      site.yaw = site.type === 'fort' ? Math.floor(hash01(S + 4, ci, cj) * 4) * Math.PI / 2 : 0;
      site.seed = hash2(S + 5, ci, cj);
      site.chunk = [Math.floor(site.x / WORLD.chunkSize), Math.floor(site.z / WORLD.chunkSize)];
    }
    this.cellCache.set(key, site);
    return site;
  }

  sitesNear(x, z) {
    const ci = Math.floor(x / WORLD.siteCell), cj = Math.floor(z / WORLD.siteCell);
    const key = ci + ',' + cj;
    let arr = this.nearCache.get(key);
    if (!arr) {
      arr = [];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const s = this.siteForCell(ci + i, cj + j); if (s) arr.push(s); }
      this.nearCache.set(key, arr);
    }
    return arr;
  }

  // Apakah titik (x,z) berada di dalam area struktur (untuk menghindari vegetasi)?
  inSite(x, z, margin = 6) {
    const sites = this.sitesNear(x, z);
    for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r + margin) return true;
    return false;
  }

  generateForChunk(cx, cz) {
    const out = { meshes: [], colliders: [], props: [], spawns: [] };
    const ci = Math.floor(cx * WORLD.chunkSize / WORLD.siteCell), cj = Math.floor(cz * WORLD.chunkSize / WORLD.siteCell);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const s = this.siteForCell(ci + i, cj + j);
      if (s && s.chunk[0] === cx && s.chunk[1] === cz) this._buildSite(s, cx, cz, out);
    }
    return out;
  }

  _buildSite(site, cx, cz, out) {
    const ox = cx * WORLD.chunkSize, oz = cz * WORLD.chunkSize;
    const mats = structureMaterials();
    const B = new MeshBuilder(), G = new MeshBuilder();
    const ctx = { site, B, G, out, ox, oz, rng: new SeededRandom(site.seed), propN: 0 };
    if (site.type === 'village') this._village(ctx);
    else if (site.type === 'fort') this._fort(ctx);
    else this._tower(ctx);
    const m1 = B.build(mats.solid), m2 = G.build(mats.glow);
    for (const m of [m1, m2]) if (m) { m.castShadow = true; m.receiveShadow = true; out.meshes.push(m); }
    out.site = site;
  }

  // ---------- helper ----------
  _circle(ctx, x, z, r, extra = {}) { ctx.out.colliders.push({ k: 'c', x, z, r, ...extra }); }
  _obb(ctx, lx, lz, hx, hz, yaw) {
    const [wx, wz] = toWorld(ctx.site, lx, lz);
    ctx.out.colliders.push({ k: 'b', x: wx, z: wz, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw) });
  }
  _prop(ctx, type, wx, wz, extra = {}) {
    const y = this.terrain.groundAt(wx, wz);
    const id = `${ctx.site.id}:${type}${ctx.propN++}`;
    const mesh = this._propMesh(type, ctx.rng);
    mesh.position.set(wx - ctx.ox, y, wz - ctx.oz);
    mesh.rotation.y = ctx.rng.range(0, Math.PI * 2);
    const def = {
      barrel: { r: 0.45, breakable: true, hp: 1, label: 'Tong kayu' },
      crate: { r: 0.62, breakable: true, hp: 2, interact: 'open', label: 'Peti perbekalan' },
      campfire: { r: 0.9, interact: 'rest', label: 'Api unggun' },
    }[type];
    const prop = { id, type, x: wx, y, z: wz, mesh, ...def, ...extra };
    if (def.r) { prop.collider = { k: 'c', x: wx, z: wz, r: def.r, propId: id }; ctx.out.colliders.push(prop.collider); }
    ctx.out.props.push(prop);
    return prop;
  }
  _propMesh(type, rng) {
    const B = new MeshBuilder();
    const g = new THREE.Group();
    if (type === 'barrel') {
      B.cyl(COL.wood, 0, 0.48, 0, 0.42, 0.96, true).cyl(COL.iron, 0, 0.25, 0, 0.445, 0.07, true).cyl(COL.iron, 0, 0.72, 0, 0.445, 0.07, true);
    } else if (type === 'crate') {
      B.box(COL.woodLight, 0, 0.45, 0, 0.95, 0.9, 0.95).box(COL.woodDark, 0, 0.92, 0, 1.0, 0.08, 1.0)
        .box(COL.woodDark, 0, 0.45, 0.48, 0.98, 0.12, 0.04).box(COL.woodDark, 0, 0.45, -0.48, 0.98, 0.12, 0.04);
    } else if (type === 'campfire') {
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; B.ico(COL.stoneDark, Math.cos(a) * 0.75, 0.15, Math.sin(a) * 0.75, 0.22, 0.17, 0.22, a); }
      B.box(COL.woodDark, 0, 0.14, 0, 1.0, 0.18, 0.16, 0.2).box(COL.wood, 0, 0.14, 0, 1.0, 0.16, 0.16, 1.5).box(COL.woodDark, 0, 0.3, 0, 0.8, 0.14, 0.14, 2.7);
      B.box(COL.snow, 0, 0.02, 0, 2.4, 0.04, 2.4);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.15, 7), new THREE.MeshBasicMaterial({ color: 0xffa84a, transparent: true, opacity: 0.92 }));
      flame.position.y = 0.75; flame.name = 'flame'; g.add(flame);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 6), new THREE.MeshBasicMaterial({ color: 0xfff0b0 }));
      core.position.y = 0.55; core.name = 'flameCore'; g.add(core);
    }
    const m = B.build(structureMaterials().solid);
    m.castShadow = true; g.add(m);
    return g;
  }

  _house(ctx, lx, lz, w, d, yaw, tall = 2.8) {
    const { B, G, site } = ctx;
    const [wx, wz] = toWorld(site, lx, lz);
    const y = site.y, fy = yaw + site.yaw;
    B.setFrame(wx - ctx.ox, y, wz - ctx.oz, fy); G.setFrame(wx - ctx.ox, y, wz - ctx.oz, fy);
    B.box(COL.stone, 0, 0.35, 0, w + 0.2, 0.7, d + 0.2);
    B.box(COL.wood, 0, 0.7 + (tall - 0.7) / 2, 0, w, tall - 0.7, d);
    for (const sx of [-1, 1]) B.box(COL.woodDark, sx * w / 2, tall / 2, d / 2, 0.22, tall, 0.22).box(COL.woodDark, sx * w / 2, tall / 2, -d / 2, 0.22, tall, 0.22);
    const RW = w + 1.2, RH = 1.4 + w * 0.2, RL = d + 1.2;
    B.gable(COL.roof, 0, tall, 0, RW, RH, RL);
    const sl = Math.hypot(RW / 2, RH), a = Math.atan2(RH, RW / 2), nx = Math.sin(a) * 0.09, ny = Math.cos(a) * 0.09;
    B.box(COL.snow, -RW / 4 - nx, tall + RH / 2 + ny, 0, sl + 0.05, 0.16, RL + 0.1, 0, 0, a);
    B.box(COL.snow, RW / 4 + nx, tall + RH / 2 + ny, 0, sl + 0.05, 0.16, RL + 0.1, 0, 0, -a);
    B.box(COL.stoneDark, w * 0.25, tall + RH * 0.75, -d * 0.2, 0.8, 2.0, 0.8).box(COL.snow, w * 0.25, tall + RH * 0.75 + 1.05, -d * 0.2, 0.9, 0.12, 0.9);
    B.box(COL.woodDark, 0, 1.0, d / 2 + 0.03, 1.0, 2.0, 0.1);
    for (const sx of [-1, 1]) G.box(COL.glow, sx * w * 0.3, 1.7, d / 2 + 0.04, 0.6, 0.6, 0.06);
    B.clearFrame(); G.clearFrame();
    this._obb(ctx, lx, lz, w / 2 + 0.15, d / 2 + 0.15, fy);
    return [wx, wz];
  }

  _banner(ctx, lx, lz, color, h = 5) {
    const { B, site } = ctx;
    const [wx, wz] = toWorld(site, lx, lz);
    B.setFrame(wx - ctx.ox, site.y, wz - ctx.oz, site.yaw);
    B.cyl(COL.woodDark, 0, h / 2, 0, 0.09, h).box(color, 0.45, h - 0.9, 0, 0.9, 1.5, 0.05);
    B.clearFrame();
  }

  // ---------- DESA ----------
  _village(ctx) {
    const { site, B, G, rng, out } = ctx;
    const R = 31;
    // palisade
    const gateAngle = rng.range(0, Math.PI * 2);
    const step = 2.2 / R;
    for (let a = 0; a < Math.PI * 2; a += step) {
      let da = Math.abs(((a - gateAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (da < 0.13) continue;
      const lx = Math.cos(a) * R, lz = Math.sin(a) * R;
      const [wx, wz] = toWorld(site, lx, lz);
      const gy = this.terrain.groundAt(wx, wz);
      const ph = rng.range(2.8, 3.6);
      B.setFrame(wx - ctx.ox, gy, wz - ctx.oz, 0);
      B.cyl(COL.wood, 0, ph / 2, 0, 0.3, ph).cone(COL.woodLight, 0, ph + 0.28, 0, 0.3, 0.6);
      B.clearFrame();
      this._circle(ctx, wx, wz, 0.34);
    }
    // gerbang
    for (const s of [-1, 1]) {
      const a = gateAngle + s * 0.14;
      const [wx, wz] = toWorld(site, Math.cos(a) * R, Math.sin(a) * R);
      const gy = this.terrain.groundAt(wx, wz);
      B.setFrame(wx - ctx.ox, gy, wz - ctx.oz, 0);
      B.cyl(COL.woodDark, 0, 2.6, 0, 0.4, 5.2); G.box(COL.glow, 0, 4.7, 0, 0.35, 0.5, 0.35);
      B.clearFrame();
      this._circle(ctx, wx, wz, 0.45);
    }
    // rumah
    const placed = [[0, 0, 8]];
    const n = rng.int(6, 9);
    let tries = 0, count = 0;
    while (count < n && tries++ < 80) {
      const rho = rng.range(11, 25), ang = rng.range(0, Math.PI * 2);
      const w = rng.range(5, 7.2), d = rng.range(4.4, 5.8), rr = Math.hypot(w, d) / 2 + 1.2;
      const lx = Math.cos(ang) * rho, lz = Math.sin(ang) * rho;
      if (placed.some(p => Math.hypot(lx - p[0], lz - p[1]) < rr + p[2])) continue;
      // jangan menutup gerbang
      const gx = Math.cos(gateAngle) * R, gz = Math.sin(gateAngle) * R;
      if (Math.hypot(lx - gx, lz - gz) < 11) continue;
      placed.push([lx, lz, rr]);
      const yaw = Math.atan2(-lx, -lz);
      const [hx, hz] = this._house(ctx, lx, lz, w, d, yaw);
      count++;
      if (rng.chance(0.55)) this._prop(ctx, 'barrel', hx + Math.sin(yaw) * (d / 2 + 1.2) + Math.cos(yaw) * (w / 2 + 0.2), hz + Math.cos(yaw) * (d / 2 + 1.2) - Math.sin(yaw) * (w / 2 + 0.2));
      if (rng.chance(0.4)) this._prop(ctx, 'crate', hx + Math.sin(yaw) * (d / 2 + 1.2) - Math.cos(yaw) * (w / 2 + 0.3), hz + Math.cos(yaw) * (d / 2 + 1.2) + Math.sin(yaw) * (w / 2 + 0.3));
    }
    // pusat desa: api unggun, sumur, panji
    const [fx, fz] = toWorld(site, 0, 0);
    this._prop(ctx, 'campfire', fx, fz);
    B.setFrame(fx - ctx.ox + 4.5, site.y, fz - ctx.oz + 3, 0);
    B.cyl(COL.stone, 0, 0.5, 0, 1.0, 1.0, true).cyl([0.1, 0.16, 0.22], 0, 1.01, 0, 0.78, 0.02, true)
      .box(COL.woodDark, -0.95, 1.6, 0, 0.12, 1.4, 0.12).box(COL.woodDark, 0.95, 1.6, 0, 0.12, 1.4, 0.12).gable(COL.roof, 0, 2.3, 0, 2.6, 0.8, 1.6);
    B.clearFrame();
    this._circle(ctx, fx + 4.5, fz + 3, 1.15);
    this._banner(ctx, -3, -4, COL.blue); this._banner(ctx, 3, -4.5, COL.blue);
    for (const s of [-1, 1]) {
      const a = gateAngle + s * 0.2, [wx, wz] = toWorld(site, Math.cos(a) * (R - 2), Math.sin(a) * (R - 2));
      this._prop(ctx, 'barrel', wx, wz);
    }
    // penduduk
    const vc = rng.int(3, 5);
    for (let i = 0; i < vc; i++) {
      const a = rng.range(0, Math.PI * 2), rho = rng.range(4, 12);
      const [wx, wz] = toWorld(site, Math.cos(a) * rho, Math.sin(a) * rho);
      out.spawns.push({ id: `${site.id}:v${i}`, type: 'villager', x: wx, z: wz, homeX: site.x, homeZ: site.z, wander: 16 });
    }
  }

  // ---------- BENTENG ----------
  _fort(ctx) {
    const { site, B, G, rng, out } = ctx;
    const H = 22, WALL_H = 7, TH = 2, GATE = 3.6;
    const crenel = (lx, lz, len, alongX) => {
      const cnt = Math.floor(len / 1.8);
      for (let i = 0; i < cnt; i += 2) {
        const o = -len / 2 + (i + 0.5) * (len / cnt);
        alongX ? B.box(COL.stone, lx + o, WALL_H + 0.5, lz, len / cnt, 1.0, TH + 0.2) : B.box(COL.stone, lx, WALL_H + 0.5, lz + o, TH + 0.2, 1.0, len / cnt);
      }
    };
    const frame = (lx, lz) => { const [wx, wz] = toWorld(site, lx, lz); B.setFrame(wx - ctx.ox, site.y, wz - ctx.oz, site.yaw); G.setFrame(wx - ctx.ox, site.y, wz - ctx.oz, site.yaw); };
    const seg = (lx, lz, len, alongX) => {
      frame(0, 0);
      alongX ? B.box(COL.stone, lx, WALL_H / 2, lz, len, WALL_H, TH) : B.box(COL.stone, lx, WALL_H / 2, lz, TH, WALL_H, len);
      alongX ? B.box(COL.stoneDark, lx, WALL_H - 0.1, lz, len, 0.3, TH + 0.4) : B.box(COL.stoneDark, lx, WALL_H - 0.1, lz, TH + 0.4, 0.3, len);
      crenel(lx, lz, len, alongX);
      B.clearFrame(); G.clearFrame();
      this._obb(ctx, lx, lz, alongX ? len / 2 : TH / 2, alongX ? TH / 2 : len / 2, site.yaw);
    };
    const gateHalf = GATE;
    seg(0, -H, 2 * H, true);                         // belakang
    seg(-H, 0, 2 * H, false); seg(H, 0, 2 * H, false);
    const segLen = H - gateHalf;
    seg(-(gateHalf + segLen / 2), H, segLen, true); seg(gateHalf + segLen / 2, H, segLen, true);
    frame(0, 0);
    B.box(COL.woodDark, -gateHalf, 4.2, H, 0.6, 8.4, 0.9).box(COL.woodDark, gateHalf, 4.2, H, 0.6, 8.4, 0.9)
      .box(COL.woodDark, 0, WALL_H + 0.2, H, gateHalf * 2 + 1, 1.0, 1.0);
    G.box(COL.glow, -gateHalf - 0.6, 6.2, H + 0.6, 0.4, 0.55, 0.4).box(COL.glow, gateHalf + 0.6, 6.2, H + 0.6, 0.4, 0.55, 0.4);
    // menara sudut
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      B.cyl(COL.stoneDark, sx * H, 5.5, sz * H, 3.1, 11, true).cyl(COL.stone, sx * H, 11.2, sz * H, 3.4, 0.5, true)
        .cone12(COL.roof, sx * H, 14.2, sz * H, 3.9, 5.6).cone12(COL.snow, sx * H, 15.0, sz * H, 2.2, 3.6);
      G.box(COL.glow, sx * H, 8, sz * H + (sz > 0 ? 3.1 : -3.1), 0.4, 1.0, 0.08);
    }
    // keep
    const KS = 12, KH = 14, kz = -7;
    B.box(COL.stone, 0, KH / 2, kz, KS, KH, KS).box(COL.stoneDark, 0, KH + 0.15, kz, KS + 0.8, 0.5, KS + 0.8);
    for (let i = 0; i < 6; i++) for (const e of [-1, 1]) {
      const o = -KS / 2 + 1 + i * 2;
      B.box(COL.stone, o, KH + 1.0, kz + e * (KS / 2 + 0.2), 1.1, 1.3, 0.7).box(COL.stone, e * (KS / 2 + 0.2), KH + 1.0, kz + o, 0.7, 1.3, 1.1);
    }
    B.box(COL.woodDark, 0, 1.7, kz + KS / 2 + 0.05, 2.4, 3.4, 0.2);
    for (const wy of [6, 10]) for (const wx of [-3.5, 3.5]) G.box(COL.glow, wx, wy, kz + KS / 2 + 0.05, 0.7, 1.1, 0.08);
    B.box(COL.snow, 0, KH + 0.5, kz, KS - 1.2, 0.35, KS - 1.2);
    B.cyl(COL.woodDark, 0, KH + 4, kz, 0.12, 7);  B.box(COL.red, 0.9, KH + 6, kz, 1.7, 1.1, 0.05);
    B.clearFrame(); G.clearFrame();
    this._obb(ctx, 0, kz, KS / 2, KS / 2, site.yaw);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [wx, wz] = toWorld(site, sx * H, sz * H); this._circle(ctx, wx, wz, 3.2); }
    // halaman dalam
    const [fx, fz] = toWorld(site, 0, 12);
    this._prop(ctx, 'campfire', fx, fz);
    for (let i = 0; i < 5; i++) {
      const [wx, wz] = toWorld(site, rng.range(-17, 17), rng.range(-19, 15));
      if (Math.hypot(wx - fx, wz - fz) < 3) continue;
      const kp = toWorld(site, 0, kz); if (Math.abs(wx - kp[0]) < 8 && Math.abs(wz - kp[1]) < 8) continue;
      this._prop(ctx, rng.chance(0.6) ? 'barrel' : 'crate', wx, wz);
    }
    this._banner(ctx, -6, 18, COL.red, 5.5); this._banner(ctx, 6, 18, COL.red, 5.5);
    const wc = rng.int(4, 6);
    for (let i = 0; i < wc; i++) {
      const [wx, wz] = toWorld(site, rng.range(-14, 14), rng.range(1, 18));
      out.spawns.push({ id: `${site.id}:w${i}`, type: 'warrior', x: wx, z: wz, homeX: site.x, homeZ: site.z, wander: 14 });
    }
  }

  // ---------- MENARA PENGINTAI ----------
  _tower(ctx) {
    const { site, B, G, rng, out } = ctx;
    B.setFrame(site.x - ctx.ox, site.y, site.z - ctx.oz, 0); G.setFrame(site.x - ctx.ox, site.y, site.z - ctx.oz, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl(COL.wood, sx * 2.2, 5.5, sz * 2.2, 0.38, 11);
    B.box(COL.woodDark, 0, 1.0, 2.2, 4.4, 0.2, 0.2).box(COL.woodDark, 0, 1.0, -2.2, 4.4, 0.2, 0.2).box(COL.woodDark, 2.2, 5, 0, 0.2, 0.2, 4.4).box(COL.woodDark, -2.2, 5, 0, 0.2, 0.2, 4.4);
    B.box(COL.woodLight, 0, 9.6, 0, 6.2, 0.4, 6.2);
    for (const e of [-1, 1]) B.box(COL.wood, 0, 10.4, e * 3, 6.2, 1.2, 0.2).box(COL.wood, e * 3, 10.4, 0, 0.2, 1.2, 6.2);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl(COL.woodDark, sx * 2.8, 12.2, sz * 2.8, 0.14, 4.2);
    B.cone(COL.roof, 0, 15.2, 0, 4.9, 2.6).cone(COL.snow, 0, 15.6, 0, 3.2, 1.8);
    G.box(COL.glow, 0, 11.0, 0, 0.3, 0.45, 0.3);
    B.box(COL.woodLight, 2.35, 5, 1.0, 0.12, 9.8, 0.5, 0, 0, -0.08);
    B.clearFrame(); G.clearFrame();
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this._circle(ctx, site.x + sx * 2.2, site.z + sz * 2.2, 0.5);
    this._prop(ctx, 'campfire', site.x + 6, site.z + 4);
    this._prop(ctx, 'barrel', site.x - 5, site.z + 3);
    for (let i = 0; i < 2; i++) out.spawns.push({ id: `${site.id}:w${i}`, type: 'warrior', x: site.x + rng.range(-6, 6), z: site.z + rng.range(-6, 6), homeX: site.x, homeZ: site.z, wander: 8 });
  }
}
