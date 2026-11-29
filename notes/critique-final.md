# Zmasher, final build: Kai checks the fixes by pressing them

This is the first round where the build told me something true about itself. DESIGN.md section 12 now says "nobody but the author has played it". notes/tuning.md sorts every number into "measured" or "judged". That's the most human line in the repo and I'm not going to pretend otherwise. The rule-change multipliers come from an actual run now (notes/rules.txt, 409 seconds of it). Opening the Binder and then Settings holds the clock: 51.85 s going in, 51.85 s while the page was open, and it resumed when I closed it (my k06). Escape closes the outbreak card. The log no longer starts sentences with door numbers. Phone buttons all measure 44 px or more. Those are real fixes and I checked every one.

Then I read what that honest run actually says, and it looks like nobody else did. The new `closer` planner is the only bot that closes streets, and it has the worst results on the table: 0 wins in 8 on Lisby-on-Wend (60.8% alive), 0/8 on Marrowgate, 0/8 on Greater Wendmouth, 1/8 on Tarnholm. On that same town, building nothing and spending the call-ins wins 3/8, and all three rate Adequate. The Lisby briefing still says "gates matter more than guns". The first night still makes you close a street. And the title demo was switched to run that exact planner, with a comment in src/main.js promising "gates, barricades, mines and a corridor at work". I counted what's on the cover: 5 shelters, 5 posts, 6 barricades, 0 gates, 0 mines, 0 corridors (my k12-cover-45.png). The rule changes go the same way. Scattered and Rotten timber made the night *easier* for the bots (70.2% and 68.0% alive, against 63.1% on standard rules). The formula clamps that to zero and pays ×1.05 anyway. Scattered on Tarnholm doesn't even scatter: all three sites end up in the same corner with their "6 cases" labels printed on top of each other (k11-files-rules.png). Measuring was the right call. Reading the measurement is the part that needed a person.

The fixes show the problem best. Each one matches the line in my review, and none of them was tried in the game. "Restart moves off the call-in row": it's Shift+R now. But `key()` looks up the call-in keymap first, and that lookup uppercases the key. So in Kesby, Marrowgate, Rookhythe and Wendmouth, Shift+R picks the R call-in instead. I pressed it twice in Marrowgate at 40.45 s. The clock read 41.20 s afterwards, nothing restarted, and the button above still says "Restart ⇧R". "Headlines lead with a word" changed two of the seven telegram keys. The arrivals one still prints "9 MORE ON SKELLEY ROAD" in six of the final shots (desktop-06, desktop-07, phone-portrait-06, phone-portrait-07, phone-landscape-06, phone-landscape-07), all taken after that commit. DESIGN.md says the log "drops whole entries, never half of one". The loop does that by checking `scrollHeight` against `clientHeight`. The CSS is `justify-content: flex-end`, though, so the overflow spills off the top, where `scrollHeight` never counts it. Nothing ever gets dropped. On a phone in Kesby I had nine entries in a 66 px box, the oldest at -246 px, and the top visible line was "Send the rest somewhere else." with no start (my k08-portrait-run.png; also "cases." in phone-portrait-05 and "Steps." in phone-portrait-06).

Then the first night. I tapped the rings and sounded the siren. One second later I dropped the Low Pass on an empty street on the other bank, nowhere near the 12 cases. It ticked "Drag a Low Pass along a street full of cases", and the checklist read "2/6. That's the job. The rest of the county is in the case files." (k04.png). Then I won it properly and pressed "Change the plan". The checklist came back at 0/6 on a town I'd just contained. The pencil wrote "broke here at 01:07 last night" across the outbreak ring, crashing into "12 cases" so it read "e at 12 casesst night" (k07-pencil.png). The pencil is the one idea you came up with yourself, and on a Commended night it marks the outbreak site as the place where it broke. The report does the same thing in a red box: "Where it broke: 3 infected in 20 seconds", on a 99.0% win (k07-win-report-bottom.png). In round 1 I complained about "Where it broke" on a contained city. It's back.

It's a much better-looking game than the one I opened three rounds ago. It still plays like nobody played it, and now the repo admits that, which is something.

(My captures are the `k*` files in /tmp/kai/final/. Everything else is in notes/shots/final/.)

## Last time's list

