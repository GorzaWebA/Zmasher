# Zmasher, round 2: Kai reads his own review back

Last time I wrote 25 complaints, and under every one I put "what a human with taste would do instead". I wasn't expecting anyone to treat that as a work order. This build did all 25, almost word for word. I said "siren button in ink with a red stamp mark" and DESIGN.md now says "The siren button is ink with a small red square". I said "different paper for different jobs: index cards for tool info, a carbon-copy form for the report, telegrams for alerts", and DESIGN.md §5 is now a table called "Different jobs use different paper" with Index card, Carbon form and Telegram in it. I said the context menu should be "titled with the unit and street", and the doc now has a row for "Slip: titled with the unit and the street". My joke ("Lissau-on-Wend's river is called the Wend. Obviously.") is a naming rule now: "A town on a river is named for it (Lisby-on-Wend sits on the Wend)". I said "a blurb can be one word", so Marrowgate's case file now says "Harbour." (and "Hafen." in German, "Port." in Polish). I said the icon should be "a red-pen circle around a street", and assets/icons/icon-192.png is a red-pen circle around a street. Also on the list: SEALED stamps, "Music" instead of "Drone", a "Copy save code" button, hotkeys numbered by position, a guided first night. Commit a1e6d0c's message is just my list with the numbers taken off. The commit after that is literally titled "DESIGN.md brought in line with the game", so they rewrote the rulebook to match what got built, and the copy commit says "Polish and German regenerated". That's this round's tell, and it's bigger than any single screen. A designer with taste argues with a critic. They take three notes, bin five, and come back with something I'd never have thought of. This build took every note as a spec and added nothing of its own. Nobody here decided anything. I did, and I'm sixteen.

You can see the rules being applied without anyone reading the result. DESIGN.md says "digits for numbers", so a case-file blurb starts with a numeral ("2 railway lines cross here", desktop-02-city-select.jpg). Then there's "Hill town where 2 rivers meet", "3 wardens on a roof", "6 paratroopers", "Mark at least 1 outbreak site first" (my k-76-editor-test-empty.jpg), and the title screen goes "0 joint runs" one line below "none drawn yet" (desktop-01-title.jpg). Then the find-and-replace missed every word it didn't recognise as a number: "The river wraps the old town on 3 sides and the ring road closes the fourth." "4 times the cases, each a third as tough." "One street worth the name." Same with em dashes. They're banned, so a lost city's Score box holds one floating middle dot (desktop-09-defeat.jpg). On top of that, Overpass draws the middle dot hugging the next word, so the OG image reads "PLAYS IN THE BROWSER ·WORKS OFFLINE", the controls table reads "right-drag ·1 finger" (desktop-11-settings.jpg) and the placement ghost reads "Smith's Parade ·105" (my k-11-shelter-preview.jpg). And there isn't one contraction in 489 lines of English. "The binder would not open." "That code would not open." It's supposed to be a dry British voice, and it never once says "don't".

Then there's the fake specificity, which is the bit that actually annoyed me. "Shelters sized by building" sounds hand-made. The names don't come from buildings though. `shelterName()` in src/sim/sim.js hands out "St Ida's, Corn Exchange, Drill Hall, Assembly Rooms..." in the order you place them. Every city's first shelter is St Ida's and every second one is the Corn Exchange. Marrowgate has a Corn Exchange (desktop-06-outbreak-chaotic.jpg), Kesby has a Drill Hall (seq-11.jpg), and in my own Tarnholm run three shelters were St Ida's, Corn Exchange and Drill Hall. I put a shelter on Smith's Parade. The slip says "Shelter, Smith's Parade" and the card says "Smith's Parade (B3)" (k-17-slip.jpg, k-18-unitcard.jpg). The radio then announced "Shelter at St Ida's is full" (k-22-results.jpg), a name the planning screen never shows you. The rivers work the same way. My complaint got fixed with a formula: each river is the first syllable of its town. Tarn/Tarnholm, Kesh/Kesby, Marrow/Marrowgate, Rook/Rookhythe, Wend/Wendmouth. The round numbers got a fake moustache too. Allocations are 1 945, 2 730, 3 560, 4 615, 5 165 and 7 085, which are all multiples of five. The rule changes are ×1.09, ×1.12, ×1.18, ×1.24, ×1.27, ×1.35 and ×1.41: seven distinct values spread evenly, like a sorted random list. Upgrades are +9%, +18% and +21%, and Sprinters are "38% faster". That's what irregular looks like when you're faking irregular.

