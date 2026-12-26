// weatherSystem.js — cuaca salju deterministik (dari seed dan jam game) + partikel salju GPU.
import * as THREE from 'three';
import { hash01, mulberry32, smoothstep } from '../world/worldSeed.js';

const STATES = {
  clear:    { label: 'Cerah berbintang', snow: 0.0, overcast: 0.0, wind: 1.0 },
  flurry:   { label: 'Salju ringan',     snow: 0.45, overcast: 0.4, wind: 3.0 },
  blizzard: { label: 'Badai salju',      snow: 1.0, overcast: 0.85, wind: 9.0 },
};

const VERT = /* glsl */`
attribute vec3 aSeed;
uniform float uTime, uInt, uSize, uScale;
uniform vec3 uCam, uWind;
varying float vA;
void main(){
  vec3 box = vec3(70.0, 40.0, 70.0);
  vec3 p = aSeed * box;
  p.y -= uTime * (1.6 + aSeed.x * 1.6);
  p.xz += uWind.xz * uTime * (0.5 + aSeed.y) + vec2(sin(uTime*0.7 + aSeed.z*20.0), cos(uTime*0.6 + aSeed.x*17.0)) * 0.6;
  vec3 rel = mod(p - uCam, box);
  vec3 pos = uCam + rel - box * 0.5;
  vec4 mv = viewMatrix * vec4(pos, 1.0);
  vA = step(aSeed.z, uInt);
  // batasi ukuran butiran dan pudarkan yang dekat kamera agar tidak menutupi pandangan
  gl_PointSize = vA > 0.5 ? min(uSize * uScale / max(0.5, -mv.z), uScale * 0.035) : 0.0;
  vA *= smoothstep(1.5, 7.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.15, d) * 0.7 * vA;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vec3(0.94, 0.97, 1.0), a);
}`;

export class WeatherSystem {
  constructor(scene, seed, graphics) {
    this.scene = scene; this.seed = seed;
    this.state = 'clear'; this.target = STATES.clear;
    this.snow = 0; this.overcast = 0; this.wind = new THREE.Vector3(1, 0, 0.3);
    this.windStrength = 1;
    this.uniforms = {
      uTime: { value: 0 }, uInt: { value: 0 }, uSize: { value: 5.0 }, uScale: { value: 400 },
      uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() },
    };
    this.points = null;
    this.density = 0.5;   // diatur dari slider Salju di Pengaturan (0 = tanpa salju)
    this.rebuild(graphics.snowParticles);
    this.manual = null;
  }

  rebuild(count) {
    if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); }
    const rnd = mulberry32(0xF105);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 10;
    this.scene.add(this.points);
  }

  pickState(totalHours) {
    const block = Math.floor(totalHours / 3);
    const r = hash01(this.seed.weather, block, 7);
    return r < 0.5 ? 'clear' : r < 0.82 ? 'flurry' : 'blizzard';
  }
  setManual(name) { this.manual = name; }

  update(dt, time, camRenderPos, screenH) {
    this.state = this.manual || this.pickState(time.totalHours);
    this.target = STATES[this.state];
    const k = 1 - Math.exp(-dt * 0.35);
    this.snow += (this.target.snow - this.snow) * k;
    this.overcast += (this.target.overcast - this.overcast) * k;
    this.windStrength += (this.target.wind - this.windStrength) * k;
    const ang = 0.5 + Math.sin(time.totalHours * 0.7) * 0.6;
    this.wind.set(Math.cos(ang), 0, Math.sin(ang)).multiplyScalar(this.windStrength);
    const u = this.uniforms;
    u.uTime.value += dt; u.uInt.value = Math.min(1, this.snow * 1.05) * this.density; u.uCam.value.copy(camRenderPos);
    u.uWind.value.copy(this.wind); u.uScale.value = screenH * 0.5;
    this.points.visible = this.snow > 0.01 && this.density > 0;
  }
  get label() { return STATES[this.state].label; }
}
