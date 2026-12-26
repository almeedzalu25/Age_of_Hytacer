// interactionSystem.js — interaksi dunia: api unggun (istirahat+simpan), peti perbekalan,
// bicara dengan penduduk dengan dialog bercabang sederhana [Gelombang 1 #58], & pemicu misi.
import * as THREE from 'three';

const TALK_TREE = [
  {
    q: 'Malam di Frost Valley tak pernah benar-benar gelap, Tuan. Gugusan bintang di langit selalu menyala perak kebiruan.',
    a: 'Ada kabar serigala perak di barat daya desa. Hati-hati jika lewat sana.',
    b: 'Api unggun desa ini tak pernah padam. Istirahatlah di sana untuk memulihkan luka.',
  },
  {
    q: 'Klan-klan terus berselisih soal perbatasan. Kami hanya ingin musim dingin yang tenang.',
    a: 'Raja Alfa Serigala Perak makin berani mendekati pemukiman.',
    b: 'Konon ada 33 penguasa wilayah di seluruh Hytacer yang berjaga di pos mereka.',
  },
  {
    q: 'Katanya Sang Raja menyamar di antara orang-orang tanpa serigala... ah, itu hanya dongeng pengantar tidur.',
    a: 'Beberapa pengintai mengaku melihat tebasan pedang yang terlalu cepat untuk manusia biasa.',
    b: 'Simpan pedangmu dekat, pengembara. Malam ini angin membawa lolongan baru.',
  },
];

export class InteractionSystem {
  constructor(scene, world, audio, hud) {
    this.world = world; this.audio = audio; this.hud = hud; this.scene = scene;
    this.current = null; this.talkIdx = 0; this.range = 2.7;
    this.light = new THREE.PointLight(0xff9040, 0, 16, 2); this.light.castShadow = false; scene.add(this.light);
    this.t = 0; this.onRest = null; this.onHeal = null;
    this.onMissionEvent = null;
    this.activeDialog = null;
  }
  setWorld(w) { this.world = w; }

  update(dt, player, cm, input, controls) {
    this.t += dt;
    this.current = null;
    if (!player.alive) { this._fire(player, dt); return; }

    // Dialog bercabang aktif (#58): tekan 1 atau 2 untuk memilih respons
    if (this.activeDialog) {
      if (input.pressed('choice1') || this._rawKey('Digit1')) {
        this.hud.dialog(this.activeDialog.speaker, this.activeDialog.a, 4.5);
        this.activeDialog = null;
      } else if (input.pressed('choice2') || this._rawKey('Digit2')) {
        this.hud.dialog(this.activeDialog.speaker, this.activeDialog.b, 4.5);
        this.activeDialog = null;
      }
    }

    let best = null, bd = this.range;
    for (const p of this.world.propsNear(player.pos.x, player.pos.z, this.range + 1)) {
      if (!p.interact) continue;
      const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z) - (p.r || 0);
      if (d < bd) { bd = d; best = { kind: p.interact, prop: p, label: p.interact === 'rest' ? 'Beristirahat & simpan' : 'Buka peti perbekalan' }; }
    }
    for (const c of cm.list) {
      if (c.team !== 'villager' || !c.alive) continue;
      const d = Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z);
      if (d < bd && d < 2.4) { bd = d; best = { kind: 'talk', npc: c, label: 'Bicara' }; }
    }
    if (best && (player.fighter.state !== 'idle' || (player.flight && player.flight.mode !== 'off'))) best = null;
    this.current = best;
    if (best && input.pressed('interact')) this._do(best, player);
    this._fire(player, dt);
  }

  _rawKey(code) {
    return this._lastPressed && this._lastPressed.has(code);
  }

  _do(it, player) {
    const hud = this.hud;
    if (it.kind === 'rest') {
      player.hp = player.maxHp; player.stamina = player.maxStamina;
      if (player.flight) player.flight.energy = 100;
      this.audio.heal(); hud.toast('Beristirahat di api unggun. Luka pulih, progres tersimpan.', 3.2);
      if (this.onRest) this.onRest(it.prop);
    } else if (it.kind === 'open') {
      if (this.world.destroyProp(it.prop)) {
        const heal = 35; player.hp = Math.min(player.maxHp, player.hp + heal); player.stamina = player.maxStamina;
        this.audio.heal(); this.audio.breakProp(); hud.toast(`Peti dibuka: ramuan penyembuh (+${heal} HP)`, 2.5);
        if (this.onHeal) this.onHeal(it.prop);
        if (this.onMissionEvent) this.onMissionEvent('collect', { amount: 1 });
      }
    } else if (it.kind === 'talk') {
      const c = it.npc; c.yaw = Math.atan2(player.pos.x - c.pos.x, player.pos.z - c.pos.z);
      const node = TALK_TREE[(this.talkIdx++ + Math.abs(Math.floor(c.pos.x))) % TALK_TREE.length];
      hud.dialog(c.cfg.label, `${node.q}  [1] Tanya ancaman · [2] Tanya tempat istirahat`, 8.0);
      this.activeDialog = { speaker: c.cfg.label, a: node.a, b: node.b };
      this.audio.ui();
      if (this.onMissionEvent) this.onMissionEvent('talk', { npc: c });
    }
  }

  _fire(player, dt) {
    let best = null, bd = 45;
    for (const p of this.world.propsNear(player.pos.x, player.pos.z, 45)) {
      if (p.type !== 'campfire') continue;
      const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      this.light.position.set(best.x - this.world.origin.x, best.y + 1.3, best.z - this.world.origin.z);
      const fl = 1 + Math.sin(this.t * 17) * 0.1 + Math.sin(this.t * 31 + 2) * 0.07;
      this.light.intensity = 26 * fl * (1 - Math.min(1, bd / 45) * 0.6);
    } else this.light.intensity = 0;
  }
}
