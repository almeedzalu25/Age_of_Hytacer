// characterConfig.js — statistik karakter & data serangan [PROPOSAL teknis; bukan kanon]
// Kanon hanya menyebut: Lucan "The King" menyamar sebagai wolfless; dunia klan serigala; senjata tempa logam (Tier 4).

// Fase serangan: anticipation, windup, execute, impact, follow (follow-through), recovery  (detik)
const P = (a, w, e, i, f, r) => ({ anticipation: a, windup: w, execute: e, impact: i, follow: f, recovery: r });

export const ATTACKS = {
  // ---- kombo fokus (1-2 musuh)
  light1: { pose: 'slashRL',  dmg: 12, stamina: 9,  knock: 1.6, power: 1, poiseDmg: 14, phases: P(.06, .12, .09, .05, .11, .17), reach: 1.9, lunge: 1.4, hitstop: .045, shake: .22, next: 'light2' },
  light2: { pose: 'slashLR',  dmg: 13, stamina: 9,  knock: 1.8, power: 1, poiseDmg: 16, phases: P(.05, .10, .09, .05, .11, .17), reach: 1.9, lunge: 1.4, hitstop: .045, shake: .24, next: 'light3' },
  light3: { pose: 'thrust',   dmg: 18, stamina: 12, knock: 3.4, power: 2, poiseDmg: 24, phases: P(.07, .14, .10, .06, .14, .22), reach: 2.2, lunge: 2.2, hitstop: .07,  shake: .34, next: 'light4', finisher: 'pierce' },
  light4: { pose: 'slashRL',  dmg: 20, stamina: 13, knock: 3.8, power: 2, poiseDmg: 28, phases: P(.06, .13, .10, .05, .12, .20), reach: 2.25, lunge: 1.8, hitstop: .065, shake: .36, next: 'spinFinisher' },
  // ---- kombo massal (3+ musuh dalam jangkauan): tebasan melingkar (sweep)
  sweep1: { pose: 'sweepRL',  dmg: 11, stamina: 10, knock: 2.1, power: 1, poiseDmg: 12, phases: P(.06, .11, .10, .06, .11, .16), reach: 2.6, lunge: 1.0, aoe: true, arc: 2.9, maxTargets: 6, hitstop: .04, shake: .20, next: 'sweep2' },
  sweep2: { pose: 'sweepLR',  dmg: 12, stamina: 10, knock: 2.4, power: 1, poiseDmg: 14, phases: P(.05, .10, .10, .06, .11, .16), reach: 2.7, lunge: 1.1, aoe: true, arc: 3.0, maxTargets: 6, hitstop: .045, shake: .24, next: 'sweep3' },
  sweep3: { pose: 'spin',     dmg: 16, stamina: 13, knock: 3.6, power: 2, poiseDmg: 22, phases: P(.06, .12, .12, .06, .13, .20), reach: 2.9, lunge: 1.2, aoe: true, arc: 6.28, maxTargets: 8, hitstop: .06, shake: .32, next: 'slamFinisher', finisher: 'spin' },
  // ---- finisher beragam (tebasan putar, tusukan menembus, hantaman bumi)
  spinFinisher:   { pose: 'spin',   dmg: 26, stamina: 16, knock: 4.8, power: 3, poiseDmg: 36, phases: P(.08, .15, .13, .07, .16, .28), reach: 3.0, lunge: 1.5, aoe: true, arc: 6.28, maxTargets: 8, hitstop: .085, shake: .45, next: null, finisher: 'spin' },
  pierceFinisher: { pose: 'thrust', dmg: 28, stamina: 15, knock: 4.2, power: 3, poiseDmg: 38, phases: P(.08, .16, .11, .06, .14, .26), reach: 2.8, lunge: 3.0, pierce: true, hitstop: .08, shake: .42, next: null, finisher: 'pierce' },
  slamFinisher:   { pose: 'overhead', dmg: 32, stamina: 18, knock: 5.5, power: 3, poiseDmg: 45, phases: P(.10, .20, .12, .08, .18, .32), reach: 2.8, lunge: 1.6, aoe: true, aoeRadius: 3.6, arc: 6.28, maxTargets: 8, hitstop: .10, shake: .55, next: null, finisher: 'slam' },
  // ---- serangan berat, counter, roll attack
  heavy:      { pose: 'overhead', dmg: 30, stamina: 22, knock: 5.5, power: 3, poiseDmg: 42, phases: P(.12, .30, .13, .07, .20, .36), reach: 2.1, lunge: 1.9, hitstop: .11, shake: .55, next: 'slamFinisher' },
  counter:    { pose: 'thrust',   dmg: 32, stamina: 6,  knock: 4.8, power: 3, poiseDmg: 44, phases: P(.04, .08, .08, .06, .12, .20), reach: 2.5, lunge: 2.8, hitstop: .10, shake: .50, next: null },
  rollAttack: { pose: 'sweepRL',  dmg: 20, stamina: 8,  knock: 3.0, power: 2, poiseDmg: 24, phases: P(.03, .07, .09, .05, .10, .16), reach: 2.4, lunge: 2.8, aoe: true, arc: 2.6, hitstop: .055, shake: .28, next: 'light2' },
  finisher:   { pose: 'overhead', dmg: 52, stamina: 8,  knock: 6.5, power: 3, poiseDmg: 0,  phases: P(.06, .18, .11, .08, .18, .28), reach: 2.4, lunge: 2.6, hitstop: .14, shake: .65, next: null, finisher: 'execute' },
  // ---- Serangan Langit (data hantaman; fase diatur di Fighter)
  skyDive:    { pose: 'overhead', dmg: 115, stamina: 0, knock: 9.5, power: 4, poiseDmg: 120, phases: P(0, 0, .06, .12, .20, .45), reach: 6.5, lunge: 0, aoe: true, aoeRadius: 6.5, arc: 6.28, maxTargets: 16, hitstop: .18, shake: .9, next: null, isSkyAttack: true },
  // ---- serigala (quadruped)
  bite:   { pose: 'bite',   dmg: 9,  stamina: 8,  knock: 1.2, power: 1, poiseDmg: 12, phases: P(.10, .14, .08, .05, .10, .30), reach: 1.5, lunge: 1.6, hitstop: .03, shake: .12, next: null },
  pounce: { pose: 'pounce', dmg: 16, stamina: 18, knock: 3.8, power: 2, poiseDmg: 22, phases: P(.16, .24, .22, .06, .16, .45), reach: 2.2, lunge: 4.2, hitstop: .06, shake: .30, next: null, unblockable: false },
  // ---- werewolf (humanoid, cakar)
  claw1:  { pose: 'clawL',    dmg: 18, stamina: 10, knock: 2.4, power: 2, poiseDmg: 24, phases: P(.09, .16, .10, .05, .12, .24), reach: 2.3, lunge: 1.6, hitstop: .06, shake: .30, next: 'claw2' },
  claw2:  { pose: 'clawR',    dmg: 20, stamina: 10, knock: 2.6, power: 2, poiseDmg: 26, phases: P(.07, .14, .10, .05, .12, .26), reach: 2.3, lunge: 1.6, hitstop: .06, shake: .30, next: null },
  smash:  { pose: 'overhead', dmg: 38, stamina: 24, knock: 7.0, power: 3, poiseDmg: 48, phases: P(.16, .34, .14, .08, .22, .50), reach: 2.6, lunge: 2.0, aoe: true, aoeRadius: 2.8, unblockable: true, hitstop: .12, shake: .60, next: null },
  // ---- serangan boss & tipe khusus (area, proyektil, grab tak bisa diguling)
  bossSweep: { pose: 'sweepRL',  dmg: 24, stamina: 12, knock: 4.5, power: 2, poiseDmg: 30, phases: P(.18, .32, .12, .07, .18, .38), reach: 3.4, lunge: 1.8, aoe: true, arc: 3.2, hitstop: .08, shake: .42, next: null },
  bossSlam:  { pose: 'overhead', dmg: 36, stamina: 18, knock: 6.8, power: 3, poiseDmg: 46, phases: P(.26, .48, .13, .08, .22, .55), reach: 3.8, lunge: 1.4, aoe: true, aoeRadius: 4.2, unblockable: true, hitstop: .12, shake: .65, next: null },
  bossRush:  { pose: 'thrust',   dmg: 28, stamina: 16, knock: 5.5, power: 3, poiseDmg: 36, phases: P(.22, .38, .22, .06, .16, .42), reach: 2.8, lunge: 6.5, unblockable: true, hitstop: .09, shake: .50, next: null },
  bossGrab:  { pose: 'clawL',    dmg: 32, stamina: 18, knock: 3.0, power: 3, poiseDmg: 50, phases: P(.24, .42, .14, .08, .20, .50), reach: 2.6, lunge: 2.2, unblockable: true, unrollable: true, isGrab: true, hitstop: .12, shake: .55, next: null },
  bossShot:  { pose: 'thrust',   dmg: 20, stamina: 10, knock: 2.8, power: 2, poiseDmg: 20, phases: P(.20, .34, .10, .06, .14, .34), reach: 16.0, lunge: 0, isProjectile: true, projectileSpeed: 17, hitstop: .05, shake: .25, next: null },
};

