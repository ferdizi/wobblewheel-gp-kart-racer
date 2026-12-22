# wobblewheel-gp-kart-racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ferdizi/wobblewheel-gp-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ferdizi/wobblewheel-gp-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Wobblewheel GP is an original kart racer in the browser: eight racers,
three laps, three tracks (Sunset Speedway, Coral Coast Circuit and Neon
Canyon Run), drift boosts with charge tiers, comeback items (Turbo Pepper,
Bubble Shield, Spark Orb, Banana Peel, Magnet Mitt and the Comet Crown),
boost pads, a shortcut gate on every track, a live minimap, lap counter,
position tracker and a finish line you can cross first. All art and sound
are drawn and synthesised in code; there are no assets and no network calls.

Controls: W/↑ accelerate, A D/← → steer, Shift + steer to drift (release
for boost), E/Space/click to use an item, S/↓ brake, P pause, R restart,
M mute. Pick your track and kart colour in the menu.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The hand-in program copies `game/` and `screenshots/` to the output
directory and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
