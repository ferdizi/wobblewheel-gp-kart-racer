// Wobblewheel GP — an original kart racer.
// Eight racers, three laps, drift boosts, comeback items and a shortcut
// gate on every track. Keyboard and mouse, no network, all art drawn in code.

import { TRACKS, buildTrack, findSegment, clamp, SEGMENT_LENGTH } from "./track.js";
import { makeRacers, driveRival, rankRacers, positionOf, PLAYER_COLORS } from "./racers.js";
import { rollItem, ITEMS } from "./items.js";
import { RaceAudio } from "./audio.js";
import { VIEW_W, VIEW_H, PLAYER_Z, drawSky, drawRoad, drawKart, drawHud, drawBoostFx, formatTime } from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const menuEl = document.getElementById("menu");
const resultsEl = document.getElementById("results");
const audio = new RaceAudio();

const MAX_SPEED = 12000;
const LAPS = 3;
const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");

const game = {
  state: "menu", // menu | countdown | racing | paused | finished
  trackIndex: 0,
  track: null,
  racers: [],
  player: null,
  positions: new Map(),
  position: 8, // camera z, wraps around the lap
  playerX: 0,
  speed: 0,
  lap: 1,
  raceTime: 0,
  lapStart: 0,
  bestLap: Infinity,
  countdown: 0,
  item: null,
  roulette: 0,
  orbs: [],
  message: "",
  messageT: 0,
  skyOffset: 0,
  hillOffset: 0,
  time: 0,
  driftDir: 0,
  driftCharge: 0,
  shake: 0,
  gateUsedLap: 0,
  playerColor: PLAYER_COLORS[0],
  finishedAt: 0,
  attract: 0,
};

const keys = {};
addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.code === "KeyE" || e.code === "Space") useItem();
  if (e.code === "KeyM") { audio.ensure(); audio.setMuted(!audio.muted); flash(audio.muted ? "SOUND OFF" : "SOUND ON"); }
  if (e.code === "KeyP" || e.code === "Escape") togglePause();
  if (e.code === "KeyR" && game.state !== "menu") startRace(game.trackIndex);
  if (e.code === "Enter" && game.state === "menu") startRace(game.trackIndex);
});
addEventListener("keyup", (e) => { keys[e.code] = false; });
canvas.addEventListener("pointerdown", () => { if (game.state === "racing") useItem(); });

function flash(text, seconds = 1.9) { game.message = text; game.messageT = seconds; }

function resetRace(trackIndex) {
  game.trackIndex = trackIndex;
  game.track = buildTrack(TRACKS[trackIndex], 7 + trackIndex * 13);
  game.racers = makeRacers(game.playerColor);
  game.player = game.racers[0];
  game.position = 0;
  game.playerX = 0;
  game.speed = 0;
  game.lap = 1;
  game.raceTime = 0;
  game.lapStart = 0;
  game.bestLap = Infinity;
  game.item = null;
  game.roulette = 0;
  game.orbs = [];
  game.driftDir = 0;
  game.driftCharge = 0;
  game.gateUsedLap = 0;
  updatePositions();
}

function startRace(trackIndex) {
  audio.ensure();
  if (audio.ctx && audio.ctx.state === "suspended") audio.ctx.resume();
  resetRace(trackIndex);
  game.state = "countdown";
  game.countdown = 3.999;
  menuEl.classList.add("hidden");
  resultsEl.classList.add("hidden");
  flash("ON YOUR MARKS…", 1.2);
}

function togglePause() {
  if (game.state === "racing") { game.state = "paused"; flash("PAUSED — P to resume", 99); audio.engine(0, false); }
  else if (game.state === "paused") { game.state = "racing"; game.messageT = 0; }
}

function updatePositions() {
  game.positions = new Map(rankRacers(game.racers).map((r, i) => [r, i + 1]));
}

function playerPosition() { return positionOf(game.racers, game.player); }