export const ATTACK_SETS = {
  sword:  { light: 'light1', heavy: 'heavy', counter: 'counter', sweep: 'sweep1', rollAttack: 'rollAttack', finisher: 'finisher' },
  beast:  { light: 'bite',   heavy: 'pounce', counter: 'bite' },
  claws:  { light: 'claw1',  heavy: 'smash',  counter: 'claw2' },
};

export const CHARACTER_TYPES = {
  lucan: {
    id: 'lucan', label: 'Lucan', rig: 'humanoid', attackSet: 'sword', weapon: 'sword', scale: 1.0,
    hp: 160, stamina: 110, staminaRegen: 24, poise: 20, maxPoise: 85, radius: 0.45, height: 1.8,
    walk: 2.3, run: 5.2, sprint: 7.8, accel: 26, turn: 12, jump: 6.2,
    dodge: { speed: 10.2, time: 0.42, cost: 16, iframes: 0.25 },
    damageMult: 1.0, blockReduction: 0.85, blockCost: 14, parryWindow: 0.24, hostile: false, team: 'player',
    colors: { skin: 0xdcb9a0, cloth: 0x46526a, armor: 0x8a94a6, hair: 0xe8ecf2, cloak: 0x2c3a58, accent: 0x7fa6d8 },
  },
  warrior: {
    id: 'warrior', label: 'Prajurit Klan', rig: 'humanoid', attackSet: 'sword', weapon: 'sword', scale: 1.04,
    hp: 95, stamina: 80, staminaRegen: 16, poise: 10, maxPoise: 65, radius: 0.46, height: 1.85,
    walk: 2.0, run: 4.4, sprint: 6.4, accel: 20, turn: 9, jump: 5, dodge: { speed: 8.5, time: 0.36, cost: 18, iframes: 0.18 },
    damageMult: 0.85, blockReduction: 0.75, blockCost: 16, parryWindow: 0.12, hostile: true, team: 'clan', aggro: 34, leash: 80, xp: 35,
    colors: { skin: 0xc79f84, cloth: 0x5a3d2b, armor: 0x7a7f87, hair: 0x4a3626, cloak: 0x6b2a2a, accent: 0xb84a3a },
  },
  villager: {
    id: 'villager', label: 'Penduduk', rig: 'humanoid', attackSet: 'sword', weapon: null, scale: 0.98,
    hp: 40, stamina: 60, staminaRegen: 12, poise: 0, maxPoise: 30, radius: 0.44, height: 1.75,
    walk: 1.7, run: 4.0, sprint: 6.0, accel: 14, turn: 7, jump: 4, dodge: { speed: 7, time: 0.3, cost: 10, iframes: 0.1 },
    damageMult: 0.3, blockReduction: 0.3, blockCost: 10, parryWindow: 0, hostile: false, team: 'villager', aggro: 0, xp: 0,
    colors: { skin: 0xd2ab90, cloth: 0x6d5a45, armor: 0x6d5a45, hair: 0x5b4636, cloak: 0x3e4d5c, accent: 0x9a8a60 },
  },
  wolf: {
    id: 'wolf', label: 'Serigala', rig: 'quadruped', attackSet: 'beast', weapon: null, scale: 1.0,
    hp: 56, stamina: 70, staminaRegen: 18, poise: 0, maxPoise: 38, radius: 0.55, height: 0.95,
    walk: 2.2, run: 6.8, sprint: 10.2, accel: 30, turn: 14, jump: 5, dodge: { speed: 9.5, time: 0.28, cost: 14, iframes: 0.16 },
    damageMult: 1.0, blockReduction: 0, blockCost: 0, parryWindow: 0, hostile: true, team: 'wild', aggro: 42, leash: 90, xp: 24,
    colors: { fur: 0x8d9298, furDark: 0x3e4349, belly: 0xc9ccd0, eye: 0xffd24a },
  },
  werewolf: {
    id: 'werewolf', label: 'Manusia Serigala', rig: 'humanoid', attackSet: 'claws', weapon: null, scale: 1.45, beast: true,
    hp: 240, stamina: 120, staminaRegen: 18, poise: 18, maxPoise: 110, radius: 0.75, height: 2.7,
    walk: 2.4, run: 5.8, sprint: 8.6, accel: 18, turn: 8, jump: 6, dodge: { speed: 9, time: 0.36, cost: 20, iframes: 0.18 },
    damageMult: 1.0, blockReduction: 0.55, blockCost: 14, parryWindow: 0, hostile: true, team: 'wild', aggro: 48, leash: 100, xp: 95, strong: true,
    colors: { skin: 0x57514c, cloth: 0x3a3430, armor: 0x3a3430, hair: 0x2b2724, fur: 0x4b4540, accent: 0xff6a3a },
  },
};

