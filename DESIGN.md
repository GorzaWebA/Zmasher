# Zmasher design rules

This file is the source of truth. If the game and this file disagree, one of them is a bug.

## 1. Concept and tone

**Zmasher is the outbreak binder of a municipal Civil Defence Office in 1983: a printed street plan, a fixed allocation, a typewriter, and one night to keep the city's people out of the streets the dead are walking.**

The player is not a hero. They are the duty officer at a desk with a map, a red pen and a phone line to the army. The game looks like the documents that officer would have: an offset-printed survey plan, forms with numbered sections, typed entries, rubber stamps. The voice is dry, procedural and short. Grim things are stated plainly. The humour, when it shows up, is the deadpan of someone who has filled in this form before.

What this rules out: neon, glow, glass, gradients, "gamer" chrome, cartoon zombies, rounded bubbly UI, heroic slogans.

"Zmasher" is the internal code name of the procedure (Form ZM-83). The full title on the cover is *Zmasher. Municipal Outbreak Procedure.*

## 2. Palette

Six colours, two semantic colours. Nothing else is allowed on screen except tints of these (opacity on paper).

| Token | Hex | Role | Why |
|---|---|---|---|
| `paper` | `#E9E2CF` | Background, street surface, panel fill | Aged survey paper. Warm so that ink black is not harsh on a phone at night. |
| `paper-2` | `#D8CFB7` | Built-up blocks, panel insets, disabled fill | One step darker, like the second pass of a cheap two-tone print. |
| `ink` | `#1D1B18` | Text, road casings, every unit symbol | Offset black is never pure black. All symbols are ink so units read as *your* marks on the plan. |
| `graphite` | `#6E685B` | Secondary text, hatching, inactive controls, grid | Pencil. Anything that is information but not a decision. |
| `water` | `#A9B7B5` | Rivers, harbours, lakes | A grey wash, not a blue. Water is terrain, not a signal, so it must not compete with the safe colour. |
| `marker` | `#EDBE3A` | Selection, placement preview, focus ring, "you can afford this" | A yellow highlighter dragged across the plan. Used sparingly so it always means "this, now". |
| `infection` (semantic) | `#C2321F` | Cases, infected streets, losses, defeat stamp | Vermilion overprint, the second ink on the plate. Only bad news is red. |
| `safe` (semantic) | `#1F4C97` | Shelters, sheltered counts, corridors, victory stamp | The blue of the international civil-defence triangle. Only protection is blue. |

Rules:
- Red never decorates. If something is red, something is wrong at that spot.
- Blue never decorates. If something is blue, people are safer there.
- Infection and safe also differ in **pattern**: infection is always diagonal hatching or a solid dot, safe is always a triangle or a solid blue rule. Colour is never the only channel.
- Colour-blind palette (setting): infection becomes `#D55E00`, safe becomes `#0072B2`, marker becomes `#F0E442` (Okabe-Ito values). Patterns stay the same.
- No gradients anywhere. Tints are flat opacity steps of 12%, 25%, 50%.

## 3. Typography

Three families, two weights each at most. All self-hosted woff2 from `@fontsource`.

| Use | Face | Weights | Why |
|---|---|---|---|
| Display: stamps, screen titles, city names on the plan | **Big Shoulders Stencil Display** | 800 | Stencil lettering is what gets sprayed on civil-defence crates and shelter doors. Condensed, so long city names fit on a phone. |
| UI: everything *printed on the form* (labels, buttons, tooltips, briefings) | **Overpass** | 400, 700 | Derived from US Highway Gothic. Built for signage read in a hurry, which is the job. Sturdy at 12px, does not look like a startup. |
| Mono: everything the game *knows* (numbers, timers, the event log, the budget) | **Courier Prime** | 400, 700 | A typewriter. Live data is typed onto the printed form. Numbers are fixed-width, so counters never jitter. |

The rule that ties them together: **printed things are Overpass, typed things are Courier Prime, stamped things are Big Shoulders.** If you can't say which of the three a piece of text is, it shouldn't exist.

Scale (px at UI scale 100%): 11 (micro labels, all caps, +6% tracking), 13 (body), 15 (emphasis), 20 (panel titles), 32 (numbers that matter), 56 (stamps). Line height 1.35 for body, 1.0 for stamps.

Numbers use a thin space as the thousands separator (`4 260`) and are right-aligned in columns.

## 4. Icon and unit art

Every symbol in the game is drawn in code (`src/render/symbols.js`) to one spec. The same function produces the canvas sprite, the toolbar SVG and the favicon. No emoji, no icon packs.

**The system is a tactical map symbol, not an illustration.**

