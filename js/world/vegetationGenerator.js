// vegetationGenerator.js — pohon pinus, semak mati, batu, rumput tundra. Semua InstancedMesh, deterministik per chunk.
import { MISSION_POINTS } from './missionPads.js';
import * as THREE from 'three';
import { WORLD, TERRAIN } from '../../config/worldConfig.js';
import { smoothstep, clamp } from './worldSeed.js';
import { MeshBuilder } from './meshBuilder.js';

const G = { trunk: [0.24, 0.16, 0.11], pine: [0.09, 0.22, 0.17], pine2: [0.12, 0.27, 0.2], snow: [0.93, 0.96, 1.0],
  dead: [0.28, 0.22, 0.17], rock: [0.38, 0.38, 0.42], rock2: [0.46, 0.43, 0.4], grass: [0.45, 0.42, 0.28], grass2: [0.3, 0.36, 0.24] };

function geoFrom(builder) { const m = builder.build(new THREE.MeshBasicMaterial()); return m.geometry; }

export class VegetationGenerator {
  constructor(seed, terrain, structures) {
    this.seed = seed; this.terrain = terrain; this.structures = structures;
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const t = new MeshBuilder();
    t.cyl(G.trunk, 0, 1.0, 0, 0.26, 2.0);
    t.cone(G.pine, 0, 3.4, 0, 2.5, 3.7).cone(G.pine2, 0, 5.3, 0, 1.95, 3.3).cone(G.pine, 0, 7.0, 0, 1.4, 2.9).cone(G.pine2, 0, 8.6, 0, 0.85, 2.3);
    t.cone(G.snow, 0, 3.75, 0, 2.15, 2.7).cone(G.snow, 0, 5.6, 0, 1.6, 2.4);
    this.pineGeo = geoFrom(t);
    const s = new MeshBuilder();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; s.box(G.dead, Math.cos(a) * 0.25, 0.5, Math.sin(a) * 0.25, 0.07, 1.0, 0.07, a, Math.sin(a) * 0.5, Math.cos(a) * 0.5); }
    s.ico(G.snow, 0, 0.12, 0, 0.55, 0.2, 0.55);
    this.shrubGeo = geoFrom(s);
    const r = new MeshBuilder(); r.ico(G.rock, 0, 0.35, 0, 1.0, 0.75, 0.9, 0.4).ico(G.snow, 0, 0.82, 0, 0.62, 0.2, 0.55, 1.0);
    this.rockGeo = geoFrom(r);
    const g = new MeshBuilder();
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.cone(i % 2 ? G.grass : G.grass2, Math.cos(a) * 0.12, 0.25, Math.sin(a) * 0.12, 0.07, 0.55); }
    this.grassGeo = geoFrom(g);
  }

  _instance(geo, list, shadow) {
    const mesh = new THREE.InstancedMesh(geo, this.material, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    list.forEach((it, i) => {
      e.set(0, it.yaw, 0); q.setFromEuler(e); p.set(it.lx, it.y, it.lz); s.set(it.sx, it.sy, it.sx);
      m.compose(p, q, s); mesh.setMatrixAt(i, m);
      const v = it.tint; c.setRGB(v, v, v); mesh.setColorAt(i, c);
    });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = true;
    return mesh;
  }

  generate(cx, cz, density = 1, grass = true) {
    const size = WORLD.chunkSize, ox = cx * size, oz = cz * size;
    const T = this.terrain, N = T.noise, D = T.detail, rng = this.seed.chunkRandom('vegetation', cx, cz);
    const trees = [], shrubs = [], rocks = [], tufts = [], colliders = [];
    const ok = (x, z, h, margin) => h > 1.6 && !MISSION_POINTS.some(p => Math.abs(p.x - x) < 9 && Math.abs(p.z - z) < 9) && !this.structures.inSite(x, z, margin) && T.roadMask(x, z) < 0.15;

    // pohon
    const cell = 5;
    for (let j = 0; j < size / cell; j++) for (let i = 0; i < size / cell; i++) {
      const lx = (i + rng.range(0.1, 0.9)) * cell, lz = (j + rng.range(0.1, 0.9)) * cell;
      const roll = rng.next(), sc = rng.range(0.75, 1.55), yaw = rng.range(0, 6.283), tint = rng.range(0.82, 1.1);
      const x = ox + lx, z = oz + lz, h = T.heightAt(x, z);
      const f = N.fbm(x * 0.006 + 11, z * 0.006, 3) * 0.5 + 0.5;
      const p = clamp((f - 0.38) * 2.4, 0, 1) * (1 - smoothstep(55, TERRAIN.treeLine, h)) * density;
      if (roll > p * 0.9) continue;
      if (!ok(x, z, h, 8) || T.slopeAt(x, z) > 0.3) continue;
      trees.push({ lx, lz, y: h - 0.15, yaw, sx: sc, sy: sc * rng.range(0.9, 1.2), tint });
      colliders.push({ k: 'c', x, z, r: 0.5 * sc });
    }
    // semak mati
    const sc2 = 7;
    for (let j = 0; j < size / sc2; j++) for (let i = 0; i < size / sc2; i++) {
      const lx = (i + rng.range(0.1, 0.9)) * sc2, lz = (j + rng.range(0.1, 0.9)) * sc2;
      const roll = rng.next(), s = rng.range(0.7, 1.6), yaw = rng.range(0, 6.283);
      const x = ox + lx, z = oz + lz, h = T.heightAt(x, z);
      if (roll > 0.38 * density || !ok(x, z, h, 4) || h > TERRAIN.treeLine + 20) continue;
      shrubs.push({ lx, lz, y: h - 0.05, yaw, sx: s, sy: s, tint: rng.range(0.85, 1.1) });
    }
    // batu
    const rc = 9;
    for (let j = 0; j < size / rc; j++) for (let i = 0; i < size / rc; i++) {
      const lx = (i + rng.range(0.1, 0.9)) * rc, lz = (j + rng.range(0.1, 0.9)) * rc;
      const roll = rng.next(), s = rng.range(0.5, 2.3), yaw = rng.range(0, 6.283);
      const x = ox + lx, z = oz + lz, h = T.heightAt(x, z);
      const slope = T.slopeAt(x, z);
      if (roll > 0.18 + slope * 0.9 || !ok(x, z, h, 4)) continue;
      rocks.push({ lx, lz, y: h - 0.2 * s, yaw, sx: s, sy: s * rng.range(0.6, 1.1), tint: rng.range(0.8, 1.1) });
      if (s > 1.1) colliders.push({ k: 'c', x, z, r: s * 0.8 });
    }
    // rumput tundra
    if (grass) {
      const gc = 2.4;
      for (let j = 0; j < size / gc; j++) for (let i = 0; i < size / gc; i++) {
        const lx = (i + rng.range(0.1, 0.9)) * gc, lz = (j + rng.range(0.1, 0.9)) * gc;
        const roll = rng.next(), s = rng.range(0.7, 1.4), yaw = rng.range(0, 6.283);
        const x = ox + lx, z = oz + lz;
        if (roll > 0.35 * density) continue;
        const patch = D.fbm(x * 0.012 + 90, z * 0.012, 3);
        if (patch < 0.05) continue;
        const h = T.heightAt(x, z);
        if (!ok(x, z, h, 2) || h > TERRAIN.treeLine || T.slopeAt(x, z) > 0.2) continue;
        tufts.push({ lx, lz, y: h - 0.02, yaw, sx: s, sy: s, tint: rng.range(0.8, 1.1) });
      }
    }
    const meshes = [];
    if (trees.length) meshes.push(this._instance(this.pineGeo, trees, true));
    if (shrubs.length) meshes.push(this._instance(this.shrubGeo, shrubs, false));
    if (rocks.length) meshes.push(this._instance(this.rockGeo, rocks, true));
    if (tufts.length) meshes.push(this._instance(this.grassGeo, tufts, false));
    return { meshes, colliders, counts: { trees: trees.length, shrubs: shrubs.length, rocks: rocks.length, tufts: tufts.length } };
  }
}