export const COMBAT = {
  comboWindow: 0.72,          // detik setelah serangan untuk menyambung combo
  counterWindow: 1.25,        // detik setelah parry/dodge sukses untuk counterattack
  hitStopScale: 0.02,
  knockbackDecay: 9,
  staggerTimes: { 1: 0.28, 2: 0.42, 3: 0.72, 4: 0.95 },
  deathFallTime: 1.2,
  parryStagger: 1.05,
  poiseBreakTime: 2.2,        // jendela goyah saat poise habis (terbuka untuk finisher / Serangan Langit)
  blockStaggerThreshold: 3,   // power >= ini mematahkan block tipis
};

// [PROPOSAL] Mode 3.1: Guling menghindar (Roll) — mudah disetel lewat panel debug F3
export const ROLL_CONFIG = {
  duration: 0.46,             // durasi guling biasa (detik)
  longDuration: 0.56,         // durasi guling panjang (Shift+Q)
  backstepDuration: 0.28,     // lompat mundur saat diam
  speed: 9.8,
  longSpeed: 12.6,
  backstepSpeed: 8.6,
  iframeStartFrac: 0.18,      // i-frame hanya bagian tengah (±60% durasi)
  iframeEndFrac: 0.78,
  staminaCost: 16,
  longStaminaCost: 24,
  backstepCost: 12,
  chainCostMult: 1.45,        // pengali biaya untuk guling beruntun
  chainWindow: 1.15,          // waktu reset hitungan guling beruntun
  chainMaxBeforeCooldown: 2,  // cooldown pendek setelah 2 guling berturut-turut
  chainCooldown: 0.65,
  perfectWindow: 0.22,        // jendela perfect roll di awal guling
  perfectSlowMo: 0.35,        // durasi slow-motion singkat saat perfect roll
  perfectSlowScale: 0.32,     // skala waktu saat perfect roll
  perfectStaminaRestore: 14,
  cancelAttackFrac: 0.62,     // awal jendela roll attack cancel
  cameraDip: 0.42,            // seberapa dalam kamera menunduk saat guling
  cameraFovAdd: 8.5,          // tambahan FOV saat guling
};

