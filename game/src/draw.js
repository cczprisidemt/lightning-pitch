// draw.js — everything the canvas shows: striped pitch, goals, players,
// ball, the scoreboard/clock bar, and the title, goal and full-time
// overlays. Pure presentation: it reads the match object and never
// changes it.
(function () {
  'use strict';

  const F = LP.FIELD;
  const CY = LP.CY;
  const MOUTH = LP.MOUTH;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 'bold') + ' ' + size + 'px system-ui, "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawPitch(ctx) {
    // Apron and mowing stripes.
    ctx.fillStyle = '#2c7a38';
    ctx.fillRect(0, 64, 1280, 736);
    const bands = 12;
    const bw = F.w / bands;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#43a047' : '#3a8f40';
      ctx.fillRect(F.x + i * bw, F.y, bw + 1, F.h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(F.x, F.y, F.w, 10);
    ctx.fillRect(F.x, F.y + F.h - 10, F.w, 10);

    // Goals first (behind the line markings at the edges).
    drawGoal(ctx, F.x, -1);
    drawGoal(ctx, F.x + F.w, 1);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(F.x, F.y, F.w, F.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(F.x + F.w / 2, F.y);
    ctx.lineTo(F.x + F.w / 2, F.y + F.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(F.x + F.w / 2, CY, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(F.x + F.w / 2, CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes at both ends.
    drawBoxes(ctx, F.x, 1);
    drawBoxes(ctx, F.x + F.w, -1);
    // Corner arcs.
    const corners = [
      [F.x, F.y, 0], [F.x + F.w, F.y, Math.PI / 2],
      [F.x + F.w, F.y + F.h, Math.PI], [F.x, F.y + F.h, -Math.PI / 2]
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c[0], c[1], 14, c[2], c[2] + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawBoxes(ctx, lineX, dir) {
    ctx.strokeRect(
      Math.min(lineX, lineX + dir * 150), CY - 170, 150, 340);
    ctx.strokeRect(
      Math.min(lineX, lineX + dir * 60), CY - 100, 60, 200);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX + dir * 104, CY, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGoal(ctx, lineX, outward) {
    const depth = 30;
    const x0 = outward < 0 ? lineX - depth : lineX;
    ctx.fillStyle = 'rgba(240,248,255,0.35)';
    ctx.fillRect(x0, CY - MOUTH, depth, MOUTH * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let gy = CY - MOUTH + 12; gy < CY + MOUTH; gy += 12) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + depth, gy);
      ctx.stroke();
    }
    for (let gx = x0 + 8; gx < x0 + depth; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(gx, CY - MOUTH);
      ctx.lineTo(gx, CY + MOUTH);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(x0, CY - MOUTH, depth, MOUTH * 2);
  }

  function drawBall(ctx, ball) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fdfdfd';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, LP.BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#22282e';
    const dots = [[0, 0], [-4, -3], [4, -3], [-3, 4], [4, 4]];
    for (const d of dots) {
      ctx.beginPath();
      ctx.arc(ball.x + d[0], ball.y + d[1], 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function shirtOf(p) {
    if (p.role === 'GK') return p.team === 'home' ? '#f6b73c' : '#2ec4b6';
    return LP.SIDES[p.team].shirt;
  }

  function drawPlayer(ctx, M, p) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 10, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!M.autoHome && M.state === 'play' && p === M.human) {
      const bob = Math.sin(M.time * 6) * 3;
      ctx.strokeStyle = '#ffd83d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, LP.PLAYER_R + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd83d';
      ctx.beginPath();
      ctx.moveTo(p.x - 7, p.y - LP.PLAYER_R - 16 + bob);
      ctx.lineTo(p.x + 7, p.y - LP.PLAYER_R - 16 + bob);
      ctx.lineTo(p.x, p.y - LP.PLAYER_R - 7 + bob);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = shirtOf(p);
    ctx.beginPath();
    ctx.arc(p.x, p.y, LP.PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = LP.SIDES[p.team].dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x + p.face.x * 6, p.y + p.face.y * 6);
    ctx.lineTo(p.x + p.face.x * 12, p.y + p.face.y * 12);
    ctx.stroke();
    text(ctx, String(p.num), p.x, p.y + 0.5, 12, '#ffffff');
    if (p.stun > 0) text(ctx, '✦', p.x, p.y - LP.PLAYER_R - 8, 11, '#ffe45e');
  }

  function clockText(clock) {
    const s = Math.max(0, Math.ceil(clock));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  function drawHud(ctx, M) {
    ctx.fillStyle = '#0d1b31';
    ctx.fillRect(0, 0, 1280, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 62, 1280, 2);

    // Home chip + score on the left, away mirrored on the right.
    ctx.fillStyle = LP.SIDES.home.shirt;
    rr(ctx, 28, 14, 120, 36, 8);
    ctx.fill();
    text(ctx, LP.SIDES.home.name, 88, 33, 19, '#ffffff');
    text(ctx, String(M.score.home), 178, 33, 30, '#ffffff');

    ctx.fillStyle = LP.SIDES.away.shirt;
    rr(ctx, 1132, 14, 120, 36, 8);
    ctx.fill();
    text(ctx, LP.SIDES.away.name, 1192, 33, 19, '#ffffff');
    text(ctx, String(M.score.away), 1102, 33, 30, '#ffffff');

    // Clock in the middle.
    ctx.fillStyle = M.clock <= 15 && M.state === 'play' ? '#7a1f24' : '#1b3358';
    rr(ctx, 578, 10, 124, 44, 10);
    ctx.fill();
    text(ctx, '⏱ ' + clockText(M.clock), 640, 33, 26, '#ffffff');

    text(ctx, LP.sound.isMuted() ? '🔇 已静音 (M)' : '🔊 M 静音', 640, 88, 14,
      'rgba(255,255,255,0.75)', 'center', 'normal');
    if (M.state === 'play') {
      text(ctx, 'WASD/方向键 移动 · 空格 射门 · X 传球/切换 · Shift 疾跑',
        1180, 88, 14, 'rgba(255,255,255,0.6)', 'right', 'normal');
      text(ctx, '闪电绿茵 · LIGHTNING PITCH', 100, 88, 14,
        'rgba(255,255,255,0.6)', 'left', 'normal');
    }
  }

  function drawParticles(ctx, M) {
    for (const pt of M.particles) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawTitle(ctx, M) {
    ctx.fillStyle = 'rgba(6,14,28,0.55)';
    ctx.fillRect(0, 64, 1280, 736);
    text(ctx, '闪电绿茵', 640, 268, 92, '#ffffff');
    text(ctx, 'LIGHTNING PITCH', 640, 330, 25, '#ffd83d');
    text(ctx, '5 v 5 街机足球 · 2 分钟定胜负', 640, 372, 22, '#cfe3ff', 'center', 'normal');

    ctx.fillStyle = LP.SIDES.home.shirt;
    rr(ctx, 428, 404, 150, 44, 10);
    ctx.fill();
    text(ctx, '蓝鲸队', 503, 427, 22, '#ffffff');
    text(ctx, 'VS', 640, 427, 24, '#ffffff');
    ctx.fillStyle = LP.SIDES.away.shirt;
    rr(ctx, 702, 404, 150, 44, 10);
    ctx.fill();
    text(ctx, '赤焰队', 777, 427, 22, '#ffffff');

    text(ctx, '你带领蓝鲸队：WASD 或方向键移动，空格射门，X 传球（无球时切换球员），Shift 疾跑',
      640, 492, 18, '#e8f1ff', 'center', 'normal');
    text(ctx, '先进球不算赢——终场哨响时领先才算赢。门将抱球别犹豫，久站会被自动大脚解围！',
      640, 524, 18, '#e8f1ff', 'center', 'normal');

    if ((M.titleT % 1.3) < 0.92) {
      text(ctx, '— 按 Enter 或点击任意处开始 —', 640, 592, 24, '#ffd83d');
    }
  }

  function drawCelebrate(ctx, M) {
    ctx.fillStyle = 'rgba(6,14,28,0.45)';
    ctx.fillRect(0, 300, 1280, 190);
    text(ctx, '进 球 ！', 640, 356, 64, '#ffd83d');
    let line = '';
    if (M.scorer) {
      const side = LP.SIDES[M.scorer.team];
      line = M.ownGoal
        ? side.name + ' ' + M.scorer.num + ' 号不慎自摆乌龙！'
        : side.name + ' ' + M.scorer.num + ' 号一脚破门！';
    }
    text(ctx, line, 640, 416, 24, '#ffffff');
    text(ctx,
      LP.SIDES.home.short + '  ' + M.score.home + ' : ' + M.score.away + '  ' + LP.SIDES.away.short,
      640, 458, 22, '#cfe3ff');
  }

  function drawOver(ctx, M) {
    ctx.fillStyle = 'rgba(6,14,28,0.62)';
    ctx.fillRect(0, 64, 1280, 736);
    ctx.fillStyle = '#10233f';
    rr(ctx, 340, 218, 600, 330, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, '全 场 结 束', 640, 272, 34, '#ffd83d');
    text(ctx, M.score.home + '  :  ' + M.score.away, 640, 348, 76, '#ffffff');
    text(ctx, LP.SIDES.home.name + '          ' + LP.SIDES.away.name, 640, 402, 20, '#cfe3ff');
    let verdict;
    if (M.score.home > M.score.away) verdict = '🏆 蓝鲸队获胜！';
    else if (M.score.away > M.score.home) verdict = '🏆 赤焰队获胜！';
    else verdict = '🤝 握手言和，平局！';
    text(ctx, verdict, 640, 452, 28, '#ffffff');
    text(ctx, '射门  蓝鲸 ' + M.shots.home + ' — ' + M.shots.away + ' 赤焰', 640, 492, 17,
      '#9fb8d8', 'center', 'normal');
    if ((M.titleT % 1.3) < 0.92) {
      text(ctx, '按 R 或点击 — 再来一局', 640, 592, 21, '#ffd83d');
    }
  }

  function draw(ctx, M) {
    ctx.fillStyle = '#0b1526';
    ctx.fillRect(0, 0, 1280, 800);
    drawPitch(ctx);
    for (const p of M.players) drawPlayer(ctx, M, p);
    drawBall(ctx, M.ball);
    drawParticles(ctx, M);
    drawHud(ctx, M);
    if (M.state === 'title') drawTitle(ctx, M);
    else if (M.state === 'celebrate') drawCelebrate(ctx, M);
    else if (M.state === 'over') drawOver(ctx, M);
  }

  window.LP = window.LP || {};
  window.LP.draw = draw;
})();
