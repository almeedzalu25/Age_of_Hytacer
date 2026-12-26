// missionSystem.js — sistem misi berbasis data, pelacakan objective, petunjuk identitas Lucan,
// pembukaan 33 level berurutan, dan dukungan ulang level.
import { MISSIONS, getMission, getMissionsForLevel } from '../../config/missions.js';
import { getLevel } from '../../config/levels.js';

export class MissionSystem {
  constructor() {
    this.completed = new Set();
    this.progress = {};      // missionId -> { objId: number }
    this.activeId = 'm1_1';
    this.unlockedLevel = 1;
    this.currentLevel = 1;
    this.clues = [];
    this.defeatedBosses = new Set();
    this.onMissionComplete = null;
    this.onMissionStart = null;
    this.onLevelUnlock = null;
    this.onClue = null;
    this._introShown = new Set();
  }

  reset() {
    this.completed.clear();
    this.progress = {};
    this.activeId = 'm1_1';
    this.unlockedLevel = 1;
    this.currentLevel = 1;
    this.clues = [];
    this.defeatedBosses.clear();
    this._introShown.clear();
  }

  get activeMission() { return getMission(this.activeId); }

  isUnlocked(m) {
    if (!m) return false;
    if (this.completed.has(m.id)) return false;
    if (m.level > this.unlockedLevel) return false;
    return !m.unlock || this.completed.has(m.unlock);
  }

  availableMissions() {
    return MISSIONS.filter(m => this.isUnlocked(m));
  }

  activeObjectives() {
    const m = this.activeMission;
    if (!m) return [];
    const pr = this.progress[m.id] || {};
    return m.objectives.map(o => ({
      ...o,
      current: Math.min(o.target, pr[o.id] || 0),
      done: (pr[o.id] || 0) >= o.target,
    }));
  }

  activeTarget() {
    const objs = this.activeObjectives();
    const open = objs.find(o => !o.done && o.x != null && o.z != null);
    if (open) return { x: open.x, z: open.z, label: open.label };
    const lv = getLevel(this.currentLevel);
    if (!lv || !lv.arena) return null;
    const ax = Array.isArray(lv.arena) ? lv.arena[0] : lv.arena.x;
    const az = Array.isArray(lv.arena) ? lv.arena[1] : lv.arena.z;
    return { x: ax, z: az, label: lv.bossName };
  }

  setActive(missionId) {
    const m = getMission(missionId);
    if (!m || !this.isUnlocked(m)) return false;
    this.activeId = m.id;
    this.currentLevel = m.level;
    this._ensureIntro(m);
    return true;
  }

  selectLevel(lvNum) {
    if (lvNum < 1 || lvNum > this.unlockedLevel) return false;
    this.currentLevel = lvNum;
    const list = getMissionsForLevel(lvNum);
    const next = list.find(m => !this.completed.has(m.id) && this.isUnlocked(m));
    if (next) this.activeId = next.id;
    else if (list.length) this.activeId = list[list.length - 1].id;
    return true;
  }

  // Apakah raja pada level ini sudah boleh dilawan (misi pengantar selesai)?
  canFightBoss(levelNum) {
    const list = getMissionsForLevel(levelNum);
    const intros = list.filter(m => !m.isBossMission);
    return intros.every(m => this.completed.has(m.id));
  }

  addClue(text) {
    if (!text || this.clues.includes(text)) return;
    this.clues.push(text);
    if (this.onClue) this.onClue(text);
  }

  _ensureIntro(m) {
    if (m && m.introDialog && !this._introShown.has(m.id)) {
      this._introShown.add(m.id);
      if (this.onMissionStart) this.onMissionStart(m);
    }
  }

  _bump(mission, obj, delta = 1) {
    if (!mission || this.completed.has(mission.id)) return;
    const pr = this.progress[mission.id] || (this.progress[mission.id] = {});
    const prev = pr[obj.id] || 0;
    if (prev >= obj.target) return;
    pr[obj.id] = Math.min(obj.target, prev + delta);
    this._checkComplete(mission);
  }

