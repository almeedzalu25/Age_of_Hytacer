// journalPanel.js — panel Jurnal Misi (J), Peta kasar level, 33 Distrik/Raja, Petunjuk Identitas Lucan,
// dan Pohon Skill (K). [Gelombang 1 #66 & #70]
import { LEVELS, ACTS, getLevel } from '../../config/levels.js';
import { MISSIONS, getMissionsForLevel } from '../../config/missions.js';
import { SKILL_TREE } from '../../config/characterConfig.js';
import { getBossForLevel, scaledBossStats } from '../../config/bosses.js';

const $ = id => document.getElementById(id);

export class JournalPanel {
  constructor(missions, skills, bossSystem, handlers = {}) {
    this.missions = missions;
    this.skills = skills;
    this.bossSystem = bossSystem;
    this.h = handlers;
    this.visible = false;
    this.tab = 'missions';
    this.el = $('journalPanel');
    this._wire();
  }

  _wire() {
    if (!this.el) return;
    this.el.querySelectorAll('[data-jtab]').forEach(btn => {
      btn.onclick = () => { this.tab = btn.dataset.jtab; this.render(); };
    });
    const closeBtn = $('btnCloseJournal');
    if (closeBtn) closeBtn.onclick = () => this.hide();
  }

  toggle(tab = 'missions') {
    if (this.visible && this.tab === tab) this.hide();
    else this.show(tab);
  }

  show(tab = 'missions') {
    if (!this.el) return;
    this.tab = tab;
    this.visible = true;
    this.el.hidden = false;
    this.render();
    if (this.h.onOpen) this.h.onOpen();
  }

  hide() {
    if (!this.el) return;
    this.visible = false;
    this.el.hidden = true;
    if (this.h.onClose) this.h.onClose();
  }

  render() {
    if (!this.el) return;
    this.el.querySelectorAll('[data-jtab]').forEach(b => b.classList.toggle('active', b.dataset.jtab === this.tab));
    const body = $('journalBody');
    if (!body) return;
    body.innerHTML = '';
    if (this.tab === 'missions') this._renderMissions(body);
    else if (this.tab === 'levels') this._renderLevels(body);
    else if (this.tab === 'map') this._renderMap(body);
    else if (this.tab === 'clues') this._renderClues(body);
    else if (this.tab === 'skills') this._renderSkills(body);
  }

  _renderMissions(body) {
    const ms = this.missions;
    const active = ms.activeMission;
    if (active) {
      const card = document.createElement('div'); card.className = 'jCard active';
      const objs = ms.activeObjectives().map(o =>
        `<li class="${o.done ? 'done' : ''}">${o.done ? '✓' : '○'} ${o.label} <span>(${Math.floor(o.current)}/${o.target})</span></li>`
      ).join('');
      card.innerHTML = `<div class="jMeta">AKTIF · Level ${active.level}</div><h3>${active.title}</h3><p>${active.desc}</p><ul class="jObjs">${objs}</ul>`;
      if (active.isBossMission) {
        const b = document.createElement('button'); b.className = 'primary';
        b.textContent = 'Hadapi Raja Sekarang';
        b.onclick = () => { if (this.h.onSummonBoss) this.h.onSummonBoss(active.level); this.hide(); };
        card.append(b);
      }
      const go = document.createElement('button');
      go.textContent = 'Pergi ke Tujuan';
      go.onclick = () => { if (this.h.onTeleportTarget) this.h.onTeleportTarget(); this.hide(); };
      card.append(go);
      body.append(card);
    }
    const avail = ms.availableMissions().filter(m => m.id !== ms.activeId);
    if (avail.length) {
      const hdr = document.createElement('h4'); hdr.textContent = 'Misi Tersedia'; body.append(hdr);
      for (const m of avail) {
        const row = document.createElement('div'); row.className = 'jRow';
        row.innerHTML = `<div><b>Lv.${m.level} · ${m.title}</b><div class="dim">${m.desc}</div></div>`;
        const b = document.createElement('button'); b.textContent = 'Lacak';
        b.onclick = () => { ms.setActive(m.id); this.render(); };
        row.append(b); body.append(row);
      }
    }
    const done = [...ms.completed].map(id => MISSIONS.find(x => x.id === id)).filter(Boolean);
    const hdr = document.createElement('h4'); hdr.textContent = `Selesai (${done.length})`; body.append(hdr);
    if (!done.length) {
      const p = document.createElement('p'); p.className = 'dim'; p.textContent = 'Belum ada misi selesai.'; body.append(p);
    } else {
      for (const m of done.slice(-8).reverse()) {
        const row = document.createElement('div'); row.className = 'jRow done';
        row.innerHTML = `<div><b>✓ Lv.${m.level} · ${m.title}</b></div>`;
        body.append(row);
      }
    }
  }

