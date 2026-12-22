// Rendering: parallax sky and hills, the pseudo-3D road, roadside
// scenery, hand-drawn karts, item boxes, and the race HUD.

import { ROAD_WIDTH, SEGMENT_LENGTH, clamp, lerp, project } from "./track.js";
import { ITEMS } from "./items.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;
const DRAW_DISTANCE = 140;
const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  ctx.fill();
}

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); ctx.fill();
}

export function drawSky(ctx, def, skyOffset, hillOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.72);
  grad.addColorStop(0, def.sky[0]);
  grad.addColorStop(0.45, def.sky[1]);
  grad.addColorStop(0.78, def.sky[2]);
  grad.addColorStop(1, def.sky[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // sun with a soft halo
  const sunX = VIEW_W * 0.72 - skyOffset * 30;
  const sunY = VIEW_H * def.sunY * 0.62;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, def.sun);
  halo.addColorStop(0.25, "rgba(255,240,200,0.55)");
  halo.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  circle(ctx, sunX, sunY, 44, def.sun);
  // drifting clouds
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 + time * 7 - skyOffset * 90) % (VIEW_W + 320) + VIEW_W + 320) % (VIEW_W + 320) - 160;
    const cy = 46 + (i % 3) * 44;
    const s = 0.7 + (i % 4) * 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 38 * s, cy + 5 * s, 44 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 42 * s, cy + 6 * s, 40 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // two parallax hill ranges
  drawHills(ctx, def.far, VIEW_H * 0.52, 120, hillOffset * 14, 0.9);
  drawHills(ctx, def.near, VIEW_H * 0.6, 78, hillOffset * 30, 1.7);
}

function drawHills(ctx, color, baseY, amp, offset, freq) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let x = 0; x <= VIEW_W; x += 16) {
    const t = (x + offset) / VIEW_W;
    const y = baseY - Math.abs(Math.sin(t * Math.PI * 2 * freq)) * amp - Math.sin(t * 19) * 9;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath(); ctx.fill();
}

function drawSegment(ctx, def, seg) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const r1 = p1.w / 7, r2 = p2.w / 7;
  const l1 = p1.w / 34, l2 = p2.w / 34;
  ctx.fillStyle = seg.color ? def.groundA : def.groundB;
  ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  const rumble = seg.color ? def.rumbleA : def.rumbleB;
  poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
  poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
  poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, seg.color ? def.roadA : def.roadB);
  if (seg.index < 3) {
    // chequered start line
    const cells = 10;
    for (let i = 0; i < cells; i++) {
      const a = -1 + (2 * i) / cells, b = -1 + (2 * (i + 1)) / cells;
      poly(ctx, p1.x + a * p1.w, p1.y, p1.x + b * p1.w, p1.y, p2.x + b * p2.w, p2.y, p2.x + a * p2.w, p2.y,
        (i + seg.index) % 2 ? "#14141c" : "#f8f9fa");
    }
  } else if (seg.color) {
    for (const laneX of [-0.34, 0.34]) {
      poly(ctx, p1.x + laneX * p1.w - l1, p1.y, p1.x + laneX * p1.w + l1, p1.y,
        p2.x + laneX * p2.w + l2, p2.y, p2.x + laneX * p2.w - l2, p2.y, def.lane);
    }
  }
  if (seg.boostPad !== undefined) {
    const cx1 = p1.x + seg.boostPad * p1.w, cx2 = p2.x + seg.boostPad * p2.w;
    poly(ctx, cx1 - p1.w * 0.2, p1.y, cx1 + p1.w * 0.2, p1.y, cx2 + p2.w * 0.2, p2.y, cx2 - p2.w * 0.2, p2.y, "#00f5d4");
    poly(ctx, cx1 - p1.w * 0.11, p1.y, cx1 + p1.w * 0.11, p1.y, cx2 + p2.w * 0.11, p2.y, cx2 - p2.w * 0.11, p2.y, "#caf0f8");
  }
}

