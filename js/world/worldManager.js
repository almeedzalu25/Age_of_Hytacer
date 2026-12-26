// worldManager.js — mengoordinasikan seed, terrain, struktur, vegetasi, chunk, floating-origin, dan modifikasi dunia.
import * as THREE from 'three';
import { WORLD } from '../../config/worldConfig.js';
import { WorldSeed } from './worldSeed.js';
import { TerrainGenerator } from './terrainGenerator.js';
import { StructureGenerator } from './structureGenerator.js';
import { VegetationGenerator } from './vegetationGenerator.js';
import { ChunkManager } from './chunkManager.js';

const EMPTY_MODS = Object.freeze({ destroyed: [], killed: [] });

export class WorldManager {
  constructor(scene, assets, graphics, seedString = WORLD.defaultSeed, mods = {}) {
    this.scene = scene; this.assets = assets; this.graphics = graphics;
    this.root = new THREE.Group(); this.root.name = 'world'; scene.add(this.root);
    this.origin = { x: 0, z: 0 };
    this.mods = mods;
    this.materials = assets.worldMaterials();
    this.setSeed(seedString);
    this.chunks = new ChunkManager(this);
    this.applyGraphics(graphics);
    this.onRebase = [];
    this.time = 0;
  }

  setSeed(seedString) {
    this.seed = new WorldSeed(seedString);
    this.terrain = new TerrainGenerator(this.seed);
    this.structures = new StructureGenerator(this.seed, this.terrain);
    this.vegetation = new VegetationGenerator(this.seed, this.terrain, this.structures);
  }

  // Ganti seed/mod (new game / load) -> bersihkan seluruh chunk.
  reset(seedString, mods = {}) {
    this.chunks.dispose();
    this.mods = mods; this.origin = { x: 0, z: 0 };
    this.setSeed(seedString);
  }

  applyGraphics(g) {
    const changedDensity = this.graphics && (this.graphics.vegetationDensity !== g.vegetationDensity || this.graphics.grass !== g.grass);
    this.graphics = g;
    this.chunks.viewDistance = g.viewDistance;
    this.chunks.buildsPerFrame = g.chunkBuildsPerFrame;
    if (changedDensity) this.chunks.dispose();
  }

  // --- modifikasi dunia (disimpan) ---
  getMods(key) { return this.mods[key] || EMPTY_MODS; }
  modsFor(key) { return this.mods[key] || (this.mods[key] = { destroyed: [], killed: [] }); }
  markKilled(chunkKey, id) { const m = this.modsFor(chunkKey); if (!m.killed.includes(id)) m.killed.push(id); }
  isKilled(chunkKey, id) { return this.getMods(chunkKey).killed.includes(id); }

  destroyProp(prop) {
    const c = this.chunks.removeProp(prop);
    if (!c) return false;
    const m = this.modsFor(c.key);
    if (!m.destroyed.includes(prop.id)) m.destroyed.push(prop.id);
    return true;
  }

  // --- query dunia ---
  heightAt(x, z) { return this.terrain.heightAt(x, z); }
  groundAt(x, z) { return this.terrain.groundAt(x, z); }
  isIce(x, z) { return this.terrain.isIce(x, z); }
  resolve(pos, r) { return this.chunks.resolve(pos, r); }
  propsNear(x, z, r) { return this.chunks.propsNear(x, z, r); }
  toRender(x, y, z, out = new THREE.Vector3()) { return out.set(x - this.origin.x, y, z - this.origin.z); }

  clampToBounds(pos) {
    pos.x = Math.max(-WORLD.boundsX, Math.min(WORLD.boundsX, pos.x));
    pos.z = Math.max(-WORLD.boundsZ, Math.min(WORLD.boundsZ, pos.z));
  }

  nearestSite(x, z) {
    let best = null, bd = Infinity;
    for (const s of this.structures.sitesNear(x, z)) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    return best ? { site: best, dist: bd } : null;
  }

  update(dt, focus, camera) {
    this.time += dt;
    if (Math.abs(focus.x - this.origin.x) > WORLD.rebaseDistance || Math.abs(focus.z - this.origin.z) > WORLD.rebaseDistance) {
      this.origin.x = Math.round(focus.x / WORLD.chunkSize) * WORLD.chunkSize;
      this.origin.z = Math.round(focus.z / WORLD.chunkSize) * WORLD.chunkSize;
      this.chunks.rebase();
      for (const fn of this.onRebase) fn(this.origin);
    }
    this.chunks.update(focus.x, focus.z, camera);
    // kedipan api unggun
    const t = this.time;
    for (const c of this.chunks.chunks.values()) {
      if (!c.group.visible) continue;
      for (const p of c.props) if (p.type === 'campfire') {
        const f = p.mesh.getObjectByName('flame'), core = p.mesh.getObjectByName('flameCore');
        const k = 1 + Math.sin(t * 13 + p.x) * 0.12 + Math.sin(t * 29 + p.z) * 0.08;
        if (f) f.scale.set(1 / k, k, 1 / k); if (core) core.scale.set(1, 1 + Math.sin(t * 21 + p.x) * 0.18, 1);
      }
    }
  }
}
