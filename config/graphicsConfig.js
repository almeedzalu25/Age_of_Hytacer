// graphicsConfig.js — preset kualitas grafis [PROPOSAL teknis]
export const GRAPHICS_PRESETS = {
  low:    { label: 'Rendah',  viewDistance: 2, pixelRatio: 0.75, shadows: false, shadowMapSize: 512,  vegetationDensity: 0.45, grass: false, snowParticles: 600,  fogFar: 170, maxActiveEnemies: 8,  chunkBuildsPerFrame: 1 },
  medium: { label: 'Sedang',  viewDistance: 3, pixelRatio: 1.0,  shadows: true,  shadowMapSize: 1024, vegetationDensity: 0.75, grass: true,  snowParticles: 1500, fogFar: 240, maxActiveEnemies: 14, chunkBuildsPerFrame: 1 },
  high:   { label: 'Tinggi',  viewDistance: 4, pixelRatio: 1.0,  shadows: true,  shadowMapSize: 2048, vegetationDensity: 1.0,  grass: true,  snowParticles: 3000, fogFar: 320, maxActiveEnemies: 20, chunkBuildsPerFrame: 2 },
  ultra:  { label: 'Ultra',   viewDistance: 6, pixelRatio: 1.5,  shadows: true,  shadowMapSize: 4096, vegetationDensity: 1.0,  grass: true,  snowParticles: 5000, fogFar: 460, maxActiveEnemies: 24, chunkBuildsPerFrame: 2 },
};
export const DEFAULT_QUALITY = 'medium';