Then I played it, and the systems are where it falls over. On Tarnholm, the tutorial, I built nothing, sounded the siren and let the two call-ins drop on the crowd. That's step 6 of the game's own checklist. Result: CONTAINED, 519 of 520, Commended, score 5 579, plus a "Thrift" commendation for spending 0 of 1 945 (my k-40-nothing-c0-true.jpg). The scripted "balanced" plan, with three shelters and three wardens' posts, scores 5 219 (desktop-10-results.jpg). The score counts people alive plus unspent money, and "Sheltered" isn't in the formula, so on city one the best plan is not to build. The rating bands are 98.5% and 99.5% of 520 people. Lose 3 people and you drop a band, lose 8 and you're just "Contained". The comment in campaign.js says those bands sit "at the 35th and 80th percentile of winning balance runs". The balance rerun committed twenty minutes later suggests 99/100 for Tarnholm, 100/100 for Kesby (from three wins) and 98/99 for Wendmouth. The code still says 98.5/99.5, 97.5/99.5 and 96/98.5. They reran the numbers and nobody read the output. Win rates for the scripted plans go 19 of 24 on city one, 4 of 24 on city two, 3 of 24 on city three and 7 of 24 on city five. That isn't a difficulty curve.

The first night is a checklist that ticks itself. "Find the outbreak" ticks on a 2.5-second timer. Sounding the siren runs `for (const step of ['site', 'shelter', 'wardens', 'block']) this.ticks.add(step)`. I never placed a barricade, and the card went from 3/6 to 5/6 anyway (k-17-slip.jpg, then k-20-siren.jpg). On a phone you can't see the outbreak at all. In phone-portrait-15-first-night.jpg the red rings are off the left edge and you can read "ses" of "8 · Cases". My own capture put the site at x = -15. In phone-landscape-15-first-night.jpg the rings sit under the threat board. On desktop, once the siren goes, the checklist card sits on top of Restart and Re-plan for the whole run (k-20-siren.jpg, k-21-run-12.jpg). And the people you're told to shelter ("a building where people are standing") are 1.5-pixel grey specks (k-10-crop.jpg).

A lot of this is stuff anyone would see by looking. "Grey Blanket released on ." (desktop-07-abilities.jpg, phone-portrait-07-abilities.jpg), because the call-in template has no fallback when there's no street. "Not enough allocation." printed twice, above and below the ghost (phone-portrait-04-tooltip.jpg, phone-landscape-04-tooltip.jpg), because the new "refusal at the cursor" and the old preview label are both switched on. The telegram code has a comment saying "newest wins, the rest wait their turn". The code is first-in-first-out on a 3.2-second wall-clock timer. So at 02:30 in desktop-06 the strip is still announcing the Corn Exchange from 01:16, and at 02:32 in desktop-07 it's announcing a mortar lost at 01:22. On a portrait phone that strip lands on top of Restart and Re-plan (phone-portrait-06/07/08, my k-67-p-lowpass.jpg). Held sideways, the Lance and Low Pass you just called in go off under the Allocation board, and all you can see of the labels is "Lanc" and "Low Pass" (phone-landscape-07-abilities.jpg). If you click Tarnholm and press Enter, like the button tells you to, the plan opens with the briefing still stuck on top of it and the map frozen at preview size (k-07-enter-6000.jpg). The bomber scorches are meant to be "ragged stipple". They're computed at `(seed + i * 137) % 360` degrees. 137 is the golden angle. Last round the sunflower was the gas. Now it's smaller, it's the scorch, and eight of them get stamped in a row off the edge of the paper onto the desk (desktop-08-abilities-impact.jpg, right edge).

The symbols follow "every framed symbol has exactly one filled element", so they're all the same symbol: a frame, a few 2px lines and the same 4×4 black square (my k-90-symbols.png). The Wardens' Post went from the email icon to the house-with-a-key icon from estate-agent apps. Every call-in sits in a "wide frame with a doubled top rule", which is the generic application-window icon. Inside it, Rotor Six is a stop sign, Tin Can is a camera, Grey Blanket is the heating icon and Lance is a → arrow. The rotor disc is an octagon because the rule says mitre joins. Labels still slide under symbols, because `label()` only checks labels against other labels, so "0/71" gets eaten by the post beside it (phone-portrait-03-planning.jpg, phone-landscape-03-planning.jpg).

