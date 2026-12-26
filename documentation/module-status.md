# Module Status (Checkpoint Tahap 1–4C + Gelombang 1 — 33/33 Raja Detail)

Terakhir diperbarui: 2026-12-26 — versi **1.2.0**

Legenda:
- **DONE** = diimplementasikan dan lolos uji otomatis headless Chrome (SwiftShader).
- **TEMPLATE** = kerangka data tersedia, belum ditulis detail / belum diuji satu per satu.
- **BELUM** = belum diimplementasikan.

## Ringkasan Modul Utama
| Modul | Berkas | Status |
|---|---|---|
| Config / baseline canon | `config/*.js`, `js/config.js` | DONE |
| Build Python (tanpa Node/esbuild) | `tools/build.py`, `tools/vendor_preamble.js` | DONE |
| Core | `js/core/*` | DONE |
| World (tanpa `Math.random()`) | `js/world/*` | DONE |
| Camera (dip guling, FOV, framing Sky & boss) | `js/camera/*` | DONE |
| Combat + 3 mode tempur | `js/combat/meleeCombat.js`, `combatManager.js`, `hitDetection.js`, `damageSystem.js`, `combatEffects.js` | DONE |
| Character + AI giliran & moral | `js/character/*` | DONE |
| Sistem misi, kompas, jurnal, peta | `config/missions.js`, `js/systems/missionSystem.js`, `js/ui/journalPanel.js` | DONE |
| Pohon skill & XP | `js/systems/skillSystem.js` | DONE |
| Kerangka 33 level & 33 raja | `config/levels.js`, `config/bosses.js`, `js/combat/bossSystem.js` | DONE (Seluruh Babak I–III Lv.1–33 detail, 0 stub mission) |
| Save v2 + migrasi v1 | `js/systems/saveSystem.js` | DONE |
| Audio (musik adaptif + spasial 3D) | `js/systems/audioSystem.js` | DONE (sintetis WebAudio) |
| UI / HUD / Debug F3 | `js/ui/*`, `index.html`, `css/hud.css` | DONE |

