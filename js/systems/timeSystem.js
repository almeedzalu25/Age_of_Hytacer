// timeSystem.js — siklus siang/malam. [PROPOSAL] Durasi hari Hytacer tidak ada di baseline; 24 "jam" game dipetakan ke 20 menit nyata.
import * as THREE from 'three';
import { TIME } from '../../config/worldConfig.js';

export class TimeSystem {
  constructor() {
    this.hour = TIME.startHour; this.day = 1; this.speed = 1;
    this.sunDir = new THREE.Vector3(); this.moonDir = new THREE.Vector3();
    this.elapsed = 0;
    this._compute();
  }
  update(dt) {
    this.elapsed += dt;
    this.hour += dt * this.speed * 24 / TIME.dayLengthSeconds;
    if (this.hour >= 24) { this.hour -= 24; this.day++; }
    this._compute();
  }
  _compute() {
    const a = (this.hour - 6) / 24 * Math.PI * 2;
    // jalur matahari rendah (lintang sub-arktik): puncak elevasi sedang, siang pendek
    this.sunDir.set(Math.cos(a) * 0.9, Math.sin(a) * 0.6 - 0.18, 0.35).normalize();
    // harus identik dengan rumus bulan pada shader langit
    this.moonDir.set(-this.sunDir.x * 0.8 + 0.2, Math.abs(this.sunDir.y) * 0.9 + 0.25, -this.sunDir.z * 0.8).normalize();
    const h = this.sunDir.y;
    this.dayFactor = Math.min(1, Math.max(0, (h + 0.12) / 0.37));
    this.isNight = h < -0.1;
  }
  get totalHours() { return (this.day - 1) * 24 + this.hour; }
  get label() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
  serialize() { return { hour: this.hour, day: this.day }; }
  deserialize(d) { if (d) { this.hour = d.hour; this.day = d.day; this._compute(); } }
}
