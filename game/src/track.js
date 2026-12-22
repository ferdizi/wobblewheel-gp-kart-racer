// Track building for Wobblewheel GP: a road is a loop of short segments,
// each with a curve amount and a height, plus roadside scenery and item boxes.

export const SEGMENT_LENGTH = 200;
export const RUMBLE = 3;
export const ROAD_WIDTH = 2100;

const TAU = Math.PI * 2;

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function easeIn(a, b, t) { return a + (b - a) * t * t; }
export function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }
export function overlap(x1, w1, x2, w2, pct = 1) {
  const half = pct / 2;
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half);
}
// deterministic little random generator so a seed always builds the same track
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const TRACKS = [
  {
    id: "sunset", name: "Sunset Speedway", blurb: "Golden hills, a hairpin, one sneaky shortcut gate.",
    sky: ["#2b1055", "#7597de", "#ff9a76", "#ffd29d"], sun: "#fff3b0", sunY: 0.62,
    far: "#5b4b8a", near: "#3d348b", groundA: "#58a05c", groundB: "#4c9450",
    roadA: "#4a4a55", roadB: "#43434e", rumbleA: "#e63946", rumbleB: "#f1faee",
    lane: "#ffe66d", scenery: ["tree", "pine", "sign", "lamp", "rock", "banner"],
    map: [[0.5,0.06],[0.78,0.1],[0.92,0.3],[0.84,0.52],[0.94,0.74],[0.72,0.92],[0.42,0.86],[0.2,0.95],[0.06,0.72],[0.16,0.46],[0.05,0.24],[0.26,0.08]],
    sections: [
      [25, 25, 25, 0, 0], [30, 30, 30, 2, 18], [30, 30, 30, -3, -12],
      [25, 25, 25, 0, 30], [35, 35, 35, 4, -20], [25, 25, 25, -2, 0],
      [30, 30, 30, 0, -28], [40, 40, 40, -5, 14], [25, 25, 25, 2, 0],
      [30, 30, 30, 3, 22], [35, 35, 35, -4, -30], [25, 25, 25, 0, 0],
    ],
  },
  {
    id: "coral", name: "Coral Coast Circuit", blurb: "Palms, sea spray and a beachside boost straight.",
    sky: ["#0b3d91", "#3a86ff", "#8ecae6", "#caf0f8"], sun: "#ffffff", sunY: 0.3,
    far: "#4361ee", near: "#2a9d8f", groundA: "#f4e3b2", groundB: "#eed9a0",
    roadA: "#5a5a66", roadB: "#52525e", rumbleA: "#06d6a0", rumbleB: "#ffffff",
    lane: "#ffffff", scenery: ["palm", "palm", "sign", "rock", "lamp", "banner"],
    map: [[0.3,0.08],[0.62,0.05],[0.88,0.22],[0.8,0.48],[0.95,0.7],[0.7,0.9],[0.38,0.82],[0.14,0.92],[0.08,0.6],[0.24,0.38],[0.1,0.18]],
    sections: [
      [35, 35, 35, 0, 0], [30, 30, 30, -2, 10], [40, 40, 40, 3, -8],
      [25, 25, 25, 5, 16], [30, 30, 30, 0, -20], [35, 35, 35, -4, 0],
      [25, 25, 25, 2, 26], [40, 40, 40, -3, -18], [30, 30, 30, 0, 0],
      [30, 30, 30, 4, 12], [25, 25, 25, -5, -12],
    ],
  },
  {
    id: "neon", name: "Neon Canyon Run", blurb: "Dusk canyon, glowing edges, cacti and tight S-bends.",
    sky: ["#10002b", "#3c096c", "#9d4edd", "#ff8500"], sun: "#ffd60a", sunY: 0.72,
    far: "#5a189a", near: "#370617", groundA: "#9c6644", groundB: "#8f5c3d",
    roadA: "#3a3a46", roadB: "#33333f", rumbleA: "#00f5d4", rumbleB: "#f15bb5",
    lane: "#00f5d4", scenery: ["cactus", "rock", "lamp", "sign", "cactus", "banner"],
    map: [[0.5,0.05],[0.85,0.16],[0.7,0.4],[0.92,0.62],[0.62,0.86],[0.3,0.7],[0.08,0.88],[0.12,0.5],[0.3,0.3],[0.14,0.12]],
    sections: [
      [25, 25, 25, 0, 8], [30, 30, 30, 4, -14], [25, 25, 25, -5, 20],
      [35, 35, 35, 3, -24], [25, 25, 25, -3, 0], [40, 40, 40, 5, 18],
      [25, 25, 25, 0, -30], [30, 30, 30, -4, 10], [35, 35, 35, 2, 0],
      [30, 30, 30, -2, 24], [25, 25, 25, 0, -16],
    ],
  },
];

