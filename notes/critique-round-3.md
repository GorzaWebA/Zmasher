# Zmasher, round 3: Kai checks if anyone's home

Last time I said a designer with taste "takes three notes, bins five, and comes back with something I'd never have thought of." So DESIGN.md now has a section 12, "Review notes we didn't take", and it has exactly five bullets. I said "surprise me with one thing I didn't ask for", and I got exactly one: "Last night in pencil". The commits are still my list with the numbers taken off: 0c32649 is "First night ticks only what you did; phones frame the outbreak; strips arrive on time" (my 4, 9 and 8), 4774b59 is "words for small numbers, contractions, no middle dots, no triad" (my 6, 17, 22 and 15), and dae4bd0 says "Settings and Records turn over the contents page instead of floating as centred modals", which is my item 24 almost word for word. They come out every four and a half minutes: 09:49:53, 09:54:22, 09:58:34, 10:02:59, 10:07:26. So now even the meta-notes are a spec. Look at which notes got binned, though. Ordering the campaign by how it actually plays, keeping numbers that came out of playtests, having someone who reads Polish check the Polish: those are the notes that need a person to sit down and do something. Hold-to-sound and a shorter cover are the other two. Everything that could be done by editing files got done. Everything that needed a human got a paragraph explaining why it wasn't needed.

The reasons don't hold up either, and the code says so. Section 12 says "Scripted win rates measure the scripts. Lisby-on-Wend is hard for them because its meander rewards gates, which the planners barely use." The comment at the top of src/game/autoplan.js says the planners are simple "so that a win rate says something about the town, not about them." Those two sentences contradict each other, and "barely use" is generous. There isn't a single line in autoplan.js that places a gate, a barricade, a mine strip, a charge, a corridor or a hold point. Four of the nine units and the whole Steer row have never been touched by a balance run. The county standard in notes/tuning.md is still set from "scripted wins". And the first night asks you to "Close a street with a Barricade or a Gate", which no balance run has ever done.

This is the worst thing in the build. src/sim/mutators.js says the rule-change multipliers "reflect how much each one cut the scripted planners' win rate in balance runs", and notes/tuning.md repeats it. tools/balance.mjs has never applied a rule change. `git log -S mutator -- tools/balance.mjs` returns nothing, and no version of notes/balance.txt ever mentions one. What actually happened is in commit 2ba01ee: the values went from 1.15, 1.2, 1.25, 1.3 to 1.12, 1.35, 1.24, 1.18, 1.27, 1.41, 1.09, and the commit message says "multipliers from play". There was no play. Upgrades got the same treatment in the same commit: 1.2 became 1.21, 1.08 became 1.09, 1.15 became 1.18, with a new comment saying they "were picked so each one changes a balance run by a few points". The balance tool never passes `mods` to the Sim. Then section 12 says "none of them pretend to be tuned to the unit", while the rule-change chips on the case file print "×1.41" right on the button. Last round the numbers were fake-irregular. Now they come with fake receipts.

Then I played it. On Lisby-on-Wend the first radio line is "Outbreak confirmed on Smith Street, 14 cases." (desktop-05-outbreak-early.jpg, my k20-lisby-start.jpg). Lisby has two sites with seven cases each, on two different streets. The event takes `this.outbreaks[0]?.street` and the total count, and it passes `sites` to the template, which ignores it. Kesby does the same thing with "Furrier Alley, 14 cases" (seq-10.jpg). Shelters now go by their door number, which fixes my St Ida's complaint. It also means the radio starts sentences with numerals all night: "27 St Guthlac's Walk is full. Send the rest somewhere else." (seq-10.jpg, seq-11.jpg), "23 Gallows Terrace is full", "11 Sallowthorpe Road is full" (my k31), "37 Ashthorpe Road ist voll" (de-desktop-05-outbreak.jpg). DESIGN.md section 8 says "never a numeral at the start of a sentence". Their fix for the briefings was to swap digits for words, which gives Marrowgate "...slow and heavy, hard on barricades. two bridges over the Lyde.", a sentence starting with a lowercase "two". Nobody read either result aloud, even though the commit title is "Copy read aloud".