function useItem() {
  if (game.state !== "racing" || !game.item || game.roulette > 0) return;
  const item = game.item;
  game.item = null;
  const player = game.player;
  if (item === "turbo") { player.boost = Math.max(player.boost, 2.2); audio.boost(); flash("🔥 TURBO PEPPER!"); }
  else if (item === "shield") { player.shield = 9; audio.pickup(); flash("🫧 BUBBLE SHIELD UP"); }
  else if (item === "comet") { player.comet = 5; player.boost = Math.max(player.boost, 5); audio.fanfare(); flash("🌟 COMET CROWN!"); }
  else if (item === "spark") {
    game.orbs.push({ progress: player.progress + SEGMENT_LENGTH * 2, lane: game.playerX, speed: MAX_SPEED * 1.55, life: 4 });
    audio.zap(); flash("⚡ SPARK ORB AWAY!");
  } else if (item === "peel") {
    const seg = findSegment(game.track, player.progress - SEGMENT_LENGTH * 1.5);
    seg.peels.push({ lane: game.playerX });
    audio.pickup(); flash("🍌 PEEL DROPPED");
  } else if (item === "magnet") {
    const ahead = rankRacers(game.racers).filter((r) => !r.isPlayer && r.progress > player.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    if (ahead) {
      player.boost = Math.max(player.boost, 2.6);
      game.playerX += clamp(ahead.lane - game.playerX, -0.5, 0.5);
      flash(`🧲 MAGNET PULL ON ${ahead.name.toUpperCase()}!`);
    } else { player.boost = Math.max(player.boost, 1.6); flash("🧲 MAGNET BOOST!"); }
    audio.boost();
  }
}

function hitRacer(racer, byPlayer) {
  if (racer.comet > 0) return false;
  if (racer.shield > 0) { racer.shield = 0; if (byPlayer) flash(`${racer.name.toUpperCase()} BLOCKED IT!`); return false; }
  racer.spin = 1.15;
  racer.speed *= 0.32;
  if (racer.isPlayer) { audio.spin(); game.shake = 0.5; flash("💫 YOU SPUN OUT!"); }
  else if (byPlayer) { audio.zap(); flash(`💥 ${racer.name.toUpperCase()} SPUN OUT!`); }
  return true;
}

function stepPlayer(dt) {
  const player = game.player;
  const seg = findSegment(game.track, game.position + PLAYER_Z);
  const speedRatio = game.speed / MAX_SPEED;
  const steerInput = (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0);
  const drifting = (keys.ShiftLeft || keys.ShiftRight || keys.KeyK) && steerInput !== 0 && speedRatio > 0.42 && player.spin <= 0;

  if (drifting) {
    if (game.driftDir === 0) game.driftDir = steerInput;
    game.driftCharge = Math.min(1.25, game.driftCharge + dt * 0.62);
  } else {
    if (game.driftDir !== 0 && game.driftCharge >= 0.55) {
      player.boost = Math.max(player.boost, game.driftCharge >= 1 ? 2.4 : 1.4);
      audio.boost();
      flash(game.driftCharge >= 1 ? "🔥 MEGA DRIFT BOOST!" : "✨ DRIFT BOOST!");
    }
    game.driftDir = 0;
    game.driftCharge = Math.max(0, game.driftCharge - dt * 2.2);
  }

  const steerPower = dt * 2.15 * (0.35 + speedRatio * 0.85) * (game.driftDir !== 0 ? 1.5 : 1);
  game.playerX += steerInput * steerPower;
  // centrifugal push out of curves
  game.playerX -= seg.curve * speedRatio * dt * 0.32;
  game.playerX = clamp(game.playerX, -2.4, 2.4);
  player.lane = game.playerX;

  const offRoad = Math.abs(game.playerX) > 1.04;
  let top = MAX_SPEED;
  if (player.boost > 0) { top += 4600; player.boost -= dt; }
  if (player.comet > 0) { top += 2200; player.comet -= dt; }
  if (player.shield > 0) player.shield -= dt;
  if (offRoad && player.comet <= 0) top = Math.min(top, 4200);

  if (player.spin > 0) {
    player.spin -= dt;
    game.speed = Math.max(0, game.speed - 9500 * dt);
  } else if (keys.ArrowUp || keys.KeyW) {
    game.speed += (game.speed < top ? 3400 : -2600) * dt;
  } else if (keys.ArrowDown || keys.KeyS) {
    game.speed -= 8200 * dt;
  } else {
    game.speed -= 1500 * dt;
  }
  if (offRoad && game.speed > 4200 && player.comet <= 0) game.speed -= 5200 * dt;
  game.speed = clamp(game.speed, 0, MAX_SPEED + 5200);
  player.speed = game.speed;

  const before = player.progress;
  player.progress += game.speed * dt;
  game.position = player.progress % game.track.length;

  // lap crossing
  const lapBefore = Math.floor(before / game.track.length);
  const lapAfter = Math.floor(player.progress / game.track.length);
  if (lapAfter > lapBefore) {
    const lapTime = game.raceTime - game.lapStart;
    if (lapBefore >= 0 && game.raceTime > 5) game.bestLap = Math.min(game.bestLap, lapTime);
    game.lapStart = game.raceTime;
    game.lap = lapAfter + 1;
    if (game.lap === LAPS) { flash("🏁 FINAL LAP!"); audio.fanfare(); }
    else if (game.lap <= LAPS) flash(`LAP ${game.lap}!`);
    if (game.lap > LAPS && !player.finished) finishRace();
  }

  // item boxes
  const here = findSegment(game.track, player.progress);
  for (const box of here.boxes) {
    if (box.taken <= 0 && Math.abs(box.lane - game.playerX) < 0.34 && !game.item && game.roulette <= 0) {
      box.taken = 6;
      game.roulette = 0.85;
      audio.pickup();
    }
  }
  if (game.roulette > 0) {
    game.roulette -= dt;
    if (game.roulette <= 0) {
      game.item = rollItem(playerPosition());
      flash(`${ITEMS[game.item].icon} ${ITEMS[game.item].name.toUpperCase()} — press E`);
    }
  }
  // boost pads
  if (here.boostPad !== undefined && Math.abs(here.boostPad - game.playerX) < 0.3 && player.boost < 0.4) {
    player.boost = 1.5;
    audio.boost();
    flash("⚡ BOOST PAD!");
  }
  // shortcut gate: thread the glowing arch on the right-hand line
  if (here.shortcutGate && game.gateUsedLap !== game.lap && game.playerX > 0.42 && game.playerX < 1.05) {
    game.gateUsedLap = game.lap;
    player.progress += SEGMENT_LENGTH * 26;
    player.boost = Math.max(player.boost, 1.8);
    game.position = player.progress % game.track.length;
    audio.fanfare();
    flash("🌀 SHORTCUT! +26 SEGMENTS");
  }
  // banana peels
  for (let i = here.peels.length - 1; i >= 0; i--) {
    if (Math.abs(here.peels[i].lane - game.playerX) < 0.3) {
      here.peels.splice(i, 1);
      hitRacer(player, false);
    }
  }
  // bumping rivals
  for (const rival of game.racers) {
    if (rival.isPlayer) continue;
    const rel = rival.progress - player.progress;
    if (Math.abs(rel) < SEGMENT_LENGTH * 0.85 && Math.abs(rival.lane - game.playerX) < 0.34) {
      if (player.comet > 0) { hitRacer(rival, true); }
      else if (game.speed > rival.speed) {
        game.speed = rival.speed * 0.86;
        game.playerX += game.playerX < rival.lane ? -0.14 : 0.14;
        game.shake = Math.max(game.shake, 0.22);
        audio.bump();
      }
    }
  }
  game.skyOffset += seg.curve * speedRatio * dt * 0.14;
  game.hillOffset += seg.curve * speedRatio * dt * 0.3;
  if (offRoad && speedRatio > 0.25) game.shake = Math.max(game.shake, 0.1);
}

function stepWorld(dt) {
  const player = game.player;
  for (const rival of game.racers) {
    if (rival.isPlayer) continue;
    driveRival(rival, game.track, dt, player.progress, game.time);
    // rivals grab boxes and sometimes use what they get
    const seg = findSegment(game.track, rival.progress);
    for (const box of seg.boxes) {
      if (box.taken <= 0 && Math.abs(box.lane - rival.lane) < 0.3) {
        box.taken = 6;
        const got = rollItem(game.positions.get(rival) || 5);
        if (got === "turbo" || got === "magnet") rival.boost = Math.max(rival.boost, 1.9);
        else if (got === "shield") rival.shield = 8;
        else if (got === "comet") { rival.comet = 4; rival.boost = Math.max(rival.boost, 4); }
        else if (got === "peel") findSegment(game.track, rival.progress - SEGMENT_LENGTH).peels.push({ lane: rival.lane });
        else if (got === "spark" && player.progress > rival.progress && player.progress - rival.progress < SEGMENT_LENGTH * 30) {
          game.orbs.push({ progress: rival.progress + SEGMENT_LENGTH * 2, lane: rival.lane, speed: MAX_SPEED * 1.5, life: 4, hostile: true });
        }
      }
    }
    for (let i = seg.peels.length - 1; i >= 0; i--) {
      if (Math.abs(seg.peels[i].lane - rival.lane) < 0.28) { seg.peels.splice(i, 1); hitRacer(rival, false); }
    }
    if (!rival.finished && rival.progress >= game.track.length * LAPS) {
      rival.finished = true;
      rival.finishTime = game.raceTime;
    }
  }
  // spark orbs hunt the next kart in their lane
  for (let i = game.orbs.length - 1; i >= 0; i--) {
    const orb = game.orbs[i];
    orb.progress += orb.speed * dt;
    orb.life -= dt;
    let dead = orb.life <= 0;
    for (const racer of game.racers) {
      if (orb.hostile === racer.isPlayer ? false : orb.hostile && !racer.isPlayer) continue;
      if (!orb.hostile && racer.isPlayer) continue;
      if (Math.abs(racer.progress - orb.progress) < SEGMENT_LENGTH * 0.8 && Math.abs(racer.lane - orb.lane) < 0.42) {
        hitRacer(racer, !orb.hostile);
        dead = true;
        break;
      }
    }
    if (dead) game.orbs.splice(i, 1);
  }
  for (const seg of game.track.segments) {
    for (const box of seg.boxes) if (box.taken > 0) box.taken -= dt;
  }
  updatePositions();
}

function finishRace() {
  const player = game.player;
  player.finished = true;
  player.finishTime = game.raceTime;
  game.state = "finished";
  game.finishedAt = game.raceTime;
  audio.stopMusic();
  audio.engine(0, false);
  audio.fanfare();
  const order = rankRacers(game.racers);
  const place = order.indexOf(player) + 1;
  const best = Number(localStorage.getItem(`wobblewheel-best-${game.track.def.id}`) || 0);
  if (!best || game.raceTime < best) localStorage.setItem(`wobblewheel-best-${game.track.def.id}`, String(game.raceTime));
  const rows = order.map((r, i) => {
    const time = r.finished ? formatTime(r.finishTime) : `+${Math.max(1, Math.round((game.track.length * LAPS - r.progress) / 9000))}s`;
    return `<li class="${r.isPlayer ? "you" : ""}"><span class="dot" style="background:${r.color}"></span>
      <b>${i + 1}.</b> ${r.name} <span class="rtime">${time}</span></li>`;
  }).join("");
  resultsEl.innerHTML = `
    <div class="panel">
      <h2>${place === 1 ? "🏆 YOU WIN!" : `🏁 FINISHED ${place}${["st", "nd", "rd"][place - 1] || "th"}`}</h2>
      <p class="sub">${game.track.def.name} · total ${formatTime(game.raceTime)} · best lap ${formatTime(game.bestLap)}</p>
      <ol class="standings">${rows}</ol>
      <div class="row">
        <button id="againBtn" class="primary">Race again</button>
        <button id="menuBtn">Change track</button>
      </div>
    </div>`;
  resultsEl.classList.remove("hidden");
  document.getElementById("againBtn").onclick = () => startRace(game.trackIndex);
  document.getElementById("menuBtn").onclick = () => {
    resultsEl.classList.add("hidden");
    menuEl.classList.remove("hidden");
    game.state = "menu";
    resetRace(game.trackIndex);
  };
}

function draw() {
  const def = game.track.def;
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 26, (Math.random() - 0.5) * game.shake * 16);
  }
  drawSky(ctx, def, game.skyOffset, game.hillOffset, game.time);
  drawRoad(ctx, {
    track: game.track, position: game.position, playerX: game.playerX,
    racers: game.racers, player: game.player, time: game.time,
    orbs: game.orbs, positions: game.positions,
  });
  // the player's kart, big at the bottom of the screen
  const speedRatio = game.speed / MAX_SPEED;
  const bounce = Math.sin(game.time * 26) * speedRatio * 3.2;
  const kartW = 292;
  const kartX = VIEW_W / 2 + (game.driftDir !== 0 ? game.driftDir * -14 : 0);
  const kartY = VIEW_H - 8 + bounce;
  if (game.driftCharge > 0.08) {
    const tier = game.driftCharge >= 1 ? "#f15bb5" : game.driftCharge >= 0.55 ? "#ffd60a" : "#4cc9f0";
    for (let i = 0; i < 16; i++) {
      const sx = kartX + (Math.random() - 0.5) * kartW * 0.95;
      const sy = kartY - Math.random() * 26;
      ctx.fillStyle = tier;
      ctx.beginPath(); ctx.arc(sx, sy, 2.5 + Math.random() * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawKart(ctx, kartX, kartY, kartW, game.player, game.time, {
    boosting: game.player.boost > 0 || game.player.comet > 0,
    lean: game.driftDir,
    number: playerPosition(),
  });
  drawBoostFx(ctx, game.player.boost > 0 ? clamp(speedRatio - 0.55, 0, 1) : 0, game.time);
  ctx.restore();

  if (game.state !== "menu") {
    drawHud(ctx, {
      lap: game.lap, laps: LAPS, position: playerPosition(), raceTime: game.raceTime,
      speedKmh: speedRatio * 168, item: game.item, roulette: game.roulette,
      driftCharge: game.driftCharge, track: game.track, racers: game.racers,
      player: game.player, message: game.message, messageT: game.messageT,
    });
  }
  if (game.state === "countdown") {
    const n = Math.ceil(game.countdown);
    ctx.save();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "900 170px system-ui, sans-serif";
    ctx.lineWidth = 18; ctx.strokeStyle = "rgba(16,12,38,0.9)";
    const label = n >= 1 ? String(n) : "GO!";
    ctx.strokeText(label, VIEW_W / 2, VIEW_H * 0.42);
    ctx.fillStyle = n === 1 ? "#ffd60a" : "#ffffff";
    ctx.fillText(label, VIEW_W / 2, VIEW_H * 0.42);
    ctx.font = "800 30px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.strokeText("Hold W to launch · Shift + steer to drift · E for items", VIEW_W / 2, VIEW_H * 0.42 + 128);
    ctx.fillText("Hold W to launch · Shift + steer to drift · E for items", VIEW_W / 2, VIEW_H * 0.42 + 128);
    ctx.restore();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;
  if (game.messageT > 0 && game.messageT < 90) game.messageT -= dt;
  game.shake = Math.max(0, game.shake - dt * 1.6);

  if (game.state === "menu") {
    // attract mode: the camera cruises the selected track behind the menu
    game.attract += dt * 5200;
    game.position = game.attract % game.track.length;
    game.player.progress = game.attract;
    game.playerX = Math.sin(game.time * 0.4) * 0.35;
    game.speed = 5200;
    for (const rival of game.racers) {
      if (rival.isPlayer) continue;
      rival.progress = game.attract + 7000 + (8 - game.racers.indexOf(rival)) * SEGMENT_LENGTH * 3.2;
      rival.lane = Math.sin(game.time * 0.6 + rival.wobble) * 0.5;
    }
    updatePositions();
  } else if (game.state === "countdown") {
    const before = Math.ceil(game.countdown);
    game.countdown -= dt;
    const after = Math.ceil(game.countdown);
    if (after !== before && after >= 0) audio.beep(after === 0);
    if (game.countdown <= 0) {
      game.state = "racing";
      flash("GO! GO! GO!", 1.1);
      audio.startMusic();
    }
  } else if (game.state === "racing") {
    game.raceTime += dt;
    stepPlayer(dt);
    stepWorld(dt);
    audio.engine(clamp(game.speed / (MAX_SPEED + 4000), 0, 1), true);
  } else if (game.state === "finished") {
    // victory cruise while the results panel is up
    game.speed = Math.max(2400, game.speed - 2600 * dt);
    game.player.progress += game.speed * dt;
    game.position = game.player.progress % game.track.length;
    for (const rival of game.racers) if (!rival.isPlayer) driveRival(rival, game.track, dt, game.player.progress, game.time);
    updatePositions();
  }
  draw();
  requestAnimationFrame(frame);
}

// ----- menu wiring -------------------------------------------------------
function buildMenu() {
  const trackRow = document.getElementById("tracks");
  trackRow.innerHTML = TRACKS.map((t, i) => `
    <button class="track-card ${i === game.trackIndex ? "selected" : ""}" data-track="${i}">
      <span class="track-name">${["🌇", "🏝", "🌵"][i]} ${t.name}</span>
      <span class="track-blurb">${t.blurb}</span>
    </button>`).join("");
  trackRow.querySelectorAll(".track-card").forEach((btn) => {
    btn.onclick = () => {
      game.trackIndex = Number(btn.dataset.track);
      resetRace(game.trackIndex);
      buildMenu();
    };
  });
  const colorRow = document.getElementById("colors");
  colorRow.innerHTML = PLAYER_COLORS.map((c) =>
    `<button class="swatch ${c === game.playerColor ? "selected" : ""}" data-color="${c}" style="background:${c}" aria-label="kart colour"></button>`).join("");
  colorRow.querySelectorAll(".swatch").forEach((btn) => {
    btn.onclick = () => {
      game.playerColor = btn.dataset.color;
      if (game.player) game.player.color = game.playerColor;
      buildMenu();
    };
  });
  document.getElementById("startBtn").onclick = () => startRace(game.trackIndex);
}

// ----- screenshot staging (real renders of the game, deterministic) -----
function stageShot(kind) {
  menuEl.classList.add("hidden");
  resultsEl.classList.add("hidden");
  if (kind === "grid") {
    resetRace(0);
    game.state = "countdown";
    game.countdown = 2.4;
    game.raceTime = 0;
    game.message = "";
  } else if (kind === "cover") {
    resetRace(0);
    game.state = "racing";
    const base = game.track.length * 1.447;
    game.player.progress = base;
    game.position = base % game.track.length;
    game.playerX = -0.18;
    game.speed = MAX_SPEED * 0.94;
    game.player.boost = 1.6;
    game.lap = 2;
    game.raceTime = 74.6;
    game.item = "spark";
    game.driftCharge = 0.72;
    game.driftDir = 1;
    const offsets = [0, 1500, 2900, 4600, 6600, 9000, 11800, -2600];
    game.racers.forEach((r, i) => {
      if (r.isPlayer) return;
      r.progress = base + offsets[i];
      r.lane = [-0.5, 0.42, -0.12, 0.62, -0.66, 0.15, -0.35][i - 1];
      r.speed = 10800;
    });
    game.racers[3].boost = 1.2;
    game.racers[5].shield = 5;
    flash("🏁 LAP 2 — HUNT THEM DOWN!", 1.9);
    updatePositions();
  } else if (kind === "item") {
    resetRace(1);
    game.state = "racing";
    const base = game.track.length * 2.3;
    game.player.progress = base;
    game.position = base % game.track.length;
    game.playerX = 0.3;
    game.speed = MAX_SPEED * 1.08;
    game.player.comet = 4;
    game.player.boost = 3;
    game.lap = 3;
    game.raceTime = 132.4;
    game.item = "turbo";
    const offsets = [0, 2700, 5400, 8400, -2600, 12000, -5600, 15600];
    game.racers.forEach((r, i) => {
      if (r.isPlayer) return;
      r.progress = base + offsets[i];
      r.lane = [-0.55, 0.45, -0.1, 0.62, 0.15, -0.68, 0.3][i - 1];
      r.speed = 10400;
    });
    game.racers[1].spin = 0.8;
    game.orbs = [{ progress: base + 1150, lane: 0.3, speed: 0, life: 9 }];
    flash("🌟 COMET CROWN — FINAL LAP!", 1.9);
    updatePositions();
  } else if (kind === "finish") {
    resetRace(2);
    game.state = "racing";
    const base = game.track.length * 2.965;
    game.player.progress = base;
    game.position = base % game.track.length;
    game.playerX = 0;
    game.speed = MAX_SPEED * 1.02;
    game.player.boost = 1.4;
    game.lap = 3;
    game.raceTime = 168.9;
    game.item = "shield";
    game.player.shield = 6;
    const offsets = [0, 2100, -1800, 4300, -3900, 7000, -6400, 9800];
    game.racers.forEach((r, i) => {
      if (r.isPlayer) return;
      r.progress = base + offsets[i];
      r.lane = [-0.48, 0.5, -0.15, 0.66, -0.7, 0.2, -0.34][i - 1];
      r.speed = 10600;
    });
    flash("🏆 THE FINISH IS RIGHT THERE!", 1.9);
    updatePositions();
  }
  game.time = 12.5;
  draw();
}

resetRace(0);
buildMenu();
if (shotMode) {
  stageShot(shotMode);
  // keep redrawing the staged frame so headless screenshots catch it
  const redraw = () => { draw(); requestAnimationFrame(redraw); };
  requestAnimationFrame(redraw);
} else {
  requestAnimationFrame(frame);
}
