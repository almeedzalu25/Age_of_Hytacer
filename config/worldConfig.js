// =====================================================================
// worldConfig.js — Konstanta KANON (dari Worldbuilding Bible) dan parameter teknis dunia.
// Tag: [CANON] = tertulis eksplisit di baseline. [INFERENCE] = turunan logis.
// [PROPOSAL] = keputusan desain game, BUKAN kanon.
// =====================================================================

export const CANON = Object.freeze({
  galaxy: {                                   // [CANON] Bagian I
    name: 'Deveron',
    shape: '3D Sphere',
    diameterLy: 400.0e9,
    radiusLy: 200.0e9,
    volumeLy3: 33.5e33,
    fillingFactor: 0.44,
    stars: 1.8e33,                            // 1,8 Desiliun bintang
  },
  planet: {                                   // [CANON] Bagian IV
    name: 'Hytacer',
    civilizationTier: 'Tier 4 Prainterstellar',
    era: 'Era Feodal & Maritim Awal (±500 M – 1400 M)',
    diameterKm: 468000.0,
    radiusKm: 234000.0,
    gravityG: 1.0,
    surfaceAreaKm2: 688.1e9,
    landPercent: 40.0,
    seaPercent: 60.0,
    landKm2: 275.2e9,
    seaKm2: 412.9e9,
    wildlandPercent: 72.0,
    fragmentedPercent: 28.0,
    fragmentedKm2: 77.1e9,
    districts: 57.1e6,
    districtAreaKm2: { min: 400, max: 2300, avg: 1350 },
    populationEarlyTier4: 357.8e9,
    densityEarlyTier4: 1.3,                   // jiwa/km²
    populationMidTier4: 550.4e9,
    densityMidTier4: 2.0,
    technology: 'kerajaan feodal, klan teritorial, senjata tempa logam, kuda & kapal layar; tanpa listrik/penerbangan',
  },
  district: {                                 // [CANON] Bagian 4.2
    name: 'Frost Valley',
    lengthKm: 600.0,
    effectiveMountainAreaKm2: { min: 280000, max: 360000 },
    climate: 'lembah sub-arktik dikelilingi pegunungan es',
    travelScale: 'patroli, dagang antardesa, mobilisasi klan = hitungan hari–minggu',
  },
  sky: {                                      // [CANON] Kontras Naratif
    description: 'Langit malam Frost Valley tidak pernah gelap gulita; disinari pendar perak-kebiruan gugus bintang & nebula tetangga.',
  },
  protagonist: {                              // [CANON]
    name: 'Lucan',
    title: 'The King',
    cover: 'hidup menyamar sebagai sosok wolfless di dunia klan serigala',
  },
  film: 'Mommy, Wolfless Daddy Is Really the King',
});

// ---------------- Parameter teknis dunia ----------------
export const WORLD = Object.freeze({
  // [INFERENCE] 1 unit three.js = 1 meter. Skala 1:1 (tidak disederhanakan).
  unitsPerMeter: 1,
  defaultSeed: 'HYTACER-FROST-VALLEY-001',
  chunkSize: 64,                  // meter
  chunkSegments: 32,              // 2 m per vertex
  // Batas lembah (CANON: panjang ±600 km). Lebar [INFERENCE] = luas efektif / panjang ≈ 467–600 km.
  boundsZ: 300000,                // ±300 km
  boundsX: 240000,                // ±240 km
  rebaseDistance: 1500,           // floating-origin: geser titik asal render tiap 1,5 km
  siteCell: 384,                  // grid penempatan permukiman (meter)
  iceLevel: -0.4,                 // permukaan es danau (y)
  waterTemperature: 'beku',
});

export const TERRAIN = Object.freeze({   // [PROPOSAL] bentuk geografis lokal Frost Valley
  valleyHalfWidth: 230,
  wallStart: 0.75,
  wallEnd: 2.6,
  mountainBase: 90,
  mountainRidge: 380,
  snowLine: 150,
  treeLine: 120,
});

export const TIME = Object.freeze({
  dayLengthSeconds: 1200,         // [PROPOSAL] 20 menit nyata per hari. Panjang hari Hytacer tidak ada di baseline.
  startHour: 16.0,
});
