// game.js — orkestrator: menghubungkan engine, world, character, combat, camera, systems, dan UI.
import * as THREE from 'three';
import { WORLD, TIME, GRAPHICS_PRESETS, DEFAULT_QUALITY, GAME_VERSION, SAVE_SCHEMA_VERSION, loadControls, codeLabel } from './config.js';
import { getLevel } from '../config/levels.js';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { AssetLoader } from './core/assetLoader.js';
import { LightingRig } from './core/lighting.js';
import { WorldManager } from './world/worldManager.js';
import { EnvironmentGenerator } from './world/environmentGenerator.js';
import { CharacterManager } from './character/characterManager.js';
import { PlayerController } from './character/playerController.js';
import { CombatManager } from './combat/combatManager.js';
import { BossSystem } from './combat/bossSystem.js';
import { CameraController } from './camera/cameraController.js';
import { TimeSystem } from './systems/timeSystem.js';
import { WeatherSystem } from './systems/weatherSystem.js';
import { InteractionSystem } from './systems/interactionSystem.js';
import { createFlight, toggleFlight, resetFlight } from './character/flight.js';
import { MissionSystem } from './systems/missionSystem.js';
import { MissionSpawner } from './systems/missionSpawner.js';
import { SkillSystem } from './systems/skillSystem.js';
import { SaveSystem } from './systems/saveSystem.js';
import { PerformanceManager } from './systems/performanceManager.js';
import { AudioSystem } from './systems/audioSystem.js';
import { MenuManager } from './ui/menuManager.js';
import { HudManager, siteName } from './ui/hudManager.js';
import { JournalPanel } from './ui/journalPanel.js';
import { DebugPanel } from './ui/debugPanel.js';

const SETTINGS_KEY = 'hytacer.settings.v1';
const DEFAULT_SETTINGS = { quality: DEFAULT_QUALITY, viewDistance: GRAPHICS_PRESETS[DEFAULT_QUALITY].viewDistance, shadows: true, adaptive: true, volume: 0.7, snow: 0.5, sens: 1.0, invertY: false, shake: 1.0 };
const MENU_CENTER = { x: 70, z: 110 };
const $ = id => document.getElementById(id);

export class Game {
  constructor() { this.state = 'loading'; this.playTime = 0; this.menuT = 0; this.deadT = 0; this.autosaveT = 0; this.respawn = { x: 0, z: 0 }; this._org = { x: 0, z: 0 }; }

