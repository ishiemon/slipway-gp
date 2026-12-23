// Deterministic ?shot=<name>&seed=1 scenario director.
// Stages all 4 real-render gameplay peaks from DEBATE.md using the real simulation engine.
import { ITEM_AEGIS, ITEM_DISC, ITEM_NITRO, SCREEN_FINISH, SCREEN_RACING, SPIN_DUR, STEP } from './config.js';
import { sampleAtS } from './world.js';
import { computeAIControl } from './ai.js';

function syncStandings(world, desiredOrder = null) {
  if (desiredOrder) {
    // Adjust progressScore monotonically so the staged pack's rank badge matches the live positions
    const base = world.karts[0].lap * world.track.length;
    desiredOrder.forEach((id, idx) => {
      const k = world.karts[id];
      k.progressScore = base + (world.karts.length - idx) * 200;
    });
  }
  world.standings = world.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progressScore - a.progressScore;
  });
  world.standings.forEach((k, i) => { k.rank = i + 1; });
}

function stageCover(world) {
  // Fresh Saltport Wharf right as GO! turns green with clean Launch Boost (never wheelspin stall)
  world.reset(0, world.seed, true);
  world.botMode = true;
  for (let i = 0; i < 152; i += 1) {
    // Time throttle inside the [2.05, 2.40] launch boost window
    const throttle = i >= 126 ? 1 : 0;
    world.step(STEP, { throttle, brake: 0, steer: 0, drift: false, useItem: false });
  }
  // Frame the entire 2x4 staggered grid, green GO! gantry, and first item pad row ahead
  const st = sampleAtS(world.track.samples, world.track.length, 25);
  world.camera.x = st.x;
  world.camera.y = st.y - 32;
  world.camera.zoom = 0.86;
  world.banners = [{ text: 'GO!', color: '#4df585', timer: 0.8, maxTimer: 0.9 }];
  syncStandings(world);
}

