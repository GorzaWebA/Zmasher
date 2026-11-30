# Zmasher design rules

This file is the source of truth. `tools/lint-design.mjs` checks the code against sections 2 and 3, and `npm test` runs it.

## 1. Concept and tone

**Zmasher is the outbreak binder of a county civil-defence office in 1983: a printed street plan, a fixed allocation, a typewriter, and one night to keep people out of the streets the dead are walking.**

The player is the duty officer at a desk with a map, a red pen and a phone line to the army. The game looks like that officer's paperwork: an offset-printed survey plan, forms, typed entries, rubber stamps. Functional lines are plain. The dry humour belongs to the standing orders and the radio, and nowhere else.

No neon, glow, glass, gradients, cartoon zombies or rounded UI.

"Zmasher" is the code name of the procedure (Form ZM-83).

## 2. Palette

Six colours and two semantic colours, plus the desk the binder lies on. Nothing else appears except the tints below.

| Token | Hex | Role |
|---|---|---|
| `paper` | `#E9E2CF` | Background, street surface, panels. |
| `paper-2` | `#D8CFB7` | Built-up blocks, the report form, disabled fill. |
| `ink` | `#1D1B18` | Text, road casings, every unit symbol. |
| `graphite` | `#59544A` | Secondary text and hatching. 5.8:1 on paper, so it passes AA at 12px. |
| `water` | `#A9B7B5` | Rivers and sea. A grey wash, so water never competes with the safe colour. |
| `marker` | `#EDBE3A` | Selection, placement preview, focus, amended figures. A highlighter: "this, now". |
| `infection` | `#AD2B1A` | Cases, infected streets, losses, the defeat stamp. 5.2:1 on paper. |
| `safe` | `#1F4C97` | Shelters, sheltered counts, corridors, the victory stamp. |
| `desk` | `#2A2724` | Everything outside the sheet: the margin around the plan, behind the boot screen and the share card. Never carries information. |

- Red only means danger at that spot. The siren button is ink with a small red square, not a red button.
- Infection and safe also differ by pattern: infection is hatching leaning right or a solid dot; safe is a triangle or a blue rule.
- Colour-blind setting: infection `#D55E00`, safe `#0072B2`, marker `#F0E442`.
- Tints: 12%, 25%, 50% and 75%, nothing else. Fades animate from a tint to zero. In code: `TINT` in `src/render/palette.js`, `color-mix(… N%)` in CSS.
- No pure black or white anywhere.

## 3. Typography

| Use | Face | Weights |
|---|---|---|
| Display: the cover title, stamps (CONTAINED, CITY LOST, SEALED, PAUSED), the officer at handover, the city name printed on the sheet | **Big Shoulders Stencil Display** | 800 |
| Everything printed on the form: labels, buttons, tooltips, briefings | **Overpass** | 400, 700 |
| Everything the game knows: numbers, timers, the log, typed briefings, telegrams | **Courier Prime** | 400, 700 |

Printed things are Overpass, typed things are Courier Prime, stamped things are Big Shoulders. Stencil never appears below 20px.

Scale: 12, 14, 16, 20, 32, 56, 88px (CSS `--t12` … `--t88`). 12 is the floor everywhere, including phones. Body text is 14.

Case: sentence case for labels, buttons and headings. Capitals only where the real document would have them: typed telegrams and rubber stamps.

Numbers use a thin space for thousands (`4 260`), digits always, and survival is floored to a tenth so 34.6% never prints as 35%.

## 4. Symbols and map art

Every symbol is drawn in code (`src/render/symbols.js`); the same path data renders to the canvas and to inline SVG.

