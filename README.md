# RIMBA — Sniper Hunter 3D

[![Play Web](https://img.shields.io/badge/Main_di_Browser-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://sniper-hunter-game.vercel.app)
[![Download APK](https://img.shields.io/badge/Download_APK-Android-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/AbdullahAl-Hakim/Sniper-Hunter-Game/releases/latest/download/rimba-sniper-hunter.apk)
[![Build Android APK](https://img.shields.io/github/actions/workflow/status/AbdullahAl-Hakim/Sniper-Hunter-Game/android-apk.yml?style=for-the-badge&label=Android%20APK%20CI)](https://github.com/AbdullahAl-Hakim/Sniper-Hunter-Game/actions)

Game berburu sniper 3D berbasis **React + Vite + TypeScript + Three.js** dengan simulasi balistik realistis, kamera peluru (*bullet cam*), kustomisasi senapan 3D, serta dukungan **Android APK** melalui **Capacitor**.

---

## Mainkan / Unduh

- **Main di Browser:** [sniper-hunter-game.vercel.app](https://sniper-hunter-game.vercel.app)
- **Download APK Android (Terbaru):** [rimba-sniper-hunter.apk](https://github.com/AbdullahAl-Hakim/Sniper-Hunter-Game/releases/latest/download/rimba-sniper-hunter.apk)
- **Semua Rilis:** [GitHub Releases](https://github.com/AbdullahAl-Hakim/Sniper-Hunter-Game/releases)

> File APK di GitHub Releases otomatis di-build dan diperbarui setiap kali ada push ke branch `main` melalui GitHub Actions.

---

## Fitur Utama

- **Balistik Realistis & Bullet Cam** — Perhitungan gravitasi, hambatan udara (*drag*), arah & kecepatan angin, pengaturan *zeroing* jarak, stabilisasi napas, serta kamera peluru sinematik saat mengenai target.
- **4 Mode Permainan** — **Berburu Bebas** (*Hunt*), **Misi** (*Mission*), **Lapangan Latihan** (*Practice*), dan **Sandbox** (dilengkapi Admin Panel via `F2`).
- **3 Wilayah 3D** — **Lembah Rimba**, **Puncak Salju**, dan **Sabana Senja** lengkap dengan satwa 3D (*deer*, *wolf*, *bear*).
- **Workshop / Armory 3D** — Pilihan 3 kaliber senapan (`.243`, `.308`, `.338`) dengan kustomisasi *attachment*:
  - **Muzzle:** Suppressor, Muzzle Brake
  - **Optic:** Standard, Long-Range, Thermal
  - **Underbarrel:** Bipod
  - **Magazine:** Standard, Extended
- **Dukungan Android** — Dibungkus dengan Capacitor dalam mode *landscape* layar penuh (*immersive mode*) dan kontrol sentuh.

---

## Kontrol (Desktop)

| Input | Fungsi |
| :--- | :--- |
| `W` `A` `S` `D` | Bergerak |
| `Mouse` | Membidik / mengarahkan kamera |
| `Klik Kiri` | Tembak |
| `Klik Kanan` / `F` | Buka / tutup scope |
| `Scroll Mouse` | Zoom scope |
| `Shift` | Tahan napas (saat scope) / lari |
| `Q` / `E` | Turunkan / naikkan *zeroing* jarak |
| `R` | Reload peluru |
| `C` / `Ctrl` | Jongkok (*crouch*) |
| `Z` | Tiarap (*prone*) |
| `Space` | Lompat / lewati *bullet cam* |
| `V` | Ganti kamera |
| `G` | Toggle angin (mode latihan) |
| `Esc` / `P` | Jeda (*pause*) |

---

## Tech Stack

- **Frontend & UI:** React 19, TypeScript, Tailwind CSS v4, Vite 7
- **3D Engine:** Three.js
- **Mobile Packaging:** Capacitor 9 (Android)
- **CI/CD:** GitHub Actions (auto-build & auto-release APK)

---

## Pengembangan Lokal

```bash
# Install dependensi
npm install

# Jalankan dev server
npm run dev

# Build versi web (dist/)
npm run build

# Build & sinkronisasi aset ke project Android Capacitor
npm run android:sync
```
