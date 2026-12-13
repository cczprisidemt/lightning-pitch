// teams.js — the two clubs, their colours and the 5-a-side formation.
// Blue Whales （蓝鲸队） are the home side and attack the right-hand goal;
// Red Flames （赤焰队） attack the left. Formations are written for a side
// attacking +x and mirrored at build time for the other team.
(function () {
  'use strict';

  const SIDES = {
    home: {
      id: 'home',
      name: '蓝鲸队',
      short: '蓝鲸',
      shirt: '#2b78e4',
      trim: '#bcd8ff',
      dark: '#17457f',
      attack: 1 // towards +x
    },
    away: {
      id: 'away',
      name: '赤焰队',
      short: '赤焰',
      shirt: '#e5484d',
      trim: '#ffd3d3',
      dark: '#7f1d22',
      attack: -1 // towards -x
    }
  };

  // Formation slots as fractions of the pitch (x along the team's own
  // attacking direction, y across), with shirt numbers and base pace.
  const SLOTS = [
    { role: 'GK',  num: 1, x: 0.045, y: 0.50, pace: 218 },
    { role: 'DF',  num: 4, x: 0.235, y: 0.28, pace: 238 },
    { role: 'DF',  num: 5, x: 0.235, y: 0.72, pace: 238 },
    { role: 'MID', num: 8, x: 0.450, y: 0.50, pace: 252 },
    { role: 'FWD', num: 9, x: 0.660, y: 0.50, pace: 264 }
  ];

  // Build the ten player objects for a fresh match. `field` carries the
  // pitch rectangle so slots land in pixel coordinates.
  function buildPlayers(field) {
    const players = [];
    for (const sideId of ['home', 'away']) {
      const side = SIDES[sideId];
      for (let i = 0; i < SLOTS.length; i++) {
        const slot = SLOTS[i];
        const fx = side.attack === 1 ? slot.x : 1 - slot.x;
        const homePos = {
          x: field.x + fx * field.w,
          y: field.y + slot.y * field.h
        };
        players.push({
          team: sideId,
          slot: i,
          role: slot.role,
          num: slot.num,
          pace: slot.pace,
          home: homePos,
          x: homePos.x,
          y: homePos.y,
          vx: 0,
          vy: 0,
          face: { x: side.attack, y: 0 },
          stun: 0,
          tackleCd: 0,
          decideT: i * 0.031 + (sideId === 'away' ? 0.05 : 0),
          planX: homePos.x,
          planY: homePos.y,
          sprint: false
        });
      }
    }
    return players;
  }

  window.LP = window.LP || {};
  window.LP.SIDES = SIDES;
  window.LP.buildPlayers = buildPlayers;
})();