- **View**: the map is top-down; the symbols are a pictogram sheet printed on it. Each is drawn in the view that makes the thing recognisable at 16px: crewed weapons and vehicles in profile, aircraft from below, a canopy from the side. Mixing views is deliberate, as it is on civil-defence and road-sign pictograms; one consistent view would make the helicopter and the armoured car unreadable.
- **Grid**: 24 units tall.
- **Frames**: square for a fixed structure, wide 3:2 for a crew, wide with cut corners for a call-in (it comes from outside the plan, like a cut-out pasted on). The second officer's symbols add an inner frame.
- **Stroke**: 2 units, square caps, mitre joins.
- **Silhouettes**: each glyph is the thing itself, readable at 16px without its frame, with the ink weight where the thing is heavy: a tin hat, a rifle stock, a mortar tube, a fuselage, a hull. Round things are round (a helicopter cabin, disc mines, wheels). Safe blue marks only the shelter and the steering tools.
- **Glyphs**: Wardens' Post a tin hat with a rifle; Long Watch a scoped rifle; Hotbox a pillbox with a slit; Mortar a tube on a baseplate and bipod; Mine Strip three disc mines; Charge a block, a wire and a plunger; Barricade a trestle; Gate a field gate on a heavy post; Low Pass a bomber from below; Rotor Six a helicopter in profile; Drop Squad a canopy over its lines; Lance a missile with solid fins; Grey Blanket a cloud and its drift; Tin Can an armoured car; Landing Ground a painted ring and an H in safe blue, because it's a way out; Decoy Horn a loudspeaker on a pole with two rings of sound; the outbreak red rings around a spot. On the plan a landing ground carries its queue as a ring of dots and a blue arc that fills toward the next helicopter; a sounding decoy throws faint rings out to the edge of its pull, and goes graphite and hatched once it's quiet. The county watch map uses the same marks at sketch scale: a box per town, red rings as it gets worse, red fill and a paper cross once it's fallen, a blue tick once it's held.
- **Corners**: square on everything in the interface. Circles are for people, range rings and blasts. Roads and rivers use round joins, as printed plans do.
- **Shadows**: none. Overlap is shown with a paper halo.
- **People**: civilians are hollow ink rings (filled squares when zoomed out), cases solid red dots, a turning civilian is half red. Before the siren, people show in ink at three-quarter strength and at least 3px across, since where the crowd stands is the planning question.
- **Map**: built-up blocks hatched at 45 degrees with party walls on terraces; suburbs as gardens with houses; parks with tree rings; water with three engraved shorelines; roads cased in ink; landmarks solid. During a run the plan is screened back 50% under the overprint so people and red read at any zoom.
- **Symbol size** scales with zoom between 13 and 24px. Symbols claim their space first; a label tries below, above and to either side, and is skipped if all are taken. Labels stay on screen and effects stay on the sheet.

## 5. Paper

Different jobs use different paper:

| Paper | Used for | Look |
|---|---|---|
| Binder sheet | Case files, briefing, settings, records, editor | Ink border, 6px spine, ink title band, section number from the contents page |
| Status board | The in-game HUD | Heavy top rule, no spine, no band |
| Index card | What a tool or unit does | Faint blue rules, symbol beside the title |
| Carbon form | The after-action report | `paper-2`, typed into printed boxes, with the stamp on top |
| Telegram | Alerts | A torn strip, typed in capitals, one at a time |
| Slip | The long-press menu | Titled with the unit and the street |
| Divider | The pause menu | Pulled out from the right edge |

Section numbers come from the contents page only (§0 Exercise, §1 Campaign, §2 County watch, §3 Any city, §4 Shared desk, §5 Plan editor, §6 Records, §7 Settings) and their subsections. Nothing in the HUD has a number.

## 6. Motion

- Arriving: `cubic-bezier(.2,.8,.2,1)`. Leaving: `cubic-bezier(.4,0,1,1)`. No bounce.
- 90ms presses, 160ms cards, 220ms panels, 420ms screens, 120ms stamps.
- The log types at 60 characters a second.
- Placing stamps the symbol with 4 ink specks and a 1.5px camera kick.
- Shake only for explosions and bridge collapse, scaled by size and distance, at most 7px. 70ms hit-stop on bridge collapse and breaches.
- Explosions throw ink specks and leave a lopsided ink blot for 6 seconds, leaning a different way each time. Gas hatches only the street cells it covers and drifts. A bomber run is drawn as a ruled line with a tick per bomb.
- Reduced motion: no shake, no hit-stop, no typing, 120ms fades.

