// lighting.js — cahaya matahari/bulan, hemisphere, kabut. Malam tidak pernah gelap gulita (kanon langit Frost Valley).
import * as THREE from 'three';
import { smoothstep } from '../world/worldSeed.js';

const lerpC = (out, a, b, t) => out.copy(a).lerp(b, t);

export class LightingRig {
  constructor(scene, graphics) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight(0xb0c4e8, 0x6b7b92, 0.8);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    this.sun.castShadow = !!graphics.shadows;
    scene.add(this.hemi, this.sun, this.sun.target);
    this.applyGraphics(graphics);
    this.c = {
      skyDay: new THREE.Color(0xbcd0f0), skyNight: new THREE.Color(0x3a4f8a),
      grdDay: new THREE.Color(0x9aa6b8), grdNight: new THREE.Color(0x1d2438),
      fogDay: new THREE.Color(0xc4d2e0), fogNight: new THREE.Color(0x0c1426), fogTwi: new THREE.Color(0xc58a72),
      sunDay: new THREE.Color(0xfff1da), sunLow: new THREE.Color(0xffa060), moon: new THREE.Color(0x7f98ff),
    };
    this.tmp = new THREE.Color();
    this.fogFar = graphics.fogFar;
    this.shadowRange = 80;
  }

  applyGraphics(g) {
    this.sun.castShadow = !!g.shadows;
    const s = this.sun.shadow;
    s.mapSize.set(g.shadowMapSize, g.shadowMapSize);
    s.camera.left = -80; s.camera.right = 80; s.camera.top = 80; s.camera.bottom = -80; s.camera.near = 1; s.camera.far = 400;
    s.bias = -0.0006; s.normalBias = 0.05;
    if (s.map) { s.map.dispose(); s.map = null; }
    this.fogFar = g.fogFar;
  }

  update(time, focusRender, weather) {
    const c = this.c, sunH = time.sunDir.y;
    const dayK = smoothstep(-0.12, 0.25, sunH);
    const twi = smoothstep(-0.25, 0.0, sunH) * (1 - smoothstep(0.0, 0.3, sunH));
    const over = weather.overcast;
    // hemisphere
    lerpC(this.hemi.color, c.skyNight, c.skyDay, dayK);
    lerpC(this.hemi.groundColor, c.grdNight, c.grdDay, dayK);
    this.hemi.intensity = (0.62 + 0.55 * dayK) * (1 - over * 0.15);
    // cahaya arah: matahari saat siang, bulan saat malam
    const dir = dayK > 0.04 || sunH > -0.04 ? time.sunDir : time.moonDir;
    const sunI = 2.6 * smoothstep(-0.04, 0.3, sunH) * (1 - over * 0.65);
    const moonI = 0.85 * (1 - dayK) * (1 - over * 0.4);
    const useSun = sunH > -0.04;
    this.sun.intensity = useSun ? Math.max(sunI, 0.05) + 0.0 : moonI;
    if (useSun) lerpC(this.sun.color, c.sunLow, c.sunDay, smoothstep(0.0, 0.45, sunH));
    else this.sun.color.copy(c.moon);
    this.sun.position.copy(focusRender).addScaledVector(dir, 150);
    this.sun.target.position.copy(focusRender);
    // kabut
    lerpC(this.tmp, c.fogNight, c.fogDay, dayK);
    this.tmp.lerp(c.fogTwi, twi * 0.45);
    this.tmp.lerp(new THREE.Color(0x9aa4b0).multiplyScalar(0.35 + 0.65 * dayK), over * 0.6);
    this.scene.fog.color.copy(this.tmp);
    this.scene.background.copy(this.tmp);
    const fogFar = this.fogFar * (1 - over * 0.55);
    this.scene.fog.near = 20 + (1 - over) * 25;
    this.scene.fog.far = fogFar;
    return this.tmp;
  }
}
