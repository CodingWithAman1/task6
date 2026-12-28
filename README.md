# Reel Archive

Single-page film catalog showcase that generates reproducible movies, series, reviews, likes, and playable cinema trailers directly on the server.

## Run locally

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3000`.

For frontend development with hot reload, run `npm start` in one terminal and `npm run dev` in another (Vite proxies `/api` and `/scenes` to port 3000).

## How it works

- **Server-side seeded generation** (`server/rng.js`, `server/generator.js`): Seeds are parsed as 64-bit `BigInt` values and mixed with SplitMix64 + Mulberry32. Each record derives separate sub-seeds for core metadata, trailer blueprint, likes, and individual reviews — so tweaking likes or reviews never alters titles, cast, genres, or trailers.
- **Zero hardcoded locales** (`data/locales/*.json`): Languages, UI strings, genres, title templates, review sentences, certificates, and trailer copy are loaded dynamically from JSON files in `data/locales/`. Drop in a new JSON file and it shows up in the language selector automatically.
- **Faker integration**: `@faker-js/faker` handles localized personal names (actors, directors, reviewers) seeded per record.
- **Playable trailers** (`server/trailerBlueprint.js`, `src/trailerRenderer.js`, `src/audioEngine.js`): The server composes a deterministic timeline (shots, Ken Burns camera motion, color grade, atmospheric weather/particles, transitions, kinetic typography, and musical score/SFX). The browser renders the trailer live on `<canvas>` with synchronized Web Audio synthesis.
- **MP4 & ZIP export** (`server/audioSynth.js`, `server/videoExport.js`): Export individual trailers as H.264/AAC `.mp4` files or pack the current Table View page into a `.zip` archive via `ffmpeg-static` and `archiver`.

## Extending content

- **Add a language**: Add a JSON file to `data/locales/` matching the structure of `en_US.json` (plus register its `@faker-js/faker` pack in `server/generator.js` if needed).
- **Add scenes**: Put 16:9 images into `public/scenes/` and list them with mood tags in `data/scenes.json`.