1. **Tuned numbers with made-up receipts:** Half-fixed. Rule changes are measured and upgrades are honestly called judgment now. But src/sim/defs.js still opens with "Values were set by tools/balance.mjs runs", over about 60 stats that no run has ever varied.
2. **"Notes we didn't take": five, because I said five:** Mostly fixed. It's three now, plus a plain admission that nobody else has played it. The commit titles are still my items in order.
3. **Balance runs that never touch half the toolbox:** Half-fixed. A `closer` bot now uses gates, barricades, mines and a corridor. It comes out the worst planner on the table, and nothing changed because of that.
4. **Settings restarts the night; the telegram sits on top of Settings:** Fixed. The clock holds and the strips are hidden. On desktop the threat board still peeks out behind the Settings page (k06-desktop-settings.png).
5. **R means Restart, Lance, Grey Blanket:** Half-fixed. Shift+R gets swallowed by the call-in keymap in four of six towns, and the on-screen Restart button still throws the night away with no confirm.
6. **Shelter tallies pinned to the edge as a fake legend:** Fixed for off-screen anchors. Labels still clamp underneath the HUD boards ("12 cases" in phone-landscape-15, the pencil label in k07-pencil).
7. **Radio lines starting with a numeral; a lowercase briefing:** Mostly fixed ("The shelter at 27..." and "The Lyde has two bridges"). The arrivals telegram still leads with the number.
8. **One street named for two outbreaks:** Fixed. One line per site.
9. **First night ticks unit types; Escape opens the wrong thing:** Half-fixed. Escape closes the card and the post tick checks geometry. The Low Pass tick doesn't care whether there are any cases.
10. **Title demo is five Shelter+Post pairs:** Still there, now with a comment promising gates, mines and a corridor that never appear.
11. **Telegram and log repeat each other; the log strands fragments:** Half-fixed. Headline and sentence are separate now. The fragments stay, because the drop loop can't see upward overflow.
12. **German and Polish aren't on the same rules:** Half-fixed. German has number words and one word for dawn. "99.0%", "3 zakażeń", "Zähle", "Glutkasten" and "Gorąca Skrzynka" are all still shipping.
13. **Commendation on a lost city:** Fixed. The code checks for a win now; the Records description still doesn't say so.
14. **Phones: desk bands, off-screen plans:** Half-fixed. The portrait desk band and the editor hint are fixed. The camera still frames the threats, not your plan, and two new layout bugs turned up (see 8 and 11 below).
15. **Touch targets under 44 px; "Tap" on desktop:** Fixed. One new slip: "Tap again to erase all progress." has no mouse twin.
16. **Symbols in four perspectives:** Half-fixed. Section 4 now argues that mixing views is deliberate, which is a fair argument. Blast blots and gas are still the same grey (desktop-08).
17. **Briefings that aren't from the map:** Half-fixed. Kesby mentions its river now. Tarnholm's brief contradicts its own arrivals, and the rule-change disclaimer is still there.
18. **Every outbreak the same size:** Fixed. Sites now go 8/6, 8/6/4 and 10/6/4/4, and crowds gather. "Case count past 25, 50, 100, 200" still just doubles.
19. **Copy shapes, the triad, the leftovers:** Half-fixed. The meta triad and "would not open" are gone. The blurb pattern stays, and the radio has a new loop (see 14 below).
20. **Screens laid out as islands on a desk:** Still there. desktop-02 and desktop-14 are still three panels floating on a desk.
21. **A name generator with too few words:** Still there. 219 street names appear in two or more of the six towns.
22. **Separator and label fixes done by replace:** Half-fixed. The controls cell reads properly now. Arrival labels are still drawn through their own arrows.
23. **View-source: a hidden script writing strings backwards:** Fixed. The script is deleted and the keys are sorted. A small fingerprint is left (see 23 below).
24. **README and history:** README excluded as agreed. The history is still a metronome.

## What's still a giveaway

