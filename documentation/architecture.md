# Arsitektur

Game browser 3D berbasis ES Modules + Three.js r160 (lokal di `js/vendor`, dipetakan lewat importmap di `index.html`).

## Alur
`main.js` → `game.js` (state machine: loading → menu → playing ↔ paused → dead) → `frame()` memanggil, berurutan: input, waktu/cuaca, world streaming, karakter/AI, combat, kamera, efek, HUD, render.

## Modul
- **core/**: engine (loop), renderer, scene, lighting, input (rebindable), assetLoader (manifest GLB opsional + tekstur prosedural).
- **world/**: `heightAt(x,z)` fungsi murni deterministik; chunk 64 m (32 segmen) distream di sekitar pemain; struktur pada grid 384 m (desa/benteng/menara); vegetasi InstancedMesh dengan RNG per-chunk bersemai. Tanpa `Math.random()` untuk elemen dunia. Perubahan pemain (musuh mati, prop hancur) disimpan di `world.mods[chunkKey]`.
- **Floating origin**: objek visual = posisi dunia − origin; fisika memakai koordinat dunia; rebase pada 1500 m.
- **character/**: rig hirarki Group dari primitif (humanoid, quadruped, werewolf), animasi prosedural berbasis keyframe pose, AI (agresif, hati-hati, flanker, dll).
- **combat/**: `Fighter` (state: idle, attack, block, parry, dodge, hit, dead), 6 fase serangan (anticipation, windup, execute, impact, follow-through, recovery), hit detection segmen senjata vs kapsul, reaksi terarah (flinch/stagger/recoil/knock/fall), hit-stop lewat `timeScale`, efek partikel + jejak senjata.
- **camera/**: orbit follow, lock-on (Tab), shake berbasis trauma.
- **systems/**: waktu (siang 20 menit), cuaca/salju GPU, audio WebAudio sintetis, interaksi (api unggun = istirahat + autosave), save (IndexedDB, fallback localStorage), performanceManager (preset low–ultra).
- **ui/**: menu utama, pause, pengaturan, kontrol, save/load, HUD, panel debug (F3).

## Penyimpanan
Save: IndexedDB. Pengaturan: `hytacer.settings.v1`. Kontrol: `hytacer.controls.v1`.
