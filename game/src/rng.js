// rng.js — deterministic seeded randomness for Lightning Pitch.
// The whole match simulation draws from one mulberry32 stream so a given
// seed always plays out the same way (the screenshot scenes rely on this).
(function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Wrap a raw generator with the small helpers the game keeps reaching for.
  function makeRng(seed) {
    const next = mulberry32(seed);
    return {
      next: next,
      // float in [lo, hi)
      range: function (lo, hi) { return lo + next() * (hi - lo); },
      // integer in [lo, hi]
      int: function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      // -1 or +1
      sign: function () { return next() < 0.5 ? -1 : 1; },
      chance: function (p) { return next() < p; },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; }
    };
  }

  window.LP = window.LP || {};
  window.LP.makeRng = makeRng;
})();
