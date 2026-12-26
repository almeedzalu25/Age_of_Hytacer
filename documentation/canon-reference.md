# Referensi Canon

Sumber: *Worldbuilding Bible Canon – Galaksi Deveron, Planet Hytacer* (baseline PDF).

## CANON (dari baseline, tidak diubah)
| Data | Nilai |
|---|---|
| Galaksi | Deveron, diameter 400 miliar tahun cahaya |
| Planet | Hytacer, Tier 4 Prainterstellar, era feodal & maritim awal |
| Diameter | 468.000 km |
| Gravitasi | 1,0 g |
| Daratan / laut | 40% / 60% |
| Jumlah distrik | 57,1 juta, masing-masing 400–2300 km² |
| Kepadatan | ± 1,3 jiwa/km² |
| Distrik Frost Valley | ± 600 km, lembah sub-arktik |
| Langit malam | tidak pernah sepenuhnya gelap (cahaya biru-perak bintang/nebula) |
| Protagonis | Lucan "The King", hidup menyamar sebagai pria tanpa serigala |

Nilai disimpan di `config/worldConfig.js` (`CANON`). Tidak ada angka canon yang diubah.

## INFERENCE (disimpulkan dari baseline)
- Skala 1 unit = 1 m dan batas dunia ±300 km × ±240 km sebagai potongan terjangkau dari Frost Valley (sumbu lembah ± 600 km).
- Satu level permainan merepresentasikan satu distrik (400–2300 km²); area yang dapat dimainkan adalah potongan lokal yang terjangkau.
- Palet salju/pinus/batu, struktur desa-benteng-menara sebagai penerjemahan "feodal sub-arktik".
- Senjata: pedang untuk manusia, cakar/gigitan untuk serigala dan manusia serigala.

## PROPOSAL (rancangan baru, bukan canon)
- **Tiga mode tempur baru (`config/characterConfig.js`)**: Guling menghindar (backstep, roll bahu, Shift+Q long roll, i-frame tengah ±60%, perfect roll, roll attack cancel), kombo massal (3+ musuh → sweep melingkar, meter kombo, kill chain, auto target-switch), dan Serangan Langit (meter penuh tanpa regen pasif, cooldown 90 d, sekali per fase boss, kelelahan pasca-hantam).
- **Sistem misi (`config/missions.js`)**: rantai misi pengantar + misi penutup raja per level, petunjuk identitas Lucan.
- **33 level & 33 raja (`config/levels.js`, `config/bosses.js`)**: seluruh nama wilayah, julukan raja, mekanik tempur, dialog, dan hadiah adalah rancangan game baru (PROPOSAL), dibagi menjadi 3 babak × 11 level.
- **Rumus skala kesulitan boss**: `HP_raja = HP_dasar × (1 + 0,18 × (level − 1))`.
- **Pohon skill & XP (`config/characterConfig.js`)**: 8 skill di 4 cabang (Fisik, Gerak, Tempur, Langit).
- **Angka tempur, hit zone (kepala 1,45×, torso 1,0×, kaki 0,85×), poise bar, telegraf serangan, moral kabur, dialog bercabang, musik adaptif**.
- Siklus siang 20 menit, mulai pukul 16.00; desa awal di (70, 110); pasangan serigala tutorial di chunk (-1, 2).

## Kontradiksi / catatan
- Tidak ditemukan kontradiksi numerik di baseline yang dipakai.
- Skala planet (468.000 km) dan jumlah distrik (57,1 juta) jauh melampaui area yang dapat dimainkan; 33 level mewakili potongan kecil terpilih.
- Seluruh 33 level & 33 raja (Babak I–III: Lv.1–33) sudah ditulis detail sebagai PROPOSAL di `config/bosses.js` dan `config/missions.js` (tidak ada lagi template/stub mission).