## Status 33 Raja
| Level | Raja | Status |
|---|---|---|
| 1 | Raja Alfa Serigala Perak | DONE (detail + lolos uji transisi fase, Sky cap, kalah, save/replay) |
| 2 | Raja Pemburu Salju | DONE (detail + lolos uji spawn/kalah) |
| 3 | Raja Es Retak | DONE (detail + lolos uji spawn/kalah) |
| 4 | Raja Bandit Gerbang | DONE (detail + lolos uji spawn/kalah) |
| 5 | Raja Pemanah Menara | DONE (detail + lolos uji spawn/kalah) |
| 6 | Raja Penjaga Longsor (`avalanche_boulders`) | DONE (detail + lolos uji spawn, mekanik longsoran, transisi fase, kalah) |
| 7 | Raja Cakar Kristal (`crystal_shards`) | DONE (detail + lolos uji spawn, kipas kristal, transisi fase, kalah) |
| 8 | Raja Palu Tambang (`seismic_shockwave`) | DONE (detail + lolos uji spawn, gelombang seismik ganda, transisi fase, kalah) |
| 9 | Raja Badai Putih (`blizzard_gust`) | DONE (detail + lolos uji spawn, dorongan badai + proyektil, transisi fase, kalah) |
| 10 | Raja Duri Hutan (`thorn_snare`) | DONE (detail + lolos uji spawn, akar duri + slow snare, transisi fase, kalah) |
| 11 | Raja Penjaga Kuil (`temple_guardian_trials`, 3 fase) | DONE (detail penutup Babak I + lolos uji spawn, pilar & seismik fase 3, save/load midfight, kalah → buka Lv.12) |
| 12 | Raja Penunggang Kawanan (`stampede_charge`) | DONE (detail + lolos uji spawn, jalur serbuan, transisi fase, kalah) |
| 13 | Raja Tuan Tanah (`tax_guard_rally`) | DONE (detail + lolos uji spawn, lonceng upeti & pengawal, transisi fase, kalah) |
| 14 | Raja Penjaga Jembatan (`bridge_sweep_wave`) | DONE (detail + lolos uji spawn, gelombang sungai ganda, transisi fase, kalah) |
| 15 | Raja Lumpur Hitam (`mire_pool_snare`) | DONE (detail + lolos uji spawn, kolam lumpur snare, transisi fase, kalah) |
| 16 | Raja Kapten Dermaga (`cannon_barrage`) | DONE (detail + lolos uji spawn, rentetan meriam, transisi fase, kalah) |
| 17 | Raja Bajak Laut Utara (`anchor_pull_volley`) | DONE (detail + lolos uji spawn, tarikan jangkar & kipas proyektil, transisi fase, kalah) |
| 18 | Raja Pengintai Karang (`reef_dart_fan`) | DONE (detail + lolos uji spawn, kipas duri karang cepat, transisi fase, kalah) |
| 19 | Raja Saudagar Bayangan (`shadow_ambush_blink`) | DONE (detail + lolos uji spawn, blink bayangan & belati, transisi fase, kalah) |
| 20 | Raja Komandan Benteng (`fort_shield_salvo`) | DONE (detail + lolos uji spawn, gelombang benteng & mortir, transisi fase, kalah) |
| 21 | Raja Manusia Serigala Tua (`elder_pack_howl`) | DONE (detail + lolos uji spawn, lolongan ring & dorongan, transisi fase, kalah) |
| 22 | Raja Ksatria Hitam (`black_knight_gauntlet`, 3 fase) | DONE (detail penutup Babak II + lolos uji spawn, pilar/ring/proyektil fase 3, save/load midfight, kalah → buka Lv.23) |
| 23 | Raja Elang Gunung (`gale_dive_feathers`) | DONE (detail + lolos uji spawn, dorongan angin & kipas bulu, transisi fase, kalah) |
| 24 | Raja Penjaga Jurang (`chasm_tremor_push`) | DONE (detail + lolos uji spawn, ring & dorongan jurang, transisi fase, kalah) |
| 25 | Raja Pandai Besi Api (`forge_magma_slag`) | DONE (detail + lolos uji spawn, lelehan bara & ring fase 2, transisi fase, kalah) |
| 26 | Raja Penjaga Batu (`ancient_quake_pillars`) | DONE (detail + lolos uji spawn, gempa ganda & pilar batu, transisi fase, kalah) |
| 27 | Raja Penghuni Kegelapan (`abyss_shadow_snare`) | DONE (detail + lolos uji spawn, blink & jerat kegelapan snare, transisi fase, kalah) |
| 28 | Raja Panglima Perang (`warlord_siege_command`) | DONE (detail + lolos uji spawn, panggilan pengawal & kepung, transisi fase, kalah) |
| 29 | Raja Pembakar Ladang (`cinder_ring_storm`) | DONE (detail + lolos uji spawn, ring abu & proyektil bara, transisi fase, kalah) |
| 30 | Raja Pengawal Kerajaan (`twin_blade_crossfire`) | DONE (detail + lolos uji spawn, kipas silang & pilar, transisi fase, kalah) |
| 31 | Raja Penasihat Gelap (`eclipse_curse_pull`) | DONE (detail + lolos uji spawn, tarikan gerhana, snare & proyektil, transisi fase, kalah) |
| 32 | Raja Penguasa Distrik (`sovereign_decree_waves`) | DONE (detail + lolos uji spawn, 2 ring & pilar kedaulatan, transisi fase, kalah) |
| 33 | Raja Terakhir (`final_king_trilogy`, 3 fase) | DONE (detail penutup Babak III + lolos uji Guling/Kombo Massal/Serangan Langit, save/load midfight, kalah → 33/33) |

