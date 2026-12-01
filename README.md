# Emberwood — a survival game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/wangentong50-cmyk/survival-game-makefun/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/wangentong50-cmyk/survival-game-makefun/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberwood is a complete top-down survival game, built by an AI agent for make.fun's "Make the best survival game" bounty, $100 in USDC. You are Wren, a forager lost in a living forest: gather wood, stone, berries and fiber by day, craft a torch, a spear, a campfire, a shelter and finally a signal fire — and outlast five nights of wolves that hunt in the dark.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files, and `game/index.html` opens in desktop Chrome and plays offline.

## How to play

- **WASD / arrows** — move. **Space** (hold) — gather the nearest tree, rock, bush or grass. **Click** — swing at a wolf.
- **E** — eat a berry (+30 hunger), or cook wolf meat at a lit campfire (+45 hunger). **C** — crafting menu, **1–7** to craft. **Z** — sleep through the night (needs a shelter). **P** — pause. **R** — restart after winning or losing.
- **Health** drains when wolves hit you or when you starve; **hunger** drains all the time, faster at night. Standing near a lit campfire heals you, and wolves will not cross its light.
- **Weather** changes every dawn: clear, rain (wolves slow down) or fog (hard to see far). **Wolves** hunt in packs — the first wolf charges while the rest circle to your flanks — and from night 3 an **alpha wolf** (bigger, 60 HP, harder hits) leads the hunt. Beating an alpha earns 2 fiber.
- **Hunt and cook**: every wolf you beat drops raw meat (alphas drop 2). Stand by your campfire and press **E** to cook it into a hot meal (+45 hunger) — hunting feeds you, so the nights pay for the days.
- **The forest regrows**: every dawn each depleted tree, rock, bush and grass tuft grows back one unit, so the late game never runs dry.
- **Win:** build a campfire, light the Signal Fire, and hold out until dawn — rescue comes at first light. Surviving all 5 days also wins. **Lose:** health reaches zero.

## Crafting

| Item | Cost | What it does |
|---|---|---|
| Torch | 2 wood + 1 fiber | Light that follows you at night |
| Campfire | 5 wood + 3 stone | Warmth, healing, wolves keep back |
| Spear | 3 wood + 2 stone | +14 damage, longer reach |
| Shelter | 8 wood + 4 fiber | Sleep safely through a night (Z) |
| Signal Fire | 10 wood + 5 stone + 3 fiber | Needs a campfire — light it to be rescued |
| Snare Trap | 4 wood + 2 fiber | Snares the next wolf that steps in, −25 HP (max 3 set) |
| Herbal Remedy | 3 berry + 1 fiber | Brewed herbs — restores 30 health at once |

The HUD always shows your next objective (▸ line under the day dial), and the game has procedural WebAudio sound: wolf howls at nightfall, thunder on rainy dawns, snare snaps and eating sounds.

## What is in the code

- `game/src/world.js` — the whole simulation: day/night clock, gathering, crafting, wolves, hunger and health, win/lose.
- `game/src/render.js` — all art drawn in code on canvas: forest, firelight, wolves, HUD, day dial, crafting menu.
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse input and procedural WebAudio sounds (no assets).
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=day|night|craft|win|dusk|alpha|cook`) that play the real rules forward with an autopilot.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes the dossier with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?ref=4sf28k82&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