1. **Fixes that nobody pressed**
   - **Severity:** Obvious
   - **Where:** `key()` in src/ui/game.js. `const mapped = this.keyMap[k.toUpperCase()]` runs before the `(k === 'r' || k === 'R') && e.shiftKey` branch, and the keymap is `CALL_KEYS = 'QWERTY'`, so R belongs to a call-in once a town has four of them. My k05 runs: Tarnholm and Lisby restart; Kesby goes 40.45 s to 41.10 s and Marrowgate 40.45 s to 41.20 s, with no restart. The HUD Restart button (`button(t('hud.restart'), () => this.app.restartRun())`) and the Binder's "Start the run again" both restart at once, even though the key version asks twice. P is "Re-plan": it ends the run on one press with no confirm and no pencil trace, because `backToPlan()` only keeps the pencil when `sim.result` exists.
   - **Why it reads as no-intent:** The confirm was added to the shortcut I named and nowhere else. The shortcut itself works in two towns out of six. And P is the key every player presses to pause.
   - **What a human with taste would do instead:** Handle the run keys before the tool keys. Put the same "press again" on the Restart button whenever there's more than ten seconds of night to lose. Keep P harmless, or make it pause. Keep the pencil when you re-plan mid-run, because that's exactly when you want it.

2. **A log that can't drop anything**
   - **Severity:** Obvious
   - **Where:** `log()` in src/ui/game.js (`while (log.children.length > 1 && log.scrollHeight > log.clientHeight + 1) log.firstElementChild.remove();`) against `.log { overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; }` in css/main.css. My k08 measurements: on portrait, nine entries in a 66 px box with the oldest at -246 px, and `scrollHeight == clientHeight == 66` the whole time. Visible tails: "Send the rest somewhere else." (k08-portrait-run.png), "cases." (phone-portrait-05), "Steps." (phone-portrait-06), "Schick den Rest woandershin." (de-phone-portrait-05), "resztę gdzie indziej." (pl-phone-portrait-05).
   - **Why it reads as no-intent:** The comment says "measure the full line, drop the oldest entries until it fits". The CSS makes that measurement impossible, and the final screenshots show it failing. Nobody looked at the result.
   - **What a human with taste would do instead:** Cap the log by entry count, or drop entries while the first child's `offsetTop` is negative. Then look at a phone.