// [PROPOSAL] Mode 3.2: Kombo massal & meter kombo
export const MASS_COMBO_CONFIG = {
  crowdThreshold: 3,          // >= 3 musuh dalam jangkauan -> beralih ke sweep
  detectRange: 5.5,           // radius deteksi kerumunan
  comboDecayTime: 4.5,        // detik tanpa hit sebelum meter kombo turun
  maxCombo: 25,
  dmgBonusPerHit: 0.02,       // +2% dmg per hit meter (dibatasi maxDmgBonus)
  maxDmgBonus: 0.35,
  regenBonusPerHit: 0.025,    // percepat pemulihan stamina saat kombo tinggi
  maxRegenBonus: 0.40,
  autoTargetRange: 5.2,       // jangkauan auto target-switch dalam kerucut gerak
  autoTargetCone: 1.35,       // radian setengah kerucut
  maxSimultaneousAttackers: 3,// batas musuh menyerang bersamaan (keadilan pertarungan)
  maxWolfAttackers: 2,        // batas serigala menyerang bersamaan
  killChainWindow: 5.0,       // jendela waktu membunuh beruntun dalam satu rantai
  killChainXpBonus: 0.25,     // +25% XP per kill tambahan dalam kill chain
};

// [PROPOSAL] Mode 3.3: Serangan Langit (Sky Attack — jarang & menentukan)
export const SKY_ATTACK_CONFIG = {
  maxMeter: 100,
  cooldown: 90,               // cooldown panjang (detik)
  gainComboHit: 3.5,          // isi meter dari hit bersih saat kombo >= 3
  gainPerfectRoll: 16,        // isi meter dari perfect roll
  gainParry: 20,              // isi meter dari parry
  gainStrongKill: 26,         // isi meter dari membunuh musuh kuat/werewolf/pemimpin
  gainNormalKill: 6,
  prepDuration: 0.55,         // persiapan jubah & angin
  leapDuration: 0.48,         // melompat tinggi ke udara
  leapHeight: 10.0,           // tinggi puncak (8–12 m)
  hoverDuration: 0.72,        // melayang sesaat dengan waktu melambat
  hoverSlowScale: 0.28,
  diveDuration: 0.24,         // menukik cepat ke penanda tanah
  impactDuration: 0.55,
  radius: 6.8,                // radius damage area besar
  damage: 115,
  poiseDamage: 120,
  knockback: 9.5,
  bossMaxHpFraction: 0.28,    // boss tidak langsung mati: dibatasi maks 28% max HP per Serangan Langit
  interruptPower: 2,          // serangan kuat >= ini membatalkan prep
  interruptMeterLoss: 35,     // meter terpotong sebagian bila dibatalkan
  exhaustDuration: 3.0,       // Lucan lelah setelah mendarat (tidak bisa guling)
  exhaustStaminaFloor: 15,    // stamina turun drastis setelah hantaman
  hitstop: 0.18,
  shake: 0.90,
};