- **View**: strictly top-down orthographic, the same as the plan. No isometric, no 3/4 view, no perspective.
- **Grid**: symbols are designed on a 24-unit square.
- **Frame grammar**: the frame says what kind of thing it is, the glyph inside says which one.
  - Square frame: fixed structure (barricade, gate, hotbox, mine strip, charge, shelter).
  - Wide frame, 3:2: crewed unit (wardens, long watch, mortar section).
  - Wide frame with a doubled top rule: call-in from outside the city (all abilities).
  - Second officer (co-op player 2) adds an inset frame 3 units inside the first. Ownership is shown by pattern, never colour.
- **Stroke**: 2 units, square caps, mitre joins. No hairlines, no 3-unit strokes. At any zoom the stroke is scaled with the symbol, never thinned.
- **Corners**: square. Zero radius on frames, buttons, panels, everything. The only circles in the game are people (dots and rings), range rings, and blast radii.
- **Fill**: frames are filled `paper` so they knock out the map behind them. Glyphs are stroked `ink`. Solid `ink` fill is allowed for at most one part of a glyph, and only to mean "the dangerous end" (a muzzle, a charge, a warhead).
- **Detail**: at most five strokes inside a frame. Must read at 16px.
- **Shadows**: none. Overlap is shown with a 1.5-unit `paper` halo around ink, the way cartographers knock labels out of a busy map.
- **People**: civilians are 3-unit hollow `ink` rings. Panicking civilians get a short motion tick behind them. Cases (zombies) are solid `infection` dots, 3.4 units, with no outline. A civilian who is turning is a ring half-filled red. Sheltered people are not drawn; the shelter shows a typed count instead.
- **Structures on the plan** (walls, gates) are drawn as heavy `ink` bars across the street, with the gate showing a gap when open. Bridges are drawn with cased parapets and abutment ticks, like a survey map.
- **Map**: survey-plan style. Built-up blocks are `paper-2` with graphite 45° hatching at 3-unit pitch and an `ink` outline. Landmarks (church, station, town hall) are solid `ink`. Parks are paper with graphite tree rings. Water is a flat `water` wash with three engraved shoreline lines inside the bank. Roads are paper with an `ink` casing; arterials have a heavier casing. No textures, no noise, no fake paper grain.

## 5. Motion

- **Easing**: one curve for things arriving, `cubic-bezier(.2,.8,.2,1)` (a sheet of paper sliding into place). One for leaving, `cubic-bezier(.4,0,1,1)`. No bounce, no elastic, no spring overshoot. Nothing in this world is rubber.
- **Durations**: 90ms for button press, 160ms for tooltips and toasts, 220ms for panels, 420ms for screen changes. Screen changes are a sheet sliding up 24px while the old one darkens, never a crossfade to white.
- **Typing**: events in the log type in at 60 characters per second with a carriage click. Stamps (CONTAINED, CITY LOST) land in 120ms with a 2-degree settle and a single camera kick.
- **Placement**: a placed symbol "stamps": scale 1.18 to 1.0 over 140ms, 4 ink specks thrown outward, the stamp sound.
- **Screen shake**: only for explosions you caused (charges, mortar, bombing, missile) and bridge collapse. Amplitude proportional to blast size and inverse to distance from camera centre, max 7px, 260ms decay. Never for gunfire, never for UI.
- **Hit-stop**: 70ms render freeze on bridge collapse and gate breach only. The sim does not stop, the picture does.
- **Particles**: explosions throw ink stipple and leave a scorch ring that fades over 6 seconds. A case going down leaves a small red cross that fades over 2 seconds. Infection of a civilian shows a red ring expanding to 8 units. Gunfire is a 1-unit ink tracer line for 60ms. No particles on UI.
- **Reduced motion** (setting and `prefers-reduced-motion`): no shake, no hit-stop, typing is instant, screen changes are 120ms opacity only. The infection ring and placement stamp stay, because they carry information.

## 6. Sound

Everything is synthesised with WebAudio at runtime. No samples.

Voices:
1. **Typebar**: filtered noise click with a tiny resonant body. UI presses, log lines.
2. **Stamp**: a sine thump at 95 Hz dropping to 50 Hz plus a short paper slap of noise. Placing things, confirming.
3. **Siren**: two detuned sawtooths through a lowpass, pitch rising and falling over 4 seconds. Only when the outbreak starts.
4. **Report**: gunfire. Noise burst through a bandpass with a fast decay; the sniper adds a long lowpassed tail. Turrets are shorter and brighter.
5. **Thud**: explosions. Brown noise through a falling lowpass plus a sub sine. Size scales length and pitch.
6. **Radio**: square-wave chirp through a narrow bandpass with a burst of squelch noise. Every call-in starts with this.
7. **Bed**: a low drone pad (detuned saws, slow filter LFO) and a four-note minor motif on a soft sine organ. Tension follows the case count: the filter opens and a pulse appears as cases rise.

