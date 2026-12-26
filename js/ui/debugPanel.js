// debugPanel.js — informasi debug & panel penyetelan langsung (F3) untuk guling, kombo massal, Serangan Langit, & boss.
import { ROLL_CONFIG, MASS_COMBO_CONFIG, SKY_ATTACK_CONFIG } from '../../config/characterConfig.js';
import { BOSS_SCALING } from '../../config/bosses.js';

export class DebugPanel {
  constructor(actions = {}) {
    this.el = document.getElementById('debug');
    this.infoEl = document.getElementById('debugInfo');
    this.tuneEl = document.getElementById('debugTune');
    this.visible = false;
    this.t = 0;
    this.actions = actions;
    this._built = false;
  }

  setActions(a) { this.actions = a; }

  toggle() {
    this.visible = !this.visible;
    if (this.el) this.el.hidden = !this.visible;
    if (this.visible && !this._built) this._buildTuning();
  }

  _buildTuning() {
    if (!this.tuneEl) return;
    this._built = true;
    const addSlider = (label, obj, key, min, max, step) => {
      const row = document.createElement('label'); row.className = 'dRow';
      const val = document.createElement('span'); val.textContent = obj[key];
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = obj[key];
      inp.oninput = () => { obj[key] = Number(inp.value); val.textContent = obj[key]; };
      row.append(label + ' ', inp, ' ', val);
      this.tuneEl.append(row);
    };
    const addBtn = (label, fn) => {
      const b = document.createElement('button'); b.className = 'dBtn'; b.textContent = label;
      b.onclick = () => fn();
      this.tuneEl.append(b);
    };
    addSlider('Guling dur', ROLL_CONFIG, 'duration', 0.25, 0.8, 0.02);
    addSlider('Guling sta', ROLL_CONFIG, 'staminaCost', 4, 40, 1);
    addSlider('Ambang sweep', MASS_COMBO_CONFIG, 'crowdThreshold', 1, 6, 1);
    addSlider('Sky dmg', SKY_ATTACK_CONFIG, 'damage', 50, 260, 5);
    addSlider('Sky rad', SKY_ATTACK_CONFIG, 'radius', 3, 12, 0.5);
    addSlider('Sky cd', SKY_ATTACK_CONFIG, 'cooldown', 5, 150, 5);
    addSlider('Boss HP/lv', BOSS_SCALING, 'hpPerLevel', 0.05, 0.5, 0.01);
    const br = document.createElement('div'); br.className = 'dBtnRow';
    this.tuneEl.append(br);
    const put = (t, f) => { const b = document.createElement('button'); b.className = 'dBtn'; b.textContent = t; b.onclick = f; br.append(b); };
    put('Isi Langit 100%', () => this.actions.fillSky && this.actions.fillSky());
    put('+200 XP', () => this.actions.addXp && this.actions.addXp(200));
    put('Selesaikan Misi', () => this.actions.completeMission && this.actions.completeMission());
    put('Boss Lv.1', () => this.actions.spawnBoss && this.actions.spawnBoss(1));
  }

  update(dt, c) {
    if (!this.visible || !this.infoEl) return;
    this.t -= dt; if (this.t > 0) return; this.t = 0.2;
    const p = c.player, ch = c.world.chunks, org = c.world.origin, perf = c.perf;
    const cx = Math.floor(p.pos.x / 64), cz = Math.floor(p.pos.z / 64);
    const cb = c.combat;
    this.infoEl.textContent =
`FPS ${c.engine.fps.toFixed(0)}   kualitas: ${perf.quality}${perf.adaptive ? ' (adaptif)' : ''}
draw calls ${perf.stats.drawCalls}   tris ${(perf.stats.triangles / 1000).toFixed(0)}k
pos x ${p.pos.x.toFixed(1)}  y ${p.pos.y.toFixed(1)}  z ${p.pos.z.toFixed(1)}   chunk ${cx},${cz}
entitas ${c.cm.list.length}  (musuh ${c.cm.hostileCount()}, antre ${c.cm.queue.length})
state ${p.fighter.state}  hp ${p.hp.toFixed(0)}/${p.maxHp}  sta ${p.stamina.toFixed(0)}  poise ${p.fighter.poise.toFixed(0)}/${p.fighter.maxPoise}
kombo ${cb.comboMeter}  chain ${cb.killChain}  sky ${cb.skyMeter.toFixed(0)}% cd ${cb.skyCooldown.toFixed(0)}s
misi ${c.missions ? c.missions.activeId : '-'}  lvTerbuka ${c.missions ? c.missions.unlockedLevel : 1}  boss ${c.boss && c.boss.active ? c.boss.active.def.name : '-'}
jam ${c.time.label}  hari ${c.time.day}  cuaca ${c.weather.state}
skala: 1 unit = 1 m (kanon: planet Ø 468.000 km, 1,0 g)`;
  }
}
