// controls.js — keyboard state plus the handful of one-shot action keys.
// Movement keys are level-triggered (read every frame from `keys`), the
// action keys (shoot, pass, start, restart, mute) are edge-triggered and
// latched into `pressed` until the match loop consumes them.
(function () {
  'use strict';

  const keys = Object.create(null);
  const pressed = Object.create(null);

  const MOVE_CODES = [
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ShiftLeft', 'ShiftRight', 'Space', 'KeyX'
  ];

  function onKeyDown(e) {
    if (MOVE_CODES.indexOf(e.code) !== -1) e.preventDefault();
    if (!e.repeat) pressed[e.code] = true;
    keys[e.code] = true;
  }

  function onKeyUp(e) {
    keys[e.code] = false;
  }

  // Read and clear an edge-triggered key.
  function take(code) {
    const was = !!pressed[code];
    pressed[code] = false;
    return was;
  }

  function axis() {
    let x = 0;
    let y = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) y -= 1;
    if (keys.KeyS || keys.ArrowDown) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = Math.SQRT1_2;
      x *= inv;
      y *= inv;
    }
    return { x: x, y: y };
  }

  function sprinting() {
    return !!(keys.ShiftLeft || keys.ShiftRight);
  }

  // True while any human "do something" input is live — the idle keeper
  // rule uses this to tell "player is thinking" from "player walked away".
  function anyAction() {
    return !!(
      keys.Space || keys.KeyX ||
      keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD ||
      keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight
    );
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', function () {
    for (const code in keys) keys[code] = false;
  });

  window.LP = window.LP || {};
  window.LP.controls = {
    axis: axis,
    sprinting: sprinting,
    anyAction: anyAction,
    take: take,
    down: function (code) { return !!keys[code]; }
  };
})();
