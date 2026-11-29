# Zmasher, round 1: Kai opens the binder

Okay. The README literally ends with "Built with Claude Code." So I'm not exactly cracking a case here. The question I care about is: if that line wasn't there, would I know? Yes. In about four minutes. And not for the usual reasons, which is the only interesting thing about this.

Because this game has read the list. No purple gradient, no glass, no rounded cards, no emoji, no "Unleash the horde". There's a DESIGN.md with an actual ban list ("Unleash, Elevate, Dive in, Embark, Seamless...") and a rule that says "No em dashes in game copy." I grepped. Zero em dashes in nine thousand lines. Congratulations, that's not a style, that's a scrub. A person with taste doesn't write 170 lines explaining that their asymmetry is "Deliberate" and their spacing is "Deliberately not a uniform 8 grid", with a "Why" column next to every hex code. They just make the thing. Describing intent this hard is the tell. And then the game breaks the document everywhere, which is what happens when nobody holds the product up next to the doc. Tints are supposed to be "flat opacity steps of 12%, 25%, 50%" and the CSS uses 18, 30, 35, 40, 45, 50, 55, 60, 85 and 92. "Offset black is never pure black" and `.btn.primary:hover` is `#000`. "Numbers are always digits" and the very first briefing says "Dawn in six minutes", the Wardens card says "Three wardens", and the design doc's own sample line says "Nine cases." Even the rulebook can't follow the rulebook.

The real giveaway is that nobody looked at the screens. Tarnholm, the tutorial city. Briefing: "One site on the east side of the river." Open desktop-02-city-select.jpg. North arrow points up, the bullseye is on the west bank. The case file blurb says "Two bridges." The generator built three. City two is "Lissau-on-Wend. Old town on a bend of the Wend." The river printed across desktop-03-planning.jpg says RIVER SEDGE. Marrowgate's river is the Ostra. Greater Ostmark's river is also the Ostra. A human writing a briefing for a map looks at the map. This copy was written for a map nobody saw.

Same with the after-action report, which is supposed to be the screen you show your friends. desktop-09-defeat.jpg: "Fewer than 35% of the population left." Two lines down: "360 of 1 040 · 35%." desktop-10-results.jpg: the box is headed WHERE IT BROKE and the text inside says "The plan held." The map right next to it draws a red dashed circle labelled "Where it broke · 00:38" on a city you just CONTAINED. Then on phones (phone-portrait-10-results.jpg) the "Accounted for" row and the Score row are just gone. Why? The table rows have the class `key`, and the CSS that hides keyboard hints on touch screens is `.kbd-hide .key`. So the two most important numbers in the whole game vanish on phones, while the actual keyboard hints on the tool tray (class `.k`, not hidden) stay on screen: "C", "H", "1", "2", "Q", on a device with no keyboard. Generic class names ate the score.

