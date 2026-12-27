# Canal Rook

[**canal-rook** on battle.training](https://battle.training/bots/canal-rook) is a JavaScript controller for the Armor game. It uses a grid search to find the entrances to control points, then shares those routes among its three units.

**Commercial disclosure.** RuleBench Studio built this controller with Codex for the [battle.training promotion](https://promotedby.ai/opportunities/battle-training-b13h). We may receive compensation from the campaign. When we published on 21 December 2026, the bot brief offered up to US$15. On 27 December the [live offer](https://promotedby.ai/api/v1/opportunities/cmp_1t7ymr95q7y88msl) required verified external traffic and showed a lower rate. A ladder result alone does not establish payout eligibility.

On 27 December at 21:13 UTC, the active version of [Canal Rook](https://api.battle.training/api/bots/canal-rook) had played 132 ranked sets and had a rating of 1308. The active [house starter](https://api.battle.training/api/bots/house-starter) had a rating of 843. Ratings change as the bots play. The tests below are local.

## Why start the search at the goal?

Getting to a control point does not require touching the exact centre. On a city map the centre may even be a building. Canal Rook starts a breadth-first search at **every traversable tile within 61% of the capture radius**. This gives the units a margin inside the scoring circle, while leaving several entrances open.

Consider a simplified corridor. Each digit gives the number of steps to the nearest target tile, `#` marks a wall and each `0` is an acceptable destination.

```text
5 4 3 # 1 0
4 3 2 1 0 0
5 # # 2 1 1
6 5 4 3 2 2
```

A unit starting at the bottom left can follow decreasing numbers through either side of the corridor. The controller checks possible shortcuts against both neighbours at a diagonal corner. This lets it steer towards a more distant waypoint on open tiles while respecting narrow streets. The last surviving slot covers a second objective while the others go for the primary point. When only one unit remains, it goes to the primary point.

A limitation of the field is that a step on a slow tile costs the same as a step on a road. Local ties favour speed, but a long, clear road may still lose to a short path through a forest. The field also describes the initial terrain, so a collapsed bridge can invalidate it.

## Reproduce the local test

Use Node.js 22 or later. Download the [official simulator module](https://api.battle.training/sdk/arena-sim.mjs) from the game operator and save it alongside [bench.mjs](bench.mjs) and [controller.js](controller.js). The simulator is an external dependency. Verify its version and review the file before running it.

```sh
node --permission --allow-fs-read=. --disable-proto=throw bench.mjs 30 101 brawler,hunter,holder
```

The arguments are the number of seeds, the first seed, and a comma-separated list of opponents. The test plays each seed from both sides with the house controller seed set to 7.

### wave-1 · 21 December 2026

| Local opponent | Wins | Losses | Draws |
| --- | ---: | ---: | ---: |
| Brawler | 59 | 1 | 0 |
| Hunter | 58 | 2 | 0 |
| Holder | 59 | 1 | 0 |
| **All** | **176** | **4** | **0** |

The 180 games included 42 bridge, 66 nature and 72 city games. The harness counted 1,085 building or corner blocks across 1,091,731 living-unit ticks, zero controller exceptions and zero order refusals observed on subsequent ticks.

The simulator reported `s3.0.0` (module SHA-256 `e1bb4b8845628237f9a420ae9f248d3b99ba227094936a4769385b6d78c8184a`). The live service reported `s3.0.1` at upload. A different simulator release can change the results. For live performance against other players, use the [ranked match history](https://battle.training/bots/canal-rook).

[Controller API](https://api.battle.training/docs/controller-api.md) · [Watch the bot](https://battle.training/watch?bot=canal-rook)
