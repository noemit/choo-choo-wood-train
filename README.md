# 🚂 Choo-Choo Wood Train Set

A 3D BRIO-style wooden train set PWA built for a 3-year-old using **[Blood](https://github.com/anomalyco/blood)** (compiled to WebAssembly) and **[Bloodshot](https://github.com/anomalyco/bloodshot)** (procedural 3D modeling, OpenPBR materials, GLB export, and path-traced renders).

**Live:** https://choo-choo-wood-train.vercel.app

## Features
- **Tap anywhere** to expand the wooden track toward your finger, or tap an existing piece to remove it.
- **START / STOP / CHOO!** big toddler-friendly controls with synthesized wooden train whistle, gentle chugga-chugga, and wooden block clacks.
- **Golden-Ratio World Composition ($\varphi \approx 1.618$)** computed in Blood WASM: bridges at $1/\varphi$ & $1/\varphi^2$ of track length, station houses at golden-section focal points, and Vogel golden-angle phyllotaxis pine groves.
- **✨ Mom's Crazy Mode**: generates a brand-new random winding closed loop and directs an algorithmic live cinematic journey (Cab Ride, Side Drone, Trackside Railfan Pass-By, Hero Crane Orbit, Caboose Chase, and Reverse Nose Glide).
- **iPad Mini & Offline PWA**: standalone home-screen app with offline Service Worker caching.

## Layout
- `train_engine/` — Blood 0.0.28 game engine compiled to `web/train_engine.wasm`
- `assets_src/wood_train.blood` — Bloodshot 3D wooden toy models & hero diorama source
- `web/` — Static 3D Three.js + WASM PWA (`./play.sh` to run locally)
