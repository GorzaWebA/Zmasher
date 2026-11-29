<p align="center"><img src="docs/banner.svg" alt="Zmasher: Municipal Outbreak Procedure. A printed city plan with a river, an outbreak marked in red and shelter symbols in blue." width="100%"></p>

**[Play it in the browser](https://gorzaweba.github.io/Zmasher/)**. Desktop or phone, no install, works offline once loaded.

You are the duty officer for a county civil-defence office in 1983. A case has been confirmed on a street you can name. You have one allocation, a printed plan of the town, and until the siren sounds to decide where the shelters go, who guards the doors and which bridge comes down. After that you watch. People take a while to believe it. Shelters fill. Somebody on Workhouse Alley doesn't make it. At dawn the office counts the living, not the shots fired.

<p align="center"><img src="docs/outbreak.gif" alt="An outbreak in Marrowgate at 4x speed: red hatching spreads along streets while people fill blue-marked shelters and a bomber run is ruled across the cases." width="720"></p>
<p align="center"><sub>Marrowgate at 4x. <a href="docs/outbreak.webm">Sharper WebM</a>.</sub></p>

<img src="docs/screens-desktop.jpg" alt="Desktop: planning Lisby-on-Wend, an outbreak in Marrowgate, and the after-action report for Tarnholm." width="100%">
<img src="docs/screens-phone.jpg" alt="Phone portrait: the first-night checklist, an early outbreak, call-ins landing, the report and the plan editor." width="100%">

## How to play

1. Open a case file. The red rings are the outbreak; the briefing says what else is coming and when.
2. Spend the allocation. Shelters go on buildings where people stand. Posts and the Long Watch go on roofs between the cases and the shelters.
3. Barricades and gates close streets. A charge on a bridge drops it.
4. Draw corridors to steer people, and hold points to keep them put.
5. Sound the siren. From then on you only have call-ins and the speed controls.
6. Put down every case, including the ones that arrive later, before dawn.
7. Read the report, go back to the plan, and move one thing. Last night is still there in pencil.

## Controls

| Action | Mouse and keyboard | Touch |
| --- | --- | --- |
| Pan, zoom | Drag, wheel. Arrow keys, `+` `-` | One-finger drag, pinch |
| Pick a tool | Click it in the tray, or its key (`1` to `9`, `C` corridor, `H` hold point) | Tap it in the tray |
| Place | Click the map; `Enter` confirms the preview | Tap the map |
| Inspect or remove | Click a placed symbol. `Delete` removes it | Tap, or long-press for the card |
| Undo, redo | `Ctrl+Z`, `Ctrl+Shift+Z` or `Ctrl+Y` | Arrow buttons beside the siren |
| Sound the siren | The siren button, or `Enter` twice | Siren button |
| Call-ins | `Q` `W` `E` `R` `T` `Y`, then click or drag on the map | Tap the call-in, then tap or drag |
| Speed | `Space` pauses, `,` and `.` step through 0.5x, 1x, 2x, 4x | Speed strip |
| Restart the run, back to the plan | `Shift+R` (twice once the night is under way), `P` | Allocation board buttons |
| Binder (menu) | `Esc` | Binder tab |

## What is in it

**Six towns in a campaign**, each with its own layout and its own problem: Tarnholm, a market town split by the Tarn; Lisby-on-Wend, its old town inside a bend of the river; Kesby Junction, where two railway lines cross; Marrowgate on the docks; Rookhythe Heights on a hill where two rivers meet; and Greater Wendmouth, which has all of it and 1,420 people. Containing a town earns requisition points for permanent improvements and opens its rule changes.

**Nine things to build and six to call in.** Shelters, Wardens' Posts, the Long Watch (a sniper on a roof), the Hotbox (a turret), Mortar Sections, Mine Strips, Charges (C4, for bridges), Barricades and Gates. The call-ins are a bomber run, a helicopter gunship, paratroopers, a missile, gas and an armoured car: Low Pass, Rotor Six, Drop Squad, Lance, Grey Blanket and Tin Can.

**Crowds that behave like crowds.** Up to about 1,500 people and cases move at once. People head for the nearest shelter with room by the route with the fewest cases on it, take a while to believe the siren, tire when they run, and, with nowhere to go, run only from what they can see. Shelters hold what their building holds, from 58 people in a corner shop to 160 in a church hall, and they're known by their building: St Bride's Church, or 14 Weaver Street.

**Any town at all.** Type a name and get a plan drawn from it, the same plan for everyone who types the same name. Streets come from tensor-field streamlines with rivers, bridges, an old town in the bend and a ring road where one would be. There is an optional OpenStreetMap import for real streets; if it does not answer, the game draws a town from the name instead.

**Last night in pencil.** Go back to the plan after a run and the sheet still carries the night before: a light cross where each person was infected, a heavy cross on every shelter or gate that fell, and the break point ringed with its time. You redraw the plan over the evidence.

**One standard for the county.** Contain a town and it passes. Keep 98 in 100 alive and it's Adequate. Keep 99 in 100 with a third of the town under a roof and the office commends you. The report tells you what was short, and why each number is what it is lives in `notes/tuning.md`.

**A plan editor** for drawing your own streets, rivers and parks, placing outbreak sites, and sharing the result as a link.

Also: a first-night checklist on Tarnholm that only ticks what you actually did, seven rule changes (Scattered, Rotten timber, Swarm, Deaf town, Blackout, Sprinters, Rush hour), twelve records to earn, local best scores per town, save codes you can copy to another browser, hot-seat play for 2 officers on one screen, undo and redo for every placement, a report with a scrubbable timeline of the night, English, Polish and German, a colour-blind palette, reduced motion, interface scale, and synthesised sound with no audio files.

How it got here is in the open: three rounds of hostile review in `notes/critique-round-*.md` and `notes/critique-final.md`, the notes that weren't taken in DESIGN.md section 12, and which numbers were measured and which were judged in `notes/tuning.md`. Nobody but the author has played it yet.

### Left out on purpose

- **Online co-op.** Two officers share one screen and pass it with `Tab`. A netcode layer would have been the least tested part of the game, so it isn't here.
- **Real cities by default.** The campaign uses generated towns so that every balance number in `notes/balance.txt` refers to a map that never changes. Real streets are an option, not the default.
- **Unit levelling and loot.** Requisition buys a handful of permanent changes to the office. There is nothing to grind.
- **Anything taken from the original.** No art, sound, names, maps or text. The look is a 1980s civil-defence binder instead.

## Run it locally

Any static server works. With Node 18 or later:

```sh
npm start            # serves the repo at http://localhost:8123/Zmasher/
npm test             # simulation, map and save tests, then the design lint
npm run balance      # headless scripted plans on every town, writes notes/balance.txt
npm run balance -- rules 3   # what each rule change costs, writes notes/rules.txt
```

Add `?debug` to the URL for the console hooks the screenshot and balance scripts use. It has been tested in Chromium on desktop and on emulated phones; Firefox and Safari haven't been checked yet.

## Put it on GitHub Pages

1. Push the repository to GitHub.
2. In **Settings > Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`. `.github/workflows/pages.yml` runs the tests, copies only what the site needs into `_site`, and deploys it.
4. The game is then at `https://<user>.github.io/<repo>/`. All paths are relative, so it works from that subfolder, and the service worker caches it for offline play.

## Share a town

Open the plan editor from the binder, draw or generate a town, place outbreak sites, then **Share**. The link carries the whole map compressed in its `#map=` fragment, so nothing is uploaded and the link keeps working as long as the game does. The code next to it is the same thing without the address, for pasting into the editor on another device. A town made from a typed name needs no link at all: the same name always draws the same town.

## Where things are

```
index.html, manifest.webmanifest, sw.js   page, PWA manifest, offline cache
css/main.css                              every screen's paper, from DESIGN.md tokens
src/main.js                               app shell, screens, saves, debug hooks
src/sim/                                  fixed-step simulation: people, cases, units, call-ins, rule changes
src/map/                                  town generator, street names, grid, OpenStreetMap import, share codes
src/render/                               canvas renderer, camera, symbols, effects, palette
src/game/                                 campaign, session, autoplanner, records
src/ui/                                   cover, case files, planning HUD, report, editor, forms
src/audio/                                WebAudio synth voices and the motif
src/i18n/                                 English, Polish, German
tests/                                    node:test suites for the simulation, maps and saves
tools/                                    dev server, balance runs, screenshots, clip, banner, design lint, ship check
notes/                                    balance output, critiques, screenshots by round, ship check
docs/                                     README banner, screenshot strips, outbreak clip
dev/                                      map preview and OG image pages
DESIGN.md                                 palette, type, symbols, motion, sound, copy and naming rules
```

## Credits and legal

Zmasher is an independent homage to the mechanics of *Zombies Aren't Real* by Jogamedev. It is not affiliated with or endorsed by Jogamedev, and no assets, names, maps or text were taken from that game.

Real-street maps, when you ask for them, come from OpenStreetMap: © OpenStreetMap contributors, available under the Open Database Licence. The game shows the attribution on the plan whenever those streets are on screen.

Fonts: Big Shoulders Stencil Display, Overpass and Courier Prime, all under the SIL Open Font Licence, self-hosted in `assets/fonts` with their licences in `assets/fonts/licenses`.

Code under the MIT licence; see `LICENSE`.

This game was built with Claude Code.
