// renderer.js — inisialisasi WebGLRenderer.
import * as THREE from 'three';

export function createRenderer(canvas, graphics) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !!graphics.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  applyRendererQuality(renderer, graphics);
  return renderer;
}

export function applyRendererQuality(renderer, graphics) {
  const dpr = Math.min((window.devicePixelRatio || 1) * graphics.pixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = !!graphics.shadows;
}