const SCENERY_SIZE = {
  tree: 1.05, pine: 1.25, palm: 1.3, cactus: 0.95, rock: 0.55, sign: 0.52,
  lamp: 1.15, banner: 1.0, grandstand: 3.1, balloon: 1.5, gantry: 2.75, shortcut: 1.05,
};

function drawScenery(ctx, type, x, y, w, time, seed) {
  const h = w * (type === "grandstand" ? 0.52 : type === "gantry" ? 0.62 : 1.15);
  ctx.save();
  ctx.translate(x, y);
  if (type === "tree" || type === "pine") {
    ctx.fillStyle = "#6f4518";
    ctx.fillRect(-w * 0.045, -h * 0.42, w * 0.09, h * 0.42);
    if (type === "pine") {
      for (let i = 0; i < 3; i++) {
        const ty = -h * (0.32 + i * 0.24), tw = w * (0.42 - i * 0.1);
        poly(ctx, -tw, ty, tw, ty, 0, ty - h * 0.34, 0, ty - h * 0.34, i % 2 ? "#1b7a43" : "#146c3a");
      }
    } else {
      circle(ctx, 0, -h * 0.72, w * 0.34, "#2d9d5f");
      circle(ctx, -w * 0.24, -h * 0.55, w * 0.24, "#35b26b");
      circle(ctx, w * 0.24, -h * 0.58, w * 0.25, "#278a52");
      circle(ctx, -w * 0.1, -h * 0.82, w * 0.07, "#ff8fa3");
      circle(ctx, w * 0.16, -h * 0.66, w * 0.06, "#ffd60a");
    }
  } else if (type === "palm") {
    ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = Math.max(2, w * 0.055); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * 0.12, -h * 0.55, w * 0.3, -h * 0.86); ctx.stroke();
    ctx.strokeStyle = "#1f9d63"; ctx.lineWidth = Math.max(2, w * 0.045);
    for (let i = 0; i < 6; i++) {
      const a = -0.25 - i * 0.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.3, -h * 0.86);
      ctx.quadraticCurveTo(w * 0.3 + Math.cos(a) * w * 0.34, -h * 0.86 + Math.sin(a) * h * 0.2 - h * 0.08,
        w * 0.3 + Math.cos(a) * w * 0.52, -h * 0.86 + Math.sin(a) * h * 0.24 + h * 0.14);
      ctx.stroke();
    }
    circle(ctx, w * 0.26, -h * 0.82, w * 0.055, "#6f4518");
    circle(ctx, w * 0.36, -h * 0.8, w * 0.05, "#6f4518");
  } else if (type === "cactus") {
    ctx.fillStyle = "#2a9d5c";
    roundRect(ctx, -w * 0.09, -h * 0.92, w * 0.18, h * 0.92, w * 0.09, "#2a9d5c");
    roundRect(ctx, -w * 0.3, -h * 0.66, w * 0.12, h * 0.34, w * 0.06, "#2a9d5c");
    roundRect(ctx, -w * 0.3, -h * 0.4, w * 0.24, h * 0.11, w * 0.05, "#2a9d5c");
    roundRect(ctx, w * 0.18, -h * 0.78, w * 0.12, h * 0.4, w * 0.06, "#238a4f");
    roundRect(ctx, w * 0.06, -h * 0.48, w * 0.24, h * 0.11, w * 0.05, "#238a4f");
    circle(ctx, 0, -h * 0.95, w * 0.07, "#ff5d8f");
  } else if (type === "rock") {
    poly(ctx, -w * 0.5, 0, -w * 0.28, -h * 0.55, w * 0.12, -h * 0.78, w * 0.5, 0, "#8d8da3");
    poly(ctx, -w * 0.28, -h * 0.55, w * 0.12, -h * 0.78, w * 0.3, -h * 0.3, -w * 0.05, -h * 0.18, "#a9a9bd");
  } else if (type === "sign") {
    ctx.fillStyle = "#5c4a32"; ctx.fillRect(-w * 0.03, -h * 0.62, w * 0.06, h * 0.62);
    roundRect(ctx, -w * 0.42, -h * 0.98, w * 0.84, h * 0.4, w * 0.06, "#ffd60a");
    ctx.fillStyle = "#370617";
    ctx.font = `900 ${Math.max(6, w * 0.2)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(seed % 2 ? "GO!" : "GP →", 0, -h * 0.78);
  } else if (type === "lamp") {
    ctx.strokeStyle = "#2b2d42"; ctx.lineWidth = Math.max(2, w * 0.04);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h * 0.94); ctx.lineTo(w * 0.3, -h * 0.94); ctx.stroke();
    circle(ctx, w * 0.34, -h * 0.92, w * 0.09, "#fff3b0");
    circle(ctx, w * 0.34, -h * 0.92, w * 0.16, "rgba(255,243,176,0.3)");
  } else if (type === "banner") {
    ctx.fillStyle = "#3a3a4a";
    ctx.fillRect(-w * 0.46, -h * 0.95, w * 0.05, h * 0.95);
    ctx.fillRect(w * 0.41, -h * 0.95, w * 0.05, h * 0.95);
    const cols = ["#e63946", "#ffd60a", "#06d6a0", "#4361ee", "#f15bb5"];
    for (let i = 0; i < 5; i++) {
      const bx = -w * 0.44 + i * w * 0.185;
      poly(ctx, bx, -h * 0.95, bx + w * 0.17, -h * 0.95, bx + w * 0.085, -h * 0.72, bx + w * 0.085, -h * 0.72, cols[(i + seed) % 5]);
    }
  } else if (type === "grandstand") {
    roundRect(ctx, -w / 2, -h, w, h, w * 0.03, "#edf2f4");
    roundRect(ctx, -w / 2, -h, w, h * 0.2, w * 0.03, "#e63946");
    const cols = ["#e63946", "#ffd60a", "#4361ee", "#06d6a0", "#f15bb5", "#ff8500"];
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 22; i++) {
        const bounce = Math.sin(time * 6 + i * 1.3 + row) * h * 0.012;
        circle(ctx, -w * 0.46 + i * w * 0.043, -h * (0.68 - row * 0.15) + bounce, w * 0.014, cols[(i + row * 3 + seed) % 6]);
      }
    }
    ctx.fillStyle = "#2b2d42";
    ctx.font = `900 ${Math.max(7, w * 0.045)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("WOBBLEWHEEL GP", 0, -h * 0.88);
  } else if (type === "balloon") {
    const bob = Math.sin(time * 0.8 + seed) * h * 0.03;
    ctx.strokeStyle = "rgba(40,30,60,0.7)"; ctx.lineWidth = Math.max(1, w * 0.012);
    ctx.beginPath(); ctx.moveTo(-w * 0.14, -h * 0.52 + bob); ctx.lineTo(-w * 0.07, -h * 0.3 + bob);
    ctx.moveTo(w * 0.14, -h * 0.52 + bob); ctx.lineTo(w * 0.07, -h * 0.3 + bob); ctx.stroke();
    roundRect(ctx, -w * 0.09, -h * 0.32 + bob, w * 0.18, h * 0.13, w * 0.02, "#8a5a2b");
    const stripes = ["#e63946", "#ffd60a", "#06d6a0", "#4361ee"];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = stripes[(i + seed) % 4];
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.78 + bob, w * (0.36 - i * 0.085), h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === "gantry") {
    ctx.fillStyle = "#2b2d42";
    ctx.fillRect(-w * 0.52, -h, w * 0.045, h);
    ctx.fillRect(w * 0.475, -h, w * 0.045, h);
    roundRect(ctx, -w * 0.56, -h * 1.06, w * 1.12, h * 0.3, w * 0.02, "#14141c");
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? "#f8f9fa" : "#14141c";
      ctx.fillRect(-w * 0.56 + i * w * 0.07, -h * 1.06, w * 0.07, h * 0.07);
      ctx.fillStyle = i % 2 ? "#14141c" : "#f8f9fa";
      ctx.fillRect(-w * 0.56 + i * w * 0.07, -h * 0.83, w * 0.07, h * 0.07);
    }
    ctx.fillStyle = "#ffd60a";
    ctx.font = `900 ${Math.max(8, w * 0.075)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("★ WOBBLEWHEEL GP ★", 0, -h * 0.945);
  } else if (type === "shortcut") {
    const pulse = 0.75 + Math.sin(time * 5) * 0.25;
    ctx.strokeStyle = `rgba(0,245,212,${pulse})`;
    ctx.lineWidth = Math.max(2, w * 0.05);
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, 0); ctx.lineTo(-w * 0.42, -h * 0.8);
    ctx.quadraticCurveTo(0, -h * 1.12, w * 0.42, -h * 0.8);
    ctx.lineTo(w * 0.42, 0); ctx.stroke();
    roundRect(ctx, -w * 0.44, -h * 1.24, w * 0.88, h * 0.24, w * 0.05, "#00a896");
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.max(7, w * 0.13)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("SHORTCUT!", 0, -h * 1.12);
  }
  ctx.restore();
}

function drawItemBox(ctx, x, y, size, time, bob) {
  const floatY = y - size * (0.85 + Math.sin(time * 3 + bob) * 0.14);
  circle(ctx, x, floatY, size * 0.78, "rgba(255,214,10,0.28)");
  ctx.save();
  ctx.translate(x, floatY);
  ctx.rotate(Math.sin(time * 2.2 + bob) * 0.22);
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18, "#ffd60a");
  roundRect(ctx, -size / 2, -size / 2, size, size * 0.42, size * 0.18, "#ffe66d");
  ctx.strokeStyle = "#e63946"; ctx.lineWidth = Math.max(1.5, size * 0.07);
  ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size, size * 0.18); ctx.stroke();
  ctx.fillStyle = "#e63946";
  ctx.font = `900 ${size * 0.72}px system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("?", 0, size * 0.04);
  ctx.restore();
  ctx.fillStyle = "rgba(20,16,40,0.3)";
  ctx.beginPath(); ctx.ellipse(x, y, size * 0.42, size * 0.11, 0, 0, Math.PI * 2); ctx.fill();
}