## 7. Sound

All synthesised. Interface sounds have one job each: a soft key for small presses, a page turn for screen changes, a stapler for committing (placing a plan, sounding the siren), a pencil for drawing a corridor, 2 knocks on wood for "no". A helicopter lifting out from a landing ground is low noise chopped by its blades, swelling in and fading out.

The alert is the rising and falling wail; the all-clear is a steady tone. Gunfire, explosions and stamps vary pitch and filter on every hit. The music is a drone that opens up with the case count, and a 4-note figure that answers events: it states itself after the siren, lifts when a shelter fills, sours on a breach, and resolves on the all-clear. Otherwise it stays quiet.

Buses: effects 0 dB, interface -8 dB, music -15 dB. Explosions duck the music. At most 6 shots per 100ms.

## 8. Copy

Short declarative sentences, said the way a duty officer would say them: contractions are fine, the radio talks like people on a radio. No exclamation marks, British spelling, no em dashes, at most one line per screen that's trying to be memorable.

Numbers: digits in tables, stats, times and measurements; words for one to nine in prose ("three sides", "two railway lines"); never a numeral at the start of a sentence, which is why a shelter on an ordinary street is "the shelter at 27 St Guthlac's Walk". German follows the same rule with its own number words. Polish keeps digits and puts the figure after a colon ("Mosty: 3"), because Polish number words change with case and a generated sentence would get them wrong. No list of exactly three when two or four is the truth.

Instructions say "tap" on touch screens and "click" with a mouse; each such line has a `.mouse` twin.

The telegram strip carries a headline that leads with the word, not a number ("SHELTER FULL, 37 ASHTHORPE ROAD"); the full sentence goes in the log, which drops whole entries, never half of one.

Separators are commas, colons or a new line. No middle dots: in Overpass they sit off-centre.

Ban list: Unleash, Elevate, Dive in, Embark, Seamless, Immersive, Epic, Ultimate, Next-level, Journey, Adventure awaits, Get ready.

Briefings quote facts measured from the map (which bank the site is on, how many bridges, which road arrivals use), so the copy can't drift from the plan. When rule changes alter a figure, the briefing strikes out the old one and highlights the new one.

## 9. Naming

One naming language for the county: English and Norse place-name roots, English saints and trades. A town on a river is named for it (Lisby-on-Wend sits on the Wend).

- Units: Wardens' Post, Long Watch, Hotbox, Mortar Section, Mine Strip, Charge (C4), Shelter, Landing Ground, Barricade, Gate, Decoy Horn.
- Call-ins: Low Pass, Rotor Six, Drop Squad, Lance, Grey Blanket, Tin Can.
- Cases: Shuffler, Bolter, Lump.
- Campaign: Tarnholm, Lisby-on-Wend, Kesby Junction, Marrowgate, Rookhythe Heights, Greater Wendmouth.

## 10. Systems that shape decisions