Open the Binder mid-run and the night pauses: 102.3 s stays 102.3 s. Press Settings in that Binder and the clock starts again behind the page: 103.85 s after a second and a half (my k31-binder-settings.jpg). The tray pokes out from under the Settings page (k22, de-desktop-11-settings.jpg), and on a German phone the telegram "37 ASHTHORPE ROAD IST VOLL" lies on top of the Settings page, right over "Spielstand-Code zeigen" and "Kopieren" (de-phone-portrait-11-settings.jpg). Then there's R. The HUD prints "Restart [R]". The call-in tray numbers itself QWERTY by position, which was my idea last time. In Marrowgate R is Lance (desktop-06/07/08: "R" over Lance, "R" on Restart). In Kesby it's Grey Blanket (seq-10.jpg). In Tarnholm and Lisby it really does restart, instantly, with no question. My Lisby run went from 80.9 s to 0.9 s on one keypress. Section 12 turns down hold-to-sound because "Enter is easy to hit by accident". R is on the same row as the call-in keys and it deletes your night.

The labels are the funniest bug. `label()` in src/render/renderer.js now clamps every label into the viewport, as DESIGN.md asked ("Labels stay on screen"). It never asks whether the thing the label belongs to is on screen. So on a phone in Kesby (my k52-pp-run70.jpg) there's a neat column of six shelter tallies, "83/83, 75/118, 79/82, 69/69, 63/79, 76/87", stacked against the right edge of the screen with no shelters anywhere near them. It's a legend nobody designed. In the planning view they're cut off at the edge ("0/83", "0/118" in k50-pp-plan.jpg). On desktop the Marrowgate shelter "92/104" floats at the left edge of the screen while the camera is a whole district away (desktop-07, desktop-08, phone-portrait-07/08). "Symbols claim their space first", but they don't claim it from each other: on the title the shelters and posts overlap in a pile (phone-portrait-01-title.jpg, phone-landscape-11-settings.jpg). Speaking of the title, commit dae4bd0 says the "Title demo rotates planners so it isn't five identical pairs". desktop-01-title.jpg is five Shelter+Wardens' Post pairs, and so are desktop-11 and desktop-12. All three planners put a post on every shelter door ("Every shelter gets a guard on the door"). On Tarnholm, balanced, sensible and turtle build the identical plan: 1 800 spent and 196 sheltered every time (my k10 runs). They changed the input and never looked at the output.

The first night no longer ticks on a timer. Now it ticks on unit type instead of on what the line says. I put a Wardens' Post in a random street with no shelter on the map, and "Put a Wardens' Post between the outbreak and the shelter" got ticked, 2/6 (k45-slip.jpg). Any call-in at all ticks "Drag a Low Pass along a street full of cases". Step one is "Tap the red rings to read the outbreak". Do that and press Escape to close the card, and the card stays up and the Binder slides out on top of it (k70-esc-card.jpg), because the card isn't a tool or a selection, so Escape falls through to `openMenu()`. My Marrowgate loss (k33-marrow-report.jpg) says CITY LOST and "Lost to infection 331", then "Noted in the records: Nobody left outside". That rule never checks if you won.

The languages are not "written to the same rules as the English", whatever section 12 says. `words()` in src/i18n/i18n.js "spells out one to nine where the language has the words". German and Polish apparently don't have a word for two, because neither file has a `num.*` key, so German gets "2 Brücken" and "5 Brücken zu verlieren". The Polish briefings dodge numeral grammar by shoving the number behind a colon: "Mosty nad rzeką Lyde: 2", "mostów do stracenia: 5", "razem 2". Polish Kesby says "Biegaczy: szybcy, kruchy", a plural and a singular in one list. The German HUD says "Dämmerung in" (de-desktop-03-planning.jpg), which on its own reads as dusk, while the briefing calls the same clock "Tagesanbruch in". The commit says "German dawn label shortened", so the word got swapped to fit the box. Hotbox is "Glutkasten" in German and "Gorąca Skrzynka" in Polish, both just the English nickname translated word for word. The German standing order is "Jeder Fall liegt bis Tagesanbruch. Zähle Menschen, nicht Patronen.", which is clumsy German and uses the informal "du" form for a 1983 office order. On a German phone the tally label "Im Schutzraum" wraps and pushes 327 a row below the other numbers (de-phone-portrait-05-outbreak.jpg). The German screenshot pass was supposed to catch overflow, and it caught it, and nothing changed. There's no Polish screenshot at all. And tools/.i18nadd.py, a hidden dotfile, writes all three languages from one JSON blob.