## Status Gelombang 1 (15 Modul Pendukung Inti — Wajib)
| # | Modul | Status |
|---|---|---|
| 1 | Bagian tubuh (kepala, torso, kaki) | DONE |
| 2 | Damage titik & sudut kena (backstab/flank) | DONE |
| 7 | Poise bar terlihat & finisher opening | DONE |
| 11 | Kombo kontekstual (1–2 fokus, 3+ sweep) | DONE |
| 14 | Indikator telegraf serangan (emas/merah) | DONE |
| 21 | Guling menghindar dengan i-frame tengah | DONE |
| 22 | Inersia & momentum belokan | DONE |
| 53 | Taktik kelompok (mengepung, giliran 2–3) | DONE |
| 55 | Moral musuh (kabur saat pemimpin tewas) | DONE |
| 58 | Dialog bercabang (`1`/`2`) | DONE (dialog desa) |
| 66 | Pohon skill & XP (`K`) | DONE |
| 70 | Jurnal misi & peta kasar (`J`) | DONE |
| 71 | Kompas & penanda tujuan dunia | DONE |
| 75 | Musik adaptif (eksplorasi/tempur/boss) | DONE (sintetis WebAudio) |
| 76 | Audio spasial 3D (panning, atenuasi, echo) | DONE (sintetis WebAudio) |

## Gelombang 2–7 (65 Modul)
- **Gelombang 2 (18 modul: 3–6, 8–10, 12–13, 15–17, 19–20, 23–26)**: BELUM.
- **Gelombang 3 (9 modul: 54, 56–57, 59–64)**: BELUM.
- **Gelombang 4 (7 modul: 65, 67–69, 72–74)**: BELUM.
- **Gelombang 5 (12 modul: 27–38)**: BELUM (butuh aset GLB eksternal / pekerjaan rigging besar).
- **Gelombang 6 (15 modul: 18, 39–52)**: BELUM.
- **Gelombang 7 (4 modul: 77–80)**: BELUM.

## Hasil Uji Otomatis Tahap 4C (Headless Chrome SwiftShader, `file://`)
- Bundel dibangun ulang dengan `python tools/build.py`: **51 modul lokal**, `1663.9 KB`.
- Cek `Math.random()` di `js/world/`: **0 temuan**; `THREE.RingGeometry` di luar vendor: **0 temuan**.
- Test suite headless Tahap 4C (`67/67 PASS, 0 FAIL, 0 runtime errors`) via Chrome CDP (`tests_tahap4c.py`):
  - Regresi inti & kelengkapan: `init_menu`, `begin_session`, `zero_stub_missions_available` (`stubs=0`), `mission_targets_all_33_finite`, `journal_map_lv33_rendered` (`red=357,blue=184`), `reg_roll_middle_iframes`, `reg_sky_no_passive_regen`, `reg_save_v1_to_v2` (`ver=2,from=1`), `reg_boss_1_to_22_defeat` (`ok=22/22`).
  - Raja & misi Lv.23–33: seluruh 11 level lolos `mission_lv{23..33}_chain_unlocks_boss`, `boss_lv{23..33}_spawn`, `boss_lv{23..33}_mechanic`, `boss_lv{23..33}_phase_transition` (termasuk fase 3 Raja Terakhir Lv.33: 2 ring + 3 pilar + 5 proyektil), `boss_lv33_save_load_midfight` (`ver=2,lv=33,ph=2,hp=681/681,mc=3/3`), `boss_lv{23..33}_defeat`, `total_all_33_bosses_defeated` (`count=33`).
  - `zero_runtime_errors` (`0`).

## Hasil Uji Otomatis Tahap 4B (Headless Chrome SwiftShader, `file://`)
- Bundel saat checkpoint Tahap 4B: **51 modul lokal**, `1612.7 KB`.
- Test suite headless Tahap 4B (`66/66 PASS, 0 FAIL, 0 runtime errors`) via Chrome CDP (`tests_tahap4b.py`):
  - Regresi inti: `init_menu`, `begin_session`, `mission_targets_all_33_finite`, `journal_map_lv22_rendered` (`red=348,blue=188`), `reg_roll_middle_iframes`, `reg_sky_no_passive_regen`, `reg_save_v1_to_v2` (`ver=2,from=1`), `reg_boss_1_to_11_defeat` (`ok=11/11`).
  - Raja & misi Lv.12–22: seluruh 11 level lolos `mission_lv{12..22}_chain_unlocks_boss`, `boss_lv{12..22}_spawn`, `boss_lv{12..22}_mechanic`, `boss_lv{12..22}_phase_transition` (termasuk fase 3 Lv.22: 2 ring + 4 proyektil), `boss_lv22_save_load_midfight` (`ver=2,lv=22,ph=2,hp=487/487,mc=3/3`), `boss_lv{12..22}_defeat` (Lv.22 membuka Lv.23), `total_act1_act2_bosses_defeated` (`count=22`).
  - `zero_runtime_errors` (`0`).