function stageDriftItemPeak(world) {
  // Advance real race to Lap 2 Turn 4 broad pack-fight curve
  world.reset(0, world.seed, true);
  world.botMode = true;
  for (let i = 0; i < 160; i += 1) world.step(STEP, null);
  world.screen = SCREEN_RACING;
  world.raceTime = 24.4;

  const track = world.track;
  const baseS = track.length * 0.36; // Turn 4 broad coastal curve
  const p = sampleAtS(track.samples, track.length, baseS);
  const player = world.karts[0];
  player.lap = 2;
  player.hasCrossedStart = true;
  player.highestSector = 2;
  player.bestLapTime = 18.84;
  player.x = p.x - p.nx * 28;
  player.y = p.y - p.ny * 28;
  player.angle = Math.atan2(p.ty, p.tx) + 0.24;
  player.speed = 445;
  player.vx = Math.cos(player.angle) * player.speed;
  player.vy = Math.sin(player.angle) * player.speed;
  player.drifting = true;
  player.driftDir = 1;
  player.driftCharge = 1.95; // Tier-2 orange sparks
  player.driftTier = 2;
  player.steerVisual = 0.85;
  player.item = ITEM_NITRO;
  player.s = baseS;
  player.prevS = baseS - 6;
  player.sampleIndex = p.index;
  player.rank = 3;

  // Nearby rivals positioned along the curve
  const placements = [
    { id: 1, ds: 215, lat: -18, spin: 0.34, aegis: 0, item: null }, // spinning rival ahead!
    { id: 2, ds: 120, lat: 46, spin: 0, aegis: 3.4, item: null },   // rival inside cyan Aegis Bubble!
    { id: 3, ds: -95, lat: -36, spin: 0, aegis: 0, item: ITEM_DISC },
    { id: 4, ds: 300, lat: 30, spin: 0, aegis: 0, item: null },
  ];
  for (const pl of placements) {
    const sp = sampleAtS(track.samples, track.length, baseS + pl.ds);
    const k = world.karts[pl.id];
    k.lap = 2;
    k.hasCrossedStart = true;
    k.x = sp.x + sp.nx * pl.lat;
    k.y = sp.y + sp.ny * pl.lat;
    k.angle = Math.atan2(sp.ty, sp.tx);
    k.speed = 380;
    k.vx = Math.cos(k.angle) * k.speed;
    k.vy = Math.sin(k.angle) * k.speed;
    k.spinTimer = pl.spin;
    k.visualAngleOffset = pl.spin > 0 ? Math.PI * 1.15 : 0;
    k.aegisTimer = pl.aegis;
    k.item = pl.item;
    k.discWarning = pl.id === 1 ? 0.9 : 0;
    k.s = baseS + pl.ds;
    k.prevS = k.s - 6;
    k.sampleIndex = sp.index;
  }

  // Live crimson Ricochet Disc streaking toward spinning rival
  const dp = sampleAtS(track.samples, track.length, baseS + 85);
  world.discs = [{
    id: 901,
    ownerId: 0,
    x: dp.x - dp.nx * 20,
    y: dp.y - dp.ny * 20,
    vx: dp.tx * 760,
    vy: dp.ty * 760,
    bouncesLeft: 2,
    ttl: 4.5,
    rot: 1.4,
    armTimer: 0,
  }];

  // Live pulsing toxic-lime Barnacle Mine on outer line (clear of player drift sparks)
  const mp = sampleAtS(track.samples, track.length, baseS + 148);
  world.mines = [{
    id: 902,
    ownerId: 2,
    x: mp.x - mp.nx * 58,
    y: mp.y - mp.ny * 58,
    ttl: 14.0,
    armTimer: 0,
    pulse: 1.2,
  }];

  // Crisp orange drift sparks & tire trail
  for (let i = 0; i < 12; i += 1) {
    const a = player.angle + Math.PI + (i - 6) * 0.16;
    world.spawnParticle(player.x - Math.cos(player.angle) * 18, player.y - Math.sin(player.angle) * 18, Math.cos(a) * (80 + i * 8), Math.sin(a) * (80 + i * 8), i % 2 === 0 ? '#ff9d24' : '#ffe066', 4.8, 0.35);
    world.spawnSkid(
      player.x - Math.cos(player.angle) * (10 + i * 10) + Math.sin(player.angle) * 9,
      player.y - Math.sin(player.angle) * (10 + i * 10) - Math.cos(player.angle) * 9,
      player.x - Math.cos(player.angle) * (22 + i * 10) + Math.sin(player.angle) * 9,
      player.y - Math.sin(player.angle) * (22 + i * 10) - Math.cos(player.angle) * 9,
      'rgba(22,26,32,0.48)', 4,
    );
  }
  world.camera.x = p.x + p.tx * 72;
  world.camera.y = p.y + p.ty * 58;
  world.camera.zoom = 0.98;
  world.banners = [{ text: 'RICOCHET!', color: '#ff5252', timer: 0.9, maxTimer: 1.0 }];
  syncStandings(world, [4, 1, 0, 2, 3, 5, 6, 7]);
}