function lastY(segments) { return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y; }

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n, curve,
    p1: { world: { y: lastY(segments), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [], boxes: [], peels: [], fog: 0, clip: 0, looped: false,
    color: Math.floor(n / RUMBLE) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

export function buildTrack(def, seed = 7) {
  const rng = makeRng(seed * 977 + def.id.length * 131);
  const segments = [];
  // sections are doubled so a lap runs about forty seconds at full chat
  for (const [enter, hold, leave, curve, y] of def.sections) addRoad(segments, enter * 2, hold * 2, leave * 2, curve, y);
  // flatten the loop back to the start height so laps join seamlessly
  const drift = lastY(segments);
  segments.forEach((seg, i) => {
    const t = i / segments.length;
    seg.p1.world.y -= drift * t;
    seg.p2.world.y -= drift * ((i + 1) / segments.length);
  });

  // roadside scenery, denser on the outside of curves
  for (let n = 36; n < segments.length; n += 2) {
    const seg = segments[n];
    const roll = rng();
    if (roll < 0.72) {
      const side = rng() < 0.5 ? -1 : 1;
      seg.sprites.push({ type: def.scenery[Math.floor(rng() * def.scenery.length)], offset: side * (2.1 + rng() * 2.6), scale: 0.8 + rng() * 0.7 });
    }
    if (rng() < 0.3) {
      const side = rng() < 0.5 ? -1 : 1;
      seg.sprites.push({ type: def.scenery[Math.floor(rng() * def.scenery.length)], offset: side * (4.5 + rng() * 4), scale: 1.1 + rng() * 0.9 });
    }
    if (n % 260 === 0) seg.sprites.push({ type: "grandstand", offset: (rng() < 0.5 ? -1 : 1) * 3.4, scale: 1.6 });
    if (n % 340 === 120) seg.sprites.push({ type: "balloon", offset: (rng() < 0.5 ? -1 : 1) * 5.5, scale: 1.4 });
  }
  // start gantry + finish arch, and a shortcut gate part-way round
  segments[44].sprites.push({ type: "gantry", offset: 0, scale: 1 });
  const gateIndex = Math.floor(segments.length * 0.58);
  segments[gateIndex].sprites.push({ type: "shortcut", offset: 0.72, scale: 1 });
  segments[gateIndex].shortcutGate = true;

  // item box rows: three lanes, spaced so a lap offers several pickups
  for (let n = 70; n < segments.length - 10; n += 150) {
    for (const lane of [-0.62, 0, 0.62]) segments[n].boxes.push({ lane, taken: 0, bob: rng() * TAU });
  }
  // boost pads on two straights
  const pads = [Math.floor(segments.length * 0.3), Math.floor(segments.length * 0.82)];
  for (const p of pads) { segments[p].boostPad = -0.45; segments[p + 1].boostPad = -0.45; }

  return { def, segments, length: segments.length * SEGMENT_LENGTH, gateIndex };
}

export function findSegment(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEGMENT_LENGTH) % n;
  return track.segments[(idx + n) % n];
}

export function project(p, cameraX, cameraY, cameraZ, cameraDepth, width, height, roadWidth) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = cameraDepth / Math.max(1, p.camera.z);
  p.screen.x = Math.round(width / 2 + p.screen.scale * p.camera.x * width / 2);
  p.screen.y = Math.round(height / 2 - p.screen.scale * p.camera.y * height / 2);
  p.screen.w = Math.round(p.screen.scale * roadWidth * width / 2);
}
