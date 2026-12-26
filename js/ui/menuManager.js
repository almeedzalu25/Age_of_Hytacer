// menuManager.js — main menu, pause menu, pengaturan, kontrol (rebind), simpan/muat, kanon dunia.
import { CANON, WORLD, CONTROL_LABELS, DEFAULT_CONTROLS, codeLabel, saveControls } from '../config.js';

const $ = id => document.getElementById(id);
const SCREENS = ['mainMenu', 'pauseMenu', 'settingsPanel', 'controlsPanel', 'savePanel', 'canonPanel', 'deathScreen'];

export class MenuManager {
  constructor(h, settings, controls, input) {
    this.h = h; this.settings = settings; this.controls = controls; this.input = input;
    this.current = null; this.prev = 'mainMenu'; this.saveMode = 'load';
    this._wire(); this._renderCanon(); this.renderControls(); this.syncSettings();
  }

  show(name) {
    if (name !== 'settingsPanel' && name !== 'controlsPanel' && name !== 'savePanel' && name !== 'canonPanel') this.prev = name;
    for (const s of SCREENS) $(s).hidden = s !== name;
    this.current = name;
    if (name === 'controlsPanel') this.renderControls();
    if (name === 'settingsPanel') this.syncSettings();
  }
  hideAll() { for (const s of SCREENS) $(s).hidden = true; this.current = null; }
  get visible() { return this.current !== null; }
  setContinueVisible(v) { $('btnContinue').hidden = !v; }
  setSeed(s) { $('seedInput').value = s; }