  _renderLevels(body) {
    const ms = this.missions;
    for (const act of ACTS) {
      const h = document.createElement('h4'); h.textContent = `${act.name}`; body.append(h);
      const grid = document.createElement('div'); grid.className = 'jLevelGrid';
      for (const lv of LEVELS) {
        if (lv.act !== act.id) continue;
        const unlocked = lv.level <= ms.unlockedLevel;
        const defeated = ms.defeatedBosses.has(lv.bossId);
        const boss = getBossForLevel(lv.level);
        const stats = scaledBossStats(boss);
        const card = document.createElement('div');
        card.className = `jLv ${unlocked ? 'open' : 'locked'} ${defeated ? 'beaten' : ''}`;
        card.innerHTML = `<div class="lvTop"><span>Lv.${lv.level}</span><span>${defeated ? '★' : (lv.authored ? '●' : '○')}</span></div>
          <b>${lv.region}</b><div class="dim">${lv.bossName}</div><div class="dim small">HP ${stats.hp} · ±${lv.districtAreaKm2} km²</div>`;
        if (unlocked) {
          const btn = document.createElement('button');
          btn.textContent = defeated ? 'Ulang Raja' : (ms.canFightBoss(lv.level) ? 'Lawan Raja' : 'Pilih Level');
          btn.onclick = () => {
            ms.selectLevel(lv.level);
            if (ms.canFightBoss(lv.level) || defeated) {
              if (this.h.onSummonBoss) this.h.onSummonBoss(lv.level);
            } else if (this.h.onTeleportHub) {
              this.h.onTeleportHub(lv.level);
            }
            this.hide();
          };
          card.append(btn);
        }
        grid.append(card);
      }
      body.append(grid);
    }
  }

