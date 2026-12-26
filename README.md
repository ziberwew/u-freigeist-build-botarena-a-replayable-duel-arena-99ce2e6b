# BotArena — a replayable duel arena for autonomous bots

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ziberwew/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ziberwew/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies bid sealed on 30 delivery orders. Watch the duel live, replay a loss
order by order, run a round-robin league, and compare two versions of your bot on
identical seeds. Fully offline, no build step, no network requests.

## Open it

```sh
node serve.ts          # then http://localhost:8077
# or serve game/ with any static HTTP server
```

## The discipline (sealed-bid delivery orders)

- Exactly **30 orders**; each needs **1–5 capacity units** and pays at most **8–28 points** (price ceiling).
- Each bot starts each playing with **24 capacity units**. Cost is **3 points per unit**.
- On every order both bots see the size, the ceiling and their **own** remaining capacity, then
  submit one hidden integer bid or pass. A bid is valid only if **cost < bid ≤ ceiling** and the
  bot has enough capacity.
- The **lowest valid bid wins**; on equal bids the fixed tie priority decides: **seat A** (shown in the UI).
  An order with **no valid bid goes to nobody**.
- The winner spends the capacity and earns **its own bid − cost**.
- The same order sequence is played **twice with the seats swapped** (capacity reset to 24);
  the higher total wins, equal totals draw.

## Screens

1. **Arena** — pick bot X, bot Y and a seed; play/pause/step forward/back through all 60 orders
   with both revealed bids, winner, capacity, running score, a bid heatmap and capacity forecasts.
2. **Replay** — seed and duel-log hash in large type, scrub/step through every order, see *why*
   each order was won/lost, plus a counterfactual ("bid 1 less would have flipped it").
3. **Leaderboard + version comparison** — round-robin of all built-in bots (each pair, both seat
   orders; W/D/L, league points 3/1, average score, Elo), and Taktik v1.0 vs v2.0 against the same
   three opponents on the same seeds with every changed order listed.
4. **Developer** — the bot interface with a copy-paste example, and JSON export/import of a full
   duel log (import recomputes and verifies the log hash).

Determinism: same seed + same two bots ⇒ exactly the same duel log and hash, every time.

## Bot interface / add a bot

A bot is a JavaScript object with `decideBid(visibleState)` returning an integer bid or `null`
to pass. `visibleState = { orderIndex, ordersLeft, size, ceiling, cost, myCapacity, myScore,
seat, tiePrioritySeat, random }` (`random` is a seeded PRNG, so "random" bots stay replayable).
Add your bot object to `builtinBots` in `game/src/bot-interface-sealed-bid.js` and it joins the
arena, league and version comparison automatically. See the Developer screen for a full example.

## Layout

- `game/index.html` + `game/style.css` — shell and styling (system fonts only)
- `game/src/duel-engine-deterministic-replay.js` — seeded PRNG, order generation, bid validation,
  resolution, seat-swap duel, log hash, counterfactuals
- `game/src/bot-interface-sealed-bid.js` — bot interface + Sprint, Marge, Taktik v1/v2, Zufall-fix, Blocker
- `game/src/leaderboard-version-comparison.js` — round-robin + Elo, version comparison
- `game/src/duel-log-export-import-json.js` — log export/download/import with hash verification
- `game/src/arena-ui-live-replay.js` — all four screens, driven by the engine
- `main.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output` (kit requirement)
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged

MIT licensed — see `LICENSE`.