  _wire() {
    const h = this.h;
    $('seedInput').addEventListener('keydown', e => e.stopPropagation());
    $('btnNew').onclick = () => { h.audioInit(); h.onNew($('seedInput').value.trim() || WORLD.defaultSeed); };
    $('btnContinue').onclick = () => { h.audioInit(); h.onContinue(); };
    $('btnLoad').onclick = () => { this.saveMode = 'load'; this.openSlots(); };
    $('btnSettings').onclick = () => this.show('settingsPanel');
    $('btnControls').onclick = () => this.show('controlsPanel');
    $('btnCanon').onclick = () => this.show('canonPanel');
    $('btnResume').onclick = () => h.onResume();
    $('btnSave').onclick = () => { this.saveMode = 'save'; this.openSlots(); };
    $('btnPauseLoad').onclick = () => { this.saveMode = 'load'; this.openSlots(); };
    $('btnPauseSettings').onclick = () => this.show('settingsPanel');
    $('btnPauseControls').onclick = () => this.show('controlsPanel');
    $('btnQuit').onclick = () => h.onQuit();
    $('btnRespawn').onclick = () => h.onRespawn();
    $('btnDeathMenu').onclick = () => h.onQuit();
    $('btnResetControls').onclick = () => { Object.assign(this.controls, DEFAULT_CONTROLS); saveControls(this.controls); this.renderControls(); h.onControlsChanged(); };
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => this.show(this.prev));
    // pengaturan
    const S = this.settings, bind = (id, key, conv = v => v, out = null, fmt = v => v) => {
      const el = $(id); const fn = () => { const v = el.type === 'checkbox' ? el.checked : conv(el.value); S[key] = v; if (out) $(out).textContent = fmt(v); h.onSettings(key, v); };
      el.addEventListener('input', fn); el.addEventListener('change', fn);
    };
    bind('setQuality', 'quality'); bind('setView', 'viewDistance', Number, 'outView'); bind('setShadows', 'shadows'); bind('setAdaptive', 'adaptive');
    bind('setSnow', 'snow', Number, 'outSnow', v => Math.round(v * 100) + '%');
    bind('setVolume', 'volume', Number, 'outVolume', v => Math.round(v * 100) + '%'); bind('setSens', 'sens', Number, 'outSens', v => v.toFixed(1));
    bind('setInvert', 'invertY'); bind('setShake', 'shake', Number, 'outShake', v => Math.round(v * 100) + '%');
  }

  syncSettings() {
    const S = this.settings;
    $('setQuality').value = S.quality; $('setView').value = S.viewDistance; $('outView').textContent = S.viewDistance;
    $('setShadows').checked = !!S.shadows; $('setAdaptive').checked = !!S.adaptive;
    $('setSnow').value = S.snow; $('outSnow').textContent = Math.round(S.snow * 100) + '%';
    $('setVolume').value = S.volume; $('outVolume').textContent = Math.round(S.volume * 100) + '%';
    $('setSens').value = S.sens; $('outSens').textContent = S.sens.toFixed(1);
    $('setInvert').checked = !!S.invertY; $('setShake').value = S.shake; $('outShake').textContent = Math.round(S.shake * 100) + '%';
  }

  renderControls() {
    const box = $('controlsList'); box.innerHTML = '';
    for (const a of Object.keys(CONTROL_LABELS)) {
      const n = document.createElement('div'); n.className = 'name'; n.textContent = CONTROL_LABELS[a];
      const b = document.createElement('button'); b.textContent = codeLabel(this.controls[a]);
      b.onclick = () => {
        b.textContent = 'Tekan tombol…'; b.classList.add('listening');
        this.input.captureNext(code => {
          if (code === 'Escape') { b.textContent = codeLabel(this.controls[a]); b.classList.remove('listening'); return; }
          for (const k in this.controls) if (this.controls[k] === code && k !== a) this.controls[k] = this.controls[a];   // tukar bila bentrok
          this.controls[a] = code; saveControls(this.controls); this.renderControls(); this.h.onControlsChanged();
        });
      };
      box.append(n, b);
    }
  }

  async openSlots() {
    $('saveTitle').textContent = this.saveMode === 'save' ? 'Simpan Permainan' : 'Muat Permainan';
    this.show('savePanel');
    const list = await this.h.listSaves();
    const box = $('slotList'); box.innerHTML = '';
    const names = { auto: 'Simpan otomatis', slot1: 'Slot 1', slot2: 'Slot 2', slot3: 'Slot 3' };
    for (const key of ['auto', 'slot1', 'slot2', 'slot3']) {
      const s = list[key];
      const row = document.createElement('div'); row.className = 'slot';
      const meta = document.createElement('div'); meta.className = 'meta';
      meta.innerHTML = s ? `<b>${names[key]}</b><br><span>${s.label} · ${new Date(s.savedAt).toLocaleString('id-ID')}</span>` : `<b>${names[key]}</b><br><span>— kosong —</span>`;
      const acts = document.createElement('div'); acts.className = 'acts';
      if (this.saveMode === 'save' && key !== 'auto') { const b = document.createElement('button'); b.textContent = 'Simpan'; b.onclick = async () => { await this.h.onSaveSlot(key); this.openSlots(); }; acts.append(b); }
      if (this.saveMode === 'load' && s) { const b = document.createElement('button'); b.textContent = 'Muat'; b.className = 'primary'; b.onclick = () => this.h.onLoadSlot(key); acts.append(b); }
      if (s && key !== 'auto') { const d = document.createElement('button'); d.textContent = 'Hapus'; d.onclick = async () => { await this.h.onDeleteSlot(key); this.openSlots(); }; acts.append(d); }
      row.append(meta, acts); box.append(row);
    }
  }

  _renderCanon() {
    const P = CANON.planet, D = CANON.district, G = CANON.galaxy;
    const fmt = n => n.toLocaleString('id-ID');
    const tag = t => `<span class="tag ${t}">${t}</span>`;
    $('canonText').innerHTML = `
      <h3>Galaksi & planet</h3><ul>
        <li>${tag('CANON')}Galaksi <b>${G.name}</b>, bentuk bola 3D, diameter ${fmt(G.diameterLy)} tahun cahaya.</li>
        <li>${tag('CANON')}Planet <b>${P.name}</b> — ${P.civilizationTier}; ${P.era}.</li>
        <li>${tag('CANON')}Diameter ${fmt(P.diameterKm)} km · gravitasi ${P.gravityG} g · daratan ${P.landPercent}% / lautan ${P.seaPercent}%.</li>
        <li>${tag('CANON')}${fmt(P.districts)} distrik (luas ${P.districtAreaKm2.min}–${P.districtAreaKm2.max} km², rata-rata ${fmt(P.districtAreaKm2.avg)} km²); kepadatan awal Tier 4 ≈ ${P.densityEarlyTier4} jiwa/km².</li>
      </ul>
      <h3>Frost Valley</h3><ul>
        <li>${tag('CANON')}Distrik ${D.name}: panjang ±${D.lengthKm} km; ${D.climate}.</li>
        <li>${tag('CANON')}Langit malam tidak pernah gelap gulita — pendar perak-kebiruan gugus bintang & nebula tetangga.</li>
        <li>${tag('CANON')}Tokoh: <b>${CANON.protagonist.name}</b> (“${CANON.protagonist.title}”), ${CANON.protagonist.cover}.</li>
      </ul>
      <h3>Keputusan teknis game</h3><ul>
        <li>${tag('INFERENCE')}1 unit = 1 meter; gravitasi permainan 9,81 m/s² (1,0 g); batas dunia mengikuti panjang lembah ±${D.lengthKm} km.</li>
        <li>${tag('PROPOSAL')}Nama permukiman, siklus hari 20 menit, jenis musuh, serta tata letak desa/benteng adalah rancangan game — bukan kanon.</li>
        <li>${tag('PROPOSAL')}Kepadatan penduduk kanon sangat rendah, sehingga permukiman dibuat kecil dan jarang (tanpa kota besar).</li>
      </ul>`;
  }
}