  _renderMap(body) {
    const lv = getLevel(this.missions.currentLevel);
    const p = this.h.getPlayer ? this.h.getPlayer() : null;
    const w = 520, h = 260;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.className = 'jMap';
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0c1829'; ctx.fillRect(0, 0, w, h);
    // grid
    ctx.strokeStyle = 'rgba(143,195,255,0.12)'; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    const ptX = p => (Array.isArray(p) ? p[0] : p?.x ?? 0);
    const ptZ = p => (Array.isArray(p) ? p[1] : p?.z ?? 0);
    const hx = ptX(lv.hub), hz = ptZ(lv.hub);
    const ax = ptX(lv.arena), az = ptZ(lv.arena);
    const cx = (hx + ax) * 0.5, cz = (hz + az) * 0.5;
    const spanX = Math.max(80, Math.abs(ax - hx) + (lv.arenaRadius || 20) * 2 + 80);
    const spanZ = Math.max(80, Math.abs(az - hz) + (lv.arenaRadius || 20) * 2 + 60);
    const scale = Math.min(2.2, Math.min((w - 80) / spanX, (h - 60) / spanZ));
    const tx = x => w * 0.5 + (x - cx) * scale;
    const tz = z => h * 0.5 + (z - cz) * scale;

    // jalur antara desa & arena boss
    ctx.strokeStyle = 'rgba(227,192,122,0.55)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx(hx), tz(hz)); ctx.lineTo(tx(ax), tz(az)); ctx.stroke();
    ctx.setLineDash([]);

    // desa / hub
    ctx.fillStyle = '#8fc3ff';
    ctx.beginPath(); ctx.arc(tx(hx), tz(hz), 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9f1fb'; ctx.font = '12px sans-serif';
    ctx.fillText('Pos / Desa', tx(hx) + 12, tz(hz) + 4);

    // arena boss
    ctx.strokeStyle = '#ff6b57'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tx(ax), tz(az), Math.max(12, lv.arenaRadius * scale), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ff6b57';
    ctx.beginPath(); ctx.arc(tx(ax), tz(az), 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffbfb5';
    const bossLabelX = tx(ax) > w - 150 ? tx(ax) - 14 : tx(ax) + 14;
    ctx.textAlign = tx(ax) > w - 150 ? 'right' : 'left';
    ctx.fillText(lv.bossName, bossLabelX, tz(az) + 4);
    ctx.textAlign = 'left';

    // posisi pemain
    if (p) {
      const px = Math.max(12, Math.min(w - 12, tx(p.pos.x)));
      const pz = Math.max(12, Math.min(h - 12, tz(p.pos.z)));
      ctx.fillStyle = '#e3c07a';
      ctx.beginPath(); ctx.arc(px, pz, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillText('Lucan', Math.min(w - 48, px + 9), pz + 4);
    }

    // legenda arah & skala ringkas
    ctx.fillStyle = 'rgba(233,241,251,0.72)';
    ctx.font = '10px sans-serif';
    ctx.fillText(`Skala ~${Math.round(40 / scale)} m/kotak · Pos (${hx}, ${hz}) → Arena (${ax}, ${az})`, 10, h - 10);

    const cap = document.createElement('p'); cap.className = 'dim';
    cap.textContent = `Peta kasar distrik Level ${lv.level}: ${lv.region} (±${lv.districtAreaKm2} km², area dimainkan = potongan lokal).`;
    const btnRow = document.createElement('div'); btnRow.className = 'row';
    const goBtn = document.createElement('button'); goBtn.textContent = 'Pindah ke Pos Level Ini';
    goBtn.onclick = () => { if (this.h.onTeleportHub) this.h.onTeleportHub(lv.level); this.hide(); };
    btnRow.append(goBtn);
    body.append(cv, cap, btnRow);
  }

  _renderClues(body) {
    const h = document.createElement('h4'); h.textContent = 'Petunjuk Identitas Lucan [PROPOSAL]'; body.append(h);
    const intro = document.createElement('p'); intro.className = 'dim';
    intro.textContent = 'CANON: Lucan "The King" hidup menyamar sebagai pria tanpa serigala. Setiap raja membuka sedikit petunjuk (rancangan cerita baru, bukan canon baseline).';
    body.append(intro);
    if (!this.missions.clues.length) {
      const p = document.createElement('p'); p.textContent = 'Belum ada petunjuk terkumpul. Selesaikan misi atau kalahkan raja pertama.'; body.append(p);
      return;
    }
    const ul = document.createElement('ul'); ul.className = 'jClues';
    for (const c of this.missions.clues) {
      const li = document.createElement('li'); li.textContent = c; ul.append(li);
    }
    body.append(ul);
  }

  _renderSkills(body) {
    const sk = this.skills;
    const head = document.createElement('div'); head.className = 'jSkillHead';
    head.innerHTML = `<div><b>Level Lucan ${sk.level}</b> · XP ${sk.xp}/${sk.xpForNext()}</div><div class="gold">Poin Skill: ${sk.points}</div>`;
    body.append(head);
    const grid = document.createElement('div'); grid.className = 'jSkillGrid';
    for (const item of SKILL_TREE) {
      const owned = sk.unlocked.has(item.id);
      const can = sk.canUnlock(item.id);
      const card = document.createElement('div');
      card.className = `jSkill ${owned ? 'owned' : (can ? 'ready' : 'locked')}`;
      card.innerHTML = `<div class="lvTop"><span>${item.branch}</span><span>${owned ? '✓' : `${item.cost} pt`}</span></div><b>${item.name}</b><div class="dim small">${item.desc}</div>`;
      if (!owned) {
        const b = document.createElement('button');
        b.disabled = !can;
        b.textContent = can ? 'Pelajari' : (item.req && !sk.unlocked.has(item.req) ? 'Butuh sebelumnya' : 'Poin kurang');
        b.onclick = () => {
          if (this.h.onUnlockSkill && this.h.onUnlockSkill(item.id)) this.render();
        };
        card.append(b);
      }
      grid.append(card);
    }
    body.append(grid);
  }
}
