// missionPads.js — meratakan dataran misi yang curam agar objective & arena raja bisa dimainkan.
import { LEVELS } from '../../config/levels.js';
import { MISSIONS } from '../../config/missions.js';

export const MISSION_POINTS = MISSIONS.flatMap(m => m.objectives.filter(o => o.x != null).map(o => ({ x: o.x, z: o.z })));

// Satu dataran per level yang mencakup pos, semua objective, dan arena raja.
export const PADS = LEVELS.map(lv => {
  const pts = [{ ...lv.hub, r: 8 }, { ...lv.arena, r: lv.arenaRadius },
    ...MISSIONS.filter(m => m.level === lv.level).flatMap(m => m.objectives.filter(o => o.x != null).map(o => ({ x: o.x, z: o.z, r: 12 })))];
  const x = (lv.hub.x + lv.arena.x) / 2, z = (lv.hub.z + lv.arena.z) / 2;
  const r = Math.max(...pts.map(p => Math.hypot(p.x - x, p.z - z) + p.r)) + 4;
  return { x, z, r, blend: 60 };
});