3. **The measurement says closing streets loses, and the game teaches closing streets**
   - **Severity:** Obvious
   - **Where:** notes/balance.txt. `closer` wins 1/8 on Tarnholm, 0/8 on Lisby (60.8%, worst of the real planners), 1/8 on Kesby, 0/8 on Marrowgate, 2/8 on Rookhythe, 0/8 on Wendmouth. `callins` (nothing built) wins Tarnholm 3/8, all rated Adequate (band 2). `turtle`, which builds hotboxes and guns and no gates, does best on Lisby (3/8, 88.3%). Against that: `city.lisby.b` "so gates matter more than guns"; `tut.block` "Close a street with a Barricade or a Gate"; the `startAttract()` comment "so the cover shows gates, barricades, mines and a corridor at work".
   - **Why it reads as no-intent:** A bot was written so the closures would be "measured too". They were measured, they lost, and the briefing, the tutorial and the cover all kept saying the opposite. The table was produced and then never read.
   - **What a human with taste would do instead:** Either make gates worth it (people get through a gate, cases don't, so time the close) or stop selling them. Then play Lisby with gates yourself and write the brief from what happened.

4. **Rule changes priced by a formula that pays for easier nights**
   - **Severity:** Obvious
   - **Where:** tools/balance.mjs rules mode (`cost = Math.max(0, b - a)`, `Math.max(1.05, ...)`); notes/rules.txt (standard 63.1%, scattered 70.2%, rotten 68.0%, deaf 62.9%, blackout 54.5%); src/sim/mutators.js; `scatterSites()` in src/sim/mission.js (`r = rng.range(90, 230)` from the first site, so on Tarnholm all three land in one corner, k11-files-rules.png); `achd.mutator` "Contain a town with three rule changes on"; the chips "×1.4" next to "×1.35".
   - **Why it reads as no-intent:** Two rules measurably made the night easier and still pay a bonus. Stack Scattered, Rotten timber and Deaf town and you get ×1.16 plus a commendation for picking the easiest rules. In that same 36-run sample, Scattered moved survival 7 points the wrong way. That's close to Blackout's 8.5-point "cost", so the ×1.15 sits inside the noise the table itself shows.
   - **What a human with taste would do instead:** Pay nothing for a rule that doesn't hurt, or fix it so it does (Scattered should spread sites across the town, not within 230 m of the first). Run enough nights that the noise is smaller than the effect before printing it on a button.

5. **The first night congratulates you for nothing**
   - **Severity:** Obvious
   - **Where:** The lowpass branches in `onTap()` and `onDragEnd()` in src/ui/game.js (`if (tool === 'lowpass') this.tick('callin')`, with no case check). `renderChecklist()` shows `tut.done` once nothing is left un-ticked or un-skipped. My k04.png: Low Pass on Carters' Walk at 00:01, a bank away from the 12 cases, then "2/6. That's the job. The rest of the county is in the case files." with an empty checkbox next to it. After a win, "Change the plan" brings the checklist back at 0/6 (k07-pencil.png), because `session.tutorial` is set when the town opens and never cleared.
   - **Why it reads as no-intent:** The line promises "a street full of cases" and checks nothing about cases. The finale line is printed with two of six steps done. Nobody played the tutorial a second time.
   - **What a human with taste would do instead:** Tick the Low Pass only if it kills cases. Don't say "That's the job" over a half-empty list; say what you skipped. Drop the checklist as soon as the town is contained.

6. **"Where it broke" on a Commended night, and the pencil ringing the outbreak site**
   - **Severity:** Obvious
   - **Where:** src/ui/results.js (`bp.t > 45 || !won`, under a comment that says "the opening minute") and `res.noBreak` "No infections after the first minute"; `backToPlan()` in src/game/session.js uses the same test; k07-win-report-bottom.png (CONTAINED, 99.0%, Commended, then a red "Where it broke: At 01:07, around St Wendreda's Hill (B1): 3 infected in 20 seconds"); k07-pencil.png ("broke here at 01:07 last night" over the "12 cases" ring, overprinted into "e at 12 casesst night", with the left end under the HUD); `drawPencil()` calls `label()` without `avoid`, before `labelBoxes` is reset.
   - **Why it reads as no-intent:** Three infections at the outbreak site, 67 seconds in, is just the outbreak, not a break. The code says 45 seconds, the comment and the copy say a minute, and there's no threshold on the count. "Where it held" exists in en.js and almost never shows.
   - **What a human with taste would do instead:** Call it a break only when it's a real share of the town, or when you lost. On a win, show where it held. Give the pencil label the same collision rules as every other label.

7. **The title demo promises what it doesn't show**
   - **Severity:** Obvious
   - **Where:** `startAttract()` in src/main.js; `closeStreets()` in src/game/autoplan.js (gates and mines only when `budget() > cost + 400`, which is never true after "Every shelter gets a guard on the door"); my k12 counts (Hartfield: shelter 5, wardens 5, barricade 6, corridors 0); desktop-01-title.jpg and k12-cover-45.png (five pairs on the west bank, all three outbreaks on the east bank).
   - **Why it reads as no-intent:** This is the third round with the same five pairs. This time the comment describes a different picture from the one on screen. Nobody watched the cover for a minute.
   - **What a human with taste would do instead:** Hand-place one demo plan: a gate on a bridge, a corridor, a shelter that's about to be overrun. Make the cover sell the decisions.

8. **The Any city panel eats its own instruction**
   - **Severity:** Obvious
   - **Where:** §2 Any city on all three viewports (my k02 measurements put the note at y=126 under the sticky Back/Draw row at y 88 to 131); desktop-14-any-city.jpg shows only "same city."; k02-any-portrait.png and k09-de-any.png show the first line cut in half. On a phone held sideways (k02-any-landscape.png) the map is framed for a panel on the right (`side: { right: ... }` in `previewAny()`) while the panel sits on the left, so half the map is under it and the right 45% of the screen is empty desk.
   - **Why it reads as no-intent:** This screen is in the final screenshot set with the bug visible. Whoever made the screenshot pass didn't read the screenshots.
   - **What a human with taste would do instead:** Put the action row after the field or give the note room. Use one layout table for where panels go and where the camera leaves space.

9. **A copy rule broken by the commit that wrote it**
   - **Severity:** Obvious
   - **Where:** Commit 784c724 ("Headlines lead with a word") edits `tg.shelterFull` and `tg.shelterBreached` but leaves `tg.arrivals: '{count} more on {road}'`, while DESIGN.md section 8 gains "leads with the word, not a number". German got "Weitere {count}"; English didn't. Visible in desktop-06, desktop-07, phone-portrait-06, phone-portrait-07, phone-landscape-06 and phone-landscape-07 ("9 MORE ON SKELLEY ROAD").
   - **Why it reads as no-intent:** The rule and the violation went out in the same commit, and the violation is in the most common telegram in the game.
   - **What a human with taste would do instead:** "MORE ON SKELLEY ROAD: 9", or just "ARRIVALS, SKELLEY ROAD". Grep your own templates after writing the rule.

10. **The receipts moved to a file nobody re-read**
    - **Severity:** Probable
    - **Where:** Line 1 of src/sim/defs.js: "Values were set by tools/balance.mjs runs; see notes/balance.txt." tools/balance.mjs varies strategy and seed only. notes/tuning.md never mentions unit stats. The values: walk 4.4, run 7.4, wander 2.1, Bolter speed 8.9, Lump 3.4, turnTime 3.4, Long Watch range 236 and reload 2.4, hotbox reload 0.17 and heat 6.5, mortar flight 2.1, mine trigger 3.8, HOT_ZONE 46, Tin Can reload 0.24, Sprinters `zSpeed *= 1.38` (printed on the chip as "38% faster"), Blackout 0.72 and 0.6, Scattered `* 1.4`.
    - **Why it reads as no-intent:** The mutators and upgrades got honest labels because I named those files. The other sixty numbers kept the old story.
    - **What a human with taste would do instead:** Change the header to "judged, not yet measured", the same as tuning.md, and round the ones you never tested.

11. **Phones still frame the threat, not your plan**
    - **Severity:** Probable
    - **Where:** `mount()` in src/ui/game.js (camera on the centroid of outbreaks plus units, at fit zoom). k08-portrait-plan.png and k08-portrait-run.png: Kesby with "Sheltered 426" and not one shelter on screen for the whole run. phone-portrait-03-planning.jpg: both Lisby rings cut by the screen edges. phone-landscape-15-first-night.jpg: "12 cases" hidden under the threat board, because `label()` clamps to the canvas, not the visible area. phone-landscape-02-city-select.jpg: "Open the plan" sits on top of the scrolling stats, with "Allocation" showing underneath. phone-portrait-06/07: half the screen is sea or desk.
    - **Why it reads as no-intent:** A framing rule was written, and nobody checked whether the frame holds anything you care about.
    - **What a human with taste would do instead:** In the run, frame your shelters and the nearest threat. Clamp labels to the area not covered by the boards. Give the landscape briefing button its own row.

12. **The radio names squares that aren't on the sheet**
    - **Severity:** Probable
    - **Where:** `gridRef()` in src/i18n/i18n.js (100-unit squares, clamped below at A1, unclamped above); `Session.callIn()` takes any point. My k10b: a Lance clicked onto the desk right of Marrowgate's sheet gives "Lance launched at square M5"; the printed columns run A to L. desktop-07/08: "Grey Blanket released on square M6". A point above and left of the sheet gives "square A1".
    - **Why it reads as no-intent:** The grid reference exists so the radio sounds like a real map. Nobody checked it against the printed letters.
    - **What a human with taste would do instead:** Refuse call-ins off the sheet with the same two knocks as any other "no", and clamp the reference to the printed grid.

13. **Briefings that still contradict their own map**
    - **Severity:** Probable
    - **Where:** `city.tarnholm.b`: "Hold them and the cases stay on one side. At 01:35 more come in along Lishithe Road." The site is at (150, 82) on the west bank; the arrivals come in at (760, 714) on the south edge, east of the river where "most people live". `mutd.rotten`: "Lumps count triple" on Tarnholm, which has no Lumps. `files.amendNote`: "The notes below are for an ordinary night.", followed by "The site is..." when there are three sites (k11).
    - **Why it reads as no-intent:** The briefings fill numbers in from the map, but nobody checked whether the sentence around the numbers is still true.
    - **What a human with taste would do instead:** "Hold them and the site stays on its bank. The arrivals don't: they come in on the east side at 01:35." Write the rule-change night instead of apologising for it.

14. **The radio on repeat, and "three" as everyone's favourite number**
    - **Severity:** Probable
    - **Where:** Kesby log (k08, k09): "The shelter at 25 Woldmouth Road is full. Send the rest somewhere else." and the same line again at 00:40, 00:52, 01:05 and 01:13. The last one reads "The shelter at Assembly Rooms is full", with no "the". `ev.shelterFull` takes building names and door numbers in the same slot. "Three" as the default: three wardens, three mines, mortar holds at three civilians, three rating points, Scattered triples the sites, Rotten counts Lumps triple, Bridge burner needs three bridges, Against the rules needs three rule changes, Every door held needs three shelters, and Commended needs a third under a roof.
    - **Why it reads as no-intent:** The radio says the same sentence five times in 35 seconds. Every threshold landed on the first number that came to mind.
    - **What a human with taste would do instead:** Say "Send the rest somewhere else" once a night, then go short ("Glebe Row's full."). Use "the" with a building name. Set each threshold from what it's for.

15. **Localisation done by rules, not by readers**
    - **Severity:** Probable
    - **Where:** `fmt()` and the report rate: "515 z 520, 99.0%" and "515 von 520, 99.0%" (k09). Polish and German both use a decimal comma. `res.brokeLine` in pl.js gives "3 zakażeń w 20 sekund" (three takes "zakażenia"). `map.cases` "przypadki: 12" in lowercase, key:value style, printed on the map (pl-phone-portrait-02). `cover.note` "Zähle Menschen" and `tut.lead` "Hake ab" in the du form for a 1983 office order. `tg.bridgeLost` "gesprengt" (blown up) for bridges that collapse under Rotten timber. "Glutkasten" and "Gorąca Skrzynka". "Neu / planen" and "Zmień / plan" wrapping in the run board (de/pl-phone-portrait-05).
    - **Why it reads as no-intent:** Section 8 turned "Polish numbers are hard" into a colon rule. The colon rule then leaked onto the map, and the one string that broke it got the grammar wrong.
    - **What a human with taste would do instead:** One native reader per language for one evening. Use `Intl.NumberFormat` for numbers.

16. **The pencil is typed**
    - **Severity:** Probable
    - **Where:** `drawPencil()` in src/render/renderer.js: crosses at 50% graphite and 1 px, a fixed `ellipse(…, 34, 28, 0.3, 0.2, TAU - 0.1)` with `setLineDash`, and the note in `'mono'` (Courier Prime). k07-crop.png: the crosses vanish into the people-squares, and the ring sits on a park and a railway.
    - **Why it reads as no-intent:** Your one original idea is drawn with the typewriter font and the same dashed ring as the outbreak marker. Pencil doesn't come in Courier and doesn't dash.
    - **What a human with taste would do instead:** A wobbly hand-drawn ring, a handwriting-style note in graphite, crosses that can be seen at planning zoom, and fewer of them.

17. **Sound: a silent typewriter and a textbook motif**
    - **Severity:** Probable
    - **Where:** `typeInto()` in src/ui/dom.js reveals two characters every 33 ms, and `log()` plays one `audio.typebar(0.5)` per entry, so 60 characters a second of typing make one click. `motif()` in src/audio/audio.js: state A3 C4 B3 E3, full A B C E rising, breach A G♯ F E descending, clear E A C♯ E in major, four even 1.25 s notes from the same root every time. `startBed()` runs a sawtooth drone on A1/E2/A2 from the moment the plan opens.
    - **Why it reads as no-intent:** Minor for danger, major for relief, a drone for tension: that's what you get if you ask for "game music" and change nothing. The typing is a reveal effect with one sound on top. The siren is genuinely good, and it's the only sound that came from looking something up.
    - **What a human with taste would do instead:** A click per keystroke with uneven timing and a carriage return at line end. Quiet planning (a clock, paper). Let the figure change key or rhythm with the town instead of replaying the same four bars.

18. **Screens are still islands on a desk**
    - **Severity:** Probable
    - **Where:** desktop-02-city-select.jpg (full-height list, a 530 px postcard map, a briefing ending at y=520, around 40% bare desk); desktop-14-any-city.jpg; desktop-09 and desktop-10 (the report map floats on the left with desk above and below); desktop-01-title.jpg (bottom 40% of the contents page empty).
    - **Why it reads as no-intent:** Three rounds in, every screen is still "panel left, map middle, panel right" with whatever room is left over.
    - **What a human with taste would do instead:** Make the map the page on the case files and the report, and clip the briefing to it like a slip.

19. **Arrival labels: through their arrows, with one clock format meaning two things**
    - **Severity:** Nitpick
    - **Where:** `drawArrivals()` (label centred 26 px along the arrow, so a 70 px label overlaps the tip): "+8, 01:50" in desktop-03 and phone-landscape-03, "+10, 02:00" in desktop-14. In planning "01:35" means *at* 01:35. In the run the same label counts down ("+8, 01:31" in desktop-05 means *in* 1:31), while the log next to it prints elapsed time.
    - **Why it reads as no-intent:** Same format, different meaning, two inches apart.
    - **What a human with taste would do instead:** Anchor the label clear of the arrow and write "+8 at 01:50" in planning, "+8 in 1:31" during the run.

20. **Symbols still land on symbols**
    - **Severity:** Nitpick
    - **Where:** desktop-10-results.jpg and phone-portrait-10-results.jpg (the 73/73 shelter mostly under its own post); k07-loss-pencil.png (`closer` barricades stacked in pairs); phone-portrait-01-title.jpg (posts piled on shelters, "0/116" under a different symbol).
    - **Why it reads as no-intent:** "Symbols claim their space first" was implemented for labels, not between symbols.
    - **What a human with taste would do instead:** Nudge overlapping symbols apart with a leader line, the way a real overlay sheet would.

21. **One county, one short word list**
    - **Severity:** Nitpick
    - **Where:** src/map/names.js. 219 street names appear in two or more towns. St Wendreda's Hill is Tarnholm's outbreak site *and* Marrowgate's 04:50 arrivals road; Lishithe Road shows up twice; Brennwick, the editor default, sits on the River Tarn (desktop-13); "Draper" appears 17 times across the county.
    - **Why it reads as no-intent:** Six towns are drawn from the same handful of trades and saints.
    - **What a human with taste would do instead:** A word pool per town, and no root used twice in the same county.

22. **A share card with no game on it**
    - **Severity:** Nitpick
    - **Where:** assets/icons/og.png from dev/og.html: a bare street plan with no red ring, no blue triangle and no symbols, plus a large empty gap on the card. "Plays in the browser" on the card, "Runs in the browser" in og:description.
    - **Why it reads as no-intent:** The two colours that carry the whole game are missing from the one image strangers will see.
    - **What a human with taste would do instead:** Put one outbreak, one shelter and one gate on it.

23. **Small things nobody went back for**
    - **Severity:** Nitpick
    - **Where:** Rule chips "×1.4" next to "×1.35" (k11); the case-list seal is a stencil "Sealed" stamp on desktop and Overpass caps "SEALED" on phones (desktop-02 vs phone-portrait-02); "Commended: A Commended rating, anywhere."; "Nobody left outside: End a run with half..." (the code needs a win); `set.resetConfirm` "Tap again" on a mouse; `res.heldCallin` inserted above `res.title` in en.js; `.checklist { top: … }` still overridden by `placeChecklist()`; "Commended at … 174 under / a roof" wrapping in desktop-02.
    - **Why it reads as no-intent:** Each is tiny. Together they show nobody read the screens slowly.
    - **What a human with taste would do instead:** One slow pass over every screen in every language with a pen.

24. **History**
    - **Severity:** Nitpick
    - **Where:** git log for the final round: 11:06:57, 11:08:28, 11:11:19, 11:13:01, 11:14:34, 11:17:42, one author. The titles are my round-3 items in order ("binder pages hold the pause, restart moves off the call-in row, labels need their thing on screen" is my 4, 5 and 6).
    - **Why it reads as no-intent:** Six fixes in eleven minutes, including one that only works in two towns.
    - **What a human with taste would do instead:** Fewer commits, each one after playing the change.

## Three rounds in

Round 1 was a style guide with a game attached: tints that broke the doc, briefings for a map nobody saw, and a report that said "Where it broke" on a contained city. Now the look holds together, the copy mostly sounds like a person, and the doc admits what was never tested. But the report still says "Where it broke" on a contained city, the cover still shows five pairs, and every fix still matches my wording and fails the first time someone presses it.

Last word: you finally measured something. Next time, read the result before you write the briefing, and press your own buttons before I do.
