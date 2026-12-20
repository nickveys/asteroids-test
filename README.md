# Asteroids

A small asteroids-style arcade game built with Phaser 4, TypeScript, and Vite.
Sprites use free art packs from itch.io (see [ATTRIBUTION.md](ATTRIBUTION.md)
for licences and credit); sound is synthesized with WebAudio, so there are no
audio files to ship.

## Run it

```sh
mise install       # Install Node
npm install
npm run dev        # Vite dev server with hot reload
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
npm test           # Vitest unit tests for the pure game rules
npm run typecheck  # tsc --noEmit
```

## How to play

| Key | Action |
| --- | --- |
| ← → or A / D | Rotate ship |
| ↑ or W | Thrust |
| Space | Fire |
| P | Pause |
| M | Mute |

Asteroids split into smaller, faster pieces. Clear a wave for a bonus; UFOs
appear from level 2 and shoot back. Power-ups (shield, extra life, rapid fire)
occasionally drop from destroyed asteroids. The world wraps around — fly off
one edge and you re-enter on the other.

Your top 5 scores are kept in `localStorage`. Name entry appears when a run
qualifies for the table.

## Easter eggs

The game hides a few cosmetic secrets (the details are left as a hunt, but
hints are fair game: the Konami code, googly-eyed asteroids, and a score
of 1337 are all worth investigating).

## Project layout

```
src/
  main.ts            Phaser game configuration (960×720, FIT scaling)
  audio.ts           WebAudio one-shot synth (no audio files)
  eastereggs.ts      Pure Konami trigger matcher
  highscores.ts      localStorage top-5 scores
  game/
    constants.ts     Every tuning value, hierarchically grouped (WORLD, SHIP, …)
    rules.ts         Pure, unit-tested game rules (wrap, splitting, scoring)
    types.ts         Entity / state types
    vec.ts           2D vector helpers
  assets/            Trimmed PNGs and bitmap font from the free packs
  scenes/
    BootScene.ts     Preloads pack assets, builds remaining procedural textures
    TitleScene.ts    Attract screen
    GameScene.ts     Gameplay
    GameOverScene.ts Final score, name entry, high-score table

## Art assets

Ship (Frakassets, CC BY 4.0), UFO (Alenia Studios, CC BY 4.0), asteroids /
bullets / power-ups (reodesuxz), starfield and nebula backgrounds
(Northleaf Studio), and the Pocket Circuit font (nick080989). Full licence
terms and credit are in [ATTRIBUTION.md](ATTRIBUTION.md).
```

Gameplay tuning lives exclusively in `src/game/constants.ts`, organised into
nested objects (e.g. `ASTEROID.SIZES.large`, `AUDIO.SFX.LASER`) so related
values self-document. Scenes and rules reference those groups instead of
embedding magic numbers.