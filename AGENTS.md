# Working on Fayfa Rush

ابدأ من جذر المشروع. شغّل `npm ci` ثم `npm start`، وعدّل الملفات في `src/`. اختبر التغيير بالعربي والإنجليزي، ثم شغّل `npm test` و`npm run build`. دليل الملفات أدناه يوضح مكان كل ميزة.

This guide applies to the whole repository. Start by checking the working tree and the relevant tests in `test.mjs`. Keep unrelated edits intact. Use Node.js 22 or newer and run commands from the repository root.

## Run and verify

| Command | Result |
| --- | --- |
| `npm ci` | Install the versions in the lockfile after cloning or changing dependencies. |
| `npm start` | Build the game and serve it locally. Open the URL printed in the terminal. |
| `npm run dev` | Build `site-debug/` once. Serve it and inspect `window.trails` in the open world or `window.game` in the race. |
| `npm test` | Run both Node test files: `test.mjs` for the race, `world.test.mjs` for the open world. |
| `npm run build` | Produce the `site/` folder and the offline page `Fayfa Trails.html`. |
| `npm run build:race` | Produce the race alone as `Fayfa Rush.html`. |

With `npm start` running, save changes under `src/` or `assets/` and refresh the page to rebuild. Rebuild manually for offline tests. Both generated HTML files are disposable. Release builds omit `window.game` and `window.trails`. If a changed default appears to have no effect, try a fresh browser profile because saved settings can override it.

## Find the right file

### Open world

The shell, the open world and the race are three separate bundles. `packs.mjs` loads their assets. All paths are relative to `src/`.

| Change | Starting point |
| --- | --- |
| Start screen, menus, HUD, map panel | `app.html`, `app.css` and `app.mjs`. Text is in `world/words.mjs`. |
| Coordinates and landmarks | `world/geo.mjs`. Keep the trust label honest. |
| Relief, benches beside roads, yards | `world/ground.mjs` for heights, `world/terrain.mjs` for drawing. |
| Roads and routing | `world/network.mjs`, `world/roadView.mjs`, `world/roadside.mjs`, `world/street.mjs`. |
| Houses, plants, market | `world/houses.mjs`, `world/plants.mjs`, `world/bazaarPlan.mjs` for the plan and `world/market.mjs` for the models. |
| Driving, walking, cameras | `world/vehicle.mjs`, `world/walker.mjs`, `world/play.mjs`, fixed at 120 Hz. |
| Input, saving, quality | `world/controls.mjs`, `world/save.mjs`, `world/quality.mjs`. |

`world.test.mjs` fails when soil, paving, a house or a wall reaches into any carriageway. Run it after every change to the ground, the roads or the market.

### Race

All paths in this table are relative to `src/`.

| Change | Starting point |
| --- | --- |
| Race flow, controls, camera | `main.mjs` connects input, simulation, the HUD and rendering. `handset.mjs` maps touch coordinates and orientation. |
| Handling, opponents, gearing | `race.mjs` contains `Race.drive` and `transmission`. Preserve the 120 Hz simulation step in `main.mjs`. Speeds are in metres per second until displayed. |
| Road and terrain | `track.mjs` defines the centreline, bends and checkpoints. Use `route(d, x, dir)` for race-relative positions in either direction. `highway.mjs` builds the road and `land.mjs` places the landscape. |
| Cars and garage | `auto.mjs` defines paints and assembles cars. See `bodywork.mjs`, `livery.mjs`, `rims.mjs` and `garage.mjs` for specific features. |
| Menu and HUD | `ui.html` provides the markup, `ui.css` the layout and `ui.mjs` the labels, settings and HUD updates. Keep Arabic first on a fresh install and maintain English support. |
| Rendering and weather | `light.mjs` defines skies and the rendering pipeline. `water.mjs`, `tarmac.mjs`, `mirror.mjs` and `spray.mjs` link wet pavement to tyre contact, reflections and spray. |
| Sound and capture | `audio-entry.mjs` handles browser activation. `sound.mjs` mixes samples from `waves.mjs`. `cinema.mjs` handles replay, `clips.mjs` records the game and `webm.mjs` finalizes recordings. |

For a first change, adjust an existing hex value in `paints` in `src/auto.mjs`. Rebuild, select that paint in the garage and start a race. When adding a new colour, append its Arabic name to `colors` and update `optCounts.paint` in `src/ui.mjs`. Preserve existing indices so saved choices still work.

The prepared terrain is included. When changing the road alignment or terrain generator, run `node terrain/sculpt.mjs` and then `node terrain/stats.mjs`. Review the regenerated `assets/terrain/relief.bin` and check the road in both directions.

## Before handing off

- Add a focused regression test for changed behaviour where practical. Run `npm test` and `npm run build`. Node tests do not exercise the GPU or browser audio.
- Open the rebuilt game and check the affected feature in a race. Inspect the console for startup and shader errors. For graphics changes, compare the same camera and weather on desktop and touch settings.
- For interface changes, switch languages, inspect RTL labels and numbers, and check the HUD while steering and accelerating together. Cover portrait rotation, landscape and iPad desktop mode. Keep touch controls hidden on desktop.
- For sound changes, check automatic playback where allowed, a first tap on empty space where required, and saved mute. For recording changes, check playback of the exported clip.
- Review the diff and staged paths. Keep credentials, personal files, conversations, prompts, recordings, generated builds and `node_modules/` out of commits. Preserve licence notices and update `assets/ACKNOWLEDGMENTS.md` and `src/credits.mjs` when attribution changes.
- Summarize changed files, commands run, results and anything left unverified. Distinguish simulated devices from physical hardware.
