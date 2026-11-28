# Skyfall Quarry

A two-sided 2D voxel sandbox built for make.fun's **Make Minecraft (with a twist!)** bounty,
written in Freebuff, one file at a time, in this repository.

You are a small sky-miner on a narrow scrap of ground. Three teal **earth-gems** are buried
below. Three violet **sky-gems** hang from the underside of an island directly overhead, high
enough that no jump can reach them. The only way up is to reverse gravity with **F**, land on
the ceiling island, and work upside down. The run ends only when all six gems are home.

## The twist

Gravity is a property of the miner, not a fixed world rule:

- Pressing **F** flips the miner's gravity between down and up. A surge carries them to the
  opposite surface; a two-second cooldown stops constant flickering.
- While flipped, the miner walks on skygrass ceilings, falls upward into open sky, and can
  only reach the sky-gems embedded in the island's underside.
- The island's **sky shrine** (at x=44) becomes the return point once touched, so later falls
  do not send the miner all the way home. The ground shrine works the same way when upright.
- Loose **sand** obeys whichever way gravity currently points, falling down normally and
  rushing upward when the miner is flipped.
- Three hearts. Lava and the open sky above the island cost one. Losing the last heart ends
  the run. A shrine restores position, not hearts.
- The six-gem win condition is deliberately split across both directions: three cannot be
  reached without flipping, and the sky-gems cannot be reached from the ground.

## Controls

| Input | Action |
| --- | --- |
| **A / D** or **← / →** | Walk |
| **W**, **Space** or **↑** | Jump (opposite direction while flipped) |
| **F** | Reverse gravity (2 s cooldown) |
| **Left mouse hold** | Mine the aimed block |
| **Right mouse hold** | Place the selected block |
| **1–4** | Choose dirt, sand, stone or skygrass |
| **P / Esc** | Pause |
| **R** | Restart |
| **M** | Mute |

On a coarse-pointer phone, an on-screen **FLIP GRAVITY** button appears. A touch tap mines a
block or places into empty air. The canvas keeps its 16:9 render box centered, so pointer
coordinates stay accurate in portrait and landscape.

## World and art

Everything is drawn in code on one 1280×720 canvas. No images, fonts, audio files, libraries
or network requests are used. The palette is deliberately cool stone and sky against warm
earth; the miner's brass helmet and lamp are the main warm accent underground. The world is
72×44 tiles, with the ground surface around row 14 and a hand-shaped ceiling island suspended
above it.

Sound is generated live with the Web Audio API: small clicks for mining and placing, a rising
two-note sweep for flips, chimes for gems and shrines, and a short win phrase.

## Files

```
game/index.html          page shell, canvas sizing, mobile flip button
game/src/config.js       dimensions, block ids/palette, movement, gem targets
game/src/random.js       deterministic xorshift RNG and tile hash
game/src/world.js        terrain, ceiling island, gem beds, lava, caves, digging
game/src/player.js       gravity-aware movement, collision, reach, void/lava checks
game/src/game.js         run state, hearts, checkpoints, flips, particles, camera
game/src/input.js        keyboard, mouse, touch, one-shot press queue
game/src/audio.js        original Web Audio bleeps
game/src/render.js       world, miner, gems, HUD, title, pause, loss and win art
game/src/shots.js        deterministic scenes for the four submitted screenshots
game/src/main.js         boot, fixed-step loop, menus, storage, screenshot staging
serve.ts                 dependency-free static server for local play
main.ts                  copies game/ and screenshots/, writes the dossier
shots.json              the query used for each screenshot
screenshots/             four real 1280×720 renders
vendor/makefun-game.ts   make.fun's dossier library, unchanged
```

## Run and check

```sh
node serve.ts
# open http://localhost:8080

mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/dossier.json
```

Screenshot scenes are deterministic and share the same renderer as normal play:

```
?shot=start&seed=7   title card over the quarry
?shot=play&seed=7    miner underground, aimed at an earth-gem
?shot=flip&seed=7    miner standing on the ceiling island, gravity reversed
?shot=end&seed=7     six-gem victory card
```

The game is original: its name, block set, miner, shrine crystals, world shape, copy and sounds
were written for this entry. `vendor/makefun-game.ts` is the bounty's library and is untouched.