View source, quickly. fx.js has two comments in a row saying the same thing (lines 114 and 115), because the old one survived the edit. audio.js says "DESIGN.md section 6", which is Motion (Sound is 7). en.js says "Voice rules: DESIGN.md section 7", which is Sound (Copy is 8). The doc got a new section and the cross-references didn't move. main.js mentions "tools/perf runs" and there's no tools/perf. `fps: false` is still in DEFAULT_SETTINGS and `.fps` is still in the CSS after the toggle got cut. The sim has `updateZombies` and a "Zombies only push each other weakly" comment in a game that calls them cases everywhere a player can see. autoplan.js is "deliberately ordinary". The design lint whitelists `#2a2724`, the desk colour that fills about a third of every desktop screen, and DESIGN.md's "six colours and two semantic colours, nothing else" doesn't list it. The toggles get their "OFF" from CSS `content`, so German settings read "Farbsehschwäche-Palette OFF" (k-51-de-settings.jpg). The cover says v1.1 and package.json says 1.0.0. Five commits are stamped between 01:58:33 and 01:58:34, all by the same one author.

The honest part, briefly. The report doesn't contradict itself any more: percentages are floored, a win says "Where it held", and there's no red circle on a contained city. Amended figures get struck through and marker-highlighted in the fact table, which is a genuinely nice binder touch. Landscape finally got a side tray with names. The maps still look like towns. The README is still a stub, and I'm told the real one comes at the end, so I'm only noting it.

(My own Playwright captures are the `k-*` files in /tmp/kai/r2/shots/. Everything else is in notes/shots/round-2/.)

## Last time's list

1. **Briefings describe a map nobody looked at:** Half-fixed. Tarnholm's bank, bridges and river now come from the map, but it reads like a filled-in form ("2 bri..." while it types). Lisby's "3 sides" and Kesby's railway blurb are still hand-written claims, and with rule changes on, the prose still says "The site".
2. **The only menu button on touch is invisible:** Fixed. There's a labelled "Binder" tab, and Restart/Re-plan are on the HUD. New problem: telegrams (phones) and the checklist (desktop) now sit on top of them.
3. **Phones lose the score but keep keyboard shortcuts:** Fixed for the score and the tray hotkeys. The touch placement label still ends in "↵" (k-63-p-pending.jpg).
4. **The after-action report argues with itself:** Mostly fixed (floored %, "Where it held", no red overlay on wins). But "Where it held" tells you when, not where, and the log's win line still uses `Math.round`.
5. **Rule changes don't change the briefing:** Half-fixed. Three figures get struck through and highlighted, "More cases expected 28" changes with no mark, and the typed prose stays singular (k-83-brief-crop.jpg).
6. **Balance that was never played:** Still there. It covers six cities now, but it's still bots only, and the code ignores the bots' own rerun.
7. **The whole feature list on day one, no tutorial:** Half-fixed. Mutators and Requisition are gated, the FPS toggle and raw save blob are gone, and there's a first night now. But the checklist ticks itself, and co-op, OSM, the editor and three languages are still on the cover.
8. **A design doc that performs intent:** Half-fixed. Doc and code agree now because the doc was edited to match, with a lint bolted on. It still explains itself ("Warm, so ink isn't harsh on a phone at night"), and the lint whitelists an undocumented colour.
9. **Placing a unit ends with an error message:** Half-fixed. The flash is marker yellow and refusals show at the cursor. But move 14px and the red "Something is already there." ghost sits back on your shelter (k-14-shelter-moved.jpg), and refusals now print twice.
10. **Every panel is the same panel, § cosplay:** Mostly fixed. There are boards, index cards, a carbon form, telegrams, a slip and a divider, and the HUD isn't numbered. It's also exactly my list.
11. **Phone layouts are desktop with the edges cut off:** Half-fixed. The editor is a bottom sheet, the case list is horizontal and pinch zoom works. There are still dead bands above and below the map in portrait planning (phone-portrait-03), the briefing facts run off the bottom, and the first-night outbreak is off-screen.
12. **"Landscape first" has the least information:** Half-fixed. There's a side tray with names, the tally stays and speed is in the board. But the boards now cover the call-in you just fired, and the log is 44px, one and a half lines.
13. **Unit icons: an inbox, mixed fills, wrong scale:** Half-fixed. No more envelope, and symbols scale with zoom. The Wardens' Post is now the house-and-key icon, call-ins sit in an app-window frame, and every symbol has the same black square.
14. **Labels and toasts land on top of things:** Half-fixed. Toasts are one-at-a-time telegrams now, but they cover controls and fall behind. Shelter labels still slide under symbols.
15. **One voice, one sentence shape:** Half-fixed. Blurb lengths vary now ("Harbour.", because I said so). The triad is still in the meta description and og.png, and there are zero contractions.
16. **Typography, all shouting:** Mostly fixed. Sentence case, a 7-step scale, a 12px floor. Stencil still drops to 12px for "Sealed" on phones (`.files .case.locked .seal`, phone-portrait-02).
17. **Colour: red means everything, grey fails contrast:** Fixed. The siren is ink with a red square, graphite was darkened, and the flash is marker.
18. **Effects: flat discs, sunflower, silent log:** Half-fixed. Gas hatches streets, the bomber line is ruled and timers are labelled. Scorches are a 137° ring drawn off the paper, and my Tarnholm log said nothing from 00:07 to 01:30.
19. **Sound design by function call:** Mostly fixed in code. Page, staple, knock and pencil sounds, per-hit variation, and a motif that answers events. Small presses are all still the typebar. Can't hear it, can only read it.
20. **The maps are good; the towns are the same town:** Half-fixed. There's one naming language and each city has a signature (piers, grid). Rivers are named by formula, and infection still draws H and box shapes (seq-11.jpg, k-21-run-12.jpg).
21. **Round numbers and tidy steps everywhere:** Half-fixed. Round numbers got swapped for jittered ones, every budget is a multiple of 5, and co-op is still 973 a head.
22. **View-source tells:** Half-fixed. The dead ternary and `void x` are gone, and the debug hooks are behind `?debug`. New leftovers: a duplicate comment, stale section references, a phantom tools/perf, a dead fps setting.
23. **Menus that are the default menu in a costume:** Half-fixed. SEALED, Music, positional hotkeys, a titled slip and a side divider all landed. The title is still a six-row list with leaders, and Settings and Records are centred modals on a dimmed backdrop.
24. **Icon files with leftovers in them:** Fixed. The SVGs are clean. It's also literally "a red-pen circle around a street", which is my sentence.
25. **README and history:** Still there. The README is a stub (the full one is promised for the end, noted). One author, five commits in two seconds.

