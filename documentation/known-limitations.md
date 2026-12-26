# Keterbatasan yang Diketahui

- Visual seluruhnya prosedural dari primitif geometri (tanpa model/tekstur GLB profesional). Modul 27–38 (karakter & visual tingkat lanjut) belum dikerjakan.
- Diuji hanya di Chromium headless dengan software GL (SwiftShader). Performa dan tampilan di GPU nyata, Firefox, Safari, dan perangkat seluler belum diuji.
- Di lingkungan pengerjaan sesi ini `node`/`esbuild` tidak terpasang, sehingga bundel `dist/game.bundle.js` dibangun dengan bundler Python mandiri `tools/build.py` (memakai `tools/vendor_preamble.js` dari bundel r160 sebelumnya). `build.sh` dan `build.bat` tetap dipertahankan untuk pengguna yang memiliki Node.js + esbuild.
- Karena `tools/vendor_preamble.js` berasal dari hasil tree-shake esbuild sebelumnya, kelas Three.js yang tidak pernah dipakai di v1.0.0 (seperti `RingGeometry`) tidak tersedia di preamble; cincin arena boss dibangun dengan `BufferGeometry` standar.
- `index.html` memuat `dist/game.bundle.js` (skrip biasa) agar bisa dibuka langsung lewat `file://`. Di `file://`, `assets/manifest.json`/GLB tidak dimuat (fetch tidak didukung) dan penyimpanan IndexedDB bergantung kebijakan browser.
- **Raja & level 1–33 (Babak I–III)**: seluruh 33 level dan 33 raja kini sudah dirancang detail (`authored: true`, 0 stub mission) dan diuji logika spawn/mekanik khas/transisi fase/save-load/kalah di Chrome headless. Keseimbangan angka HP/damage/interval mekanik untuk pertarungan panjang oleh pemain manusia tetap memerlukan playtest manual.
- **Gambar ilustrasi misi (PNG/JPG/WebP)**: belum ada berkas gambar eksternal di folder `assets/` (seluruh subfolder `assets/*` hanya berisi `.gitkeep`), dan tab Misi tidak memuat tag `<img>`. Visual "gambar" di Jurnal Misi saat ini hanya berupa peta prosedural Canvas 2D di tab **Peta Area** (yang sebelumnya kosong karena bug koordinat `lv.hub[0]`/`lv.arena[0]`, kini sudah diperbaiki).
- **Save/load di tengah pertarungan boss (uji headless)**: diverifikasi lewat `saves.save` → `saves.load` → `boss.restore` tanpa menjalankan ulang preload chunk penuh (`loadState` penuh memerlukan waktu lebih lama di software GL SwiftShader).
- **Skala & bioma visual lokal**: meski koordinat hub/arena seluruh level 1–33 berada di wilayah masing-masing, lingkungan 3D lokal untuk gua es/tambang/kuil/rawa/pelabuhan/kapal/kastil/lembah api/istana/puncak masih memakai generator terrain & struktur prosedural Frost Valley yang sama (belum ada arsitektur khusus per distrik / aset GLB).
- **Gelombang 2–7** (modul 3–6, 8–10, 12–13, 15–20, 23–52, 54, 56–57, 59–65, 67–69, 72–74, 77–80) belum dikerjakan pada checkpoint ini.
- Audio spasial 3D (#76) dan musik adaptif (#75) disintesis dengan WebAudio (belum memakai rekaman suara nyata / modul 77).
- Uji visual interaktif manual oleh manusia (rasa guling, framing kamera Serangan Langit, irama tempur dengan mouse/keyboard nyata) tetap disarankan.
- Dunia berhingga (±300 km × ±240 km), bukan seluruh planet.