Want to restart a run on a phone? The menu button lives in the ALLOCATION header. It's an ink hamburger on an ink band. I checked the computed colours: rgb(29, 27, 24) on rgb(29, 27, 24). It's a 44 by 44 pixel invisible button (my capture m-01-alloc-head.jpg; hovering doesn't reveal it either). Desktop players have Escape. Phone players have nothing. Nobody ever tapped that header.

Then the "systems". notes/balance.txt covers one city out of six, four runs per strategy, 23 seconds of wall time, and every single win lands in rating band 3. Contained and Adequate never happen. I ran my own throwaway check: on Tarnholm, placing literally nothing keeps 66 to 86% of people alive (still counts as lost because a case is loose at dawn), while the scripted "balanced" plan with lots of shelters ends overrun at 32%. Marrowgate with nothing placed ends at 34.6% and 34.9%, against a fail line of 35%. When I played Tarnholm with a sensible plan it was Commended at 1:38 of a 6:00 clock; the round-1 shot has it done at 0:50. The dawn clock is set dressing on the first two cities. Meanwhile city one already offers nine rule-change chips with score multipliers, a requisition shop with eight upgrades (all greyed out, all labelled "REQUISITION (1)" or "(2)", my k-06-requisition.jpg), hot-seat co-op, an OpenStreetMap importer, a plan editor, three languages, offline mode, share links, a base64 save blob and a frame-rate toggle. There is no tutorial. That's a feature list nobody stopped to play through. Git agrees: thirteen commits, one author, DESIGN.md at 14:18, seven commits stamped 20:53, done by 21:23.

The look is the "classified dossier" starter pack. Big Shoulders Stencil for titles, Courier Prime for anything "typed", cream paper, ink black, one red, one blue, section signs on everything. That is the 2026 purple gradient: it's what you get when you tell a model "make it not look AI". And every panel in the game is the same component: 1.5px border, 6px black spine, black header band, § number. Case files, briefing, HUD, tool cards, context menu, settings, records, results, editor. Same box. The § numbers don't even form a system. §1 is the case files and also the in-game threat panel. §5 is Records and also the after-action report. §4 is the plan editor and also every call-in card. The pause menu is §0, Requisition is §1.7 for no reason, the editor has a heading that just says "§4.4" and then nothing (desktop-13-editor.jpg), and the right-click menu (k-12-context.jpg) has a black header band with no title in it at all.

Mobile is the desktop with the edges cut off. phone-portrait-13-editor.jpg: the tool panel stops at "Name", the map is a strip, and the bottom half of the screen is empty brown. phone-landscape-01-title.jpg: the live plan is jammed into the top-right corner and half the screen is nothing. The doc says "Mobile: landscape first", and landscape (phone-landscape-03-planning.jpg) is the mode where the tool names, the event log and the cases/sites tally all get `display: none`. You're left with a tray of icons where three of them look like envelopes.

Because they do. The Wardens' Post symbol is a box with an X from corner to corner. That's the email icon. Rotor Six is also an X in a box. Drop Squad is a diamond that reads as an envelope flap. On the title screen (desktop-01-title.jpg) the attract mode parks four shelters and four wardens' posts in the middle of town and it looks like an inbox, and on phone-portrait-01-title.jpg their "0/95" labels mash together into "0/95/95/95".

Fine, the honest part, one line each: the street generator makes plans that genuinely look like towns, the numbers are tabular so nothing jitters, and a scrubbable timeline with "where it broke" is a real idea. Then it says "where it broke" on a win.

(Screens named `k-*`, `m-*`, `p-*`, `o-*` are my own Playwright captures, saved in /tmp/kai/shots/. Everything else is from notes/shots/round-1/.)

## Top 25 giveaways

1. **The briefings describe a map nobody looked at**
   - **Severity:** Obvious
   - **Where:** Case files and briefing (desktop-02-city-select.jpg, desktop-03-planning.jpg); `city.*.d` and `city.*.b` in src/i18n/en.js; river naming in src/map/names.js.
   - **Why it reads as no-intent:** Tarnholm says "One site on the east side of the river"; the site is on the west bank with north up. "Two bridges": the generator makes three. "Lissau-on-Wend. Old town on a bend of the Wend": the river on the plan is labelled RIVER SEDGE. Marrowgate and Greater Ostmark both sit on the River Ostra, and so does the fake "Gdansk" you get when OpenStreetMap fails. Copy and map were generated separately and never compared.
   - **What a human with taste would do instead:** Write each briefing while looking at its map, or derive the facts from the map (river name from the city name, site side from geometry, bridge count from the grid). Lissau-on-Wend's river is called the Wend. Obviously.

2. **The only menu button on touch is invisible**
   - **Severity:** Obvious
   - **Where:** In-game HUD, ALLOCATION header (desktop-03-planning.jpg, phone-portrait-03-planning.jpg, my m-01-alloc-head.jpg); `menuBtn` in src/ui/game.js `buildAlloc` with `.btn` colour `var(--ink)` on `.sheet-head` background `var(--ink)`.
   - **Why it reads as no-intent:** Computed colour rgb(29,27,24) on rgb(29,27,24). Restart, Back to planning and Close the binder are unreachable on a phone. It got built, styled and shipped without anyone ever trying to use it.
   - **What a human with taste would do instead:** Paper-coloured glyph on the band, or better a labelled "BINDER" tab, and put Restart right on the HUD during a run. Then test every flow on a phone with no keyboard attached.

3. **Phones lose the score but keep the keyboard shortcuts**
   - **Severity:** Obvious
   - **Where:** After-action report on touch (phone-portrait-09-defeat.jpg, phone-portrait-10-results.jpg, my p-07-results.jpg); `.kbd-hide .key { display: none }` in css/main.css versus the `['key', ...]` rows in src/ui/results.js; tray hints `.tool .k` in src/ui/game.js.
   - **Why it reads as no-intent:** A generic class name, `key`, means both "headline table row" and "keyboard hint chip". On touch, "Accounted for 514 of 520 · 99%" and "Score" disappear. Meanwhile the tray hotkeys use `.k`, which nobody hides, so phone players see "C, H, 1, 2, Q, W, E" and no score.
   - **What a human with taste would do instead:** Name things for what they are (`tr.headline`, `.kbd-hint`), hide every keyboard hint in one rule, and look at the results screen on a phone once before calling it done.

4. **The after-action report argues with itself**
   - **Severity:** Obvious
   - **Where:** desktop-09-defeat.jpg, desktop-10-results.jpg, Records best-scores tab (my m-10-records-best.jpg); src/ui/results.js reason line, `broke` box and `frame()` break-point overlay.
   - **Why it reads as no-intent:** "Fewer than 35% of the population left" sits above "360 of 1 040 · 35%" (34.6 rounded up). On a win the box is titled WHERE IT BROKE and says "The plan held." The map beside it still draws "Where it broke · 00:38" in red on a CONTAINED city, because the overlay only checks scrub time, not whether there was a break. The report says 99%, Records says 98.8% for the same run.
   - **What a human with taste would do instead:** One source of truth. Floor the percentage or show one decimal next to the threshold, retitle the box "Where it held" on a win, never draw the red overlay when the panel says nothing broke, and use the same rounding everywhere.

5. **Rule changes don't change the briefing**
   - **Severity:** Obvious
   - **Where:** Case files with Scattered and Swarm toggled (my k-05-chips.jpg); `renderBrief` in src/ui/menus.js; `mutd.*` strings in src/i18n/en.js.
   - **Why it reads as no-intent:** The map preview redraws three sites of 15 cases each. The fact table still says Outbreak sites 1 and Cases at the start 8, and the typed briefing still says "One site". The mutator descriptions get glued into a run-on that contradicts itself ("...fewer cases each, slower. Four times the cases at a third of the toughness.") while the map shows 15 per site instead of 8.
   - **What a human with taste would do instead:** Build the fact table from the mutated mission. It's a binder, so strike the old number through and write the new one in red pen. And don't show nine mutators on the tutorial city.

6. **Balance that was never played**
   - **Severity:** Obvious
   - **Where:** notes/balance.txt; `bands` and `failBelow` in src/game/campaign.js; desktop-10-results.jpg (Commended at 00:50).
   - **Why it reads as no-intent:** One of six cities, four runs per strategy, 23 seconds of compute. Every win is band 3, so bands 1 and 2 were never observed. My own run: Tarnholm with nothing placed keeps 66 to 86% alive, the scripted "balanced" plan ends overrun at 32%; Marrowgate with nothing placed ends at 34.6% and 34.9% against a 35% line. The tutorial is Commended in under two minutes of a six-minute clock. The fail line is 0.35 in all six cities.
   - **What a human with taste would do instead:** Play every city yourself, watch a first-timer, and tune until the middle ratings actually happen and the clock matters on city one. Give each city its own fail line for a reason you can say out loud.

7. **The whole feature list on day one, and no tutorial**
   - **Severity:** Obvious
   - **Where:** Title menu (desktop-01-title.jpg), chips and Requisition on case files (desktop-02-city-select.jpg, my k-06-requisition.jpg), Settings (desktop-11-settings.jpg), Records (desktop-12-records.jpg), git log.
   - **Why it reads as no-intent:** City one offers nine score-multiplier mutators, eight upgrades you can't buy (all hatched, all "REQUISITION (1)" or "(2)"), hot-seat co-op, OSM import, an editor, three languages, PWA, share links, a base64 save blob and an FPS toggle. No how-to-play, no first-run hint. The 14 achievements map one-to-one onto features (Shared desk = co-op, Draughtsman = editor, Against the rules = mutators) plus "Second thoughts: Restart the same plan 10 times", which rewards pressing a button. Thirteen commits, one author, one afternoon, seven at 20:53.
   - **What a human with taste would do instead:** Ship the campaign and the report. Unlock mutators after city three and Requisition after the first Commended. Cut the FPS toggle and the raw save blob. Spend that time on a guided first night.

8. **A design doc that performs intent instead of having it**
   - **Severity:** Obvious
   - **Where:** DESIGN.md versus css/main.css, src/render/*.js, src/i18n/en.js.
   - **Why it reads as no-intent:** It ships its own anti-AI checklist (ban list, "No em dashes", "Deliberate asymmetry", "Deliberately not a uniform 8 grid", a "Why" column). Then the product ignores it: tints "12%, 25%, 50%" versus 18 to 92% in CSS and 0.1 to 0.9 in the renderer; "never pure black" versus `#000`; a six-step type scale (11/13/15/20/32/56) versus 20-plus sizes from 10 to 84px; stamps "land in 120ms" versus 150ms; "zero radius, everything" versus a round-capped bomber capsule; "numbers are always digits" versus "six minutes", "Three wardens", "Six paratroopers", "Eight bombs" and the doc's own "Nine cases."
   - **What a human with taste would do instead:** Delete every sentence that explains why you're tasteful. Keep the tokens in one file and lint the code against them. Taste shows up in choices; a document that keeps insisting it's deliberate is how you know it wasn't.

9. **Placing a unit ends with an error message**
   - **Severity:** Obvious
   - **Where:** Planning, placing a Shelter with the mouse (my k-10-placed-80ms.jpg and k-11-placed.jpg); `placed()`, `denied()` and `flashAlloc()` in src/ui/game.js.
   - **Why it reads as no-intent:** After the stamp, the tool stays armed and the hatched red preview sits on top of the shelter you just placed, saying "Something is already there." The allocation flashes red on every purchase, even though the doc says red means something is wrong. `denied(reason, x, y)` literally does `void x; void y;` and sends the error to a toast at top centre, nowhere near your click.
   - **What a human with taste would do instead:** Hide the preview on the tile you just stamped until the pointer moves. Flash the allocation in ink or marker yellow. Show the denial at the cursor, since you already have x and y.

10. **Every panel is the same panel, and the § numbers are cosplay**
    - **Severity:** Obvious
    - **Where:** Every screen; `sheet()` in src/ui/dom.js; section numbers in src/ui/menus.js, game.js, forms.js, editor.js, results.js; desktop-13-editor.jpg ("§4.4" with nothing after it); my k-12-context.jpg (empty header band).
    - **Why it reads as no-intent:** One `.sheet` with 1.5px border, 6px spine, black band and § number for case files, briefing, HUD, tooltips, context menu, settings, records, results and editor. The numbers collide: §1 is Case files and the HUD, §2 is Any city and the unit cards, §4 is Plan editor and the call-in cards, §5 is Records and the after-action report, §0 is pause, §1.7 is Requisition. The theme got applied with a rubber stamp, not designed per screen.
    - **What a human with taste would do instead:** Different paper for different jobs: index cards for tool info, a clipboard for the HUD, a carbon-copy form for the report, telegrams for alerts. Number sections once, as a real table of contents, or drop the numbers.

11. **Phone layouts are desktop with the edges cut off**
    - **Severity:** Obvious
    - **Where:** phone-portrait-13-editor.jpg, phone-landscape-01-title.jpg, phone-landscape-09-defeat.jpg, phone-portrait-02-city-select.jpg, phone-portrait-03-planning.jpg, phone-portrait-14-any-city.jpg, my p-02-shelter-card.jpg; viewport meta in index.html.
    - **Why it reads as no-intent:** Editor panel cut off at "Name" with the bottom half of the screen empty; landscape title map shoved into the top-right; landscape defeat leaves the left quarter of the screen blank; case files map is a sliver about 120px tall between two scrolling panels; an 80px dead band between HUD and map in portrait planning; the Shelter card covers the bottom third of the visible map, right where your placement preview lands; "Draw it" sits below the fold on Any City with no scroll cue. `user-scalable=no` stops people zooming the 10px labels.
    - **What a human with taste would do instead:** Design portrait on its own: full-bleed map, a bottom sheet that snaps between peek, half and full, a one-line HUD. Let people pinch-zoom.

12. **"Landscape first" is the mode with the least information**
    - **Severity:** Obvious
    - **Where:** phone-landscape-03-planning.jpg, phone-landscape-05-outbreak-early.jpg, phone-landscape-06-outbreak-chaotic.jpg, phone-landscape-07-abilities.jpg; `@media (max-height: 500px)` block in css/main.css.
    - **Why it reads as no-intent:** `.tool .nm`, `.log`, `.threat .tally` and the HUD headers all get `display: none`. You get an icon-only tray of look-alike glyphs with prices, and with no log a breached shelter only exists as a passing toast. The doc's headline mobile rule produced its worst layout.
    - **What a human with taste would do instead:** In landscape, run the tray vertically down the left edge with names, keep a two-line log, keep CASES and LOST visible.

13. **Unit icons: an inbox, mixed fills, wrong scale**
    - **Severity:** Probable
    - **Where:** Tool tray (desktop-03-planning.jpg, desktop-06-outbreak-chaotic.jpg), map (desktop-01-title.jpg), my m-07-zoom.jpg; src/render/symbols.js.
    - **Why it reads as no-intent:** Wardens' Post is a corner-to-corner X in a box, which is the email icon. Rotor Six is also an X in a box. Drop Squad is an envelope flap. Mortar, Gate, Rotor and Grey Blanket are outline-only, the rest have solid blocks, Shelter and Hold use blue fills. Corridor is a stock share arrow, Hold is a stock flag. Symbols are fixed screen size on a world-scale map, so at overview a shelter covers a whole block and zoomed in a civilian ring is nearly as big as a shelter.
    - **What a human with taste would do instead:** Draw each symbol from what it is (sandbagged doorway, rotor disc, parachute canopy), one fill rule for all of them, and scale symbols with zoom inside a clamp.

14. **Labels and toasts land on top of things**
    - **Severity:** Obvious
    - **Where:** phone-portrait-01-title.jpg ("0/95/95/95"), desktop-10-results.jpg ("13/95" under a wardens' icon), desktop-09-defeat.jpg ("Where it broke 02:36" over a unit), desktop-11-settings.jpg and desktop-12-records.jpg (achievement toasts over the language select and the tabs), phone-portrait-10-results.jpg (toasts over the stats), desktop-13-editor.jpg (toasts following you into the editor), my o-02-osm-loading.jpg (error toast over the HUD); `toast()` in src/ui/dom.js.
    - **Why it reads as no-intent:** No label collision handling at all. Three achievement toasts fire at the same 900ms, stack in a jagged centred column, and survive screen changes.
    - **What a human with taste would do instead:** Leader lines or hidden counts at low zoom. Queue toasts one at a time into a fixed corner. Better, stamp achievements onto the report itself, where you're already looking.

15. **One voice, one sentence shape**
    - **Severity:** Probable
    - **Where:** src/i18n/en.js; case file blurbs (desktop-02-city-select.jpg); Records (desktop-12-records.jpg); meta description in index.html; dev/og.html; README.md; header comment in src/audio/audio.js.
    - **Why it reads as no-intent:** All six city blurbs are "[Type]. [Feature]. [Feature]." Six of 14 achievements start "Contain a city". Every line is a deadpan zinger, and "Anyone under it is a statistic." is lifted straight from the DESIGN.md sample lines. Triads everywhere: "One allocation. One city plan. One night." "Issued to the duty officer. Keep by the telephone. Do not remove from the office." "shelters, barricades and marksmen" (README and meta). "Seven voices, three buses, one compressor."
    - **What a human with taste would do instead:** Let functional lines be boring. Give the jokes to one character, like the radio operator, so they mean something. Vary the shape: a blurb can be one word.

16. **Typography: the dossier starter pack, all shouting**
    - **Severity:** Probable
    - **Where:** Every screen; css/main.css (`.micro`, `.btn`, `.tool .nm`, `.facts dt`, `.toast`).
    - **Why it reads as no-intent:** Stencil plus Courier is the default "military file" pairing. Buttons, labels, fact names, tool names and toasts are all uppercase with tracking, so nothing stands out (the briefing in desktop-02-city-select.jpg is seven caps labels in a row). Over 20 sizes. Tool names at 10.5px and hotkeys at 10px on phones. Stencil at 22px chops letterforms in the case files list.
    - **What a human with taste would do instead:** One display accent used rarely (the stamp), mixed case for labels, four or five sizes, a 12px floor on touch.

17. **Colour: red means everything, grey fails contrast**
    - **Severity:** Probable
    - **Where:** "Sound the siren" button (desktop-03-planning.jpg), allocation flash (my k-10-placed-80ms.jpg), "Not enough allocation." (desktop-04-tooltip.jpg); tokens in css/main.css.
    - **Why it reads as no-intent:** The doc says only bad news is red. The primary call to action is red and spending money flashes red. Graphite #6E685B on paper #E9E2CF is 4.28:1, red on paper is 4.31:1, graphite on paper-2 is 3.57:1, all under AA for the 11 to 12px text they're used on. Cream, ink and vermilion is the default retro-print palette.
    - **What a human with taste would do instead:** Siren button in ink with a red stamp mark, darken graphite to about 5:1, and keep red strictly for danger on the map.

18. **Effects and feedback: flat discs, a sunflower, a silent log**
    - **Severity:** Probable
    - **Where:** desktop-06-outbreak-chaotic.jpg, desktop-07-abilities.jpg, desktop-08-abilities-impact.jpg, seq-00.jpg to seq-11.jpg; src/render/fx.js; `drawEffects` in src/render/renderer.js.
    - **Why it reads as no-intent:** Scorch marks are flat 16% grey circles. Grey Blanket is 140 dots on a golden-angle (2.39996 radian) spiral rotating in place: gas does not do phyllotaxis. The bomber run is a translucent round-capped capsule, the only rounded shape in a "zero radius" game. Countdowns "0.6" and "1.6" float next to the crosshair with no label. Across seq-00 to seq-11, 47 seconds of game time pass, eight people die, and the event log never adds a line.
    - **What a human with taste would do instead:** Ragged ink-stipple scorches, gas as drifting hatch blobs that follow streets, the bomber line as a pencil ruler line with ticks, labelled timers ("LANCE 1.6 s"), and a log line for the first death.

19. **Sound design by function call**
    - **Severity:** Probable
    - **Where:** src/audio/audio.js and every `audio.*` call in src/ui/*.js.
    - **Why it reads as no-intent:** Menus, tools, chips, speed buttons, undo, tabs and switches all call the same `typebar()`. The music is a four-note figure on `setInterval(..., 15000)` with two variants, forever. Each weapon's gunshot uses a fixed filter with no per-shot variation, the placement stamp is identical every time, and "deny" is a 104 Hz square buzz.
    - **What a human with taste would do instead:** A few distinct paper sounds (page turn for screens, pencil scratch for corridors, stapler for confirm), random pitch and filter per shot, and music that reacts to events instead of a timer.

20. **The maps are good; the towns are the same town**
    - **Severity:** Probable
    - **Where:** desktop-01-title.jpg, desktop-03-planning.jpg, desktop-14-any-city.jpg, seq-*.jpg; src/map/citygen.js, src/map/names.js.
    - **Why it reads as no-intent:** Every city is ring road, market square, radial arterials and one rotated grid district (Kessel Junction's west half is a lattice, and in seq-*.jpg the infection traces perfect H and box shapes along it). Five of six campaign cities have exactly three bridges. The names are pan-European soup: Lissau-on-Wend with Tanner's Reach and St Ida's Row, "Avon Dubh", "-brück", "Vrana". The comments keep narrating how realistic it is ("as old roads did", "on purpose", "Chen et al. 2008").
    - **What a human with taste would do instead:** Hand-author each campaign city's signature feature, pick one country's naming and stick to it, and make each city's gimmick (piers, railway line) obvious in the first glance.

21. **Round numbers and tidy steps everywhere**
    - **Severity:** Probable
    - **Where:** src/sim/mutators.js, src/game/campaign.js, src/game/achievements.js, src/sim/defs.js; editor defaults (desktop-13-editor.jpg); co-op handover (my o-05-coop-plan.jpg).
    - **Why it reads as no-intent:** Mutators run ×1.1 to ×1.3 in 0.05 steps, exactly nine of them in a 3×3 chip grid. Upgrades are +8, 15, 20, 25, 30, 30, 30%. Fail line 35% in all six cities. Every shelter holds 95. Achievements trigger at 3, 10, 30, half, 60% and 30 seconds. Editor defaults: 640, 2400, 6, "Untitled". The co-op split is 973 because 1945 halved and rounded.
    - **What a human with taste would do instead:** Numbers that came out of play ("Rotten timber ×1.35 because bridges went in half my runs"). Let one city be weird on purpose.

22. **View-source tells**
    - **Severity:** Probable
    - **Where:** src/ui/game.js (`const snap = this.pending ? at.snap : at.snap;`, `void x; void y;`), src/render/fx.js (`void zoom;`), src/main.js (`debugPlan`, `debugAdvance`, `debugFindWin` on `window.zmasher`; the mission literal copy-pasted three times; `// Maps -----` banners), `'cover.settings.r': ''` in src/i18n/en.js.
    - **Why it reads as no-intent:** A ternary with identical branches. Unused parameters silenced instead of removed. Debug hooks shipped. `const s`, `d`, `r`, `p` well over a hundred times, 193 lines longer than 160 characters. An empty string key that exists only so the template has a right-hand column, which is why the Settings row on the title draws a dotted leader into nothing (desktop-01-title.jpg).
    - **What a human with taste would do instead:** Delete the dead code, gate debug hooks behind a flag, one mission factory, real variable names, and let Settings be a row without a leader.

23. **Menus that are the default menu in a costume**
    - **Severity:** Probable
    - **Where:** Title (desktop-01-title.jpg), pause (my m-03-binder-menu.jpg), context menu (my k-12-context.jpg), case files (desktop-02-city-select.jpg), tray (desktop-03-planning.jpg, my k-07-plan-empty.jpg), Settings (desktop-11-settings.jpg).
    - **Why it reads as no-intent:** The title is Play / Custom / Multiplayer / Editor / Achievements / Settings with dotted leaders, and the right column mixes status ("0 of 6 cities"), instructions ("type a name") and nothing. Pause is a centred modal with four or five stacked full-width buttons. The context menu is Remove / Details / Cancel. Locked campaign rows still get the yellow hover (Marrowgate in desktop-02). Tray hotkeys skip numbers because locked units keep theirs (Tarnholm reads 1, 2, 3, 6, 7). Settings has a "Drone" slider named after the synth patch and a "Show frame rate" toggle.
    - **What a human with taste would do instead:** Restart and Back to planning on the HUD, the context menu titled with the unit and street, a "SEALED" stamp on locked cities, hotkeys numbered by position, "Music" instead of "Drone", and the save blob behind a "Copy save code" button.

24. **Icon files with leftovers in them**
    - **Severity:** Nitpick
    - **Where:** assets/icons/favicon.svg, assets/icons/icon.svg, icon-*.png.
    - **Why it reads as no-intent:** favicon.svg contains `<rect x="21.5" y="21.5" width="0" height="0"/>`. icon.svg ends with a dangling `M146 432`, a third red hatch line that was never drawn. The mark is a generic letter in a box with a red dot, and the favicon is light-on-dark while the app icon is dark-on-light.
    - **What a human with taste would do instead:** A mark taken from the game, like the shelter triangle stamped on a map corner or a red-pen circle around a street. Clean the SVGs by hand.

25. **README and history**
    - **Severity:** Nitpick
    - **Where:** README.md, git log.
    - **Why it reads as no-intent:** Two sentences and a credit line. No controls, no rules, no screenshot, plus the "shelters, barricades and marksmen" triad again. Every commit has the same author and lands in one afternoon, seven of them in the same minute.
    - **What a human with taste would do instead:** Write the README a player wants: what you do, the controls, and a GIF of a shelter getting breached because you put it in the wrong street.

Verdict: someone made a really convincing binder and then nobody ever opened it. Play your own game on a phone, then call me.
