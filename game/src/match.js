// match.js — boot, the title → play → celebrate → full-time state
// machine, input plumbing, and the deterministic ?shot= scenes the
// screenshots are taken from. Also exposes a headless simulation hook
// (?sim=1) so the full match can be verified without a human playing.
(function () {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const seed = parseInt(params.get('seed') || '7', 10) || 7;

  function newMatch(sd) {
    const M = {
      state: 'title',
      time: 0,
      titleT: 0,
      clock: LP.MATCH_SECONDS,
      ball: LP.newBall(),
      players: LP.buildPlayers(LP.FIELD),
      score: { home: 0, away: 0 },
      shots: { home: 0, away: 0 },
      lastTouch: null,
      lastKick: null,
      scorer: null,
      ownGoal: false,
      lastScorerTeam: null,
      celebrateT: 0,
      particles: [],
      rng: LP.makeRng(sd),
      autoHome: false,
      human: null,
      input: { axis: { x: 0, y: 0 }, sprint: false, shoot: false, pass: false },
      seed: sd
    };
    LP.resetKickoff(M, 'home');
    M.state = 'title';
    M.human = M.players[4];
    return M;
  }

  let M = newMatch(seed);

  function startMatch() {
    M.score.home = 0;
    M.score.away = 0;
    M.shots.home = 0;
    M.shots.away = 0;
    M.clock = LP.MATCH_SECONDS;
    M.time = 0;
    M.particles.length = 0;
    LP.resetKickoff(M, 'home');
    M.state = 'play';
    LP.sfx.whistle(false);
  }

  function updateParticles(dt) {
    for (let i = M.particles.length - 1; i >= 0; i--) {
      const pt = M.particles[i];
      pt.t += dt;
      pt.vy += 620 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vr * dt;
      if (pt.t > pt.life) M.particles.splice(i, 1);
    }
  }

  // X with no ball = switch the controlled player to the next closest
  // outfielder; with the ball it is a pass and physics handles it.
  function maybeSwitchPlayer() {
    const ball = M.ball;
    const weHaveIt = (ball.owner && ball.owner.team === 'home') ||
      (ball.heldBy && ball.heldBy.team === 'home');
    if (weHaveIt || M.autoHome) return false;
    const outs = M.players.filter(function (p) {
      return p.team === 'home' && p.role !== 'GK';
    });
    outs.sort(function (a, b) {
      const da = (a.x - ball.x) ** 2 + (a.y - ball.y) ** 2;
      const db = (b.x - ball.x) ** 2 + (b.y - ball.y) ** 2;
      return da - db;
    });
    const idx = outs.indexOf(M.human);
    M.human = outs[(idx + 1) % outs.length];
    return true;
  }

  function fillInput() {
    M.input.axis = LP.controls.axis();
    M.input.sprint = LP.controls.sprinting();
    if (LP.controls.take('Space')) M.input.shoot = true;
    if (LP.controls.take('KeyX')) {
      if (!maybeSwitchPlayer()) M.input.pass = true;
    }
  }

  function handleMetaKeys() {
    if (LP.controls.take('KeyM')) LP.sound.toggleMute();
    if (M.state === 'title' && LP.controls.take('Enter')) {
      LP.sound.unlock();
      startMatch();
    } else if (M.state === 'over' && LP.controls.take('KeyR')) {
      startMatch();
    } else if (M.state === 'play' && LP.controls.take('KeyR')) {
      startMatch();
    }
  }

  canvas.addEventListener('pointerdown', function () {
    LP.sound.unlock();
    LP.sfx.click();
    if (M.state === 'title' || M.state === 'over') startMatch();
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    M.titleT += dt;
    handleMetaKeys();
    if (M.state === 'play') {
      fillInput();
      LP.stepMatch(M, dt);
    } else if (M.state === 'celebrate') {
      M.celebrateT += dt;
      if (M.celebrateT > 2.4) {
        if (M.clock <= 0) {
          M.state = 'over';
        } else {
          LP.resetKickoff(M, M.lastScorerTeam === 'home' ? 'away' : 'home');
          M.state = 'play';
        }
      }
    }
    if (M.state !== 'title') updateParticles(dt);
    LP.draw(ctx, M);
    requestAnimationFrame(frame);
  }

  // ---- deterministic staged scenes for screenshots ----------------------

  function simSeconds(Mm, seconds) {
    const dt = 1 / 60;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) {
      if (Mm.state === 'play') LP.stepMatch(Mm, dt);
      else if (Mm.state === 'celebrate') {
        Mm.celebrateT += dt;
        if (Mm.celebrateT > 2.4) {
          if (Mm.clock <= 0) { Mm.state = 'over'; break; }
          LP.resetKickoff(Mm, Mm.lastScorerTeam === 'home' ? 'away' : 'home');
          Mm.state = 'play';
        }
      } else break;
    }
  }

  function stageShot(kind) {
    M = newMatch(seed);
    M.titleT = 0.35;
    if (kind === 'start') return;
    M.autoHome = true;
    startMatch();
    if (kind === 'match') {
      simSeconds(M, 34);
      if (M.state === 'celebrate') {
        LP.resetKickoff(M, M.lastScorerTeam === 'home' ? 'away' : 'home');
        M.state = 'play';
        simSeconds(M, 3);
      }
      M.particles.length = 0; // confetti from a sim goal would hang mid-air
    } else if (kind === 'goal') {
      let waited = 0;
      while (M.state !== 'celebrate' && M.state !== 'over' && waited < 440) {
        simSeconds(M, 0.25);
        waited += 1;
      }
      if (M.state !== 'celebrate') {
        // No goal happened in the sim: stage the moment directly from a
        // real scorer so the banner still shows the game's own overlay.
        const fwd = M.players[4];
        M.scorer = fwd;
        M.ownGoal = false;
        M.lastScorerTeam = 'home';
        M.score.home += 1;
        M.ball.x = LP.FIELD.x + LP.FIELD.w + 12;
        M.ball.y = LP.CY + 8;
        M.state = 'celebrate';
      }
      M.celebrateT = 0.45;
      updateParticles(0.3);
    } else if (kind === 'end') {
      simSeconds(M, LP.MATCH_SECONDS + 30);
      M.state = 'over';
      M.particles.length = 0;
      M.titleT = 0.35;
    }
  }

  // ---- headless full-match simulation hook -------------------------------

  function runSimulation() {
    const Sm = newMatch(seed);
    Sm.autoHome = true;
    M = Sm;
    startMatch();
    const dt = 1 / 60;
    let steps = 0;
    while (Sm.state !== 'over' && steps < 60 * 240) {
      if (Sm.state === 'play') {
        LP.stepMatch(Sm, dt);
      } else if (Sm.state === 'celebrate') {
        Sm.celebrateT += dt;
        if (Sm.celebrateT > 2.4) {
          if (Sm.clock <= 0) Sm.state = 'over';
          else {
            LP.resetKickoff(Sm, Sm.lastScorerTeam === 'home' ? 'away' : 'home');
            Sm.state = 'play';
          }
        }
      }
      steps++;
    }
    const result = {
      ok: Sm.state === 'over',
      steps: steps,
      score: Sm.score,
      shots: Sm.shots,
      clock: Sm.clock
    };
    window.__simResult = result;
    document.title = 'SIM ' + JSON.stringify(result);
    LP.draw(ctx, Sm);
  }

  window.LightningPitch = { match: function () { return M; }, start: startMatch };

  const shot = params.get('shot');
  if (params.get('sim') === '1') {
    runSimulation();
  } else if (shot) {
    stageShot(shot);
    LP.draw(ctx, M);
    // Keep animating from the staged scene so the page is alive if a
    // human opens it, but the first frame is the staged one.
    requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });
  } else {
    requestAnimationFrame(frame);
  }
})();