  _checkComplete(m) {
    if (this.completed.has(m.id)) return;
    const pr = this.progress[m.id] || {};
    const allDone = m.objectives.every(o => (pr[o.id] || 0) >= o.target);
    if (!allDone) return;
    this.completed.add(m.id);
    if (m.clue) this.addClue(m.clue);
    if (m.rewards && m.rewards.unlockLevel && m.rewards.unlockLevel > this.unlockedLevel) {
      this.unlockedLevel = Math.min(33, m.rewards.unlockLevel);
      if (this.onLevelUnlock) this.onLevelUnlock(this.unlockedLevel);
    }
    if (this.onMissionComplete) this.onMissionComplete(m);
    // Pilih misi terbuka berikutnya secara otomatis (prioritaskan level yang sama, lalu level berikutnya)
    const sameLv = getMissionsForLevel(m.level).find(x => this.isUnlocked(x));
    const nextLv = m.level < 33 ? getMissionsForLevel(m.level + 1).find(x => this.isUnlocked(x)) : null;
    const next = sameLv || nextLv || this.availableMissions()[0] || null;
    if (next) {
      this.activeId = next.id;
      this.currentLevel = next.level;
      this._ensureIntro(next);
    }
  }

  // Event hooks
  onEvent(type, payload = {}) {
    // Selalu catat raja yang tumbang (baik lewat misi aktif, replay, maupun panel debug)
    if (type === 'defeatBoss' && payload.bossId) {
      this.defeatedBosses.add(payload.bossId);
    }
    const m = this.activeMission;
    // Raja yang tumbang selalu dihitung, walau pemain sedang melacak misi lain.
    const candidates = type === 'defeatBoss' || !m ? this.availableMissions() : [m];
    for (const ms of candidates) {
      if (!this.isUnlocked(ms) && ms.id !== this.activeId) continue;
      for (const o of ms.objectives) {
        if (o.type !== type) continue;
        if (type === 'kill') {
          if (!o.enemyType || o.enemyType === 'any' || o.enemyType === payload.enemyType) this._bump(ms, o, 1);
        } else if (type === 'comboKill') {
          if ((payload.combo || 0) >= (o.minCombo || 2)) this._bump(ms, o, 1);
        } else if (type === 'defeatBoss') {
          if (!o.bossId || o.bossId === payload.bossId) this._bump(ms, o, 1);
        } else if (type === 'talk' || type === 'collect' || type === 'protect') {
          this._bump(ms, o, payload.amount || 1);
        }
      }
    }
  }

  update(dt, player) {
    if (!player || !player.alive) return;
    const m = this.activeMission;
    if (!m || this.completed.has(m.id)) return;
    this._ensureIntro(m);
    for (const o of m.objectives) {
      if (o.type === 'reach' && o.x != null && o.z != null) {
        const d = Math.hypot(player.pos.x - o.x, player.pos.z - o.z);
        if (d <= (o.radius || 16)) this._bump(m, o, 1);
      } else if (o.type === 'survive') {
        const d = o.x != null ? Math.hypot(player.pos.x - o.x, player.pos.z - o.z) : 0;
        if (d <= 65) this._bump(m, o, dt);
      }
    }
  }

  serialize() {
    return {
      completed: [...this.completed],
      progress: JSON.parse(JSON.stringify(this.progress)),
      activeId: this.activeId,
      unlockedLevel: this.unlockedLevel,
      currentLevel: this.currentLevel,
      clues: [...this.clues],
      defeatedBosses: [...this.defeatedBosses],
    };
  }

  deserialize(data) {
    this.reset();
    if (!data) return;
    this.completed = new Set(Array.isArray(data.completed) ? data.completed : []);
    this.progress = data.progress ? JSON.parse(JSON.stringify(data.progress)) : {};
    this.unlockedLevel = Math.max(1, Math.min(33, data.unlockedLevel || 1));
    this.currentLevel = Math.max(1, Math.min(this.unlockedLevel, data.currentLevel || 1));
    this.clues = Array.isArray(data.clues) ? [...data.clues] : [];
    this.defeatedBosses = new Set(Array.isArray(data.defeatedBosses) ? data.defeatedBosses : []);
    this.activeId = data.activeId && getMission(data.activeId) ? data.activeId : (this.availableMissions()[0]?.id || 'm1_1');
    for (const id of this.completed) this._introShown.add(id);
  }
}