The honest part. The symbols are much better: real silhouettes, and the blue triangle is the actual civil-defence sign (my k60-symbols.png). Enter on the case files now opens the plan once, and then arms the siren before sounding it (k03, k04). Telegrams are newest-wins with stale ones dropped. In the default night, doing nothing but call-ins on Tarnholm now loses at dawn with 92.6% (k10-tarn-none-callins.jpg). The one round number they kept, the county standard of 98 and 99 in 100, comes with a sentence explaining it, and that's the right call. And "Last night in pencil" is a real idea, the first thing in three rounds I didn't write. The trace shows up on the plan you're about to fix, and that's exactly where it belongs. It's also faint crosses on a map already peppered with black people-squares, and "broke here at 06:46 last night" sits over the river (my k34-marrow-pencil.jpg, k34-crop.jpg). The README is still a stub that ends "Built with Claude Code." I'm told the real one comes last, so it's just noted.

(My own captures are the `k*` files in /tmp/kai/r3/. Everything else is in notes/shots/round-3/.)

## Last time's list

1. **The whole build is my last review, executed as a spec:** Still there, and now the meta-notes are spec too: exactly five notes binned, exactly one surprise, and the commit titles are my items again.
2. **The tutorial's best score comes from building nothing:** Mostly fixed. The default night with call-ins only loses at dawn (k10), and a roof clause and a roof term in the score were added. balance.txt still shows call-ins-only containing Tarnholm 4 times in 8, all Adequate, at 98.1 to 99.4% alive with nobody under a roof.
3. **Balance numbers that ignore their own balance run:** Half-fixed. The fake percentile bands are gone and there's one stated standard now. It's still bots only, and the bots never use four units. Best win rates go 7/8, then 2/8, 2/8, 3/8, 3/8, 2/8, and a *random* plan won Rookhythe 1 time in 2.
4. **A first-night checklist that ticks itself and hides what it points at:** Half-fixed. No timer, skipped steps get struck through, and portrait opens on the outbreak. But ticks go by unit type (k45), Escape on the outbreak card opens the Binder (k70), and in landscape "12 cases" is under the threat board and "+7" is under the card (phone-landscape-15).
5. **Shelter names handed out by placement order:** Fixed. The new door numbers break the copy rules instead (see Top 25, item 7).
6. **The digits rule, applied by find-and-replace:** Half-fixed. The blurbs read fine now. "two bridges over the Lyde." starts a sentence in lowercase, and `words()` only works in English.
7. **Template holes and refusals printed twice:** Fixed ("released on square M6", one refusal). There's a new template lie: one street named for two sites.
8. **Telegrams that lag, contradict their comment and cover controls:** Mostly fixed. The strip now repeats the log line word for word right underneath it (phone-portrait-06) and floats above the Settings page (de-phone-portrait-11).
9. **On phones, the action happens under the HUD:** Half-fixed. There's still desk showing between the boards and the sheet (phone-portrait-03/05, k50-pp-plan), the telegram's top edge sits on the Low Pass line under the Lance target (phone-landscape-07), and the shelters are off-screen with their tallies pinned to the edge (k52-pp-run70).
10. **Enter opens the plan with the briefing glued on top:** Fixed.
11. **Symbols built from one template, reading as stock icons:** Mostly fixed. They're real silhouettes, but the perspective is mixed and Grey Blanket is the weather app's fog icon.
12. **Labels still slide under symbols and off the screen:** Half-fixed, plus a new bug: labels stay on screen even when their shelter doesn't, and symbols still overlap each other.
13. **Effects drawn off the paper, and the sunflower is back:** Fixed. Blots are clipped to the sheet. DESIGN.md section 6 still says "ragged stipple" though.
14. **Placing a shelter still ends in a red error:** Fixed. Hovering an owned unit names it in ink.
15. **Rivers and streets named by formula:** Mostly fixed. Rivers have their own names now. The vocabulary is tiny: Smith Street hosts Lisby's outbreak *and* Kesby's arrivals.
16. **Round numbers swapped for jittered numbers:** Still there, and now with invented provenance (Top 25, item 1).
17. **A voice with no contractions and the same triad:** Half-fixed. Contractions arrived. The triad is still in the meta description, the OG card, the README and two briefings, and "That code would not open." survived.
18. **The doc and its lint enforce what's easy, not what's visible:** Half-fixed. The desk colour is in the palette and literal alphas get caught. "44 by 44" and "View: top-down" are broken and no lint can see it.
19. **Rule changes only half reach the briefing:** Half-fixed. The prose now opens with a disclaimer that it's describing a different night.
20. **The report: "Where it held" answers "when", and the log rounds:** Half-fixed. It names a post when it can. Two of my Tarnholm wins still said "No infections after the first minute." Rounding is consistent now.
21. **Localisation seams:** Half-fixed. OFF is translated now. "Dämmerung", the wrapped German tally and the missing number words are new seams.
22. **A separator nobody looked at:** Fixed, mechanically: "Drag, or right-drag, One finger" and "Wheel, Pinch" kept their capitals (desktop-11-settings.jpg).
23. **View-source leftovers, new edition:** Mostly fixed. New: a hidden .i18nadd.py with a dead variable that writes keys in reverse.
24. **Screens that are still the default kit:** Half-fixed. Settings and Records are pages now and the contents page leads with the campaign. The demo is still five pairs, and the case files are still three islands on a desk.
25. **README and history:** Still there. The README is a stub (noted) and the commits come four and a half minutes apart.

