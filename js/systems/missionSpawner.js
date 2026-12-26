// missionSpawner.js — menjamin target misi aktif (peti & musuh) selalu tersedia di titik penanda.
// Entitas misi tidak disimpan permanen, jadi bisa muncul lagi bila hancur/mati sebelum terhitung.
import { WORLD } from '../../config/worldConfig.js';

const SIZE = WORLD.chunkSize;
const RANGE = 110;   // mulai memunculkan target saat pemain sedekat ini (m)

export class MissionSpawner {
  constructor(world, cm, missions) {
    this.world = world; this.cm = cm; this.missions = missions;
    this.crates = []; this.enemies = []; this.missionId = null; this.n = 0; this.t = 0;
  }

  clear() {
    for (const c of this.crates) if (this._crateAlive(c)) this.world.chunks.removeProp(c.prop);
    for (const e of this.enemies) if (this.cm.byId.get(e.ch.id) === e.ch) this.cm.remove(e.ch);
    this.crates = []; this.enemies = []; this.missionId = null; this.t = 0;
  }

  _crateAlive(c) {
    return this.world.chunks.get(Math.floor(c.prop.x / SIZE), Math.floor(c.prop.z / SIZE)) === c.chunk && c.chunk.props.includes(c.prop);
  }

  update(dt, player, bossActive) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.5;
    // Bersihkan entitas yang sudah hilang; musuh sisa misi lama dibuang bila sudah jauh.
    this.crates = this.crates.filter(c => this._crateAlive(c));
    this.enemies = this.enemies.filter(e => {
      if (this.cm.byId.get(e.ch.id) !== e.ch || !e.ch.alive) return false;
      const far = Math.hypot(e.ch.pos.x - player.pos.x, e.ch.pos.z - player.pos.z) > 150;
      if (far) this.cm.remove(e.ch);
      return !far;
    });

    const m = this.missions.activeMission;
    if (this.missionId !== (m && m.id)) {
      for (const c of this.crates) this.world.chunks.removeProp(c.prop);
      this.crates = [];
      this.missionId = m && m.id;
    }
    if (!m || m.isBossMission || bossActive || this.missions.completed.has(m.id)) return;

    for (const o of this.missions.activeObjectives()) {
      if (o.done || o.x == null || Math.hypot(player.pos.x - o.x, player.pos.z - o.z) > RANGE) continue;
      const key = m.id + ':' + o.id;
      if (o.type === 'collect') {
        const have = this.crates.filter(c => c.key === key).length;
        for (let i = have; i < o.target - o.current; i++) this._crate(key, o, i, player);
      } else if (o.type === 'kill' || o.type === 'comboKill') {
        const type = o.enemyType === 'warrior' ? 'warrior' : 'wolf';
        const any = !o.enemyType || o.enemyType === 'any';
        const have = this.cm.list.filter(c => c.alive && !c.isBoss && c.cfg.hostile && (any || c.typeId === o.enemyType) &&
          (Math.hypot(c.pos.x - o.x, c.pos.z - o.z) < 40 || this.enemies.some(e => e.ch === c && e.key === key))).length;
        // Kombo butuh sekelompok musuh; diisi ulang bila tinggal kurang dari 2.
        const want = o.type === 'comboKill' ? (have < 2 ? 3 : have) : o.target - o.current;
        for (let i = have; i < want; i++) this._enemy(key, type, o, i, player);
      }
    }
  }

  // Titik melingkar di sekitar penanda, tidak tepat di posisi pemain.
  _spot(o, i, radius, player) {
    let x = o.x, z = o.z;
    for (let k = 0; k < 8; k++) {
      const a = (i + k) * 2.4;
      x = o.x + Math.sin(a) * radius; z = o.z + Math.cos(a) * radius;
      if (Math.hypot(x - player.pos.x, z - player.pos.z) > 5) break;
    }
    return { x, z };
  }

  _enemy(key, type, o, i, player) {
    const { x, z } = this._spot(o, i, 7, player);
    const ch = this.cm.create(type, x, z, { id: `mis_${key}_${this.n++}`, home: [o.x, o.z], wander: 6 });
    this.enemies.push({ key, ch });
  }

  _crate(key, o, i, player) {
    const { x, z } = this._spot(o, i + 1, 3.2, player);
    const chunk = this.world.chunks.get(Math.floor(x / SIZE), Math.floor(z / SIZE));
    if (!chunk) return;
    const id = `mis_${key}_${this.n++}`, y = this.world.groundAt(x, z);
    const mesh = this.world.structures._propMesh('crate');
    mesh.position.set(x - chunk.cx * SIZE, y, z - chunk.cz * SIZE);
    const collider = { k: 'c', x, z, r: 0.62, propId: id };
    const prop = { id, type: 'crate', x, y, z, mesh, r: 0.62, breakable: true, hp: 2, interact: 'open', label: 'Peti perbekalan', collider };
    chunk.group.add(mesh); chunk.props.push(prop); chunk.colliders.push(collider);
    this.crates.push({ key, prop, chunk });
  }
}