  loadSettings() {
    try { const r = localStorage.getItem(SETTINGS_KEY); if (r) return { ...DEFAULT_SETTINGS, ...JSON.parse(r) }; } catch (e) { /* abaikan */ }
    return { ...DEFAULT_SETTINGS };
  }
  saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { /* abaikan */ } }
  progress(f, text) { $('loadFill').style.width = Math.round(f * 100) + '%'; if (text) $('loadText').textContent = text; }

  async init() {
    const S = this.settings = this.loadSettings();
    this.controls = loadControls();
    const g0 = { ...GRAPHICS_PRESETS[S.quality], viewDistance: S.viewDistance, shadows: S.shadows };
    this.engine = new Engine($('game'), g0);
    this.assets = new AssetLoader();
    this.progress(0.05, 'Memuat manifest aset…'); await this.assets.loadManifest();
    this.perf = new PerformanceManager(this.engine);
    this.perf.quality = S.quality; this.perf.overrides = { viewDistance: S.viewDistance, shadows: S.shadows }; this.perf.adaptive = S.adaptive;
    const g = this.perf.graphics;
    this.world = new WorldManager(this.engine.scene, this.assets, g, WORLD.defaultSeed, {});
    this.env = new EnvironmentGenerator(this.engine.scene);
    this.lighting = new LightingRig(this.engine.scene, g);
    this.time = new TimeSystem();
    this.weather = new WeatherSystem(this.engine.scene, this.world.seed, g);
    this.weather.density = S.snow;
    this.audio = new AudioSystem(); this.audio.setVolume(S.volume);
    this.cm = new CharacterManager(this.engine.scene, this.world, this.assets); this.cm.audio = this.audio;
    this.combat = new CombatManager(this.engine.scene, this.world, this.cm, this.audio); this.cm.setCombat(this.combat);
    this.world.chunks.onLoad.push(c => this.cm.onChunkLoad(c));
    this.world.chunks.onUnload.push(c => this.cm.onChunkUnload(c));
    this.world.onRebase.push(o => { this.combat.fx.shift(o.x - this._org.x, o.z - this._org.z); this._org = { x: o.x, z: o.z }; });
    this.input = new Input($('game'), this.controls);
    this.camCtl = new CameraController(this.engine.camera, this.input, this.world, this.cm);
    this.camCtl.sens = S.sens; this.camCtl.invertY = S.invertY; this.camCtl.fx.intensity = S.shake; this.camCtl.fx.enabled = S.shake > 0;
    this.combat.camFx = this.camCtl.fx;
    this.hud = new HudManager(); this.hud.hookCombat(this.combat);
    this.missions = new MissionSystem();
    this.skills = new SkillSystem();
    this.boss = new BossSystem(this.engine.scene, this.world, this.cm, this.combat, this.audio, this.hud, this.missions);
    this._wireSystems();
    this.spawner = new MissionSpawner(this.world, this.cm, this.missions);
    this.interaction = new InteractionSystem(this.engine.scene, this.world, this.audio, this.hud);
    this.interaction.onRest = prop => { this.respawn = { x: prop.x + 1.6, z: prop.z + 1.6 }; this.saveGame('auto'); };
    this.interaction.onMissionEvent = (t, pl) => this.missions.onEvent(t, pl);
    this.saves = new SaveSystem();
    this.debug = new DebugPanel({
      fillSky: () => { this.combat.skyMeter = 100; this.combat.skyCooldown = 0; this.combat.resetPhaseSkyLock(); this.hud.toast('Meter Serangan Langit penuh!', 2); },
      addXp: n => { this.skills.addXp(n); this.hud.toast(`+${n} XP`, 2); },
      completeMission: () => {
        const m = this.missions.activeMission;
        if (m) { for (const o of m.objectives) this.missions._bump(m, o, o.target); }
      },
      spawnBoss: lv => this.summonBoss(lv),
    });
    this.journal = new JournalPanel(this.missions, this.skills, this.boss, {
      onOpen: () => { this.input.enabled = false; this.input.clear(); this.input.unlock(); },
      onClose: () => { if (this.state === 'playing') { this.input.enabled = true; this.input.lock(); } },
      onSummonBoss: lv => this.summonBoss(lv),
      onTeleportHub: lv => this.teleportToLevelHub(lv),
      onTeleportTarget: () => this.teleportToTarget(),
      onUnlockSkill: id => this.skills.unlock(id, this.player),
      getPlayer: () => this.player,
    });
    this.controller = null; this.player = null;

    this.perf.onChange(gr => {
      this.world.applyGraphics(gr); this.lighting.applyGraphics(gr);
      if (this.weather.points.geometry.attributes.position.count !== gr.snowParticles) this.weather.rebuild(gr.snowParticles);
    });
    this.perf.onAdaptive = q => { this.hud.toast('Kualitas diturunkan otomatis ke "' + q + '" untuk menjaga FPS', 3); this.settings.quality = q; this.settings.viewDistance = this.perf.graphics.viewDistance; this.settings.shadows = this.perf.graphics.shadows; this.saveSettings(); this.menu.syncSettings(); };

    this.menu = new MenuManager({
      audioInit: () => this.audio.init(),
      onNew: seed => this.beginSession({ seed }),
      onContinue: async () => { const l = await this.saves.latest(); if (l) this.loadState(l.state); },
      onLoadSlot: async slot => { const st = await this.saves.load(slot); if (st) this.loadState(st); },
      onSaveSlot: slot => this.saveGame(slot, true),
      onDeleteSlot: slot => this.saves.remove(slot),
      listSaves: () => this.saves.list(),
      onResume: () => this.resume(),
      onQuit: () => this.enterMenu(),
      onRespawn: () => this.doRespawn(),
      onSettings: (k, v) => this.applySetting(k, v),
      onControlsChanged: () => { this.input.setControls(this.controls); },
    }, S, this.controls, this.input);
    this.menu.setSeed(WORLD.defaultSeed);

    this._bindGlobal();
    this.engine.add(dt => this.frame(dt));
    this.engine.start();
    await this.enterMenu(true);
  }

  _wireSystems() {
    // Peti yang dipecahkan dengan pedang tetap terhitung sebagai perbekalan.
    this.combat.events.on('propDestroyed', (prop, by) => {
      if (prop.type === 'crate' && by && by.isPlayer) this.missions.onEvent('collect', { amount: 1 });
    });
    this.combat.onXpGain = (xp, victim, chain) => {
      this.skills.addXp(xp);
      this.missions.onEvent('kill', { enemyType: victim.typeId });
      if (chain >= 2 || this.combat.comboMeter >= 2) this.missions.onEvent('comboKill', { combo: Math.max(chain, this.combat.comboMeter) });
    };
    this.skills.onLevelUp = (lv, pts) => {
      this.hud.toast(`NAIK LEVEL ${lv}! (+1 poin skill, tekan K)`, 3.5);
      this.audio.questComplete();
    };
    this.missions.onMissionStart = m => {
      if (m.introDialog) this.hud.queueDialog(`Misi: ${m.title}`, m.introDialog, 4.5);
    };
    this.missions.onMissionComplete = m => {
      if (m.rewards && m.rewards.xp) this.skills.addXp(m.rewards.xp);
      this.hud.toast(`Misi Selesai: ${m.title}`, 3.5);
      if (m.outroDialog) this.hud.queueDialog(m.title, m.outroDialog, 4.5);
      this.audio.questComplete();
    };
    this.missions.onLevelUnlock = lv => {
      const info = getLevel(lv);
      this.hud.toast(`Level ${lv} terbuka: ${info.region}!`, 4.0);
    };
    this.missions.onClue = text => {
      this.hud.toast('Petunjuk baru terbuka di Jurnal [J]!', 3.0);
    };
    this.boss.onBossDefeated = def => {
      if (def.rewards && def.rewards.xp) this.skills.addXp(def.rewards.xp);
      this.saveGame('auto');
    };
  }

  summonBoss(levelNum) {
    if (!this.player) return;
    const lv = getLevel(levelNum);
    this.missions.currentLevel = levelNum;
    const ax = Array.isArray(lv.arena) ? lv.arena[0] : lv.arena.x;
    const az = Array.isArray(lv.arena) ? lv.arena[1] : lv.arena.z;
    resetFlight(this.player);
    this.player.pos.set(ax, this.world.groundAt(ax, az - 10), az - 10);
    this.player.grounded = true;
    this.player.yaw = 0;
    this.camCtl.snap();
    this.boss.spawnBoss(levelNum, { x: ax, z: az });
  }

  teleportToLevelHub(levelNum) {
    if (!this.player) return;
    const lv = getLevel(levelNum);
    this.missions.selectLevel(levelNum);
    const hx = Array.isArray(lv.hub) ? lv.hub[0] : lv.hub.x;
    const hz = Array.isArray(lv.hub) ? lv.hub[1] : lv.hub.z;
    resetFlight(this.player);
    this.player.pos.set(hx, this.world.groundAt(hx, hz), hz);
    this.player.grounded = true;
    this.camCtl.snap();
    this.hud.toast(`Berpindah ke ${lv.region}`, 3);
  }

  teleportToTarget() {
    const p = this.player, t = this.missions.activeTarget();
    if (!p || !p.alive || !t) return;
    this.boss.despawn();
    const z = t.z - 10;
    resetFlight(p);
    p.pos.set(t.x, this.world.groundAt(t.x, z), z);
    p.vel.set(0, 0, 0); p.extra.set(0, 0, 0); p.vy = 0; p.grounded = true; p.yaw = 0;
    this.camCtl.yaw = 0; this.camCtl.snap();
    this.hud.toast(`Berpindah ke tujuan: ${t.label}`, 3);
  }

  // Raja muncul sendiri saat pemain memasuki arenanya dan misi raja sedang aktif.
  _autoBoss(p) {
    const m = this.missions.activeMission;
    if (this.boss.active || !p.alive || p.flight.mode !== 'off' || !m || !m.isBossMission || this.missions.completed.has(m.id)) return;
    const lv = getLevel(m.level);
    if (Math.hypot(p.pos.x - lv.arena.x, p.pos.z - lv.arena.z) < lv.arenaRadius * 0.8) this.boss.spawnBoss(m.level, { x: lv.arena.x, z: lv.arena.z });
  }

  // Tombol terbang; dikunci selama pertarungan raja agar arena tetap menantang.
  _handleFlight(p) {
    if (this.boss.active) {
      if (p.flight.mode === 'fly') { p.flight.mode = 'glide'; this.hud.toast('Tidak bisa terbang saat melawan raja.', 2.5); }
      if (this.input.pressed('fly')) this.hud.toast('Tidak bisa terbang saat melawan raja.', 2.5);
      return;
    }
    if (!this.input.pressed('fly')) return;
    const r = toggleFlight(p, this.world);
    if (r === 'empty') this.hud.toast('Energi terbang belum cukup. Tunggu terisi di darat.', 2.5);
    else if (r === 'fly') this.hud.toast(`Terbang: Spasi naik · ${codeLabel(this.controls.flyDown)} turun · Shift cepat`, 3);
  }

  _bindGlobal() {
    const canvas = $('game');
    canvas.addEventListener('click', () => { this.audio.init(); if (this.state === 'playing' && !this.journal.visible && !this.input.locked) this.input.lock(); });
    this.input.onLockChange = locked => { if (!locked && this.state === 'playing' && !this.journal.visible) this.pause(); };
    window.addEventListener('keydown', e => {
      if (e.code === this.controls.debug) { e.preventDefault(); this.debug.toggle(); }
      if (this.state === 'playing' && e.code === this.controls.journal) { e.preventDefault(); this.journal.toggle('missions'); }
      if (this.state === 'playing' && e.code === this.controls.skills) { e.preventDefault(); this.journal.toggle('skills'); }
      if (e.code === 'Escape' && this.state === 'playing') {
        if (this.journal.visible) this.journal.hide();
        else this.pause();
      }
    });
    window.addEventListener('blur', () => { if (this.state === 'playing' && !this.journal.visible) this.pause(); });
  }

  applySetting(k, v) {
    const S = this.settings;
    switch (k) {
      case 'quality': { this.perf.setQuality(v); const g = this.perf.graphics; S.viewDistance = g.viewDistance; S.shadows = g.shadows; this.menu.syncSettings(); break; }
      case 'viewDistance': this.perf.setOverride('viewDistance', v); break;
      case 'shadows': this.perf.setOverride('shadows', v); break;
      case 'adaptive': this.perf.adaptive = v; break;
      case 'snow': this.weather.density = v; break;
      case 'volume': this.audio.setVolume(v); break;
      case 'sens': this.camCtl.sens = v; break;
      case 'invertY': this.camCtl.invertY = v; break;
      case 'shake': this.camCtl.fx.intensity = v; this.camCtl.fx.enabled = v > 0; break;
    }
    this.saveSettings();
  }

  // ------------------------------------------------------------------ alur sesi
  async enterMenu(first = false) {
    this.state = 'loading'; $('loading').hidden = false; this.hud.show(false); this.input.enabled = false; this.input.unlock();
    this.progress(0.1, first ? 'Membangun dunia Frost Valley…' : 'Kembali ke menu…');
    this.boss.despawn(); this.spawner.clear(); this.hud.clearDialogs(); this.cm.clearAll(false); this.player = null; this.controller = null;
    this.world.reset(WORLD.defaultSeed, {}); this.weather.seed = this.world.seed;
    await this.world.chunks.preload(MENU_CENTER.x, MENU_CENTER.z, f => this.progress(0.1 + f * 0.85));
    this.progress(1, 'Siap');
    this.menu.setContinueVisible(await this.saves.hasAny());
    $('loading').hidden = true; this.menu.show('mainMenu'); this.state = 'menu';
  }

  async beginSession({ seed, mods = {}, player = null, timeState = null, kills = 0, respawn = null, playTime = 0, missions = null, skills = null, boss = null, sky = null }) {
    this.menu.hideAll(); this.journal.hide(); this.state = 'loading'; $('loading').hidden = false; this.hud.show(false);
    this.progress(0.05, 'Menghasilkan dunia dari seed…');
    this.boss.despawn();
    this.spawner.clear(); this.hud.clearDialogs();
    this.cm.clearAll(false);
    this.world.reset(seed, mods); this.weather.seed = this.world.seed; this._org = { x: 0, z: 0 };
    this.time.hour = TIME.startHour; this.time.day = 1; this.time._compute();
    if (timeState) this.time.deserialize(timeState);
    this.combat.kills = kills; this.playTime = playTime; this.autosaveT = 0;
    this.combat.comboMeter = 0; this.combat.killChain = 0;
    this.combat.skyMeter = sky ? (sky.meter || 0) : 0;
    this.combat.skyCooldown = sky ? (sky.cooldown || 0) : 0;
    this.combat.resetPhaseSkyLock();
    this.missions.deserialize(missions);
    this.skills.deserialize(skills);
    const sx = player ? player.x : 0, sz = player ? player.z : 0;
    this.respawn = respawn || { x: 0, z: 0 };
    await this.world.chunks.preload(sx, sz, f => this.progress(0.1 + f * 0.8, 'Memuat chunk di sekitar Lucan…'));
    this.world.origin.x = Math.round(sx / 64) * 64; this.world.origin.z = Math.round(sz / 64) * 64; this._org = { x: this.world.origin.x, z: this.world.origin.z }; this.world.chunks.rebase();
    const p = this.cm.createPlayer(sx, sz);
    this.skills.applyToPlayer(p);
    p.flight = createFlight();
    if (player) { p.pos.y = player.y; p.yaw = player.yaw; p.hp = Math.min(p.maxHp, player.hp); p.stamina = Math.min(p.maxStamina, player.stamina); }
    p.yaw = player ? player.yaw : 0.55;
    this.player = p;
    this.controller = new PlayerController(p, this.input, this.camCtl, this.cm);
    this.camCtl.yaw = p.yaw; this.camCtl.pitch = 0.3; this.camCtl.snap();
    this.progress(0.97, 'Menyiapkan penghuni dunia…');
    for (let i = 0; i < 40; i++) { this.cm.update(0.016, this.perf.graphics, 0); if (!this.cm.queue.length) break; }
    if (boss) this.boss.restore(boss);
    this.progress(1, 'Siap');
    $('loading').hidden = true; this.hud.show(true); this.state = 'playing'; this.input.clear(); this.input.enabled = true; this.input.lock();
    this.hud.toast(player ? 'Permainan dimuat.' : 'Frost Valley. Tekan [J] untuk misi & [F] saat meter Serangan Langit penuh.', 4.5);
    $('game').focus();
  }

  loadState(st) {
    return this.beginSession({
      seed: st.seed, mods: st.mods || {}, player: st.player, timeState: st.time,
      kills: st.kills || 0, respawn: st.respawn, playTime: st.playTime || 0,
      missions: st.missions || null, skills: st.skills || null, boss: st.boss || null, sky: st.sky || null,
    });
  }

  makeState() {
    const p = this.player, n = this.world.nearestSite(p.pos.x, p.pos.z);
    const place = n && n.dist < n.site.r + 40 ? siteName(n.site) : 'Frost Valley';
    return {
      version: GAME_VERSION, schemaVersion: SAVE_SCHEMA_VERSION, seed: this.world.seed.string,
      player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, hp: p.alive ? p.hp : p.maxHp, stamina: p.stamina },
      time: this.time.serialize(), mods: JSON.parse(JSON.stringify(this.world.mods)),
      kills: this.combat.kills, playTime: this.playTime, respawn: this.respawn,
      missions: this.missions.serialize(),
      skills: this.skills.serialize(),
      boss: this.boss.serialize(),
      sky: { meter: this.combat.skyMeter, cooldown: this.combat.skyCooldown },
      label: `Lv.${this.skills.level} · Hari ${this.time.day} ${this.time.label} · ${place} · HP ${Math.ceil(p.hp)}`,
    };
  }
  async saveGame(slot, manual = false) {
    if (!this.player) return false;
    const ok = await this.saves.save(slot, this.makeState());
    if (manual || slot === 'auto') this.hud.toast(ok ? (slot === 'auto' ? 'Tersimpan otomatis' : 'Permainan disimpan') : 'Gagal menyimpan', 2);
    return ok;
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused'; this.input.enabled = false; this.input.clear(); this.input.unlock(); this.menu.show('pauseMenu');
  }
  resume() {
    if (this.state !== 'paused') return;
    this.menu.hideAll(); this.state = 'playing'; this.input.clear(); this.input.enabled = true; this.input.lock();
  }
  doRespawn() {
    const p = this.player; if (!p) return;
    // Raja di-reset saat pemain mati agar spawn dunia tidak terus terblokir.
    this.boss.despawn();
    resetFlight(p);
    p.alive = true; p.hp = p.maxHp; p.stamina = p.maxStamina; p.fighter.reset(); p.extra.set(0, 0, 0); p.vel.set(0, 0, 0); p.vy = 0;
    p.pos.set(this.respawn.x, this.world.groundAt(this.respawn.x, this.respawn.z), this.respawn.z); p.grounded = true;
    this.cm.lockTarget = null; this.camCtl.snap();
    for (const c of this.cm.list) if (c.ai && c.ai.target === p) { c.ai.target = null; c.ai.provokedT = 0; }
    this.menu.hideAll(); this.state = 'playing'; this.input.clear(); this.input.enabled = true; this.input.lock(); this.hud.toast('Lucan bangkit kembali.', 2.5);
  }

  // ------------------------------------------------------------------ frame
  frame(raw) {
    const st = this.state;
    if (st === 'loading') return;
    const cam = this.engine.camera, H = window.innerHeight;
    if (st === 'menu') {
      this.menuT += raw;
      this.time.update(raw * 6);
      this.camCtl.updateCinematic(raw, MENU_CENTER, this.menuT);
      cam.updateMatrixWorld();
      this.world.timeIsNight = this.time.isNight;
      this.world.update(raw, { x: MENU_CENTER.x, z: MENU_CENTER.z }, cam);
      this.cm.update(raw, this.perf.graphics, this.weather.windStrength);
      this._atmosphere(raw, cam, H);
      this.combat.fx.update(raw, H);
      this.perf.update(raw); this.input.endFrame();
      return;
    }
    if (!this.player) return;
    const p = this.player;
    if (st === 'playing' || st === 'dead') {
      const dt = raw * this.combat.timeScale;
      this.playTime += raw;
      if (st === 'playing' && !this.journal.visible) { this.controller.update(dt); this._handleFlight(p); }
      else { const it = p.intent; it.mx = it.mz = 0; it.block = false; it.sprint = false; }
      this.cm.update(dt, this.perf.graphics, this.weather.windStrength);
      this.boss.update(dt, p);
      if (st === 'playing') { this.spawner.update(dt, p, !!this.boss.active); this._autoBoss(p); }
      this.combat.update(dt, raw, H);
      this.camCtl.bossActive = !!this.boss.active;
      this.camCtl.update(raw, p, true);
      cam.updateMatrixWorld();
      this.world.timeIsNight = this.time.isNight;
      this.world.update(dt, p.pos, cam);
      this.interaction._lastPressed = this.input.pressedSet;
      this.interaction.update(dt, p, this.cm, this.input, this.controls);
      if (st === 'playing' && !this.journal.visible) this.missions.update(raw, p);
      this.time.update(dt);
      this._atmosphere(dt, cam, H);
      const musicState = this.boss.active ? 'boss' : (this.combat.inCombat ? 'combat' : 'explore');
      this.audio.update(raw, this.weather, this.time.isNight, musicState);
      this.hud.update(raw, {
        player: p, time: this.time, weather: this.weather, world: this.world, cm: this.cm, camera: cam,
        kills: this.combat.kills, interaction: this.interaction, interactKey: codeLabel(this.controls.interact),
        skyKey: codeLabel(this.controls.skyAttack), combat: this.combat, missions: this.missions,
        skills: this.skills, boss: this.boss, camYaw: this.camCtl.yaw,
      });
      if (!p.alive && st === 'playing') { this.state = 'dead'; this.deadT = 0; this.cm.lockTarget = null; }
      if (this.state === 'dead') { this.deadT += raw; if (this.deadT > 2.6 && !this.menu.visible) { this.input.enabled = false; this.input.unlock(); this.menu.show('deathScreen'); } }
      this.autosaveT += raw;
      if (this.autosaveT > 180 && p.alive && p.stanceT <= 0) { this.autosaveT = 0; this.saveGame('auto'); }
    } else if (st === 'paused') {
      cam.updateMatrixWorld();
    }
    this.debug.update(raw, { player: p, world: this.world, perf: this.perf, engine: this.engine, cm: this.cm, time: this.time, weather: this.weather, combat: this.combat, missions: this.missions, boss: this.boss });
    this.perf.update(raw);
    this.input.endFrame();
  }

  _atmosphere(dt, cam, H) {
    this.weather.update(dt, this.time, cam.position, H);
    this.lighting.update(this.time, cam.position, this.weather);
    this.env.update(cam.position, this.time.sunDir, this.time.dayFactor, this.time.elapsed, this.weather.overcast);
  }
}