## Top 25 giveaways

1. **The whole build is my last review, executed as a spec**
   - **Severity:** Obvious
   - **Where:** DESIGN.md §2 (siren), §5 (paper table), §9 ("Lisby-on-Wend sits on the Wend"); `city.marrowgate.d: 'Harbour.'` in src/i18n/en.js (also "Hafen.", "Port."); assets/icons/icon-192.png; commit a1e6d0c message; commit 405c6a3 "DESIGN.md brought in line with the game"; commit f78c08b "Polish and German regenerated".
   - **Why it reads as no-intent:** All 25 suggestions were taken verbatim, including the joke. None got pushed back on and nothing new came out of it. The rulebook was then rewritten to match the code, which is the opposite of having a vision. A one-word blurb exists because a critic said "a blurb can be one word".
   - **What a human with taste would do instead:** Pick the few notes that fit your game, reject the rest out loud, and spend the saved time on one idea of your own that no review could have suggested.

2. **The tutorial's best score comes from building nothing**
   - **Severity:** Obvious
   - **Where:** Tarnholm after-action report (my k-40-nothing-c0-true.jpg vs desktop-10-results.jpg); `finish()` score in src/sim/sim.js (`c.alive * perSurvivor ... + unspent * perUnspent`); `bands: [0.985, 0.995]` in src/game/campaign.js.
   - **Why it reads as no-intent:** Siren plus the two call-ins and zero buildings gives Contained, 99.8%, Commended, 5 579 points and "Thrift". The scripted plan with three shelters gets 5 219. Sheltered people aren't scored at all. The bands mean "lose 3 people and drop a rating" on a 520-person town. Nobody played their own first level and asked why they'd ever place a shelter.
   - **What a human with taste would do instead:** Score what the game is about (people sheltered, streets kept clear) and make dawn a real threat on city one. Set ratings by watching people play, so Adequate means something.

