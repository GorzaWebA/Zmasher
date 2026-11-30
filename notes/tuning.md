# Why the numbers are what they are

Each number below changed at least once. This is the reason it sits where it does now, and whether that reason was measured or judged. Measured means `notes/balance.txt` (`npm run balance -- 8`) or `notes/rules.txt` (`npm run balance -- rules 3`). Judged means someone decided it and nothing has checked it yet.

Nobody but the author has played it. Every measured number here comes from scripted planners, which are worse than a person at call-ins and never set a hold point or blow a charge. Treat the measurements as a floor for difficulty, not a verdict.

## The county standard (judged, checked against runs)

A contained city is a pass. Adequate keeps 98 in 100 alive. Commended keeps 99 in 100 and has at least a third of the town under a roof by the end.

The rule is the same in every town so it can be said in one sentence. Scripted wins keep 89% to 100% alive, so 98 and 99 split the clean nights from the ragged ones. The roof clause exists because Tarnholm can sometimes be contained by building nothing and spending the call-ins (3 nights in 8 in the latest run), which shelters nobody, and the office shouldn't commend that. Every scripted plan that builds shelters puts 38% to 79% of the town inside, so a third is a floor a real plan clears.

## Score (judged)

10 a head for everyone alive, 4 more for each person under a roof, minus 15 for each person our own fire killed, plus a fifth of the unspent allocation. Before the roof term, building nothing on Tarnholm scored 5 579 against 5 219 for a three-shelter plan; `tests/campaign.test.mjs` now checks that a sheltering plan outscores building nothing on the same night.

## Tarnholm (measured)

- 12 cases at the start, not 8. With 8, doing nothing but call-ins won 5 nights in 8.
- One Drop Squad, in the air until 01:20. With two available from the start, call-ins alone won half the nights; with none, every planner lost at dawn with stragglers loose.
- A six-minute night. Lengthening it didn't help the planners (they lose to stragglers, not the clock) but made building nothing lose harder.

## Outbreaks and crowds (judged)

A town with several sites gets them in shares of 1.5, 1, 0.7 and 0.55, so there's a big one and a small one rather than an even split. People are thin in the suburbs, thick in the centre, and gather round the market, the station and the churches. The gathering was halved after the first try made Marrowgate and Greater Wendmouth unwinnable for every planner.

## Fail lines (judged)

42% in Tarnholm down to 30% in Greater Wendmouth. A town is written off when fewer than that share are left alive. Scripted losses below the line never recover, so the line ends a dead night early instead of making you watch it.

## Allocations and prices (judged)

Prices are in fives because the price list is: 70 for a Barricade up to 620 for a Mortar Section. An allocation is roughly the sum of a sensible plan for that town (shelters for about 40% of the people, a post per approach, two closures) plus room for one mistake, so it lands in fives too. In co-op each officer gets half, rounded to the nearest 5.

## Shelter capacity (judged)

46 + 6.5 × the square root of the block's area in cells, clamped to 58–160, plus 30% next to a church, hall or station. Square root because a building's useful floor grows slower than its plot. 58 is the smallest number that still makes a shelter worth its 260.

## Rule changes (measured)

Each multiplier is twice the survival the rule cost the planners across all six towns, rounded to 0.05. A rule that costs less than five points pays nothing, because five points is about the spread between runs of the same night. From `notes/rules.txt` (48 nights per rule): Sprinters cost 23 points (×1.45), Rush hour 20 (×1.40), Scattered 15 (×1.30), Blackout 10 (×1.20), Swarm 8 and Rotten timber 8 (×1.15 each). Deaf town cost 2.5, inside the noise, so it pays ×1.00 and is there for the change of pace. Scattered used to drop its extra sites near the first one and measurably made nights easier; it now spreads them across the town.

## Upgrades (judged, not measured)

Each improvement is meant to be worth about one extra unit, in round steps of ten per cent: +10% allocation, +20% Long Watch range, +20% shelter room and +30% door strength, +30% Hotbox cooling, +40% mortar spotting and Wardens' Post toughness, one more Low Pass, faster reactions to the siren. The balance tool doesn't run upgrades yet.

## Landing ground (measured against one planner)

