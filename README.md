# THE CANON OF HYTACER (v1.2.0)

Game combat 3D di browser (Three.js r160, ES Modules) berlatar Frost Valley, planet Hytacer, Galaksi Deveron. Kamu bermain sebagai Lucan "The King".

## Menjalankan
**Cara termudah:** klik dua kali `index.html` (dibuka langsung dari folder, tanpa server). Game memakai bundel siap pakai `dist/game.bundle.js`.

Opsional, lewat server lokal: `./start-server.sh` / `start-server.bat`, atau `python -m http.server 8080` lalu buka `http://localhost:8080`.

## Membangun ulang bundel
- Jika Node.js tersedia: `./build.sh` atau `build.bat` (memakai `npx esbuild`).
- Tanpa Node.js (Python 3): `python tools/build.py` (membundel modul lokal dengan `tools/vendor_preamble.js`).

## Fitur Baru (v1.2.0 — Tahap 1, 2, 3, Gelombang 1)
- **Mode guling menghindar**: `Q` saat diam = lompat mundur, `Q` saat bergerak = guling bahu, `Shift+Q` = guling panjang. I-frame hanya di tengah (±60% durasi), biaya beruntun naik, cooldown singkat setelah 2 guling, perfect roll (slow-mo + pulih stamina + isi meter Langit), roll attack cancel. Serangan `grab` tidak bisa dihindari guling.
- **Kombo massal**: otomatis beralih ke tebasan melingkar (`sweep`) bila ≥ 3 musuh dalam jangkauan. Rantai 3–5 hit dengan finisher berbeda (putar, tusukan tembus, hantaman bumi). Meter kombo, kill chain bonus XP, auto target-switch, dan giliran menyerang musuh (maks 2 serigala / 3 humanoid).
- **Serangan Langit (`F`)**: meter terisi lewat kombo bersih, perfect roll, parry, dan bunuh musuh kuat (tanpa regen pasif). Cooldown 90 detik, 1× per fase boss. Melompat ±10 m, melayang slow-mo, reticle tanah, hantaman area besar, boss tidak mati instan (maks 28% HP maks per hantaman), lelah sejenak setelah mendarat.
- **Sistem misi, jurnal (`J`), kompas, & peta kasar**: misi berbasis data (`config/missions.js`), 8 tipe objective, pembukaan 33 level berurutan, petunjuk identitas Lucan (PROPOSAL), dukungan ulang level.
- **Kerangka 33 level & 33 raja**: `config/levels.js`, `config/bosses.js`, `js/combat/bossSystem.js`. Raja level 1–5 ditulis detail (fase, telegraf merah tak terblokir, poise bar, arena ring, batas minion, AI anti-pengulangan). Level 6–33 tersedia sebagai kerangka template.
- **Pohon skill (`K`) & XP**, **dialog bercabang (`1`/`2`)**, **hit zone (kepala/torso/kaki)**, **moral musuh kabur saat pemimpin gugur**, **musik adaptif & audio spasial 3D**.
- **Save schema v2** dengan migrasi otomatis dari save v1.

## Kontrol (dapat diubah di menu Pengaturan / Kontrol)
| Aksi | Tombol |
|---|---|
| Gerak | W A S D |
| Lari / Guling panjang | Shift |
| Lompat | Spasi |
| Serangan ringan / Kombo | Klik kiri |
| Serangan berat | R |
| Blok (parry tepat sebelum kena) | Klik kanan |
| Guling / Dodge | Q |
| Serangan Langit | F |
| Jurnal Misi / Peta / 33 Level | J |
| Pohon Skill | K |
| Lock-on | Tab |
| Interaksi (opsi dialog `1`/`2`) | E |
| Panel Debug & Penyetelan | F3 |
| Pause | Esc |

## Dokumentasi
- `documentation/architecture.md`
- `documentation/canon-reference.md` (CANON / INFERENCE / PROPOSAL)
- `documentation/module-status.md`
- `documentation/known-limitations.md`

## Catatan jujur
Visual prosedural, bukan aset profesional; diuji pada software rendering headless (SwiftShader). Lihat `documentation/module-status.md` dan `documentation/known-limitations.md`.