function drawPeel(ctx, x, y, size) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "rgba(20,16,40,0.3)";
  ctx.beginPath(); ctx.ellipse(0, 0, size * 0.5, size * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffe66d"; ctx.lineWidth = Math.max(2, size * 0.16); ctx.lineCap = "round";
  for (const a of [-0.9, -0.3, 0.35, 0.95]) {
    ctx.beginPath(); ctx.moveTo(0, -size * 0.12);
    ctx.quadraticCurveTo(Math.sin(a) * size * 0.4, -size * 0.55, Math.sin(a) * size * 0.62, -size * 0.2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawKart(ctx, x, y, w, racer, time, opts = {}) {
  const h = w * 0.78;
  const spinAngle = racer.spin > 0 ? Math.sin((1 - racer.spin) * Math.PI * 4) * 0.9 : 0;
  const lean = (opts.lean || 0) * 0.16;
  ctx.save();
  ctx.translate(x, y);
  // shadow
  ctx.fillStyle = "rgba(18,14,38,0.38)";
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(spinAngle + lean);
  if (opts.boosting) {
    for (const sx of [-0.2, 0.2]) {
      const flame = h * (0.34 + Math.sin(time * 42 + sx * 20) * 0.1);
      poly(ctx, w * sx - w * 0.07, -h * 0.16, w * sx + w * 0.07, -h * 0.16, w * sx, flame, w * sx, flame, "#ff8500");
      poly(ctx, w * sx - w * 0.04, -h * 0.16, w * sx + w * 0.04, -h * 0.16, w * sx, flame * 0.62, w * sx, flame * 0.62, "#ffd60a");
    }
  }
  // rear tyres
  for (const sx of [-0.42, 0.42]) {
    roundRect(ctx, w * sx - w * 0.13, -h * 0.42, w * 0.26, h * 0.42, w * 0.09, "#191924");
    roundRect(ctx, w * sx - w * 0.075, -h * 0.34, w * 0.15, h * 0.26, w * 0.06, "#3a3a4a");
    circle(ctx, w * sx, -h * 0.21, w * 0.055, "#ced4da");
  }
  // body shell
  roundRect(ctx, -w * 0.46, -h * 0.52, w * 0.92, h * 0.4, w * 0.14, racer.color);
  roundRect(ctx, -w * 0.46, -h * 0.52, w * 0.92, h * 0.16, w * 0.14, racer.accent);
  // spoiler
  ctx.fillStyle = "#2b2d42";
  ctx.fillRect(-w * 0.4, -h * 0.66, w * 0.07, h * 0.16);
  ctx.fillRect(w * 0.33, -h * 0.66, w * 0.07, h * 0.16);
  roundRect(ctx, -w * 0.52, -h * 0.74, w * 1.04, h * 0.11, w * 0.04, racer.color);
  // number plate
  roundRect(ctx, -w * 0.15, -h * 0.44, w * 0.3, h * 0.26, w * 0.05, "#f8f9fa");
  ctx.fillStyle = "#14141c";
  ctx.font = `900 ${Math.max(7, w * 0.19)}px system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(opts.number || 1), 0, -h * 0.3);
  // seat and driver
  roundRect(ctx, -w * 0.24, -h * 0.72, w * 0.48, h * 0.34, w * 0.1, "#2b2d42");
  roundRect(ctx, -w * 0.19, -h * 0.78, w * 0.38, h * 0.3, w * 0.1, racer.accent);
  // helmet with critter ears
  const hy = -h * 0.92, hr = w * 0.21;
  ctx.fillStyle = racer.color;
  if (racer.critter === "fox" || racer.critter === "cat" || racer.critter === "dog") {
    poly(ctx, -hr * 0.85, hy - hr * 0.5, -hr * 0.25, hy - hr * 0.72, -hr * 0.72, hy - hr * 1.35, -hr * 0.72, hy - hr * 1.35, racer.color);
    poly(ctx, hr * 0.85, hy - hr * 0.5, hr * 0.25, hy - hr * 0.72, hr * 0.72, hy - hr * 1.35, hr * 0.72, hy - hr * 1.35, racer.color);
  } else if (racer.critter === "frog" || racer.critter === "owl") {
    circle(ctx, -hr * 0.62, hy - hr * 0.82, hr * 0.34, racer.color);
    circle(ctx, hr * 0.62, hy - hr * 0.82, hr * 0.34, racer.color);
    circle(ctx, -hr * 0.62, hy - hr * 0.82, hr * 0.15, "#ffffff");
    circle(ctx, hr * 0.62, hy - hr * 0.82, hr * 0.15, "#ffffff");
  } else if (racer.critter === "bear" || racer.critter === "turtle") {
    circle(ctx, -hr * 0.78, hy - hr * 0.66, hr * 0.36, racer.color);
    circle(ctx, hr * 0.78, hy - hr * 0.66, hr * 0.36, racer.color);
  } else if (racer.critter === "bird") {
    poly(ctx, -hr * 0.2, hy - hr * 0.85, hr * 0.25, hy - hr * 0.9, 0, hy - hr * 1.5, 0, hy - hr * 1.5, racer.accent);
  }
  circle(ctx, 0, hy, hr, racer.color);
  ctx.fillStyle = racer.accent;
  ctx.beginPath(); ctx.arc(0, hy, hr, Math.PI * 1.08, Math.PI * 1.92); ctx.lineTo(0, hy); ctx.closePath(); ctx.fill();
  roundRect(ctx, -hr * 0.72, hy - hr * 0.18, hr * 1.44, hr * 0.3, hr * 0.14, "#caf0f8");
  if (racer.comet > 0) {
    ctx.strokeStyle = "rgba(241,91,181,0.85)";
    ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.beginPath(); ctx.arc(0, -h * 0.55, w * 0.58, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = time * 7 + i * Math.PI / 3;
      circle(ctx, Math.cos(a) * w * 0.58, -h * 0.55 + Math.sin(a) * w * 0.5, w * 0.035, "#ffd60a");
    }
  }
  if (racer.shield > 0) {
    ctx.fillStyle = "rgba(76,201,240,0.22)";
    ctx.beginPath(); ctx.arc(0, -h * 0.55, w * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(160,230,255,0.9)";
    ctx.lineWidth = Math.max(1.5, w * 0.018);
    ctx.beginPath(); ctx.arc(0, -h * 0.55, w * 0.62, 0, Math.PI * 2); ctx.stroke();
    circle(ctx, -w * 0.3, -h * 0.95, w * 0.07, "rgba(255,255,255,0.75)");
  }
  ctx.restore();
  if (opts.nameTag && w > 46) {
    ctx.font = `800 ${clamp(w * 0.13, 11, 19)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    const label = `${opts.number}. ${racer.name}`;
    const tw = ctx.measureText(label).width + 16;
    roundRect(ctx, x - tw / 2, y - h * 1.42, tw, clamp(w * 0.19, 17, 27), 8, "rgba(16,12,38,0.72)");
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y - h * 1.42 + clamp(w * 0.19, 17, 27) / 2 + 1);
  }
}

export function drawRoad(ctx, game) {
  const { track, position, playerX, racers, player, time, orbs } = game;
  const def = track.def;
  const segments = track.segments;
  const baseSegment = segments[Math.floor(position / SEGMENT_LENGTH) % segments.length];
  const basePercent = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = segments[Math.floor((position + PLAYER_Z) / SEGMENT_LENGTH) % segments.length];
  const playerPercent = ((position + PLAYER_Z) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);
  let maxY = VIEW_H;
  let x = 0, dx = -(baseSegment.curve * basePercent);

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DISTANCE, 2) * 0.82;
    seg.clip = maxY;
    const camZ = position - (seg.looped ? track.length : 0);
    project(seg.p1, playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ, CAMERA_DEPTH, VIEW_W, VIEW_H, ROAD_WIDTH);
    project(seg.p2, playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ, CAMERA_DEPTH, VIEW_W, VIEW_H, ROAD_WIDTH);
    x += dx;
    dx += seg.curve;
    seg.visible = seg.p1.camera.z > CAMERA_DEPTH && seg.p2.screen.y < seg.p1.screen.y && seg.p2.screen.y < maxY;
    if (seg.visible) maxY = seg.p1.screen.y;
  }

  for (let n = DRAW_DISTANCE - 1; n > 0; n--) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    if (!seg.visible) continue;
    drawSegment(ctx, def, seg);
    const scaleW = seg.p1.screen.w;
    // item boxes and peels sitting on this segment
    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      drawItemBox(ctx, seg.p1.screen.x + box.lane * scaleW, seg.p1.screen.y, clamp(scaleW * 0.22, 2, 86), time, box.bob);
    }
    for (const peel of seg.peels) {
      drawPeel(ctx, seg.p1.screen.x + peel.lane * scaleW, seg.p1.screen.y, clamp(scaleW * 0.26, 2, 90));
    }
    for (const sprite of seg.sprites) {
      const w = scaleW * SCENERY_SIZE[sprite.type] * sprite.scale;
      if (w < 3) continue;
      const sx = seg.p1.screen.x + sprite.offset * scaleW;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip); ctx.clip();
      drawScenery(ctx, sprite.type, sx, seg.p1.screen.y, w, time, seg.index);
      ctx.restore();
    }
    // rival karts whose progress lands on this segment
    for (const rival of racers) {
      if (rival.isPlayer) continue;
      const rel = rival.progress - player.progress;
      if (rel < -SEGMENT_LENGTH || rel > DRAW_DISTANCE * SEGMENT_LENGTH) continue;
      const idx = Math.floor(rival.progress / SEGMENT_LENGTH) % segments.length;
      if (idx !== seg.index) continue;
      const pct = (rival.progress % SEGMENT_LENGTH) / SEGMENT_LENGTH;
      const rx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + rival.lane * lerp(scaleW, seg.p2.screen.w, pct);
      const ry = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      const kw = clamp(lerp(scaleW, seg.p2.screen.w, pct) * 0.31, 2, 300);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip + kw * 0.1); ctx.clip();
      drawKart(ctx, rx, ry, kw, rival, time, {
        boosting: rival.boost > 0 || rival.comet > 0,
        number: game.positions.get(rival) || 1,
        nameTag: rel < SEGMENT_LENGTH * 26,
      });
      ctx.restore();
    }
    for (const orb of orbs) {
      const idx = Math.floor(orb.progress / SEGMENT_LENGTH) % segments.length;
      if (idx !== seg.index) continue;
      const ox = seg.p1.screen.x + orb.lane * scaleW;
      const oy = seg.p1.screen.y - scaleW * 0.22;
      circle(ctx, ox, oy, clamp(scaleW * 0.13, 2, 46), "rgba(255,214,10,0.4)");
      circle(ctx, ox, oy, clamp(scaleW * 0.075, 1.5, 28), "#ffd60a");
      ctx.fillStyle = "#370617";
      ctx.font = `900 ${clamp(scaleW * 0.11, 6, 34)}px system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("⚡", ox, oy);
    }
    if (seg.fog > 0.02) {
      ctx.fillStyle = hexWithAlpha(def.sky[2], seg.fog * 0.55);
      ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
    }
  }
  return { playerSegment, playerY };
}

function hexWithAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(alpha, 0, 1)})`;
}

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return "--:--.-";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function hudPanel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 16, "rgba(16,12,38,0.66)");
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.stroke();
}

