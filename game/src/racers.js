// The eight racers: names, colours, helmet critters and the rival brains.
// Rivals pick racing lines, ease off for sharp curves, dodge peels when
// they spot them, and rubber-band just enough to keep the pack honest.

import { clamp, SEGMENT_LENGTH } from "./track.js";

export const RACER_DEFS = [
  { name: "You",   color: "#e63946", accent: "#ffd60a", critter: "fox" },
  { name: "Pippa", color: "#4361ee", accent: "#ffffff", critter: "frog" },
  { name: "Bruno", color: "#2a9d8f", accent: "#ffe66d", critter: "bear" },
  { name: "Zelda", color: "#f15bb5", accent: "#ffffff", critter: "cat" },
  { name: "Moss",  color: "#57cc99", accent: "#22577a", critter: "turtle" },
  { name: "Kiko",  color: "#ff8500", accent: "#370617", critter: "bird" },
  { name: "Vera",  color: "#9d4edd", accent: "#00f5d4", critter: "owl" },
  { name: "Tobin", color: "#ffb703", accent: "#023047", critter: "dog" },
];

export const PLAYER_COLORS = ["#e63946", "#4361ee", "#06d6a0", "#f15bb5", "#ff8500", "#9d4edd", "#00b4d8", "#ffd60a"];

export function makeRacers(playerColor) {
  return RACER_DEFS.map((def, i) => ({
    ...def,
    color: i === 0 ? playerColor : def.color,
    isPlayer: i === 0,
    // grid slots: rivals staggered ahead, player starts last and hunts
    progress: i === 0 ? 0 : (8 - i) * SEGMENT_LENGTH * 3.4,
    lane: i === 0 ? 0 : (i % 2 === 0 ? -0.45 : 0.45),
    laneTarget: 0,
    speed: 0,
    skill: i === 0 ? 1 : 0.9 + ((i * 37) % 10) / 90,
    spin: 0, boost: 0, shield: 0, comet: 0,
    finished: false, finishTime: 0, lap: 1,
    wobble: i * 1.7,
  }));
}

// Advance one rival for dt seconds. Returns events worth a sound or a banner.
export function driveRival(rival, track, dt, playerProgress, time) {
  const events = [];
  const seg = track.segments[Math.floor(rival.progress / SEGMENT_LENGTH) % track.segments.length];
  const ahead = track.segments[(seg.index + 6) % track.segments.length];

  if (rival.spin > 0) {
    rival.spin -= dt;
    rival.speed = Math.max(0, rival.speed - 9000 * dt);
  } else {
    // top speed: skill, curve caution, and a gentle catch-up band
    let top = 11200 * rival.skill;
    top -= Math.abs(ahead.curve) * 520;
    const gap = playerProgress - rival.progress;
    top += clamp(gap / 90, -650, 850);
    if (rival.boost > 0) { top += 4200; rival.boost -= dt; }
    if (rival.comet > 0) { top += 2600; rival.comet -= dt; }
    const accel = rival.speed < top ? 2600 : 5200;
    rival.speed += clamp(top - rival.speed, -accel * dt, accel * dt);

    // racing line: lean into curves, wander a little, dodge peels
    rival.laneTarget = clamp(-ahead.curve * 0.11 + Math.sin(time * 0.35 + rival.wobble) * 0.34, -0.78, 0.78);
    for (let k = 2; k < 9; k++) {
      const s = track.segments[(seg.index + k) % track.segments.length];
      for (const peel of s.peels) {
        if (Math.abs(peel.lane - rival.lane) < 0.3) rival.laneTarget = peel.lane > 0 ? -0.6 : 0.6;
      }
    }
    rival.lane += clamp(rival.laneTarget - rival.lane, -dt * 0.85, dt * 0.85);
  }
  if (rival.shield > 0) rival.shield -= dt;
  rival.progress += rival.speed * dt;
  return events;
}

export function rankRacers(racers) {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function positionOf(racers, racer) {
  return rankRacers(racers).indexOf(racer) + 1;
}
