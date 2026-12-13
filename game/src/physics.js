// physics.js — the match simulation: ball, players, simple team AI,
// tackling, passing, shooting, keeper play and goal detection.
// Everything runs on fixed substeps so a simulated match (the headless
// test and the screenshot scenes) is stable and deterministic.
(function () {
  'use strict';

  const FIELD = { x: 64, y: 104, w: 1152, h: 664 };
  const CY = FIELD.y + FIELD.h / 2;   // goal-mouth centre height
  const MOUTH = 84;                    // half the goal mouth
  const BALL_R = 7;
  const PLAYER_R = 13;
  const MATCH_SECONDS = 120;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function other(team) { return team === 'home' ? 'away' : 'home'; }
  // x of the goal `team` attacks / defends.
  function attackGoalX(team) { return team === 'home' ? FIELD.x + FIELD.w : FIELD.x; }
  function ownGoalX(team) { return team === 'home' ? FIELD.x : FIELD.x + FIELD.w; }
  function teamBase(team) { return team === 'home' ? 0 : 5; }

  function newBall() {
    return {
      x: FIELD.x + FIELD.w / 2,
      y: CY,
      vx: 0,
      vy: 0,
      owner: null,      // player dribbling the ball
      heldBy: null,     // keeper holding the ball
      holdT: 0,
      intended: null,   // pass target, so team-mates let it run to him
      possessT: 0
    };
  }

  // Everyone back to formation; the team that was scored on kicks off.
  function resetKickoff(M, scoredOn) {
    for (const p of M.players) {
      p.x = p.home.x;
      p.y = p.home.y;
      p.vx = 0;
      p.vy = 0;
      p.stun = 0;
      p.tackleCd = 0;
      p.face.x = LP.SIDES[p.team].attack;
      p.face.y = 0;
      p.planX = p.home.x;
      p.planY = p.home.y;
    }
    const ball = M.ball;
    ball.x = FIELD.x + FIELD.w / 2;
    ball.y = CY;
    ball.vx = 0;
    ball.vy = 0;
    ball.heldBy = null;
    ball.holdT = 0;
    ball.intended = null;
    ball.possessT = 0;
    const fwd = M.players[teamBase(scoredOn) + 4];
    ball.owner = fwd;
    fwd.x = ball.x - LP.SIDES[scoredOn].attack * 20;
    fwd.y = ball.y;
    M.lastTouch = fwd;
    M.lastKick = fwd;
  }

  function kickBall(M, kicker, tx, ty, speed, soundName) {
    const ball = M.ball;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.owner = null;
    ball.intended = null;
    ball.possessT = 0;
    M.lastTouch = kicker;
    M.lastKick = kicker;
    if (soundName && LP.sfx[soundName]) LP.sfx[soundName]();
  }

  function shootBall(M, shooter) {
    const gx = attackGoalX(shooter.team);
    let aimY;
    if (shooter === M.human && !M.autoHome) {
      aimY = CY + (shooter.y < CY ? 56 : -56); // far corner
    } else {
      // Aim at the corner away from the keeper — that is where goals
      // actually come from; shooting at the keeper just feeds him.
      const keeper = M.players[teamBase(other(shooter.team))];
      const corner = keeper.y <= CY ? 1 : -1;
      aimY = CY + corner * M.rng.range(44, 72) + M.rng.range(-8, 8);
    }
    const d = dist(shooter.x, shooter.y, gx, aimY);
    M.shots[shooter.team] += 1;
    kickBall(M, shooter, gx, aimY, clamp(700 + d * 0.6, 740, 980), 'shoot');
  }

  function passBall(M, passer) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of M.players) {
      if (mate.team !== passer.team || mate === passer) continue;
      if (mate.role === 'GK' && passer.role !== 'GK') continue;
      let nearestOpp = Infinity;
      for (const opp of M.players) {
        if (opp.team === passer.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, opp.x, opp.y));
      }
      const forward = LP.SIDES[passer.team].attack * (mate.x - passer.x);
      const score = forward * 0.55 + nearestOpp * 0.85 - Math.abs(mate.y - passer.y) * 0.08;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (!best) return;
    const d = dist(passer.x, passer.y, best.x, best.y);
    const lead = clamp(d / 900, 0, 0.3);
    kickBall(M, passer, best.x + best.vx * lead, best.y + best.vy * lead,
      clamp(d * 2.4, 400, 660), 'pass');
    M.ball.intended = best;
  }

  function clearBall(M, p) {
    const dir = LP.SIDES[p.team].attack;
    const tx = p.x + dir * 620;
    const ty = CY + (p.y < CY ? -185 : 185);
    kickBall(M, p, tx, ty, 810, 'kick');
  }

  // ---- AI ---------------------------------------------------------------

  function nearestOfTeam(M, team, x, y, skip) {
    let best = null;
    let bd = Infinity;
    for (const p of M.players) {
      if (p.team !== team || p === skip) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  function decideAI(M, p) {
    const ball = M.ball;
    const side = LP.SIDES[p.team];
    const owner = ball.owner;
    p.sprint = false;

    if (ball.heldBy === p) { p.planX = p.x; p.planY = p.y; return; }
    if (ball.heldBy) {
      // play is paused around the keeper; drift home
      p.planX = p.home.x;
      p.planY = p.home.y;
      return;
    }

    if (owner === p) {
      // Dribble at the goal, weaving a little; shoot or pass on the tick.
      const gx = attackGoalX(p.team);
      const dGoal = dist(p.x, p.y, gx, CY);
      const weave = Math.sin(M.time * 2.1 + p.num * 1.7) * 66;
      p.planX = gx;
      p.planY = clamp(CY + weave, FIELD.y + 30, FIELD.y + FIELD.h - 30);
      p.sprint = dGoal > 430;
      const presser = nearestOfTeam(M, other(p.team), p.x, p.y, null);
      const pressure = presser ? dist(presser.x, presser.y, p.x, p.y) : Infinity;
      if (dGoal < 330) {
        shootBall(M, p);
      } else if (pressure < 52 && M.rng.chance(0.62)) {
        passBall(M, p);
      } else if (ball.possessT > 1.7 && M.rng.chance(0.5)) {
        passBall(M, p);
      } else if (dGoal < 470 && ball.possessT > 0.5 && M.rng.chance(0.22)) {
        shootBall(M, p);
      }
      return;
    }

    if (owner && owner.team === p.team) {
      // Support: shift the formation towards the ball, forwards make a run.
      let tx = p.home.x + (ball.x - (FIELD.x + FIELD.w / 2)) * 0.34;
      let ty = p.home.y + (ball.y - CY) * 0.22;
      if (p.role === 'FWD') {
        tx = ball.x + side.attack * 130;
        ty = ball.y + (p.home.y - CY) * 0.4;
      }
      p.planX = clamp(tx, FIELD.x + 16, FIELD.x + FIELD.w - 16);
      p.planY = clamp(ty, FIELD.y + 16, FIELD.y + FIELD.h - 16);
      return;
    }

    if (owner) {
      // Defend: the two closest press the carrier, the rest go goal-side.
      const mates = M.players.filter(function (q) { return q.team === p.team && q.role !== 'GK'; });
      mates.sort(function (a, b) {
        return dist(a.x, a.y, owner.x, owner.y) - dist(b.x, b.y, owner.x, owner.y);
      });
      const pressRank = mates.indexOf(p);
      if (p.role === 'GK') { keeperPlan(M, p); return; }
      if (pressRank >= 0 && pressRank < 2) {
        p.planX = owner.x;
        p.planY = owner.y;
        p.sprint = dist(p.x, p.y, owner.x, owner.y) > 95;
      } else {
        p.planX = p.home.x * 0.5 + ball.x * 0.5;
        p.planY = p.home.y * 0.55 + ball.y * 0.45;
      }
      return;
    }

    // Loose ball.
    if (p.role === 'GK') {
      const dBall = dist(p.x, p.y, ball.x, ball.y);
      const gx = ownGoalX(p.team);
      if (Math.abs(ball.x - gx) < 165 && dBall < 190) {
        p.planX = ball.x;
        p.planY = ball.y;
        p.sprint = true;
      } else {
        keeperPlan(M, p);
      }
      return;
    }
    const chaser = ball.intended && ball.intended.team === p.team
      ? ball.intended
      : nearestOfTeam(M, p.team, ball.x, ball.y, null);
    if (chaser === p) {
      const lead = clamp(dist(p.x, p.y, ball.x, ball.y) / 700, 0, 0.35);
      p.planX = ball.x + ball.vx * lead;
      p.planY = ball.y + ball.vy * lead;
      p.sprint = dist(p.x, p.y, ball.x, ball.y) > 120;
    } else {
      p.planX = p.home.x + (ball.x - (FIELD.x + FIELD.w / 2)) * 0.3;
      p.planY = p.home.y + (ball.y - CY) * 0.18;
    }
  }

  function keeperPlan(M, p) {
    const gx = ownGoalX(p.team);
    const inward = p.team === 'home' ? 1 : -1;
    p.planX = gx + inward * 17;
    // Shade towards the ball rather than mirroring it: a keeper glued to
    // the ball's exact height catches everything shot at him. Against a
    // shot already in flight he reacts late, so the shade drops further.
    const ballSpeed = Math.sqrt(M.ball.vx * M.ball.vx + M.ball.vy * M.ball.vy);
    const inRange = Math.abs(M.ball.x - gx) < 330;
    const shade = !inRange ? 0.4 : (ballSpeed > 400 && !M.ball.owner ? 0.55 : 0.78);
    p.planY = clamp(CY + (M.ball.y - CY) * shade, CY - MOUTH - 6, CY + MOUTH + 6);
  }

  // ---- per-frame pieces ---------------------------------------------------

  function chooseHuman(M) {
    const ball = M.ball;
    if (ball.heldBy && ball.heldBy.team === 'home') { M.human = ball.heldBy; return; }
    if (ball.owner && ball.owner.team === 'home') { M.human = ball.owner; return; }
    let best = null;
    let bd = Infinity;
    for (const p of M.players) {
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    // Stick with the current player unless someone is clearly closer.
    if (M.human && M.human.team === 'home' && M.human.role !== 'GK') {
      const cur = dist(M.human.x, M.human.y, ball.x, ball.y);
      if (best && cur < bd * 1.35) return;
    }
    if (best) M.human = best;
  }

  function movePlayer(M, p, dt) {
    if (p.stun > 0) p.stun -= dt;
    let wantX = 0;
    let wantY = 0;
    const isHuman = !M.autoHome && p === M.human;

    if (p.stun <= 0) {
      if (isHuman) {
        const ax = M.input.axis;
        const sp = M.input.sprint ? p.pace * 1.3 : p.pace;
        wantX = ax.x * sp;
        wantY = ax.y * sp;
      } else {
        const dx = p.planX - p.x;
        const dy = p.planY - p.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 5) {
          let sp = p.pace * (p.sprint ? 1.22 : 0.94);
          if (d < 42) sp *= d / 42;
          wantX = (dx / d) * sp;
          wantY = (dy / d) * sp;
        }
      }
      if (M.ball.owner === p) { wantX *= 0.93; wantY *= 0.93; }
    }

    const ACCEL = 1500;
    p.vx += clamp(wantX - p.vx, -ACCEL * dt, ACCEL * dt);
    p.vy += clamp(wantY - p.vy, -ACCEL * dt, ACCEL * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, FIELD.x + 8, FIELD.x + FIELD.w - 8);
    p.y = clamp(p.y, FIELD.y + 8, FIELD.y + FIELD.h - 8);

    const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (spd > 24) {
      p.face.x = p.vx / spd;
      p.face.y = p.vy / spd;
    } else if (M.ball.owner === p) {
      p.face.x = LP.SIDES[p.team].attack;
      p.face.y = 0;
    }
    if (p.tackleCd > 0) p.tackleCd -= dt;
  }

  function separatePlayers(M) {
    const ps = M.players;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i];
        const b = ps[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = PLAYER_R * 2 - 2;
        if (d2 > 0.01 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }
  }

  function goalScored(M, team) {
    const ball = M.ball;
    M.score[team] += 1;
    M.scorer = M.lastKick;
    M.lastScorerTeam = team;
    M.ownGoal = !!(M.lastKick && M.lastKick.team !== team);
    M.state = 'celebrate';
    M.celebrateT = 0;
    ball.owner = null;
    ball.heldBy = null;
    ball.intended = null;
    LP.sfx.goal();
    LP.sfx.whistle(false);
    const col = LP.SIDES[team];
    for (let i = 0; i < 42; i++) {
      M.particles.push({
        x: ball.x,
        y: ball.y,
        vx: M.rng.range(-190, 190),
        vy: M.rng.range(-260, -30),
        rot: M.rng.range(0, 6.28),
        vr: M.rng.range(-7, 7),
        life: M.rng.range(0.7, 1.5),
        t: 0,
        color: i % 3 === 0 ? '#ffffff' : col.shirt
      });
    }
  }

  function stepBall(M, dt) {
    const ball = M.ball;

    if (ball.heldBy) {
      const k = ball.heldBy;
      ball.x = k.x + k.face.x * 15;
      ball.y = k.y + k.face.y * 15;
      ball.vx = 0;
      ball.vy = 0;
      ball.holdT += dt;
      const humanKeeper = !M.autoHome && k === M.human;
      if (humanKeeper) {
        if (M.input.shoot) { clearBall(M, k); ball.heldBy = null; ball.holdT = 0; }
        else if (M.input.pass) { passBall(M, k); ball.heldBy = null; ball.holdT = 0; }
        else if (ball.holdT > 1.5 && !LP.controls.anyAction()) {
          clearBall(M, k); // idle hands: the keeper punts it away himself
          ball.heldBy = null;
          ball.holdT = 0;
        }
      } else if (ball.holdT > 0.8) {
        clearBall(M, k);
        ball.heldBy = null;
        ball.holdT = 0;
      }
      return;
    }

    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.face.x * 17;
      ball.y = o.y + o.face.y * 17;
      ball.vx = o.vx;
      ball.vy = o.vy;
      ball.possessT += dt;
      return;
    }

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-1.02 * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.abs(ball.vx) < 9 && Math.abs(ball.vy) < 9) { ball.vx = 0; ball.vy = 0; }

    // Posts.
    const posts = [
      { x: FIELD.x, y: CY - MOUTH }, { x: FIELD.x, y: CY + MOUTH },
      { x: FIELD.x + FIELD.w, y: CY - MOUTH }, { x: FIELD.x + FIELD.w, y: CY + MOUTH }
    ];
    for (const post of posts) {
      const d = dist(ball.x, ball.y, post.x, post.y);
      if (d > 0.01 && d < BALL_R + 4) {
        const ux = (ball.x - post.x) / d;
        const uy = (ball.y - post.y) / d;
        ball.x = post.x + ux * (BALL_R + 4);
        ball.y = post.y + uy * (BALL_R + 4);
        const dot = ball.vx * ux + ball.vy * uy;
        if (dot < 0) {
          ball.vx -= 2 * dot * ux;
          ball.vy -= 2 * dot * uy;
          ball.vx *= 0.72;
          ball.vy *= 0.72;
          if (Math.abs(dot) > 190) LP.sfx.post();
        }
      }
    }

    // Top / bottom walls.
    if (ball.y < FIELD.y + BALL_R) { ball.y = FIELD.y + BALL_R; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > FIELD.y + FIELD.h - BALL_R) { ball.y = FIELD.y + FIELD.h - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.55; }

    // Goal lines.
    if (ball.x < FIELD.x - 6) {
      if (Math.abs(ball.y - CY) <= MOUTH - 2) { goalScored(M, 'away'); return; }
      ball.x = FIELD.x - 6;
    }
    if (ball.x > FIELD.x + FIELD.w + 6) {
      if (Math.abs(ball.y - CY) <= MOUTH - 2) { goalScored(M, 'home'); return; }
      ball.x = FIELD.x + FIELD.w + 6;
    }
    if (ball.x < FIELD.x + BALL_R && Math.abs(ball.y - CY) > MOUTH) {
      ball.x = FIELD.x + BALL_R;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > FIELD.x + FIELD.w - BALL_R && Math.abs(ball.y - CY) > MOUTH) {
      ball.x = FIELD.x + FIELD.w - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }

    // Player contact with a loose ball.
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    let nearest = null;
    let nd = Infinity;
    for (const p of M.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < nd) { nd = d; nearest = p; }
    }
    if (nearest && nd < PLAYER_R + BALL_R + 3) {
      const p = nearest;
      const ownGx = ownGoalX(p.team);
      const pointBlank = speed > 500 ? nd < 19 : true;
      if (p.role === 'GK' && speed > 420 && Math.abs(ball.x - ownGx) < 120 && pointBlank) {
        ball.heldBy = p;
        ball.holdT = 0;
        ball.intended = null;
        M.lastTouch = p;
        LP.sfx.save();
      } else if (speed > 330) {
        // Too hot to trap: it ricochets off whoever is in the way.
        const ux = (ball.x - p.x) / (nd || 1);
        const uy = (ball.y - p.y) / (nd || 1);
        ball.vx = ux * speed * 0.38 + p.vx * 0.4;
        ball.vy = uy * speed * 0.38 + p.vy * 0.4;
        ball.x = p.x + ux * (PLAYER_R + BALL_R + 3);
        ball.y = p.y + uy * (PLAYER_R + BALL_R + 3);
        M.lastTouch = p;
        if (p.role === 'GK') LP.sfx.save();
      } else {
        ball.owner = p;
        ball.intended = null;
        ball.possessT = 0;
        M.lastTouch = p;
      }
    }
  }

  function stepTackles(M, dt) {
    const owner = M.ball.owner;
    if (!owner) return;
    for (const p of M.players) {
      if (p.team === owner.team || p.stun > 0 || p.tackleCd > 0) continue;
      const d = dist(p.x, p.y, owner.x, owner.y);
      if (d < PLAYER_R * 2 - 6 && M.rng.chance(dt * 1.55)) {
        M.ball.owner = p;
        M.ball.intended = null;
        M.ball.possessT = 0;
        M.lastTouch = p;
        owner.stun = 0.35;
        p.tackleCd = 0.8;
        LP.sfx.kick();
        return;
      }
    }
  }

  function stepMatch(M, dt) {
    if (M.state !== 'play') return;
    M.time += dt;
    M.clock -= dt;
    if (M.clock <= 0) {
      M.clock = 0;
      M.state = 'over';
      LP.sfx.whistle(true);
      return;
    }

    if (!M.autoHome) chooseHuman(M);

    // Human actions for the dribbling player / a held ball are read once
    // per frame from M.input, which the match loop fills in.
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const p of M.players) {
        p.decideT -= h;
        const isAI = M.autoHome || p !== M.human;
        if (isAI && p.decideT <= 0) {
          p.decideT = 0.12 + (p.slot % 3) * 0.017;
          if (M.ball.heldBy !== p) decideAI(M, p);
        }
      }
      if (M.ball.owner && (M.autoHome || M.ball.owner !== M.human)) {
        // AI owner decisions happen inside decideAI; nothing extra here.
      }
      for (const p of M.players) movePlayer(M, p, h);
      separatePlayers(M);
      stepTackles(M, h);
      stepBall(M, h);
      if (M.state !== 'play') return; // a goal ended the step early
    }

    // Human shooting / passing, once per rendered frame.
    if (!M.autoHome && M.ball.owner && M.ball.owner === M.human) {
      if (M.input.shoot) {
        if (M.human.role === 'DF' && Math.abs(M.human.x - ownGoalX('home')) < 300) {
          clearBall(M, M.human);
        } else {
          shootBall(M, M.human);
        }
      } else if (M.input.pass) {
        passBall(M, M.human);
      }
    }
    M.input.shoot = false;
    M.input.pass = false;
  }

  window.LP = window.LP || {};
  window.LP.FIELD = FIELD;
  window.LP.CY = CY;
  window.LP.MOUTH = MOUTH;
  window.LP.BALL_R = BALL_R;
  window.LP.PLAYER_R = PLAYER_R;
  window.LP.MATCH_SECONDS = MATCH_SECONDS;
  window.LP.newBall = newBall;
  window.LP.resetKickoff = resetKickoff;
  window.LP.stepMatch = stepMatch;
})();
