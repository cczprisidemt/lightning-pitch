# 闪电绿茵 · Lightning Pitch

**▶ [Play online](https://cczprisidemt.github.io/lightning-pitch/game/)** — runs in your browser, no install.

A top-down 5v5 arcade soccer game in vanilla JavaScript and Canvas — no dependencies, no build step.

![Match](screenshots/2-match.jpg)
![Goal](screenshots/3-goal.jpg)

## Play

Open `game/index.html` in any modern browser. `Enter` starts, `WASD`/arrows move, `Space` shoots, `X` passes/switches player, `Shift` sprints, `M` mutes, `R` restarts.

## Highlights

- **Full match loop**: kickoff, goals, clock, and end-of-match settlement against an AI team.
- **Hand-rolled physics**: ball friction, player collision, and shot/pass trajectories in `game/src/physics.js`.
- **Team AI**: positioning and role behavior for both sides (`game/src/teams.js`).
- **Synthesized sound**: whistle, kicks, and crowd cues generated in code — no audio assets.

## License

MIT