// [PROPOSAL] Gelombang 1 #1 & #2: Bagian tubuh & sudut kena
export const HIT_ZONES = {
  head:  { label: 'Kepala', minFrac: 0.76, dmgMult: 1.45, poiseMult: 1.6 },
  torso: { label: 'Torso',  minFrac: 0.38, dmgMult: 1.0,  poiseMult: 1.0 },
  legs:  { label: 'Kaki',   minFrac: 0.0,  dmgMult: 0.85, poiseMult: 1.25 },
};

// [PROPOSAL] Gelombang 1 #66: Pohon skill sederhana (XP dari musuh, kill chain, misi, boss)
export const SKILL_TREE = [
  { id: 'vitality1', name: 'Darah Utara I',   branch: 'Fisik', cost: 1, req: null, desc: '+35 HP maks', apply: { maxHp: 35 } },
  { id: 'vitality2', name: 'Darah Utara II',  branch: 'Fisik', cost: 2, req: 'vitality1', desc: '+50 HP maks & regenerasi tenang', apply: { maxHp: 50, calmRegen: 0.6 } },
  { id: 'endurance1', name: 'Napas Beku I',   branch: 'Gerak', cost: 1, req: null, desc: '+25 stamina maks & -12% biaya guling', apply: { maxStamina: 25, rollCostMult: -0.12 } },
  { id: 'endurance2', name: 'Napas Beku II',  branch: 'Gerak', cost: 2, req: 'endurance1', desc: '+15% jendela perfect roll & regenerasi stamina', apply: { perfectWindowAdd: 0.04, staminaRegenMult: 0.15 } },
  { id: 'blade1', name: 'Tebasan Raja I',     branch: 'Tempur', cost: 1, req: null, desc: '+14% damage serangan', apply: { dmgMult: 0.14 } },
  { id: 'blade2', name: 'Tebasan Raja II',    branch: 'Tempur', cost: 2, req: 'blade1', desc: '+22% damage poise & kombo massal lebih luas', apply: { poiseDmgMult: 0.22, sweepBonus: 0.4 } },
  { id: 'sky1', name: 'Murka Langit I',       branch: 'Langit', cost: 2, req: 'blade1', desc: '+30% isi meter Serangan Langit', apply: { skyGainMult: 0.30 } },
  { id: 'sky2', name: 'Murka Langit II',      branch: 'Langit', cost: 3, req: 'sky1', desc: '-20s cooldown & +25% damage Serangan Langit', apply: { skyCooldownAdd: -20, skyDmgMult: 0.25 } },
];