3. **Balance numbers that ignore their own balance run**
   - **Severity:** Obvious
   - **Where:** Header comment and `bands` in src/game/campaign.js; notes/balance.txt "suggested bands" lines; commit 22005d4 "Balance rerun with percentile bands" (after the code).
   - **Why it reads as no-intent:** The comment says bands sit at the 35th/80th percentile. The rerun suggests 99/100 (Tarnholm), 100/100 from three wins (Kesby) and 98/99 (Wendmouth), and the code still says 98.5/99.5, 97.5/99.5 and 96/98.5. Bot win rates go 19/24, 4/24, 3/24, 5/24, 7/24, 3/24, so city five is easier than city two. A percentile from three samples isn't a decision.
   - **What a human with taste would do instead:** Play every city, have a friend play, and order the campaign by how hard it actually is. A threshold should be a number you can explain in one sentence.

4. **A first-night checklist that ticks itself and hides what it points at**
   - **Severity:** Obvious
   - **Where:** `go()` (line 714) and `buildChecklist` (`setTimeout(() => this.tick('site'), 2500)`, line 824) in src/ui/game.js; k-17-slip.jpg (3/6), then k-20-siren.jpg (5/6) with no barricade placed; phone-portrait-15-first-night.jpg (rings off the left edge); phone-landscape-15-first-night.jpg (rings under the threat board); k-20-siren.jpg and k-21-run-12.jpg (card over Restart/Re-plan); k-10-crop.jpg (people are 1.5px specks).
   - **Why it reads as no-intent:** The tutorial gives you credit for things you didn't do, and on a phone it frames the map centre instead of the outbreak it tells you to find. On desktop the `top: 130px` magic number was tuned for the planning board and covers the run buttons once the board grows.
   - **What a human with taste would do instead:** Tick only on the actual action. Open the first night zoomed on the outbreak and the nearest crowd, show pre-siren people in ink, and anchor the card below the board rather than at a pixel offset.

5. **Shelter names handed out by placement order**
   - **Severity:** Obvious
   - **Where:** `shelterName()` in src/sim/sim.js (line 279); desktop-06-outbreak-chaotic.jpg (Corn Exchange in Marrowgate); seq-11.jpg (Drill Hall in Kesby); k-17-slip.jpg and k-18-unitcard.jpg ("Smith's Parade") vs k-22-results.jpg ("Shelter at St Ida's is full").
   - **Why it reads as no-intent:** The names look hand-picked but they're a ten-item rotation, so every city's first shelter is St Ida's. The radio uses a name the planning screen never shows, so with three shelters you can't tell which one filled. That's specificity as decoration.
   - **What a human with taste would do instead:** Name the shelter after the building it's actually in (church, school, hall from the map). Show that name on the ghost, the card and the label, so the radio call points somewhere.

6. **The digits rule, applied by find-and-replace**
   - **Severity:** Obvious
   - **Where:** src/i18n/en.js: `city.kesby.d` ("2 railway lines cross here"), `city.rookhythe.d`, `city.wendmouth.d`, `role.wardens`, `abrole.drop`, `abrole.lowpass`, `ed.needSite` ("at least 1"), `cover.coop.r` ("0 joint runs" next to "none drawn yet", desktop-01-title.jpg), `city.lisby.b` ("on 3 sides ... the fourth"), `mutd.swarm` ("4 times ... a third"); the same in de.js and pl.js.
   - **Why it reads as no-intent:** No copy editor starts a sentence with a numeral or puts "3 sides" and "the fourth" in the same sentence. The rule was enforced, not read.
   - **What a human with taste would do instead:** Digits in tables and stats, words for one to nine in prose, never a numeral at the start of a sentence. Then read each line aloud once.

7. **Template holes and refusals printed twice**
   - **Severity:** Obvious
   - **Where:** "Grey Blanket released on ." in desktop-07-abilities.jpg, desktop-08-abilities-impact.jpg and phone-portrait-07/08 (`this.event('callIn.' + id, { street: streetNameAt(...) })`, src/sim/sim.js line 474, no fallback); "Not enough allocation." twice in phone-portrait-04-tooltip.jpg and phone-landscape-04-tooltip.jpg (`denied()` note plus preview `snap.reason` in src/ui/game.js).
   - **Why it reads as no-intent:** Other events already fall back to `gridRef`, but this one wasn't wired. Two refusal systems both fire on the same click. Both show up in the project's own screenshots.
   - **What a human with taste would do instead:** One street-name helper that always returns something ("at G6"), and one place that owns refusal text.

