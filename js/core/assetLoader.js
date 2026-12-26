// assetLoader.js — manajemen aset terpisah dari logika game. Aman terhadap kegagalan: aset yang gagal dimuat
// tidak menghentikan aplikasi; pemanggil jatuh ke geometri prosedural.
import * as THREE from 'three';
import { mulberry32 } from '../world/worldSeed.js';

export class AssetLoader {
  constructor() {
    this.manifest = { models: {}, textures: {}, audio: {} };
    this.cache = new Map();
    this.failed = [];
    this._gltfLoader = null;
    this._detail = null;
  }

  // assets/manifest.json opsional. Contoh: { "models": { "lucan": "assets/characters/lucan.glb" } }
  async loadManifest(url = 'assets/manifest.json') {
    if (typeof location !== 'undefined' && location.protocol === 'file:') return this.manifest; // fetch tidak didukung di file://
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok) return this.manifest;
      const j = await r.json();
      this.manifest = { models: {}, textures: {}, audio: {}, ...j };
    } catch (e) { /* manifest tidak ada: normal, gunakan prosedural */ }
    return this.manifest;
  }

  async loadModel(name) {
    const url = this.manifest.models && this.manifest.models[name];
    if (!url) return null;
    if (this.cache.has(url)) return this.cache.get(url);
    try {
      if (!this._gltfLoader) {
        const { GLTFLoader } = await import('../vendor/GLTFLoader.js');
        this._gltfLoader = new GLTFLoader();
      }
      const gltf = await this._gltfLoader.loadAsync(url);
      this.cache.set(url, gltf);
      return gltf;
    } catch (e) {
      this.failed.push(url); console.warn('[assets] gagal memuat', url, e);
      this.cache.set(url, null);
      return null;
    }
  }

  // Tekstur detail salju/tanah (greyscale) — dihasilkan prosedural, deterministik.
  detailTexture() {
    if (this._detail) return this._detail;
    const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S), rnd = mulberry32(0xC0FFEE);
    const lat = new Float32Array(S * S);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const at = (x, y) => lat[((y + S) % S) * S + ((x + S) % S)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v = at(x, y) * 0.5;
      v += (at(x >> 1 << 1, y >> 1 << 1) + at(x + 1, y + 1)) * 0.2;
      v += (at(x >> 3 << 3, y >> 3 << 3)) * 0.2;
      v = 0.80 + v * 0.30;
      const g = Math.max(0, Math.min(255, v * 255)) | 0, k = (y * S + x) * 4;
      img.data[k] = g; img.data[k + 1] = g; img.data[k + 2] = g; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
    this._detail = tex;
    return tex;
  }

  worldMaterials() {
    return {
      terrain: new THREE.MeshStandardMaterial({ vertexColors: true, map: this.detailTexture(), roughness: 0.96, metalness: 0 }),
      ice: new THREE.MeshStandardMaterial({ color: 0x9dc3de, roughness: 0.14, metalness: 0.12 }),
    };
  }
}