export function drawHud(ctx, game) {
  const { lap, laps, position, raceTime, speedKmh, item, roulette, driftCharge, track, racers, player, message, messageT } = game;
  ctx.textBaseline = "middle";
  // lap + time, top left
  hudPanel(ctx, 22, 20, 252, 92);
  ctx.fillStyle = "#ffd60a";
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`LAP ${Math.min(lap, laps)}/${laps}`, 42, 52);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 25px system-ui, sans-serif";
  ctx.fillText(`⏱ ${formatTime(raceTime)}`, 42, 90);
  // position, top right
  hudPanel(ctx, VIEW_W - 236, 20, 214, 92);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 22px system-ui, sans-serif";
  ctx.fillText("POSITION", VIEW_W - 129, 44);
  ctx.fillStyle = position === 1 ? "#ffd60a" : "#ffffff";
  ctx.font = "900 52px system-ui, sans-serif";
  ctx.fillText(`${position}${["st", "nd", "rd"][position - 1] || "th"}`, VIEW_W - 152, 84);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "800 28px system-ui, sans-serif";
  ctx.fillText("/ 8", VIEW_W - 82, 88);
  // minimap, top centre
  drawMinimap(ctx, track, racers, player);
  // item slot, bottom left
  hudPanel(ctx, 22, VIEW_H - 138, 196, 116);
  ctx.textAlign = "center";
  if (roulette > 0) {
    const ids = Object.keys(ITEMS);
    const shown = ITEMS[ids[Math.floor(performance.now() / 90) % ids.length]];
    ctx.font = "56px system-ui, sans-serif";
    ctx.fillText(shown.icon, 120, VIEW_H - 92);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 19px system-ui, sans-serif";
    ctx.fillText("ROLLING…", 120, VIEW_H - 44);
  } else if (item) {
    ctx.font = "56px system-ui, sans-serif";
    ctx.fillText(ITEMS[item].icon, 120, VIEW_H - 94);
    ctx.fillStyle = ITEMS[item].color;
    ctx.font = "900 20px system-ui, sans-serif";
    ctx.fillText(ITEMS[item].name.toUpperCase(), 120, VIEW_H - 46);
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.roundRect(78, VIEW_H - 124, 84, 70, 14); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = "800 18px system-ui, sans-serif";
    ctx.fillText("ITEM  [E]", 120, VIEW_H - 40);
  }
  // speedometer, bottom right
  const cx = VIEW_W - 128, cy = VIEW_H - 104;
  ctx.fillStyle = "rgba(16,12,38,0.66)";
  ctx.beginPath(); ctx.arc(cx, cy, 86, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 86, 0, Math.PI * 2); ctx.stroke();
  const ratio = clamp(speedKmh / 190, 0, 1);
  ctx.strokeStyle = ratio > 0.82 ? "#e63946" : "#06d6a0";
  ctx.lineWidth = 13; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(cx, cy, 68, Math.PI * 0.78, Math.PI * 0.78 + ratio * Math.PI * 1.44); ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 46px system-ui, sans-serif";
  ctx.fillText(String(Math.round(speedKmh)), cx, cy - 8);
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.fillText("km/h", cx, cy + 28);
  // drift charge bar above the speedometer
  if (driftCharge > 0.02) {
    hudPanel(ctx, VIEW_W - 268, VIEW_H - 232, 246, 34);
    const tier = driftCharge >= 1 ? "#f15bb5" : driftCharge >= 0.55 ? "#ffd60a" : "#4cc9f0";
    roundRect(ctx, VIEW_W - 258, VIEW_H - 224, 226 * clamp(driftCharge, 0, 1), 18, 9, tier);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 17px system-ui, sans-serif";
    ctx.fillText(driftCharge >= 0.55 ? "DRIFT BOOST READY!" : "DRIFTING…", VIEW_W - 145, VIEW_H - 214);
  }
  // centre banner message
  if (message && messageT > 0) {
    const scale = 1 + Math.max(0, messageT - 1.7) * 0.9;
    ctx.save();
    ctx.translate(VIEW_W / 2, 192);
    ctx.scale(scale, scale);
    ctx.font = "900 46px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 10; ctx.strokeStyle = "rgba(16,12,38,0.85)";
    ctx.strokeText(message, 0, 0);
    ctx.fillStyle = "#ffd60a";
    ctx.fillText(message, 0, 0);
    ctx.restore();
  }
}