8. **Telegrams that lag, contradict their own comment and cover controls**
   - **Severity:** Obvious
   - **Where:** `toast()` queue in src/ui/dom.js (comment "newest wins" at line 74, FIFO code, `ms = 3200` wall clock); desktop-06 (02:30, strip shows the 01:16 event); desktop-07 (02:32, strip shows the 01:22 event); phone-portrait-06/07/08 and k-67-p-lowpass.jpg (strip over Restart/Re-plan); phone-landscape-06 (strip over a shelter).
   - **Why it reads as no-intent:** At 4× an alert shows up after the thing it warns about is already over. The comment says the opposite of what the code does, which happens when text and code are written separately.
   - **What a human with taste would do instead:** Actually newest-wins, drop stale strips, time them in game seconds, and park the strip in a slot no button lives in.

9. **On phones, the action happens under the HUD**
   - **Severity:** Obvious
   - **Where:** phone-landscape-07/08 (Lance and Low Pass under the Allocation board), phone-landscape-15 (outbreak under the threat board), phone-portrait-03/05/15 (dark bands above and below the map, while DESIGN.md says "full-bleed plan"), phone-portrait-06/07 and phone-landscape-05 (log clipped mid-line), `fit()` in src/render/camera.js (line 40, phone zoom centred on the map, not the action).
   - **Why it reads as no-intent:** The layout reserves space for boards and then puts the camera's subject under them anyway. The log is `max-height: 44px/58px` with `justify-content: flex-end`, so it always shows half a line.
   - **What a human with taste would do instead:** Frame events inside the uncovered rectangle, collapse the boards to one line during a run on phones, and size the log to whole lines.

10. **Enter opens the plan with the briefing glued on top**
    - **Severity:** Obvious
    - **Where:** Case files: click Tarnholm, press Enter (as the "Open the plan [Enter]" button says), my k-07-enter-6000.jpg; FilesScreen key handler in src/ui/menus.js (line 304) plus the focused `.case` button; `key()` in src/ui/game.js (Enter in planning sounds the siren immediately).
    - **Why it reads as no-intent:** The keyboard hint printed on the button leads straight into a broken screen: the HUD over a stale briefing with the map stuck at preview size. One more Enter starts the run with no confirmation.
    - **What a human with taste would do instead:** One Enter handler per screen, and make the siren either hold-to-sound or ask once on the first night.

11. **Symbols built from one template, reading as stock icons**
    - **Severity:** Probable
    - **Where:** src/render/symbols.js; my k-90-symbols.png; tray in desktop-05-outbreak-early.jpg and desktop-06-outbreak-chaotic.jpg.
    - **Why it reads as no-intent:** "Exactly one filled element" gives every symbol the same 4×4 black square. Wardens' Post is the house-and-key icon, the call-in frame is the app-window icon, Rotor Six is a stop sign (an octagon because the rule says mitre joins), Tin Can is a camera, Grey Blanket is a heating icon and Lance is an arrow.
    - **What a human with taste would do instead:** Draw silhouettes you'd recognise at 16px without the frame, let round things be round, and vary where the weight sits.

12. **Labels still slide under symbols and off the screen**
    - **Severity:** Obvious
    - **Where:** `label()` in src/render/renderer.js (line 411 only checks `labelBoxes`); phone-portrait-01-title.jpg, phone-landscape-01-title.jpg, phone-portrait-03-planning.jpg ("0/71" under a post); k-14-shelter-moved.jpg (red text over "0/105"); phone-landscape-09-defeat.jpg ("here it broke" cut at the screen edge).
    - **Why it reads as no-intent:** DESIGN.md says "Labels that would collide are skipped", but symbols aren't in the collision set, so the promise is half-implemented and nobody checked the title screen on a phone.
    - **What a human with taste would do instead:** Put symbol boxes in the collision set, offset labels away from neighbours, and clamp them to the viewport.

13. **Effects drawn off the paper, and the sunflower is back**
    - **Severity:** Probable
    - **Where:** `drawUnder()` in src/render/fx.js (line 126, `(seed + i * 137) % 360`); desktop-08-abilities-impact.jpg (dotted scorch rings past the sheet edge onto the desk); desktop-07-abilities.jpg and phone-portrait-07-abilities.jpg (Low Pass ruler past the map edge).
    - **Why it reads as no-intent:** "Ragged stipple" is a golden-angle ring of 40 evenly spread dots, so eight bombs make eight identical dotted circles in a row, partly drawn on the furniture.
    - **What a human with taste would do instead:** Clip effects to the sheet and make scorches filled, lopsided blots that differ per bomb.

