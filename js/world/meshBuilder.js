// meshBuilder.js — menggabungkan banyak primitif berwarna vertex menjadi satu mesh (1 draw call).
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

function makeGableUnit() {
  const A = [-.5, 0, -.5], B = [-.5, 0, .5], C = [0, 1, .5], D = [0, 1, -.5], E = [.5, 0, -.5], F = [.5, 0, .5];
  const tris = [A, B, C, A, C, D, F, E, D, F, D, C, B, F, C, E, A, D];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(tris.length * 2), 2));
  g.computeVertexNormals();
  return g;
}

const UNIT = {};
function unit(name) {
  if (UNIT[name]) return UNIT[name];
  let g;
  switch (name) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'cyl8': g = new THREE.CylinderGeometry(1, 1, 1, 8, 1); break;
    case 'cyl12': g = new THREE.CylinderGeometry(1, 1, 1, 12, 1); break;
    case 'cone7': g = new THREE.ConeGeometry(1, 1, 7, 1); break;
    case 'cone12': g = new THREE.ConeGeometry(1, 1, 12, 1); break;
    case 'ico': g = new THREE.IcosahedronGeometry(1, 0); break;
    case 'sphere': g = new THREE.SphereGeometry(1, 10, 8); break;
    case 'gable': g = makeGableUnit(); break;
    default: throw new Error('unit geometry tidak dikenal: ' + name);
  }
  UNIT[name] = g.index ? g.toNonIndexed() : g;
  return UNIT[name];
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export class MeshBuilder {
  constructor() { this.parts = []; this.frame = new THREE.Matrix4(); }
  setFrame(x, y, z, yaw = 0) { this.frame.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)); return this; }
  clearFrame() { this.frame.identity(); return this; }

  add(name, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    const g = unit(name).clone();
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s).premultiply(this.frame);
    g.applyMatrix4(_m);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = color[0]; c[i * 3 + 1] = color[1]; c[i * 3 + 2] = color[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.parts.push(g);
    return this;
  }
  box(color, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) { return this.add('box', color, x, y, z, w, h, d, rx, ry, rz); }
  cyl(color, x, y, z, rTop, h, seg12 = false) { return this.add(seg12 ? 'cyl12' : 'cyl8', color, x, y, z, rTop, h, rTop); }
  cone(color, x, y, z, r, h) { return this.add('cone7', color, x, y, z, r, h, r); }
  cone12(color, x, y, z, r, h) { return this.add('cone12', color, x, y, z, r, h, r); }
  ico(color, x, y, z, rx, ry, rz, yaw = 0) { return this.add('ico', color, x, y, z, rx, ry, rz, 0, yaw, 0); }
  // atap pelana: base di y, lebar W (x), tinggi H, panjang L (z)
  gable(color, x, y, z, W, H, L) { return this.add('gable', color, x, y, z, W, H, L); }

  build(material) {
    if (!this.parts.length) return null;
    const geo = mergeGeometries(this.parts, false);
    this.parts.forEach(p => p.dispose());
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    return new THREE.Mesh(geo, material);
  }
  get empty() { return this.parts.length === 0; }
}

let _mats = null;
export function structureMaterials() {
  if (_mats) return _mats;
  _mats = {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }),
  };
  return _mats;
}