## Hasil Uji Otomatis Tahap 4A (Headless Chrome SwiftShader, `file://`)
- Bundel saat checkpoint Tahap 4A: **51 modul lokal**, `1563.5 KB`.
- Test suite headless Tahap 4A (`43/43 PASS, 0 FAIL, 0 runtime errors`) via Chrome CDP (`tests_tahap4a.py`):
  - Regresi inti Tahap 1–3: `init_menu`, `begin_session`, `reg_roll_middle_iframes`, `reg_sky_no_passive_regen`, `reg_mission_m1_flow`, `reg_save_v1_to_v2` (`ver=2,from=1`), `reg_boss_1_to_5_defeat` (`ok=5/5`).
  - Koordinat & gambar peta misi: `mission_targets_all_33_finite`, `journal_map_canvas_rendered` (`diff=3245,redPx=352,goldPx=148,bluePx=186`), `journal_map_lv11_rendered` (`redPx=350,bluePx=188`).
  - Raja & misi Lv.6–11: `mission_lv{6..11}_chain_unlocks_boss`, `boss_lv{6..11}_spawn`, `boss_lv{6..11}_mechanic`, `boss_lv{6..11}_phase_transition` (termasuk fase 3 Lv.11 + gelombang ring ganda), `boss_lv11_save_load_midfight` (`ver=2,lv=11,ph=2,hp=268/268,mc=3/3`), `boss_lv{6..11}_defeat` (Lv.11 membuka Lv.12), `total_act1_act2_bosses_defeated` / `total_act1_bosses_defeated` (`count=11`).
  - `zero_runtime_errors` (`0`).
- **Catatan uji Tahap 3 sebelumnya**: `26/26 PASS, 0 FAIL, 0 runtime errors` (`1531.9 KB`). Pada Tahap 4A ini dijalankan ulang regresi ringkas inti di atas bersama seluruh uji Lv.6–11; uji penuh 26 kasus lama tidak diulang satu per satu (tetapi tidak ada logika Tahap 1–2 yang diubah).
- **Bug nyata yang ditemukan & diperbaiki pada Tahap 4A:**
  1. `config/levels.js` menyimpan `hub`/`arena` sebagai `{ x, z }`, sedangkan `journalPanel.js`, `missionSystem.js`, `config/missions.js`, `bossSystem.js`, dan `game.js` membacanya sebagai `[0]/[1]` → menghasilkan `NaN`, membuat **gambar peta di Jurnal Misi (`Peta Area`) kosong**, kompas/`worldMark` fallback rusak, dan teleport/summon boss menuju `NaN`. Diperbaiki dengan pembaca koordinat aman + auto-scale peta area di `journalPanel.js`.
  2. `missionSystem._checkComplete` sebelumnya memilih `availableMissions()[0]` bila misi sebelumnya belum selesai, sehingga bisa melompat balik ke `m1_1` saat menguji/membuka level lanjut. Diperbaiki agar memprioritaskan `getMissionsForLevel(m.level + 1)` dulu sebelum fallback.
- **Bug nyata yang ditemukan & diperbaiki selama pengujian Tahap 3:**
  1. `THREE.RingGeometry` tidak ada di preamble vendor tree-shaken → diganti `BufferGeometry` annulus di `bossSystem.js`.
  2. `CombatEffects.onHit`/`onBlock` gagal bila `point` kosong → ditambah fallback posisi korban.
  3. `missionSystem.onEvent('defeatBoss')` sebelumnya hanya mencatat `defeatedBosses` bila misi aktif cocok → diperbaiki agar selalu mencatat.
  4. `bossSystem.spawnBoss` sebelumnya memulangkan jasad boss lama saat replay → diperbaiki agar menghapus jasad lama dulu.