## Top 25 giveaways

There are 24 here. I ran out of things I'd defend, and I'm not padding.

1. **Tuned numbers with made-up receipts**
   - **Severity:** Obvious
   - **Where:** Header comment in src/sim/mutators.js ("Multipliers reflect how much each one cut the scripted planners' win rate in balance runs"); notes/tuning.md "Rule changes"; `UPGRADES` comment in src/game/campaign.js ("picked so each one changes a balance run by a few points"); commit 2ba01ee ("multipliers from play"); tools/balance.mjs (`new Sim({ map, grid, mission, plan })`, no mutators, no mods, ever); every version of notes/balance.txt (zero rule-change lines); the "×1.41" chips on the case file; DESIGN.md section 12 ("none of them pretend to be tuned to the unit").
   - **Why it reads as no-intent:** The values were nudged off round (1.2 to 1.21, 1.15 to 1.12, 1.3 to 1.41) in the same commit that wrote the justification. Nothing was measured. That's a number with a backstory written afterwards, and it's on the button.
   - **What a human with taste would do instead:** Either measure it (add rule changes to the balance run and paste the table), or say the truth: "guessed, will tune after people play it". A round number with an honest reason beats 1.41 with a fake one.

2. **"Notes we didn't take": five, because I said five**
   - **Severity:** Obvious
   - **Where:** DESIGN.md section 12 (five bullets; my round-2 line was "bin five"); "Last night in pencil" (my line was "surprise me with one thing"); commits 0c32649, 4774b59, 99ec750, dae4bd0; `autoPlan` comment in src/game/autoplan.js vs section 12's "Scripted win rates measure the scripts".
   - **Why it reads as no-intent:** The push-back is itself an executed note, down to the count. The declined items are the ones that need a person (watching someone play, ordering by real difficulty, playtest numbers, checking Polish), and the reasons contradict the code's own comments.
   - **What a human with taste would do instead:** Get one friend to play Tarnholm and Lisby and write down where they got stuck. Push back with that, not with prose.

3. **Balance runs that never touch half the toolbox**
   - **Severity:** Obvious
   - **Where:** src/game/autoplan.js (places only shelter, wardens, longwatch, hotbox and mortar); notes/balance.txt (best strategy per city 7/8, 2/8, 2/8, 3/8, 3/8, 2/8; "random" wins Rookhythe Heights 1 of 2 at 83.3% alive, a better rate than any real strategy there; call-ins-only wins Tarnholm 4 of 8); notes/tuning.md ("Scripted wins keep 96% to 99.8% alive, so 98 and 99..."); `tut.block` "Close a street with a Barricade or a Gate".
   - **Why it reads as no-intent:** Barricade, Gate, Mine Strip, Charge, Corridor and Hold point have never been balanced against anything, and the county standard rests on runs that ignore them. City one is a cliff edge followed by a plateau, and nobody reacted to random beating the planners.
   - **What a human with taste would do instead:** Teach the bots to close streets, or admit they can't and play the cities yourself. Fix the curve so city two isn't as hard as city six.

