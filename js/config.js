// config.js — pintu masuk konfigurasi: re-export + kontrol yang dapat dikonfigurasi.
export { CANON, WORLD, TERRAIN, TIME } from '../config/worldConfig.js';
export {
  CHARACTER_TYPES, ATTACKS, ATTACK_SETS, COMBAT,
  ROLL_CONFIG, MASS_COMBO_CONFIG, SKY_ATTACK_CONFIG, HIT_ZONES, SKILL_TREE,
} from '../config/characterConfig.js';
export { GRAPHICS_PRESETS, DEFAULT_QUALITY } from '../config/graphicsConfig.js';

export const GAME_VERSION = '1.2.0';
export const SAVE_SCHEMA_VERSION = 2;

// Kontrol default. Nilai = kode keyboard (event.code) atau "Mouse0/1/2".
export const DEFAULT_CONTROLS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  sprint: 'ShiftLeft', jump: 'Space', dodge: 'KeyQ',
  lightAttack: 'Mouse0', heavyAttack: 'KeyR', block: 'Mouse2',
  skyAttack: 'KeyF', journal: 'KeyJ', skills: 'KeyK',
  interact: 'KeyE', lockOn: 'Tab', debug: 'F3',
  fly: 'KeyG', flyDown: 'KeyC',
};
export const CONTROL_LABELS = {
  forward: 'Maju', back: 'Mundur', left: 'Kiri', right: 'Kanan',
  sprint: 'Sprint / Guling Panjang', jump: 'Lompat', dodge: 'Guling / Dodge',
  lightAttack: 'Serangan Ringan / Kombo', heavyAttack: 'Serangan Berat', block: 'Block / Parry',
  skyAttack: 'Serangan Langit', journal: 'Jurnal Misi & Peta', skills: 'Pohon Skill',
  interact: 'Interaksi', lockOn: 'Kunci Target', debug: 'Panel Debug',
  fly: 'Terbang / Mendarat', flyDown: 'Turun (saat terbang)',
};

const CONTROLS_KEY = 'hytacer.controls.v1';
export function loadControls() {
  try {
    const raw = localStorage.getItem(CONTROLS_KEY);
    if (raw) return { ...DEFAULT_CONTROLS, ...JSON.parse(raw) };
  } catch (e) { /* abaikan */ }
  return { ...DEFAULT_CONTROLS };
}
export function saveControls(map) {
  try { localStorage.setItem(CONTROLS_KEY, JSON.stringify(map)); } catch (e) { /* abaikan */ }
}

export function codeLabel(code) {
  if (!code) return '—';
  if (code.startsWith('Mouse')) return ['Klik Kiri', 'Klik Tengah', 'Klik Kanan'][+code.slice(5)] || code;
  return code.replace('Key', '').replace('Digit', '').replace('ShiftLeft', 'Shift').replace('Space', 'Spasi');
}
