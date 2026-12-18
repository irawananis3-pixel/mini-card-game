# Lantern Duel — Kampung Card Table

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![make.fun rank](https://make.fun/badge/best-card-game-20261218-0000/irawananis3-pixel/mini-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![make.fun reward](https://make.fun/badge/best-card-game-20261218-0000/irawananis3-pixel/mini-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

A one-on-one card duel at a night-market warung table, built for the
make.fun "best card game" bounty. Plain HTML/CSS/JS, no build step, no
network requests, no image or audio files — the kampung night, the
lanterns and every sound effect are generated in code.

## How it plays

- Each round the rival secretly commits a card and **telegraphs its band**
  (LOW 3–6, MID 7–10, HIGH J–A) in an intent bubble; one of their cards
  also lies face-up on the table. The Lantern Master sometimes bluffs.
- You play one number card. Higher effective value wins the trick and the
  **difference is damage** to the loser's health. Ties sting both sides.
- The **trump suit** (Ember 🔥, Leaf 🌿, Water 💧, Star ⭐) adds +4 and
  rotates every 3 rounds.
- **Special cards** cost lantern oil (you gain 1 oil per round):
  🛡️ Bamboo Shield blocks the next damage, 🔥🔥 Double Flame doubles your
  next won trick, 👁️ Peek reveals the rival's hand, 🃏 Sleight Swap trades
  your lowest card for their highest, 🍵 Warm Tea heals 5, 🏮 Fresh Oil
  refills oil and draws a card.
- **Campaign:** beat Bu Sri the warung keeper, Bang Becak the pedicab
  racer, then Master Lentera. Between matches you pick 1 of 3 reward cards
  to add to your deck and recover some health.
- Rivals play with habits, not dice: they dump low cards into your shield,
  save aces, shield and heal when hurt, and go for the kill when you are
  nearly out.

## Controls

- Mouse: click a card (hover lifts it).
- Keyboard: `1`–`7` play a card, `←`/`→` + `Enter`/`Space` choose,
  `?` help, `P` pause, `M` mute, `R` restart.
- `?seed=<number>` replays a deterministic set of decks.

## Run it

```sh
node serve.ts          # then open http://localhost:8080/
```

Or serve the `game/` folder with any static HTTP server and open
`game/index.html`.

## Layout

- `game/index.html`, `game/style.css` — page shell and the CSS-drawn scene.
- `game/src/cards.js` — suits, specials, deck building, the three rivals.
- `game/src/ai.js` — rival card choice, intent telegraphs, bluffing.
- `game/src/game.js` — pure duel rules (tricks, damage, campaign, rewards).
- `game/src/render.js` — title, duel table, win and loss screens.
- `game/src/audio.js` — synthesized WebAudio sound effects.
- `game/src/main.js` — input, screen flow, `?shot=` staging, `?test=1`
  headless auto-player.
- `main.ts` — hand-in: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — cover duel, title, win and loss screens.