14. **Placing a shelter still ends in a red error**
    - **Severity:** Probable
    - **Where:** k-13-shelter-placed.jpg, then k-14-shelter-moved.jpg; `onHover` in src/ui/game.js (line 431, a 10px threshold clears `stamped`).
    - **Why it reads as no-intent:** The fix hides the problem for 10 pixels. After that, the hatched red ghost and "Something is already there." sit right back on the unit you just bought.
    - **What a human with taste would do instead:** Disarm after a stamp, or suppress the ghost over existing units and show their name in ink instead.

15. **Rivers and streets named by formula**
    - **Severity:** Probable
    - **Where:** `river:` fields in src/game/campaign.js (Tarn, Kesh, Marrow, Rook, Wend); `riverFor` and `possessive()` in src/map/names.js ("Smith's Street", "Smith's Parade"); the `make() + ' ' + n` numbered fallback; the editor's default Brennwick also on the Wend (desktop-13-editor.jpg); the OSM fallback "Gdansk" with "St Agnes' Hill" (my k-72-osm-result.jpg).
    - **Why it reads as no-intent:** Every river is the first syllable of its town, which fixes my complaint with a rule nobody would choose. English streets are rarely "Smith's Street".
    - **What a human with taste would do instead:** Name some rivers for something else, let towns be named for fords and crossings, and use "Smith Street" the way real towns do.

16. **Round numbers swapped for jittered numbers**
    - **Severity:** Probable
    - **Where:** `CITIES` in src/game/campaign.js (budgets 1945/2730/3560/4615/5165/7085, populations in tens, time limits in 30s); rule-change multipliers ×1.09 to ×1.41 (k-83-brief-crop.jpg); `UPGRADES` 1.09/1.18/1.21/1.3/1.35/1.4/1.4; `missionForMap` "sites * 263"; achievements at 3/60%/half/30 s/3/3/30; co-op 973 (my k-74-coop-plan.jpg).
    - **Why it reads as no-intent:** The values got nudged off round so they look tuned, but there's no play note behind any of them, and every price and budget still lands on a multiple of five.
    - **What a human with taste would do instead:** Keep the numbers that came out of playtests, even if they're round, and write down why each one moved.

17. **A voice with no contractions and the same triad**
    - **Severity:** Probable
    - **Where:** src/i18n/en.js (no "don't", "isn't" or "won't" in 489 lines); `<meta name="description">` in index.html and assets/icons/og.png ("One allocation. One city plan. One night."); `city.wendmouth.b` ("If the county falls, it falls here."); `city.tarnholm.b` ("whoever holds them decides where the cases go"); `ev.siren`.
    - **Why it reads as no-intent:** It's an even, polished register with nobody speaking. The triad I flagged is still on the share card.
    - **What a human with taste would do instead:** Let people on the radio talk like people, cut the triad, and keep at most one zinger per screen.

18. **The doc and its lint enforce what's easy, not what's visible**
    - **Severity:** Probable
    - **Where:** tools/lint-design.mjs (line 16 whitelists `#2a2724`, which DESIGN.md never lists); `globalAlpha = 0.9` and `0.6` in src/render/renderer.js (lines 341, 872) slip past the tint rule; `.files .case.locked .seal { font-size: var(--t12); }` in css/main.css (line 394) vs "Stencil never appears below 20px"; "full-bleed plan" vs the phone bands.
    - **Why it reads as no-intent:** The lint greps for em dashes and the word "black". The colour that fills a third of every screen isn't in the palette, and nobody noticed.
    - **What a human with taste would do instead:** Fewer rules, checked by looking at screenshots, with the desk colour in the palette like everything else.

19. **Rule changes only half reach the briefing**
    - **Severity:** Probable
    - **Where:** Tarnholm case files with Scattered, Swarm and Rush hour on (my k-83-brief-crop.jpg); `renderBrief` in src/ui/menus.js.
    - **Why it reads as no-intent:** 520→832, 1→3 and 8→45 are struck and highlighted, "More cases expected 28" changes silently, and the typed briefing still says "The site is on the west bank".
    - **What a human with taste would do instead:** Build the prose from the amended mission too, and mark every figure that moved.