- **Shelters hold what their building holds**: 58 to 160 people depending on the block, more for a church or hall.
- **Crowd rule**: alerted people head for the nearest shelter with room, by the route with fewest cases on it. With nowhere to go they run only from cases they can see, and otherwise mill about. Cases are drawn to people first, then to occupied shelters and armed posts, so guns pull stragglers in.
- **Arrivals**: more cases walk in along a named road at a stated time, from away from the outbreak. The city isn't contained until they have arrived and been put down.
- **Each city loses at its own line** (42% in Tarnholm down to 30% in Greater Wendmouth).
- **One standard for the county**: Adequate keeps 98 in 100 alive; Commended keeps 99 in 100 with a third of the town under a roof. The report says what was short. Score counts the living and, on top, the sheltered. Reasons for every number are in `notes/tuning.md`.
- **Rule changes** open per city once it has been contained. **Requisition** appears once there is a point to spend.
- **Exercise**: §0 on the contents page is a practice town, Holmby, with an instructor's slip (index card, marker-yellow top edge). Each step says one thing, rings the button or marks the spot it means, and waits until it's done; explanations during the run pause the night. It's tuned so that following the slip wins and doing nothing loses (tested), and it earns no points.
- **Landing ground**: a pad on open ground (a square or a wide junction; lanes are refused). People queue beside it like a shelter's door, 30 at most, and a helicopter takes up to 20 every 55 s from 45 s after the siren. Lifted people count as alive and under a roof for good. The queue stands in the open, so it draws cases almost as much as a person does, and cases at the pad catch most of the queue if it falls.
- **Decoy horn**: sounds for 60 s from the siren. A case within 64 m that isn't already on someone ignores everyone but the person at arm's length and goes for the horn; further off, a case prefers it to a person up to 60 m nearer. It's on a pole, so knocking it down is slow for a few cases and quick for a horde. It's bait for mines, a mortar or a Low Pass, not a defence on its own: in the balance runs it only won nights alongside call-ins and a landing ground.
- **County watch**: nine generated towns on a sketch map, ten nights. Pick one threatened town a night and play it; the rest go up a level (reported, spreading, fallen), fallen towns pass first reports down their roads, and a new report turns up somewhere about half the nights. Five fallen ends it. Units come from a nightly draw: Shelter and Wardens' Post always, three more and two call-ins at random, the same for every town that night. A watch night can't be replayed and earns no points; a commended night clears the reports in neighbouring towns. Simulating the rules alone (1 500 counties per win rate, going to the worst town each night) says winning nine nights in ten keeps the county 86% of the time, three in four about 55%, three in five about 25%; `tests/watch.test.mjs` checks the middle figure.
- **First night**: Tarnholm carries a checklist until it is contained once, unless the exercise has been passed. It ticks only what you did; steps skipped before the siren are struck through, not ticked.
- **Last night in pencil**: back at the plan after a run, the sheet keeps a pencil trace of the night before: a light cross for every infection, a heavy cross on each shelter, landing ground, gate or barricade that fell, and the break point ringed with its time. It goes when the siren sounds again. The report says what went wrong; the pencil shows it where you're about to draw.

## 11. Layout

- Spacing: 4, 6, 10, 16, 26, 42px.
- The title is a contents page on the left with the live plan beside it. The campaign leads with the next file and a box per town; the other sections are a small index below. Settings and Records are pages that turn over it, not modals. The HUD is dense on the left (the threat) and sparse on the right (the allocation). The tray is bottom-anchored and left-weighted.
- Phones in portrait: full-bleed plan, a two-row tray with the siren or speed controls in reach of the thumb, compact index cards, a horizontal case list.
- Phones on their side: the tray runs down the left edge with names, the HUD keeps its tally, speed sits in the allocation board.
- Throwing a night away asks twice once there's more than ten seconds of it to lose, from the button, Shift+R or P alike; run keys are handled before tool keys, so R stays a call-in.
- Minimum touch target 44 by 44px. No hover-only information: every card opens on tap or long press.

## 12. Review notes we didn't take, and what hasn't been done

Every critique round is in `notes/`. Most notes were acted on. Some weren't:

- **Hold-to-sound siren.** Enter arms the siren and a second Enter sounds it, because Enter is easy to hit by accident. A click on the button is already deliberate.
- **Fewer sections on the title.** Each of the eight is something people come back for; the contents page got a hierarchy instead.
- **Ship English only.** Polish and German stay, under their own number rules (section 8), and the screenshot pass covers both.

And some of the review was right in a way this project can't answer yet: nobody but the author has played it. Every difficulty claim rests on scripted planners (`notes/tuning.md` says which numbers were measured and which were judged). The campaign order follows the county's geography, not measured difficulty, and the bots say Lisby-on-Wend is about as hard as Greater Wendmouth. The first thing to do with a real player is watch them try Tarnholm and Lisby and move numbers from what they do. The county watch is the same: its spread rules were simulated, and its nights were played by the bots, which lose most of them after night four. Whether a person can keep a county is a guess until one tries.