4. **Settings restarts the night; the telegram sits on top of Settings**
   - **Severity:** Obvious
   - **Where:** Binder > Settings during a run (my k31-binder-settings.jpg: 102.3 s with the Binder open, 103.85 s 1.5 s after Settings opened); k22-lisby-settings.jpg and de-desktop-11-settings.jpg (tray poking out under the page, log still typing "1 Ga..."); de-phone-portrait-11-settings.jpg (telegram over "Spielstand-Code zeigen" and "Kopieren").
   - **Why it reads as no-intent:** The page that "turns over" was written for the title screen and dropped into a live game without checking the clock or the stacking order.
   - **What a human with taste would do instead:** Pause the sim for any binder page, hide the strip and the tray behind it, and resume only when the player says so.

5. **R means Restart, Lance, Grey Blanket, or "delete my night"**
   - **Severity:** Obvious
   - **Where:** `CALL_KEYS = 'QWERTY'` and `if (k === 'r' ...) return this.app.restartRun()` in src/ui/game.js; the "Restart [R]" button in desktop-06/07/08 next to "R" over Lance; seq-10.jpg ("R" over Grey Blanket and "Restart [R]"); my Lisby test (80.9 s to 0.9 s on one keypress, no confirmation).
   - **Why it reads as no-intent:** Positional hotkeys (my note) and a letter shortcut (an older one) were both added and never checked against each other. Section 12 worries about Enter by accident and leaves an unconfirmed reset sitting on the call-in row.
   - **What a human with taste would do instead:** Keep run controls off the call-in row (Backspace or Shift+R), and confirm a restart once there's more than a few seconds of night to lose.

