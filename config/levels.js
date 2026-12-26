// config/levels.js — 33 distrik/level Hytacer dalam 3 babak (masing-masing 11 level).
// [CANON]: satu distrik berukuran 400–2300 km²; area bermain adalah potongan terjangkau dari distrik tersebut.
// [PROPOSAL]: seluruh nama wilayah, tata letak arena, dan koordinat level di bawah adalah rancangan game, bukan kanon.

export const ACTS = [
  { id: 1, name: 'Babak I — Lembah Beku', range: [1, 11], desc: 'Frost Valley dan pegunungan awal. Lucan mulai menarik perhatian klan.' },
  { id: 2, name: 'Babak II — Daratan & Pesisir', range: [12, 22], desc: 'Padang rumput, sungai, rawa, hingga pelabuhan dan kastil pesisir.' },
  { id: 3, name: 'Babak III — Puncak Hytacer', range: [23, 33], desc: 'Pegunungan tinggi, lembah api, reruntuhan kuno, hingga singgasana puncak.' },
];

const RAW_LEVELS = [
  // Babak I (1–11)
  [1,  'Frost Valley — Desa Awal',       'Raja Alfa Serigala Perak',   'wolf_alpha',    { x: 70, z: 110 },   { x: -34, z: 152 },  'village'],
  [2,  'Frost Valley — Hutan Pinus',     'Raja Pemburu Salju',         'snow_hunter',   { x: 160, z: 260 },  { x: 210, z: 320 },  'forest'],
  [3,  'Frost Valley — Danau Beku',      'Raja Es Retak',              'frost_lord',    { x: -120, z: 210 }, { x: -170, z: 270 }, 'ice_lake'],
  [4,  'Frost Valley — Benteng Runtuh',  'Raja Bandit Gerbang',        'gate_bandit',   { x: 320, z: 120 },  { x: 370, z: 150 },  'fort'],
  [5,  'Frost Valley — Menara',          'Raja Pemanah Menara',        'tower_archer',  { x: -240, z: -120 },{ x: -280, z: -160 },'tower'],
  [6,  'Lereng Beku',                    'Raja Penjaga Longsor',       'avalanche',     { x: -420, z: 380 },  { x: -470, z: 430 }, 'slope'],
  [7,  'Gua Es',                         'Raja Cakar Kristal',         'crystal_claw',  { x: -640, z: 190 },  { x: -690, z: 220 }, 'ice_cave'],
  [8,  'Desa Tambang',                   'Raja Palu Tambang',          'mine_hammer',   { x: 520, z: 410 },  { x: 580, z: 450 },  'village'],
  [9,  'Padang Badai',                   'Raja Badai Putih',           'white_storm',   { x: 120, z: 760 },  { x: 160, z: 820 },  'storm'],
  [10, 'Hutan Tua',                      'Raja Duri Hutan',            'thorn_king',    { x: -380, z: 890 },  { x: -430, z: 950 }, 'forest'],
  [11, 'Kuil Hutan',                     'Raja Penjaga Kuil',          'temple_guard',  { x: 0, z: 1180 },    { x: 0, z: 1240 },   'temple'],
  // Babak II (12–22)
  [12, 'Padang Rumput',                  'Raja Penunggang Kawanan',    'herd_rider',    { x: 840, z: 1100 },  { x: 900, z: 1140 }, 'plains'],
  [13, 'Ladang Desa Besar',              'Raja Tuan Tanah',            'landlord',      { x: 1120, z: 620 },  { x: 1180, z: 670 }, 'village'],
  [14, 'Sungai Lebar',                   'Raja Penjaga Jembatan',      'bridge_guard',  { x: 980, z: -200 },  { x: 1040, z: -240 },'river'],
  [15, 'Rawa',                           'Raja Lumpur Hitam',          'black_mire',    { x: 1360, z: -560 }, { x: 1420, z: -610 },'swamp'],
  [16, 'Pelabuhan Awal',                 'Raja Kapten Dermaga',        'dock_captain',  { x: 1840, z: -120 }, { x: 1900, z: -150 },'port'],
  [17, 'Kapal Besar di Pantai',          'Raja Bajak Laut Utara',      'north_pirate',  { x: 2140, z: -280 }, { x: 2190, z: -310 },'ship'],
  [18, 'Tebing Pantai',                  'Raja Pengintai Karang',      'reef_scout',    { x: 1960, z: 420 },  { x: 2020, z: 460 }, 'cliff'],
  [19, 'Kota Pasar',                     'Raja Saudagar Bayangan',     'shadow_trader', { x: 1520, z: 860 },  { x: 1580, z: 910 }, 'market'],
  [20, 'Benteng Pesisir',                'Raja Komandan Benteng',      'fort_cmdr',     { x: 1780, z: 1260 }, { x: 1840, z: 1310 },'fort'],
  [21, 'Hutan Berkabut',                 'Raja Manusia Serigala Tua',  'elder_wolf',    { x: -1200, z: 1280 },{ x: -1260, z: 1330 },'forest'],
  [22, 'Kastil Sedang',                  'Raja Ksatria Hitam',         'black_knight',  { x: -840, z: 1620 }, { x: -840, z: 1690 },'castle'],
  // Babak III (23–33)
  [23, 'Pegunungan Tinggi',              'Raja Elang Gunung',          'mountain_eagle',{ x: -1620, z: 1960 },{ x: -1680, z: 2020 },'mountain'],
  [24, 'Jembatan Gantung',               'Raja Penjaga Jurang',        'chasm_guard',   { x: -1100, z: 2280 },{ x: -1100, z: 2350 },'bridge'],
  [25, 'Lembah Api',                     'Raja Pandai Besi Api',       'fire_smith',    { x: -420, z: 2480 }, { x: -460, z: 2540 },'volcanic'],
  [26, 'Reruntuhan Kuno',                'Raja Penjaga Batu',          'stone_golem',   { x: 340, z: 2520 },  { x: 390, z: 2580 }, 'ruins'],
  [27, 'Ngarai Gelap',                   'Raja Penghuni Kegelapan',    'dark_dweller',  { x: 960, z: 2380 },  { x: 1020, z: 2440 },'canyon'],
  [28, 'Kota Benteng Besar',             'Raja Panglima Perang',       'warlord',       { x: 1580, z: 2180 }, { x: 1650, z: 2240 },'fort'],
  [29, 'Dataran Abu',                    'Raja Pembakar Ladang',       'ash_burner',    { x: 1960, z: 2680 }, { x: 2020, z: 2740 },'ash'],
  [30, 'Istana Luar',                    'Raja Pengawal Kerajaan',     'royal_twins',   { x: 1120, z: 3080 }, { x: 1120, z: 3150 },'palace'],
  [31, 'Aula Istana',                    'Raja Penasihat Gelap',       'dark_advisor',  { x: 480, z: 3360 },  { x: 480, z: 3430 }, 'palace'],
  [32, 'Singgasana',                     'Raja Penguasa Distrik',      'district_lord', { x: 0, z: 3680 },    { x: 0, z: 3750 },   'throne'],
  [33, 'Puncak Hytacer',                 'Raja Terakhir',              'last_king',     { x: 0, z: 4120 },    { x: 0, z: 4200 },   'peak'],
];

export const LEVELS = RAW_LEVELS.map(([lv, region, bossName, bossId, hub, arena, biome]) => ({
  level: lv,
  act: lv <= 11 ? 1 : lv <= 22 ? 2 : 3,
  id: `lv${lv}`,
  region,
  bossName,
  bossId,
  hub,        // koordinat titik utama / desa / pos misi di dunia (PROPOSAL)
  arena,      // koordinat arena boss (PROPOSAL)
  biome,
  arenaRadius: lv === 33 ? 28 : (lv % 11 === 0 ? 24 : 20),
  districtAreaKm2: 400 + ((lv * 57) % 1900), // berada dalam rentang CANON 400–2300 km²
  authored: true,                              // Seluruh 33 level (Babak I–III: 4A/4B/4C) ditulis penuh [PROPOSAL]
  clue: `Petunjuk #${lv} [PROPOSAL]: Para pengikut ${bossName} mengenali gaya tebasan kuno milik seseorang yang seharusnya tak punya serigala.`,
}));

export function getLevel(n) {
  return LEVELS.find(l => l.level === n) || LEVELS[0];
}
