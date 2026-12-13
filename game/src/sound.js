// sound.js — tiny WebAudio synthesiser: every effect is an oscillator
// blip shaped by hand, so the game ships no audio files at all.
// The context is created lazily on the first user gesture (browser
// autoplay rules) and M toggles a master mute.
(function () {
  'use strict';

  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  // One shaped tone. `slideTo` bends the pitch across the note.
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    }
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const sfx = {
    click: function () { tone(880, 0.06, 'square', 0.12); },
    kick: function () { tone(170, 0.09, 'square', 0.22, 60); },
    pass: function () { tone(320, 0.07, 'sine', 0.16, 210); },
    shoot: function () { tone(240, 0.16, 'sawtooth', 0.2, 70); },
    post: function () { tone(1180, 0.22, 'triangle', 0.2, 900); },
    whistle: function (long) {
      const n = long ? 3 : 2;
      for (let i = 0; i < n; i++) tone(2350, 0.11, 'square', 0.07, 2350, i * 0.14);
    },
    goal: function () {
      const notes = [523, 659, 784, 1047];
      for (let i = 0; i < notes.length; i++) {
        tone(notes[i], 0.22, 'triangle', 0.2, null, i * 0.09);
      }
      tone(1319, 0.4, 'sine', 0.14, null, 0.38);
    },
    save: function () { tone(420, 0.12, 'triangle', 0.2, 180); }
  };

  window.LP = window.LP || {};
  window.LP.sfx = sfx;
  window.LP.sound = {
    unlock: ensure,
    toggleMute: function () {
      muted = !muted;
      return muted;
    },
    isMuted: function () { return muted; }
  };
})();
