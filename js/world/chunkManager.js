// chunkManager.js — streaming chunk: load di sekitar pemain, unload yang jauh, koleksi collider & prop per chunk.
import * as THREE from 'three';
import { WORLD } from '../../config/worldConfig.js';

const SIZE = WORLD.chunkSize;
const key = (cx, cz) => cx + ',' + cz;

export class ChunkManager {
  constructor(world) {
    this.world = world;
    this.chunks = new Map();
    this.viewDistance = 3;
    this.buildsPerFrame = 1;
    this.onLoad = []; this.onUnload = [];
    this._box = new THREE.Box3(); this._frustum = new THREE.Frustum(); this._pv = new THREE.Matrix4();
    this.stats = { built: 0, disposed: 0 };
  }

  get(cx, cz) { return this.chunks.get(key(cx, cz)); }
  chunkOf(x) { return Math.floor(x / SIZE); }

  desiredList(px, pz) {
    const pcx = this.chunkOf(px), pcz = this.chunkOf(pz), R = this.viewDistance, list = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d2 = dx * dx + dz * dz;
      if (d2 > R * R + R) continue;
      const cx = pcx + dx, cz = pcz + dz;
      if (Math.abs(cx * SIZE) > WORLD.boundsX || Math.abs(cz * SIZE) > WORLD.boundsZ) continue;
      list.push({ cx, cz, d2 });
    }
    list.sort((a, b) => a.d2 - b.d2);
    return list;
  }

  update(px, pz, camera) {
    const want = this.desiredList(px, pz);
    let builds = 0;
    for (const w of want) {
      if (this.chunks.has(key(w.cx, w.cz))) continue;
      if (builds >= this.buildsPerFrame) break;
      this.build(w.cx, w.cz); builds++;
    }
    // unload
    const pcx = this.chunkOf(px), pcz = this.chunkOf(pz), R = this.viewDistance + 1;
    for (const [k, c] of this.chunks) {
      const dx = c.cx - pcx, dz = c.cz - pcz;
      if (dx * dx + dz * dz > R * R + R + 2) this.unload(k, c);
    }
    if (camera) this.cull(camera);
  }

  // Bangun semua chunk yang dibutuhkan sekaligus (loading awal), async agar UI tetap hidup.
  async preload(px, pz, onProgress) {
    const want = this.desiredList(px, pz);
    for (let i = 0; i < want.length; i++) {
      if (!this.chunks.has(key(want[i].cx, want[i].cz))) this.build(want[i].cx, want[i].cz);
      if (onProgress) onProgress((i + 1) / want.length);
      if (i % 2 === 1) await new Promise(r => setTimeout(r, 0));
    }
  }

  build(cx, cz) {
    const W = this.world, ox = cx * SIZE, oz = cz * SIZE;
    const group = new THREE.Group();
    group.position.set(ox - W.origin.x, 0, oz - W.origin.z);
    const t = W.terrain.buildChunk(cx, cz);
    const terr = new THREE.Mesh(t.geometry, W.materials.terrain);
    terr.receiveShadow = true; terr.frustumCulled = false; terr.name = 'terrain';
    group.add(terr);
    if (t.minH < WORLD.iceLevel) {
      const ice = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), W.materials.ice);
      ice.rotation.x = -Math.PI / 2; ice.position.set(SIZE / 2, WORLD.iceLevel, SIZE / 2);
      ice.receiveShadow = true; ice.frustumCulled = false; group.add(ice);
    }
    const chunk = { cx, cz, key: key(cx, cz), group, minH: t.minH, maxH: t.maxH, colliders: [], props: [], spawns: [], site: null, counts: null };
    const st = W.structures.generateForChunk(cx, cz);
    const mods = W.getMods(chunk.key);
    st.meshes.forEach(m => group.add(m));
    chunk.site = st.site || null;
    for (const p of st.props) {
      if (mods.destroyed.includes(p.id)) { p.mesh.traverse(o => o.geometry && o.geometry.dispose()); continue; }
      group.add(p.mesh); chunk.props.push(p);
    }
    const destroyedColliders = new Set(mods.destroyed);
    for (const c of st.colliders) if (!(c.propId && destroyedColliders.has(c.propId))) chunk.colliders.push(c);
    const veg = W.vegetation.generate(cx, cz, W.graphics.vegetationDensity, W.graphics.grass);
    veg.meshes.forEach(m => group.add(m));
    chunk.colliders.push(...veg.colliders);
    chunk.counts = veg.counts;
    chunk.spawns = st.spawns;
    W.root.add(group);
    this.chunks.set(chunk.key, chunk);
    this.stats.built++;
    for (const fn of this.onLoad) fn(chunk);
    return chunk;
  }

  unload(k, c) {
    for (const fn of this.onUnload) fn(c);
    this.world.root.remove(c.group);
    c.group.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.geometry) o.geometry.dispose();
    });
    this.chunks.delete(k);
    this.stats.disposed++;
  }

  rebase() {
    const W = this.world;
    for (const c of this.chunks.values()) c.group.position.set(c.cx * SIZE - W.origin.x, 0, c.cz * SIZE - W.origin.z);
  }

  cull(camera) {
    this._pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv);
    let vis = 0;
    for (const c of this.chunks.values()) {
      const gp = c.group.position;
      this._box.min.set(gp.x - 4, c.minH - 5, gp.z - 4); this._box.max.set(gp.x + SIZE + 4, c.maxH + 45, gp.z + SIZE + 4);
      c.group.visible = this._frustum.intersectsBox(this._box);
      if (c.group.visible) vis++;
    }
    this.stats.visible = vis;
  }

  // Resolusi tabrakan lingkaran (x,z,radius) terhadap collider pada chunk sekitar. Mengembalikan true bila ada koreksi.
  resolve(pos, radius) {
    const pcx = this.chunkOf(pos.x), pcz = this.chunkOf(pos.z);
    let hit = false;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = this.chunks.get(key(pcx + dx, pcz + dz));
      if (!c) continue;
      const list = c.colliders;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o.k === 'c') {
          const ddx = pos.x - o.x, ddz = pos.z - o.z, min = o.r + radius;
          if (ddx > min || ddx < -min || ddz > min || ddz < -min) continue;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 < min * min) {
            const d = Math.sqrt(d2) || 0.0001, push = (min - d) / d;
            pos.x += ddx * push; pos.z += ddz * push; hit = true;
          }
        } else {
          const ddx = pos.x - o.x, ddz = pos.z - o.z;
          const far = Math.max(o.hx, o.hz) * 1.5 + radius + 1;
          if (ddx > far || ddx < -far || ddz > far || ddz < -far) continue;
          const lx = ddx * o.c - ddz * o.s, lz = ddx * o.s + ddz * o.c;
          const cx = Math.max(-o.hx, Math.min(o.hx, lx)), cz = Math.max(-o.hz, Math.min(o.hz, lz));
          let nx = lx - cx, nz = lz - cz, d2 = nx * nx + nz * nz;
          if (d2 < radius * radius) {
            let px, pz;
            if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (radius - d) / d; px = nx * k; pz = nz * k; }
            else { // di dalam kotak: dorong ke sisi terdekat
              const ex = o.hx - Math.abs(lx), ez = o.hz - Math.abs(lz);
              if (ex < ez) { px = Math.sign(lx || 1) * (ex + radius); pz = 0; } else { px = 0; pz = Math.sign(lz || 1) * (ez + radius); }
            }
            // kembali ke koordinat dunia
            pos.x += px * o.c + pz * o.s; pos.z += -px * o.s + pz * o.c; hit = true;
          }
        }
      }
    }
    return hit;
  }

  propsNear(x, z, r) {
    const out = [], pcx = this.chunkOf(x), pcz = this.chunkOf(z), r2 = r * r;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = this.chunks.get(key(pcx + dx, pcz + dz));
      if (!c) continue;
      for (const p of c.props) { const a = p.x - x, b = p.z - z; if (a * a + b * b <= r2) out.push(p); }
    }
    return out;
  }

  removeProp(prop) {
    const c = this.chunks.get(key(this.chunkOf(prop.x), this.chunkOf(prop.z)));
    if (!c) return null;
    const i = c.props.indexOf(prop); if (i >= 0) c.props.splice(i, 1);
    if (prop.collider) { const j = c.colliders.indexOf(prop.collider); if (j >= 0) c.colliders.splice(j, 1); }
    c.group.remove(prop.mesh);
    prop.mesh.traverse(o => o.geometry && o.geometry.dispose());
    return c;
  }

  dispose() { for (const [k, c] of [...this.chunks]) this.unload(k, c); }
}