6. **Shelter tallies pinned to the edge of the screen as a fake legend**
   - **Severity:** Obvious
   - **Where:** `label()` in src/render/renderer.js (clamps `lx`/`ly` into the viewport with no check that the anchor is visible); my k52-pp-run70.jpg (six tallies stacked on the right edge), k50-pp-plan.jpg ("0/83", "0/118" cut at the edge, and "7 cases" with the 7 under a Wardens' Post); desktop-07/08 and phone-portrait-07/08 ("92/104" and "+11, 02:15" at the left edge with their owners a district away); phone-portrait-01-title.jpg and phone-landscape-11-settings.jpg (symbols overlapping symbols).
   - **Why it reads as no-intent:** "Labels stay on screen" was implemented as a rule and never looked at once the camera moved. A number with no thing attached is worse than no number.
   - **What a human with taste would do instead:** Drop labels whose anchor is off-screen, or turn them into edge arrows that point at the shelter. Add symbols to each other's collision set.

7. **Every radio call about a shelter starts with a numeral; a briefing starts in lowercase**
   - **Severity:** Obvious
   - **Where:** `houseName()` in src/sim/placement.js plus `ev.shelterFull` ("{name} is full."); seq-10.jpg and seq-11.jpg ("27 St Guthlac's Walk is full"); k21 and k31 ("23 Gallows Terrace", "11 Sallowthorpe Road", "2 Cistern Lane"); de-desktop-05 ("37 Ashthorpe Road ist voll"); the Marrowgate briefing ("...hard on barricades. two bridges over the Lyde."); DESIGN.md section 8 ("never a numeral at the start of a sentence").
   - **Why it reads as no-intent:** Two fixes from two of my notes collide, and the copy rule is broken by its own fix. The commit is literally called "Copy read aloud".
   - **What a human with taste would do instead:** "Shelter at 27 St Guthlac's Walk is full", or "St Guthlac's Walk, number 27: full." Start the Marrowgate line with "The Lyde has two bridges."

8. **The first radio line names one street for two outbreaks**
   - **Severity:** Obvious
   - **Where:** `this.event('outbreak', { sites, cases: initialZ, street: this.outbreaks[0]?.street })` in src/sim/sim.js; `ev.outbreak` in en.js ignores `{sites}`; desktop-05-outbreak-early.jpg and my k20 ("Outbreak confirmed on Smith Street, 14 cases." on Lisby, 7 + 7 on two sites); seq-10.jpg (Kesby, "Furrier Alley, 14 cases").
   - **Why it reads as no-intent:** It's the very first thing the radio says, and it's wrong on every multi-site city. The data to get it right is passed in and thrown away.
   - **What a human with taste would do instead:** One line per site ("Seven on Smith Street. Seven on Wool Lane."), or "Outbreaks confirmed at two sites, 14 cases."

9. **The first night ticks unit types, not instructions, and Escape opens the wrong thing**
   - **Severity:** Obvious
   - **Where:** `commitPlace()` and the call-in branch in src/ui/game.js (`if (type === 'wardens') this.tick('wardens')`, any ability ticks `'callin'`); my k45-slip.jpg (Post "between the outbreak and the shelter" ticked with no shelter on the map, 2/6); `key()` Escape branch (falls through to `openMenu()` when the site card is up), my k70-esc-card.jpg.
   - **Why it reads as no-intent:** The checklist text makes spatial promises the code never checks, and the tutorial's step one leaves you staring at a pause menu.
   - **What a human with taste would do instead:** Tick "between" only when the post covers the path from the site to a shelter. Tick Low Pass only for Low Pass. Make Escape close whatever card is open first.

10. **The title demo is still five Shelter+Post pairs**
    - **Severity:** Obvious
    - **Where:** desktop-01-title.jpg, desktop-11-settings.jpg, desktop-12-records.jpg, phone-portrait-01-title.jpg; `attract` in src/main.js (rotates `['balanced', 'turtle', 'sensible']`); "Every shelter gets a guard on the door" in src/game/autoplan.js; my k10 Tarnholm runs (all three planners build the identical 3+3 plan, 1 800 spent, 196 sheltered); commit dae4bd0 ("so it isn't five identical pairs").
    - **Why it reads as no-intent:** The commit message claims a fix the screenshot in the same commit disproves.
    - **What a human with taste would do instead:** Hand-place a demo plan that shows off a gate, a corridor and a bad decision, so the cover sells the game's ideas.

11. **Telegram and log say the same sentence twice; the log strands word fragments**
    - **Severity:** Obvious
    - **Where:** `log()` in src/ui/game.js (the same `msg` goes to the log and the toast); phone-portrait-06-outbreak-chaotic.jpg and de-phone-portrait-05-outbreak.jpg (strip and log line stacked, identical); `.log` `max-height: calc(N * 18px ...)` in css/main.css; orphan tails "M6." (phone-landscape-07/08), "Steps." (desktop-07/08), "Tanner Yard." (desktop-06), "woandershin." (de-phone-portrait-05), "a while to believe it." (phone-landscape-05).
    - **Why it reads as no-intent:** "The log shows whole lines" was read as whole *visual* lines, so it cuts entries in half and leaves the full stop.
    - **What a human with taste would do instead:** Make the strip the headline and the log the record, so the strip says less ("ASHTHORPE ROAD FULL"). Scroll the log by entry, never by line.

12. **German and Polish aren't on the same rules**
    - **Severity:** Obvious
    - **Where:** `words()` in src/i18n/i18n.js ("where the language has the words"; de.js and pl.js have no `num.*`); German briefings "2 Brücken", "5 Brücken zu verlieren", "hart zu Barrikaden"; Polish "Mosty nad rzeką Lyde: 2", "mostów do stracenia: 5", "Biegaczy: szybcy, kruchy"; `hud.dawn` "Dämmerung in" vs `files.dawn` "Tagesanbruch in" (de-desktop-03 vs de-desktop-02); "Glutkasten", "Gorąca Skrzynka"; `cover.note` "Jeder Fall liegt bis Tagesanbruch. Zähle Menschen..."; de-phone-portrait-05 ("Im / Schutzraum" pushes 327 a row down; "Neu / starten"); no Polish screenshots; tools/.i18nadd.py (one JSON blob, three languages).
    - **Why it reads as no-intent:** The section 12 defence ("written to the same rules", "so overflow shows up") is contradicted by the files and by its own screenshots.
    - **What a human with taste would do instead:** Get one native reader per language or ship English only. Size the HUD for German.

13. **A commendation printed on a lost city**
    - **Severity:** Probable
    - **Where:** `nooutside: c => c.r.sheltered >= c.r.population * 0.5` in src/game/achievements.js (no `won` check); my k33-marrow-report.jpg (CITY LOST, "Lost to infection 331", then "Noted in the records: Nobody left outside").
    - **Why it reads as no-intent:** The title says the opposite of the line two boxes above it. Nobody read a losing report end to end.
    - **What a human with taste would do instead:** Award it only on a win, and rename it to something true when the night was lost, or just don't give it out.

14. **Phones: desk bands, off-screen plans, and a postcard-strip map**
    - **Severity:** Obvious
    - **Where:** phone-portrait-03/04/05 (desk band between the boards and the sheet, with DESIGN.md saying "full-bleed plan"); my k50-pp-plan.jpg (dark band above the siren, all shelters off-screen right); phone-landscape-02-city-select.jpg (the case-file map squeezed into a 220px strip between two panels); phone-landscape-15-first-night.jpg ("12 cases" under the threat board, "+7" under the card); phone-landscape-07 (the telegram's top edge sits on the Low Pass line under the Lance target); phone-landscape-13-editor.jpg (the "Tap to add points" hint covers the Name field).
    - **Why it reads as no-intent:** Each layout has a rule written for it, and nobody checked a single frame against it.
    - **What a human with taste would do instead:** On a phone, show one panel at a time (list, then map, then briefing). Frame the camera on the plan's units. Park hints where no field lives.

15. **Touch targets under the doc's own minimum; "Tap" on a desktop**
    - **Severity:** Probable
    - **Where:** Measured in my phone runs: Restart and Re-plan about 65×40 (portrait and landscape), the speed buttons 40×40 in landscape, against DESIGN.md section 11's "Minimum touch target 44 by 44px"; desktop-13-editor.jpg ("Tap to add points. Double-tap to finish the street." on a mouse screen); desktop-15-first-night.jpg ("Tap the red rings").
    - **Why it reads as no-intent:** The rule is written down and the lint can't see it. One string serves every device.
    - **What a human with taste would do instead:** 44px on everything you press mid-run, and "Click" on desktop (the controls table already knows which device it's on).

16. **Symbols in four perspectives under a rule that says one**
    - **Severity:** Probable
    - **Where:** DESIGN.md section 4 ("View: top-down, like the plan", then "Rotor Six a helicopter in profile", "Low Pass a bomber from below"); src/render/symbols.js; my k60-symbols.png (side-view mortar, Hotbox, rifle and helicopter; a top-down bomber; Tin Can, "an armoured car", drawn as a side-view tank; Grey Blanket as the weather app's fog icon; Charge reads as a tap); phone-landscape-08 (bomb blots and gas both grey, hard to tell apart); the fx.js blot comment ("heavier on the side the blast threw") vs `lean = rnd()`.
    - **Why it reads as no-intent:** The doc's first line and its glyph list disagree, and the code comment claims physics that's actually a random hash.
    - **What a human with taste would do instead:** Pick one view (top-down plan symbols, like real overlay stencils) and draw everything that way. Make the scorch lean along the bomber's track.

17. **Briefings that still aren't from the map**
    - **Severity:** Probable
    - **Where:** `city.kesby.b` ("A planned grid... The lines cut the town into quarters") vs seq-00 to seq-11 (a river with four bridges down the middle, curved streets on the west side, never mentioned); `city.lisby.b` with no measured fact at all; `files.amendNote` ("The notes below are for an ordinary night.").
    - **Why it reads as no-intent:** DESIGN.md says briefings quote facts measured from the map. Two of six are hand-written, and rule changes get a disclaimer instead of new prose.
    - **What a human with taste would do instead:** Write each briefing while looking at its map. With rule changes on, write the night you're actually getting.

18. **Every outbreak the same size, every crowd sprinkled evenly**
    - **Severity:** Probable
    - **Where:** `casesPerSite` in src/game/campaign.js (7+7 Lisby, 7+7 Kesby, 6+6+6 Marrowgate, 7+7+7 Rookhythe, 6×4 Wendmouth); desktop-14-any-city.jpg (Holmwick 8+8, "+10, 02:00"); populations all in tens, nights all in thirty-second steps; `nextCaseMark *= 2` ("Case count past 25/50/100"); phone-portrait-02 and phone-portrait-14 (pre-siren people as a uniform pepper of black squares).
    - **Why it reads as no-intent:** Real outbreaks aren't evenly split, and "where the crowd stands is the planning question" doesn't hold when the crowd stands everywhere.
    - **What a human with taste would do instead:** One big site and one small one. Crowds packed at the market, the station and the church, and thin in the suburbs.

19. **Copy shapes: the blurb template, the triad and the leftovers**
    - **Severity:** Probable
    - **Where:** Case-file blurbs in src/i18n/en.js ("Market town. One street worth the name." / "Harbour town. Every pier is a dead end." / "Hill town where two rivers meet. Nothing here runs straight."); `city.kesby.b` ("fast, fragile, the reason to close crossings early"); `city.marrowgate.b` ("slow and heavy, hard on barricades"); `<meta name="description">` in index.html ("shelters, barricades and marksmen", then spend, sound and count), og.png and README ("marksmen", which is not a unit); `ed.badCode` "That code would not open."; `site.lead` ("within 46 m of them, so build around it", a them/it mix with the jittered constant printed); `stat.hp` "Holds 160" on the Long Watch card (desktop-04-tooltip.jpg) vs shelters that "hold" people.
    - **Why it reads as no-intent:** The same sentence shapes repeat across screens, and the triad comes back every time a line gets rewritten.
    - **What a human with taste would do instead:** Break the blurb pattern (one plain fact, no quip). Cut the triad. Call hit points "Takes" or "Toughness".

20. **Screens laid out as islands on a desk**
    - **Severity:** Probable
    - **Where:** desktop-02-city-select.jpg (list left, a 530px map postcard in the middle, the briefing hanging from y=380 at the bottom right, "Open the plan" above the text you're meant to read first); desktop-14-any-city.jpg (panel bottom right under 400px of empty desk); desktop-01-title.jpg (bottom 40% of the contents page empty, §6 alone in its row).
    - **Why it reads as no-intent:** The panels are where the anchoring put them, not where the content needs them.
    - **What a human with taste would do instead:** Make the map the page on the case files, with the briefing clipped to it like a slip. Let the contents page end where its content ends.

21. **A name generator with too few words**
    - **Severity:** Nitpick
    - **Where:** src/map/names.js; Smith Street hosts Lisby's outbreak (desktop-05) *and* Kesby's arrivals (k50-pp-plan); Miller Lane, Miller Row and Miller Parade within four seconds of Kesby's log (my phone run); Brennwick, the editor default, on the River Tarn (desktop-13); "Lishithe Road".
    - **Why it reads as no-intent:** Twenty trades and a dozen saints get stretched over six towns, and it shows in the log.
    - **What a human with taste would do instead:** A bigger, per-town pool, and no repeated root within one town.

22. **Separator and label fixes done by replace**
    - **Severity:** Nitpick
    - **Where:** desktop-11-settings.jpg ("Drag, or right-drag, One finger", "Wheel, Pinch", with capitals kept after the comma); arrival labels drawn through their own arrows and over the rings (phone-portrait-03 "+8, 01:50", desktop-15 "+7, 01:35"); placement range ring drawn over the desk (phone-landscape-04-tooltip.jpg).
    - **Why it reads as no-intent:** Middle dots were swapped for commas, but nobody fixed the sentence casing around them.
    - **What a human with taste would do instead:** Rewrite the cell as a sentence ("Drag, right-drag or one finger") and give arrival labels the same collision rules as everything else.

23. **View-source: a hidden script that writes strings backwards**
    - **Severity:** Nitpick
    - **Where:** tools/.i18nadd.py (dotfile; `after_local = k` is assigned and never used, so each new key is inserted after the same anchor); src/i18n/en.js (`'num.9'` down to `'num.1'` in reverse, and `hud.sirenAgain`, `cover.coop.none` and `files.seal` dumped at the end, out of their sections); `key:` fields in src/sim/defs.js that the positional tray ignores; `.checklist { top: calc(130px ...) }` in css/main.css, overridden by `placeChecklist()`.
    - **Why it reads as no-intent:** A tool for writing three languages at once, with a bug that leaves its fingerprints in the file order.
    - **What a human with taste would do instead:** Edit the dictionaries by hand, sorted, delete the dead fields, and delete the CSS the JS overrides.

24. **README and history**
    - **Severity:** Nitpick
    - **Where:** README.md (still a stub; noted, since the full one comes last); git log (round-3 commits at 09:49:53, 09:54:22, 09:58:34, 10:02:59 and 10:07:26, one author, titles that are my items).
    - **Why it reads as no-intent:** The history is a metronome.
    - **What a human with taste would do instead:** Commit when something is done, and write the README for someone deciding whether to play.

Verdict: you finally made one thing I didn't ask for, and it's the best idea in the game. Now go find out if a person can play the other twenty-four things, because so far only bots have.
