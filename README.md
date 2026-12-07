# Garuda Strikers

![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)
![rank](https://make.fun/badge/best-soccer-game-20261207-1600/JM-03/gogo-soccer-game/rank.svg)
![reward](https://make.fun/badge/best-soccer-game-20261207-1600/JM-03/gogo-soccer-game/reward.svg)

A complete 2D canvas soccer game: **Crimson Garudas** vs **Azure Bantengs**,
7 against 7 on a striped, fully marked pitch with two goals and nets, a big
scoreboard and match clock, and a crowd that bounces when a goal goes in.

Pass, play through balls into space, charge up lofted shots that arc over the
goalkeeper, sprint until your stamina bar empties, press the opponent to win
the ball back, and see the match through to the full-time whistle at 90:00
(three real minutes). The AI presses, marks, dribbles, shoots and can score;
goalkeepers dive and deflect. Throw-ins, corners and goal kicks are awarded
when the ball leaves the pitch. Everything is drawn procedurally on canvas
and every sound is synthesised with WebAudio — no assets, no network, fully
offline.

## How to play

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Move the highlighted player |
| Shift | Sprint (drains stamina) |
| J or Z | Pass to the best teammate in your aim direction |
| L or C | Through ball into space (or tackle when defending) |
| K or X (hold, release) | Charge and unleash a shot — more power, more loft |
| Mouse click | Shoot toward the pointer |
| Space | Switch controlled player |
| 1 / 2 / 3 | Difficulty: Amateur / Pro / Legend |
| P | Pause · M mute · R restart · Enter start |

Aim with your movement direction: passes pick the teammate best aligned with
where you are pointing, and the white arrow shows who will receive it.

## How to run

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
cd game && python3 -m http.server 8000
# then visit http://localhost:8000
```

## Project structure

- `main.ts` — submission entrypoint: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json`.
- `game/index.html` — page shell with the 1280×720 canvas.
- `game/src/config.js` — pitch geometry, team kits and names, difficulty.
- `game/src/util.js` — maths helpers and a seeded random generator.
- `game/src/pitch.js` — striped pitch, markings, goals, crowd, ad boards.
- `game/src/players.js` — formations, player drawing, stamina.
- `game/src/ball.js` — ball physics with loft, shadow and motion trail.
- `game/src/ai.js` — pressing, support runs, carrier decisions, goalkeeping.
- `game/src/input.js` — keyboard and mouse state.
- `game/src/audio.js` — synthesised whistle, kicks, post clang, crowd cheer.
- `game/src/hud.js` — scoreboard, clock, bars, banners, title/full-time panels.
- `game/src/render.js` — scene composition and confetti.
- `game/src/match.js` — match state machine, rules, passing/shooting/tackling.
- `game/src/main.js` — boot and game loop.