function drawMinimap(ctx, track, racers, player) {
  const x = VIEW_W / 2 - 105, y = 16, w = 210, h = 128;
  hudPanel(ctx, x, y, w, h);
  const pts = track.def.map;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.beginPath();
  pts.forEach(([px, py], i) => {
    const sx = x + 16 + px * (w - 32), sy = y + 14 + py * (h - 40);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = "rgba(16,12,38,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // place dots by interpolating around the outline by lap fraction
  const lengths = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay);
    lengths.push(len); total += len;
  }
  const pointAt = (frac) => {
    let d = ((frac % 1) + 1) % 1 * total;
    for (let i = 0; i < pts.length; i++) {
      if (d <= lengths[i]) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        const t = lengths[i] ? d / lengths[i] : 0;
        return [x + 16 + lerp(ax, bx, t) * (w - 32), y + 14 + lerp(ay, by, t) * (h - 40)];
      }
      d -= lengths[i];
    }
    return [x + w / 2, y + h / 2];
  };
  for (const racer of racers) {
    const [dx, dy] = pointAt(racer.progress / track.length);
    if (racer.isPlayer) {
      circle(ctx, dx, dy, 9, "#ffffff");
      circle(ctx, dx, dy, 6.5, racer.color);
    } else {
      circle(ctx, dx, dy, 5, racer.color);
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(dx, dy, 5, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(track.def.name.toUpperCase(), x + w / 2, y + h - 12);
}

export function drawBoostFx(ctx, intensity, time) {
  if (intensity <= 0) return;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * intensity})`;
  ctx.lineWidth = 3; ctx.lineCap = "round";
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + Math.sin(i * 7.3) * 0.2;
    const r0 = 330 + ((time * 900 + i * 137) % 260);
    const r1 = r0 + 70 + intensity * 90;
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2 + Math.cos(a) * r0 * 1.5, VIEW_H / 2 + Math.sin(a) * r0 * 0.72);
    ctx.lineTo(VIEW_W / 2 + Math.cos(a) * r1 * 1.5, VIEW_H / 2 + Math.sin(a) * r1 * 0.72);
    ctx.stroke();
  }
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 300, VIEW_W / 2, VIEW_H / 2, 820);
  vig.addColorStop(0, "rgba(255,133,0,0)");
  vig.addColorStop(1, `rgba(255,80,0,${0.28 * intensity})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
}