function stageTetherShortcutPeak(world) {
  // Lap 2 Harbor Hairpin Tether-Chute: crackling cyan arc to 3-ring brass pylon + Wharf Shortcut
  world.reset(0, world.seed, true);
  world.botMode = true;
  world.screen = SCREEN_RACING;
  world.raceTime = 31.8;

  const track = world.track;
  const pylon = track.pylons[1]; // WHARF pylon (inside Harbor Hairpin)
  pylon.rings = 3;
  pylon.pulse = 0.8;

  const sc = track.shortcuts[0]; // wooden Wharf Shortcut
  const scPt = sc.samples[18];
  const player = world.karts[0];
  player.lap = 2;
  player.hasCrossedStart = true;
  player.highestSector = 3;
  player.bestLapTime = 18.62;
  player.x = scPt.x;
  player.y = scPt.y;
  player.angle = Math.atan2(scPt.ty, scPt.tx) + 0.12;
  player.speed = 495;
  player.vx = Math.cos(player.angle) * player.speed;
  player.vy = Math.sin(player.angle) * player.speed;
  player.drifting = true;
  player.driftDir = 1;
  player.driftCharge = 1.35;
  player.driftTier = 1;
  player.tetherPylonId = pylon.id;
  player.boosting = true;
  player.tetherBoostTimer = 0.55;
  player.tetherBoostBonus = 155;
  player.steerVisual = 0.9;
  player.item = ITEM_AEGIS;
  player.onShortcutId = sc.id;
  player.rank = 2;

  // 3 rivals drifting wide outside the Harbor Hairpin
  const outerFracs = [0.465, 0.495, 0.525];
  outerFracs.forEach((f, idx) => {
    const sp = sampleAtS(track.samples, track.length, f * track.length);
    const k = world.karts[idx + 1];
    k.lap = 2;
    k.hasCrossedStart = true;
    k.x = sp.x - sp.nx * (18 + idx * 14);
    k.y = sp.y - sp.ny * (18 + idx * 14);
    k.angle = Math.atan2(sp.ty, sp.tx) + 0.18;
    k.speed = 390;
    k.drifting = true;
    k.driftTier = idx === 1 ? 1 : 0;
    k.s = f * track.length;
    k.prevS = k.s - 5;
    k.sampleIndex = sp.index;
  });

  // Cyan sparks trailing cleanly behind player kart
  for (let i = 0; i < 8; i += 1) {
    world.spawnParticle(
      player.x - Math.cos(player.angle) * (20 + i * 9),
      player.y - Math.sin(player.angle) * (20 + i * 9),
      (world.rng.next() - 0.5) * 60,
      (world.rng.next() - 0.5) * 60,
      '#26f0ff', 4.0, 0.3,
    );
  }
  world.camera.x = (player.x + pylon.x) * 0.5 + 95;
  world.camera.y = (player.y + pylon.y) * 0.5 + 25;
  world.camera.zoom = 0.88;
  world.banners = [{ text: 'WHIP TETHER ×3!', color: '#26f0ff', timer: 1.0, maxTimer: 1.2 }];
  syncStandings(world, [1, 0, 2, 3, 4, 5, 6, 7]);
}

function stageFinishPeak(world) {
  // Run real ?bot=1&seed=1 simulation across all 3 laps until player crosses finish in 1ST!
  world.reset(0, world.seed, true);
  world.botMode = true;
  const maxTicks = 60 * 140;
  for (let i = 0; i < maxTicks; i += 1) {
    const ctrl = computeAIControl(world, world.karts[0], true);
    world.step(STEP, ctrl);
    if (world.karts[0].finished) {
      for (let j = 0; j < 12; j += 1) world.step(STEP, null);
      break;
    }
  }
  world.screen = SCREEN_FINISH;
  const player = world.karts[0];
  player.boosting = true;
  player.nitroTimer = 0.8;
  const st = world.track.samples[0];
  player.x = st.x - 16;
  player.y = st.y - 78;
  player.angle = Math.atan2(st.ty, st.tx);
  const chase1 = world.karts[1];
  chase1.x = st.x + 36; chase1.y = st.y + 42; chase1.angle = player.angle;
  const chase2 = world.karts[2];
  chase2.x = st.x - 52; chase2.y = st.y + 114; chase2.angle = player.angle;
  const chase3 = world.karts[3];
  chase3.x = st.x + 28; chase3.y = st.y + 174; chase3.angle = player.angle;

  // Spread confetti outward around the gantry so FINISH text & player kart read cleanly
  world.confetti = world.confetti.map((c, idx) => {
    const ang = (idx / Math.max(1, world.confetti.length)) * Math.PI * 2;
    const rad = 75 + (idx % 4) * 32;
    return { ...c, x: st.x + Math.cos(ang) * rad, y: st.y - 40 + Math.sin(ang) * rad * 0.65 };
  });

  world.camera.x = st.x + 115;
  world.camera.y = st.y + 12;
  world.camera.zoom = 0.96;
}

export function stageShot(name, world) {
  if (name === 'drift') stageDriftItemPeak(world);
  else if (name === 'tether') stageTetherShortcutPeak(world);
  else if (name === 'finish') stageFinishPeak(world);
  else stageCover(world);
  if (name === 'finish') syncStandings(world);
}