Mix: master into a compressor. Buses: effects 0 dB, interface -8 dB, music -15 dB. Explosions duck the music by 6 dB for 400ms. At most 6 gunshots per 100ms; beyond that they are dropped, not stacked. Nothing is louder than the siren.

## 7. Copy

The game talks like a tired civil servant who is good at the job.

- Short declarative sentences. Varying length. Second person only in instructions.
- Specific nouns: street names, counts, times. "Gate at Weir Lane breached", not "A gate has been breached!"
- No exclamation marks except inside a quote from someone panicking.
- British spelling (defence, colour, centre).
- Numbers are always digits.
- No em dashes in game copy. Use a full stop or a colon.
- Ban list: Unleash, Elevate, Dive in, Embark, Seamless, Immersive, Epic, Ultimate, Next-level, Journey, Adventure awaits, Get ready.

Ten sample lines:
1. Allocation: 4 260. It will not be topped up.
2. Outbreak confirmed on Harbour Street. Nine cases. More by the minute.
3. Bridge at Tanner's Reach is down. That cuts both ways.
4. Gate at Weir Lane breached.
5. Shelter at St Ida's is full. Redirect the rest.
6. Bomber inbound on your line. Anyone under it is a statistic.
7. Long Watch: one shot every 2.4 seconds, 230 metres. Give them a straight street and nothing else.
8. Last case down at 04:12. Stand down.
9. 71% of the population accounted for. The council has seen worse.
10. You can draw a corridor. People will mostly follow it.

Tooltips state what is not obvious: numbers, counters, and when the thing is a bad idea. Never "Click to place a turret."

## 8. Naming

Everything has a proper name. Nothing is "Level 1", "Tower 2", "Zombie Type A".

**Crowd rule**: alerted people head for the nearest shelter with room. When none is reachable they head for the nearest armed post (Wardens' Post, Hotbox, Long Watch) and wait under the guns. This is how a defensive line pulls a horde onto itself, and why placing guns is also placing people.

**Your units** (structures and crews)
- Wardens' Post: a garrison that holds a building and shoots from it.
- Long Watch: sniper team on a roof.
- Hotbox: automatic gun emplacement that overheats.
- Mortar Section: area fire, slow shells, only fires on cases someone else can see.
- Mine Strip: buried charges along a street.
- Charge (C4): demolition charge. On a bridge it drops the bridge.
- Shelter: holds civilians. The civil-defence triangle.
- Barricade: a wall across a street.
- Gate: a barricade you can open and close mid-run.

**Call-ins** (abilities)
- Low Pass: a bomber run along a line you draw.
- Rotor Six: a gun helicopter that circles a point.
- Drop Squad: paratroopers.
- Lance: a single missile.
- Grey Blanket: gas cloud. Hurts cases, slows everyone.
- Tin Can: an armoured car that drives in and holds a junction.

**Cases** (the office's word for zombies)
- Shuffler: the standard case. Slow, persistent.
- Bolter: fast and fragile. Turns up from the third city.
- Lump: heavy and slow, soaks fire, bashes barricades.

**Cities** (campaign, in order): Tarnholm, Lissau-on-Wend, Kessel Junction, Marrowgate, Vrana Heights, Greater Ostmark. Procedural cities get generated names from the same naming rules (`src/map/names.js`): two-part compounds with river and trade roots.

**Streets** are generated from a fixed vocabulary of trades, saints, rivers and landmarks (Tanner's Reach, Weir Lane, St Ida's Row) so event messages name real places on the plan.

## 9. Layout

- **Spacing scale**: 4, 6, 10, 16, 26, 42 px. Deliberately not a uniform 8 grid: dense forms use 4 and 6, panels breathe at 16 and 26.
- **Panels** are sheets of paper: square corners, 1.5px `ink` border, `paper` fill, no shadow. Every panel has a 6px `ink` binder spine on its left edge and a section number in its header (§3.2). Headers are an inverse band (paper text on ink).
- **Buttons**: rectangles, 1.5px ink border. Pressed is inverse. Can't afford is hatched graphite, not greyed out. Focus is a 2px `marker` outline offset by 2px. Minimum touch target 44 by 44 px.
- **Deliberate asymmetry**: the title screen is a table of contents on the left third with a live plan on the right two thirds. The HUD is dense in the top left (the threat) and sparse in the top right (only the allocation number, big). The toolbar is bottom-anchored and left-weighted so the thumb reaches the most used tools.
- **Density**: the threat block and the after-action report are dense on purpose. Forms are dense. Everything else has room.
- **Information hierarchy in a run**: (1) where the cases are (the map, red), (2) how many people are still out (top left, biggest number), (3) what you can afford or call in (bottom tray), (4) what just happened (the log, typed).
- **Mobile**: landscape first. Portrait keeps the tray at the bottom and stacks the threat block above the allocation. Safe-area insets pad all edges. No hover-only information; every tooltip opens on long press and stays until dismissed.
