// environmentGenerator.js — kubah langit prosedural: gradien siang/senja, matahari, bulan, bintang padat, nebula.
// KANON: langit malam Frost Valley tidak pernah gelap gulita; disinari pendar perak-kebiruan gugus bintang & nebula tetangga.
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w * 0.99999;
}`;

const FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uSun;
uniform float uDay;      // 0 malam .. 1 siang
uniform float uTime;
uniform float uOvercast; // 0..1 (cuaca)

float h31(vec3 p){ p = fract(p*0.3183099+vec3(.1,.2,.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 h33(vec3 p){ return vec3(h31(p), h31(p+17.3), h31(p+41.7)); }
float vnoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z);
}
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }

float stars(vec3 d, float scale, float thresh){
  vec3 p = d*scale; vec3 id = floor(p); vec3 f = fract(p)-0.5;
  vec3 r = h33(id);
  if(r.x < thresh) return 0.0;
  vec3 off = (h33(id+7.7)-0.5)*0.7;
  float dist = length(f-off);
  float tw = 0.75 + 0.25*sin(uTime*(1.0+r.y*3.0)+r.z*40.0);
  return smoothstep(0.09, 0.0, dist) * (0.4 + r.y) * tw;
}

void main(){
  vec3 d = normalize(vDir);
  float up = clamp(d.y, -0.2, 1.0);
  float sunH = uSun.y;
  vec3 zenithDay = vec3(0.30,0.50,0.78), horizDay = vec3(0.78,0.86,0.93);
  vec3 zenithNight = vec3(0.020,0.040,0.115), horizNight = vec3(0.085,0.125,0.235);
  float dayK = smoothstep(-0.12, 0.25, sunH);
  vec3 zen = mix(zenithNight, zenithDay, dayK);
  vec3 hor = mix(horizNight, horizDay, dayK);
  float t = pow(clamp(up,0.0,1.0), 0.55);
  vec3 col = mix(hor, zen, t);
  // senja
  float sd = max(dot(d, normalize(vec3(uSun.x,0.0,uSun.z))), 0.0);
  float twi = smoothstep(-0.25, 0.0, sunH) * (1.0 - smoothstep(0.0, 0.35, sunH));
  col += vec3(1.0,0.48,0.2) * twi * pow(sd, 3.0) * (1.0 - clamp(up*1.6,0.0,1.0)) * 0.85;
  col += vec3(0.55,0.35,0.55) * twi * (1.0 - clamp(up*2.2,0.0,1.0)) * 0.25;
  // matahari & bulan
  float sdisc = pow(max(dot(d, uSun), 0.0), 900.0) * 6.0 + pow(max(dot(d, uSun), 0.0), 30.0) * 0.35;
  col += vec3(1.0,0.92,0.75) * sdisc * smoothstep(-0.08, 0.05, sunH);
  vec3 moonDir = normalize(vec3(-uSun.x*0.8+0.2, abs(uSun.y)*0.9+0.25, -uSun.z*0.8));
  float md = dot(d, moonDir);
  col += vec3(0.75,0.85,1.0) * smoothstep(0.9993, 0.9996, md) * (1.0-dayK) * 1.2;
  col += vec3(0.4,0.55,0.9) * pow(max(md,0.0), 60.0) * (1.0-dayK) * 0.25;
  // bintang + nebula (hanya saat gelap)
  float night = 1.0 - smoothstep(-0.18, 0.12, sunH);
  float above = smoothstep(-0.05, 0.15, d.y);
  if(night > 0.001){
    float s = stars(d, 70.0, 0.55) + stars(d, 130.0, 0.62)*0.8 + stars(d, 260.0, 0.7)*0.55;
    // gugus bintang tetangga: pita padat
    vec3 bandN = normalize(vec3(0.35, 0.82, 0.45));
    float band = exp(-pow(dot(d, bandN)*3.2, 2.0));
    float dens = fbm(d*6.0 + 3.0);
    s += stars(d, 190.0, 0.5) * band * 1.4;
    vec3 neb = vec3(0.0);
    float n1 = fbm(d*2.6 + vec3(0.0, uTime*0.002, 0.0));
    float n2 = fbm(d*4.4 + 11.0);
    neb += vec3(0.10,0.22,0.55) * smoothstep(0.42, 0.85, n1) * 0.9;
    neb += vec3(0.38,0.16,0.55) * smoothstep(0.50, 0.9, n2) * 0.7;
    neb += vec3(0.55,0.80,0.95) * band * (0.25 + dens*0.7) * 0.55;       // pendar perak-kebiruan
    vec3 bigGlow = vec3(0.0);
    vec3 c1 = normalize(vec3(-0.6,0.5,0.4)), c2 = normalize(vec3(0.7,0.35,-0.5)), c3 = normalize(vec3(0.1,0.9,-0.4));
    bigGlow += vec3(0.5,0.7,1.0) * pow(max(dot(d,c1),0.0), 90.0);
    bigGlow += vec3(0.8,0.6,1.0) * pow(max(dot(d,c2),0.0), 140.0);
    bigGlow += vec3(0.6,0.9,1.0) * pow(max(dot(d,c3),0.0), 200.0);
    vec3 skyStars = vec3(0.85,0.92,1.0) * s * 1.35 + neb + bigGlow * 0.8;
    col += skyStars * night * above * (1.0 - uOvercast*0.85);
  }
  // awan tipis / mendung
  float cl = fbm(vec3(d.xz/(d.y+0.35)*1.4, uTime*0.01));
  vec3 cloudCol = mix(vec3(0.09,0.12,0.2), vec3(0.85,0.88,0.93), dayK);
  col = mix(col, cloudCol, smoothstep(0.5, 0.8, cl + uOvercast*0.55) * (0.25 + uOvercast*0.6) * smoothstep(-0.05,0.25,d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class EnvironmentGenerator {
  constructor(scene) {
    this.uniforms = {
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uTime: { value: 0 }, uOvercast: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), mat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -1000;
    scene.add(this.sky);
  }
  update(cameraPos, sunDir, dayFactor, time, overcast) {
    this.sky.position.copy(cameraPos);
    this.uniforms.uSun.value.copy(sunDir);
    this.uniforms.uDay.value = dayFactor;
    this.uniforms.uTime.value = time;
    this.uniforms.uOvercast.value = overcast;
  }
}