20. **The report: "Where it held" answers "when", and the log rounds**
    - **Severity:** Probable
    - **Where:** desktop-10-results.jpg, my k-32-win-bottom.jpg ("Where it held: No infections after the first minute."); `ev.won` in src/sim/sim.js (line 1650, `Math.round`) vs `pct()` floor in src/ui/dom.js; "Score ·" in desktop-09-defeat.jpg.
    - **Why it reads as no-intent:** The title got renamed to fit a win but the content didn't. The log can say "100% accounted for" while the form says 99.8%. The empty score is a dot because the dash was banned.
    - **What a human with taste would do instead:** Name the street or shelter that took the pressure, use one rounding function everywhere, and print "no score" in words.

21. **Localisation seams**
    - **Severity:** Probable
    - **Where:** `.switch::after { content: 'OFF' }` in css/main.css (line 303), shown in my k-51-de-settings.jpg; the select arrow over "Englis▾h" (phone-portrait-11-settings.jpg) and "Deutsc▾h"; the German HUD "Tagesanbruch / in" wrapping in my k-52-de-plan.jpg; `bandMarks` aria-label "3 of 3" hard-coded; commit "Polish and German regenerated".
    - **Why it reads as no-intent:** Three languages are on the feature list, but nobody opened Settings in any of them.
    - **What a human with taste would do instead:** Put every visible string through i18n, test the longest language first, and ship fewer languages if you can't check them.

22. **A separator nobody looked at**
    - **Severity:** Nitpick
    - **Where:** og.png ("BROWSER ·WORKS OFFLINE"), desktop-11-settings.jpg ("right-drag ·1 finger"), my k-11-shelter-preview.jpg ("Smith's Parade ·105"), desktop-09-defeat.jpg ("Where it broke ·03:02").
    - **Why it reads as no-intent:** The source has spaces on both sides. Overpass's middle dot just doesn't look like it, and that's in the share image.
    - **What a human with taste would do instead:** Look at the rendered text, then use thin spaces, a different separator, or a comma.

23. **View-source leftovers, new edition**
    - **Severity:** Probable
    - **Where:** Duplicate comment at src/render/fx.js lines 114–115; "DESIGN.md section 6" in src/audio/audio.js line 1 (Sound is 7) and "section 7" in src/i18n/en.js line 1 (Copy is 8); "tools/perf runs" in src/main.js line 472 (no such file); `fps: false` in src/game/save.js and `.fps` in css/main.css; `updateZombies` and "Zombies only push..." in src/sim/sim.js; "deliberately ordinary" in src/game/autoplan.js; "// 1. Typebar ... // 7. Bed" in audio.js with unnumbered sounds in between; `'v1.1'` in src/ui/menus.js vs "1.0.0" in package.json.
    - **Why it reads as no-intent:** These are edit scars. Text got rewritten around code that didn't move, and nobody reread it.
    - **What a human with taste would do instead:** A cleanup pass that reads comments as carefully as code, and one version number.

24. **Screens that are still the default kit**
    - **Severity:** Probable
    - **Where:** Title list with dotted leaders (desktop-01-title.jpg); Settings and Records as centred modals over a dimmed title (desktop-11-settings.jpg, desktop-12-records.jpg); five identical Shelter+Post pairs on the title's live plan (desktop-01-title.jpg); result buttons wrapping "Next city" alone onto a second row (my k-32-win-bottom.jpg); editor defaults "Sheet 1129", truncated to "Sheet 112", and an unformatted "2329" beside "2 329" everywhere else (my k-76-editor-test-empty.jpg); "Capital" wrapping alone in Any city (desktop-14-any-city.jpg); briefing panel covering the map's right edge (desktop-02-city-select.jpg).
    - **Why it reads as no-intent:** Every one of these is what a layout does on its own when nobody art-directs it.
    - **What a human with taste would do instead:** Lay out each screen for its content: Settings as a page in the binder, results buttons on one line with Next city first, real defaults in the editor.

25. **README and history**
    - **Severity:** Nitpick
    - **Where:** README.md (7 lines, ends "Built with Claude Code."); git log (one author, five commits at 01:58:33–34, "Polish and German regenerated").
    - **Why it reads as no-intent:** The README is a stub, and I'm told the real one comes last, so this is just a note. The history is a script splitting one dump into tidy commits.
    - **What a human with taste would do instead:** Commit as you work, and write the README for a player: what you do, the controls, and one GIF of a shelter breaking.

Verdict: last time I said nobody opened the binder. This time somebody opened it, found my review inside, and typed it up. Next round, surprise me with one thing I didn't ask for.
