// terrainGenerator.js — terrain prosedural deterministik Frost Valley (lembah sub-arktik).
// Fungsi tinggi murni (x,z) -> y, sehingga chunk, entitas, dan vegetasi selalu konsisten.
import * as THREE from 'three';
import { WORLD, TERRAIN } from '../../config/worldConfig.js';
import { makeNoise, smoothstep, clamp, lerp } from './worldSeed.js';
import { PADS } from './missionPads.js';

const C = {
  snow: [0.93, 0.95, 0.98], snowShade: [0.78, 0.85, 0.94], tundra: [0.27, 0.31, 0.22],
  tundraDry: [0.38, 0.34, 0.26], rock: [0.34, 0.34, 0.37], rockWarm: [0.43, 0.38, 0.33],
  ice: [0.60, 0.78, 0.92], dirt: [0.42, 0.36, 0.31], wet: [0.20, 0.23, 0.26], glacier: [0.82, 0.92, 1.0],
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class TerrainGenerator {
  constructor(seed) {
    this.seed = seed;
    this.noise = makeNoise(seed.terrain);
    this.detail = makeNoise(seed.detail);
    this.siteProvider = null;
    this._pads = null;
  }

  // Hanya dataran yang aslinya curam yang diratakan; area landai (mis. desa awal) tidak diubah.
  missionPads() {
    if (this._pads) return this._pads;
    this._pads = [];
    for (const p of PADS) {
      const y = this.baseHeight(p.x, p.z);
      let steep = false;
      for (let dx = -p.r; dx <= p.r && !steep; dx += 8) for (let dz = -p.r; dz <= p.r && !steep; dz += 8) {
        if (Math.hypot(dx, dz) <= p.r && Math.abs(this.baseHeight(p.x + dx, p.z + dz) - y) > 10) steep = true;
      }
      if (steep) this._pads.push({ ...p, y: Math.max(2, y) });
    }
    return this._pads;
  }
  setSiteProvider(fn) { this.siteProvider = fn; }

  centerX(z) {
    return Math.sin(z * 0.0011) * 140 + Math.sin(z * 0.0034 + 1.7) * 45 + this.noise.n2(z * 0.0009, 5.5) * 60;
  }
  halfWidth(z) { return TERRAIN.valleyHalfWidth + 90 * this.noise.n2(z * 0.0007, 77.7); }
  valleyU(x, z) { return (x - this.centerX(z)) / this.halfWidth(z); }

  lakeMask(x, z) {
    const n = this.noise.fbm(x * 0.0017 + 300, z * 0.0017 - 40, 3);
    const d = Math.hypot(x, z);
    return smoothstep(0.18, 0.38, n) * smoothstep(150, 300, d) * (1 - smoothstep(1.1, 1.8, Math.abs(this.valleyU(x, z))));
  }

  baseHeight(x, z) {
    const n = this.noise;
    const au = Math.abs(this.valleyU(x, z));
    const wallT = smoothstep(TERRAIN.wallStart, TERRAIN.wallEnd, au);
    const floor = 8 + n.fbm(x * 0.004, z * 0.004, 4) * 7 + n.fbm(x * 0.02, z * 0.02, 2) * 1.3;
    const ridge = n.ridged(x * 0.0035 + 50, z * 0.0035, 5);
    const mount = wallT * wallT * (TERRAIN.mountainBase + ridge * TERRAIN.mountainRidge)
      + wallT * 40 * (n.fbm(x * 0.01, z * 0.01, 3) * 0.5 + 0.5);
    let h = floor + mount;
    const lake = this.lakeMask(x, z);
    if (lake > 0) h = lerp(h, -4.5, lake);
    return h;
  }

  heightAt(x, z) {
    let h = this.baseHeight(x, z);
    for (const p of this.missionPads()) {
      const lim = p.r + p.blend;
      if (Math.abs(x - p.x) >= lim || Math.abs(z - p.z) >= lim) continue;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < lim) h = lerp(h, p.y, 1 - smoothstep(p.r, lim, d));
    }
    if (this.siteProvider) {
      const sites = this.siteProvider(x, z);
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < s.r + s.blend) {
          const t = 1 - smoothstep(s.r, s.r + s.blend, d);
          h = lerp(h, s.y, t);
        }
      }
    }
    return h;
  }
  // Tinggi yang dapat diinjak (termasuk permukaan es).
  groundAt(x, z) { return Math.max(this.heightAt(x, z), WORLD.iceLevel); }
  isIce(x, z) { return this.heightAt(x, z) < WORLD.iceLevel; }

  normalAt(x, z, out = new THREE.Vector3()) {
    const e = 0.6;
    const dx = this.groundAt(x + e, z) - this.groundAt(x - e, z);
    const dz = this.groundAt(x, z + e) - this.groundAt(x, z - e);
    return out.set(-dx, 2 * e, -dz).normalize();
  }
  slopeAt(x, z) { return 1 - this.normalAt(x, z).y; }

  roadMask(x, z) {
    let d = Math.abs(x - this.centerX(z));
    if (this.siteProvider) {
      const sites = this.siteProvider(x, z);
      for (const s of sites) {
        if (!s.road) continue;
        const tx = this.centerX(s.z);
        // jarak titik ke segmen (s.x,s.z) -> (tx,s.z)
        const x0 = Math.min(s.x, tx), x1 = Math.max(s.x, tx);
        const px = clamp(x, x0, x1);
        d = Math.min(d, Math.hypot(x - px, z - s.z));
      }
    }
    return 1 - smoothstep(2.0, 3.4, d);
  }

  colorAt(x, z, h, slope) {
    const dn = this.detail.fbm(x * 0.06, z * 0.06, 3);
    const patch = this.detail.fbm(x * 0.012 + 90, z * 0.012, 3);
    let col = mix(C.snow, C.snowShade, clamp(dn * 0.5 + 0.5, 0, 1) * 0.55);
    if (h < TERRAIN.treeLine && slope < 0.3) {
      const t = smoothstep(0.02, 0.3, patch) * (1 - smoothstep(0.18, 0.3, slope)) * 0.82;
      col = mix(col, mix(C.tundra, C.tundraDry, clamp(dn * 0.5 + 0.5, 0, 1)), t);
    }
    const rockStart = h > TERRAIN.snowLine ? 0.5 : 0.3;
    const rockT = smoothstep(rockStart, rockStart + 0.22, slope);
    col = mix(col, mix(C.rock, C.rockWarm, clamp(patch * 0.5 + 0.5, 0, 1)), rockT);
    if (h > TERRAIN.snowLine + 70) col = mix(col, C.glacier, smoothstep(0, 1, (h - TERRAIN.snowLine - 70) / 120) * (1 - rockT * 0.7));
    if (h < WORLD.iceLevel + 0.4) col = mix(col, C.ice, 0.9);
    else if (h < 1.2) col = mix(col, C.wet, 0.55 * (1 - (h - WORLD.iceLevel) / 1.6));
    const road = this.roadMask(x, z);
    if (road > 0 && h > 0.5 && slope < 0.35) col = mix(col, C.dirt, road * 0.8);
    const v = 1 + dn * 0.06;
    return [col[0] * v, col[1] * v, col[2] * v];
  }

  // Bangun geometri chunk. Posisi lokal terhadap sudut chunk (x:0..size, z:0..size).
  buildChunk(cx, cz) {
    const size = WORLD.chunkSize, n = WORLD.chunkSegments, step = size / n;
    const ox = cx * size, oz = cz * size, w = n + 3;
    const H = new Float32Array(w * w);
    let minH = Infinity, maxH = -Infinity;
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) {
      const h = this.heightAt(ox + i * step, oz + j * step);
      H[(j + 1) * w + (i + 1)] = h;
      if (i >= 0 && i <= n && j >= 0 && j <= n) { if (h < minH) minH = h; if (h > maxH) maxH = h; }
    }
    const vc = (n + 1) * (n + 1);
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), col = new Float32Array(vc * 3), uv = new Float32Array(vc * 2);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const k = j * (n + 1) + i, g = (j + 1) * w + (i + 1);
      const h = H[g];
      const dx = (H[g + 1] - H[g - 1]) / (2 * step), dz = (H[g + w] - H[g - w]) / (2 * step);
      const il = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
      pos[k * 3] = i * step; pos[k * 3 + 1] = h; pos[k * 3 + 2] = j * step;
      nor[k * 3] = -dx * il; nor[k * 3 + 1] = il; nor[k * 3 + 2] = -dz * il;
      const c = this.colorAt(ox + i * step, oz + j * step, h, 1 - il);
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
      uv[k * 2] = i * step / 8; uv[k * 2 + 1] = j * step / 8;
    }
    const idx = new Uint32Array(n * n * 6);
    let p = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + (n + 1), d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(0, minH, 0), new THREE.Vector3(size, maxH, size));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, (minH + maxH) / 2, size / 2), Math.hypot(size / 2, size / 2, (maxH - minH) / 2) + 1);
    return { geometry: geo, minH, maxH };
  }
}
