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

Each multiplier is twice the survival the rule cost the planners across all six towns, rounded to 0.05, with a floor of ×1.05. From `notes/rules.txt`: Sprinters cost 20 points (×1.40), Rush hour 17 (×1.35), Blackout 8.5 (×1.15). Swarm cost 3, and Scattered, Rotten timber and Deaf town cost the planners nothing (Scattered and Rotten timber actually helped them), so those four pay the floor. A person may find them harder; the measurement says what it says.

## Upgrades (judged, not measured)

Each improvement is meant to be worth about one extra unit, in round steps of ten per cent: +10% allocation, +20% Long Watch range, +20% shelter room and +30% door strength, +30% Hotbox cooling, +40% mortar spotting and Wardens' Post toughness, one more Low Pass, faster reactions to the siren. The balance tool doesn't run upgrades yet.

## Requisition (judged)

Improvements cost one or two points, 11 for the whole list. A campaign town is worth its best rating in points, up to 3, so six Adequate nights (12) buy everything. Typed, real-street and drawn towns don't pay points, or one easy custom map could be farmed for the whole list.

## The planners

`none` builds nothing; `callins` builds nothing and uses every call-in; `random` spends at random; `turtle`, `sensible` and `balanced` shelter the biggest crowds and guard doors and approaches; `closer` shelters crowds, puts a gate or barricade on each outbreak's shortest street route to a shelter, lays a mine strip near the site and draws a corridor from the biggest crowd. None of them detonates a charge or sets a hold point, so those two are untested by the bots.
