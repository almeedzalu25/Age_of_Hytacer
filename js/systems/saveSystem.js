// saveSystem.js — penyimpanan lokal (IndexedDB, fallback localStorage).
// Versi skema save v2 dengan migrasi aman dari save v1 (tanpa misi/boss/skill/xp).
import { SAVE_SCHEMA_VERSION } from '../config.js';

const DB = 'hytacer-canon', STORE = 'saves', VERSION = 1;

export function migrateSaveState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const st = JSON.parse(JSON.stringify(raw));
  const v = st.schemaVersion || 1;
  if (v < 2) {
    st.missions = st.missions || {
      completed: [],
      progress: {},
      activeId: 'm1_1',
      unlockedLevel: 1,
      currentLevel: 1,
      clues: [],
      defeatedBosses: [],
    };
    st.skills = st.skills || { xp: 0, level: 1, points: 0, unlocked: [] };
    st.boss = st.boss || null;
    st.sky = st.sky || { meter: 0, cooldown: 0 };
    st.schemaVersion = 2;
    st.migratedFrom = v;
  }
  return st;
}

export class SaveSystem {
  constructor() { this.db = null; this.useLS = false; this.ready = this._open(); }

  _open() {
    return new Promise(res => {
      try {
        if (!window.indexedDB) throw new Error('no idb');
        const rq = indexedDB.open(DB, VERSION);
        rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE); };
        rq.onsuccess = () => { this.db = rq.result; res(true); };
        rq.onerror = () => { this.useLS = true; res(false); };
        rq.onblocked = () => { this.useLS = true; res(false); };
      } catch (e) { this.useLS = true; res(false); }
    });
  }

  async _put(key, val) {
    await this.ready;
    if (this.useLS || !this.db) { try { localStorage.setItem('hytacer.save.' + key, JSON.stringify(val)); return true; } catch (e) { return false; } }
    return new Promise(res => {
      try { const tx = this.db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch (e) { res(false); }
    });
  }
  async _get(key) {
    await this.ready;
    if (this.useLS || !this.db) { try { const r = localStorage.getItem('hytacer.save.' + key); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
    return new Promise(res => {
      try { const rq = this.db.transaction(STORE).objectStore(STORE).get(key); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); } catch (e) { res(null); }
    });
  }
  async _del(key) {
    await this.ready;
    if (this.useLS || !this.db) { try { localStorage.removeItem('hytacer.save.' + key); } catch (e) { /* abaikan */ } return true; }
    return new Promise(res => { try { const tx = this.db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch (e) { res(false); } });
  }

  save(slot, state) {
    state.schemaVersion = SAVE_SCHEMA_VERSION;
    state.savedAt = Date.now();
    return this._put(slot, state);
  }
  async load(slot) {
    const raw = await this._get(slot);
    return migrateSaveState(raw);
  }
  remove(slot) { return this._del(slot); }
  async list() {
    const out = {};
    for (const s of ['auto', 'slot1', 'slot2', 'slot3']) {
      const r = await this._get(s);
      out[s] = r ? migrateSaveState(r) : null;
    }
    return out;
  }
  async hasAny() { const l = await this.list(); return Object.values(l).some(Boolean); }
  async latest() {
    const l = await this.list(); let best = null, bk = null;
    for (const [k, v] of Object.entries(l)) if (v && (!best || v.savedAt > best.savedAt)) { best = v; bk = k; }
    return best ? { slot: bk, state: best } : null;
  }
}