300, a queue of 30, up to 20 lifted every 55 s from 45 s after the siren. The first lift comes after most people have believed the siren and walked, so a pad near a crowd is full by then; 20 of 30 leaves some waiting, so the pad stays a target between flights. Over a six-minute night that's at most six flights, about 120 people: a big shelter's worth for a little more than a shelter's price, paid for with a queue that has no walls. A pad goes on open ground only (17 of the 25 cells round it walkable), so about a third of the streets in a town will take one.

It started at 24 every 50 s. With that, the `airlift` planner won five Kesby nights in eight where no other planner won more than one; at 20 every 55 it wins three. Raising the price to 380 instead did the same; keeping the price and slowing the helicopter keeps the pad something you can afford next to a shelter.

## Decoy horn (measured against one planner)

150, about two barricades. It sounds for 60 s from the siren, pulls every case within 64 m that isn't already on someone, and makes the rest prefer it to a person up to 60 m nearer. Cases knock it at 0.3 of the usual rate, so a handful mill round it for the whole minute and a horde of a dozen has it down in about 20 s.

It started at 75 s with a 90 m lead, and with it the `airlift` plan (decoys ringed with mines, nothing else new) won six Lisby-on-Wend nights in eight against a best of three for every other planner. At 60 s and 60 m it wins three; at 50 s and 45 m, one. On Kesby Junction, with the earlier numbers, taking out the decoys lost all three test nights (36% alive on average), taking out the landing grounds lost all three (35%), and taking out the call-ins won one (58%): each part matters and none wins alone. A person may still find the combination too easy; the first thing to try is a shorter horn, not a higher price.

With both units at their final numbers, `notes/balance.txt` has `airlift` winning three nights in eight on each of Lisby-on-Wend, Kesby Junction, Marrowgate and Rookhythe Heights and one on Greater Wendmouth: level with or a little ahead of the best other planner on each town, not the runaway it was.

## County watch (simulated)

Nine towns, ten nights, five fallen to lose. A town not visited goes up one level a night, so a report left twice falls. A fallen town gives each quiet neighbour a 30% chance of a first report each night, and there's a 45% chance of a new report somewhere (certain if nothing is reported). A commended night clears the reports next door.

Those numbers were set by running the rules alone: 1 500 counties per win rate, going to the worst town each night. Winning every night keeps all nine towns. Nine nights in ten keeps the county 86% of the time with about seven towns standing; three in four, 54%; three in five, 24%; under half, 5%. `tests/watch.test.mjs` checks that three in four lands between 35% and 75%.

A watch night grows with the night and the town's level: 5 cases a site plus 0.3 a night, 15% more and an extra site once it's spreading, arrivals from night four, an allocation of 3.9 a head plus 300 a site. The bots win about half of the first nights and few after night four, about where they stand in the campaign from Tarnholm to Kesby. The draw is three of the nine other units and two call-ins, so some nights have no way to close a street and some have no guns but the wardens; that's the point of it.

## Requisition (judged)

Improvements cost one or two points, 11 for the whole list. A campaign town is worth its best rating in points, up to 3, so six Adequate nights (12) buy everything. Typed, real-street and drawn towns don't pay points, or one easy custom map could be farmed for the whole list.

## The planners

`none` builds nothing; `callins` builds nothing and uses every call-in; `random` spends at random; `turtle`, `sensible` and `balanced` shelter the biggest crowds and guard doors and approaches; `closer` shelters crowds, then puts a gate or barricade on each outbreak's route to its two nearest shelters, a mine strip near each site and a corridor from the biggest unsheltered crowd, and guards with what's left. `airlift` shelters a third of the town, puts a landing ground with a post beside it at each of the next two crowds, and a decoy horn ringed with mines beside each outbreak on the side away from the people. None of them detonates a charge or sets a hold point, so those two are untested by the bots.

What the table says about closures: `closer` keeps up with the other planners on Tarnholm and wins about one night in eight elsewhere, but it's the weakest on Lisby-on-Wend, where gates on the shortest routes also slow the people heading for shelter. The briefings no longer claim that gates beat guns anywhere; that claim is waiting for a person to test it.
