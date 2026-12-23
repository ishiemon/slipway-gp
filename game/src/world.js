// Race state machine, closed Catmull-Rom spline baker, shortcut corridor union,
// anti-skip 8-sector lap validation, Whip-Pylon capacitor charging, standings, and camera rig.
import {
  KARTS, LAPS, PYLON_DECAY_TIME, PYLON_MAX_RINGS, PYLON_PASS_COOLDOWN,
  PYLON_PASS_RADIUS, SAMPLE_COUNT, SCREEN_COUNTDOWN, SCREEN_FINISH,
  SCREEN_RACING, SCREEN_TITLE, SECTORS, STEP, VIEW_H, VIEW_W,
} from './config.js';
import { createRandom } from './random.js';
import { TRACKS } from './tracks.js';
import { stepKartPhysics } from './physics.js';
import { stepItems } from './items.js';
import { computeAIControl } from './ai.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleDenseClosed(pts, perSeg = 28) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < perSeg; k += 1) {
      out.push(catmullRom(p0, p1, p2, p3, k / perSeg));
    }
  }
  return out;
}

function sampleDenseOpen(pts, perSeg = 20) {
  const n = pts.length;
  if (n < 2) return pts.slice();
  const out = [];
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    for (let k = 0; k < perSeg; k += 1) {
      out.push(catmullRom(p0, p1, p2, p3, k / perSeg));
    }
  }
  out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

function resampleUniform(dense, count, closed) {
  const cum = [0];
  let total = 0;
  const len = closed ? dense.length : dense.length - 1;
  for (let i = 0; i < len; i += 1) {
    const a = dense[i];
    const b = dense[(i + 1) % dense.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  const out = [];
  let seg = 0;
  const denom = closed ? count : count - 1;
  for (let i = 0; i < count; i += 1) {
    const target = (i / denom) * total;
    while (seg < len - 1 && cum[seg + 1] < target) seg += 1;
    const d0 = cum[seg];
    const d1 = cum[seg + 1];
    const f = d1 > d0 ? (target - d0) / (d1 - d0) : 0;
    const a = dense[seg];
    const b = dense[(seg + 1) % dense.length];
    out.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s: target });
  }
  return { points: out, total };
}

function computeTangentsAndCurvature(samples, closed) {
  const n = samples.length;
  for (let i = 0; i < n; i += 1) {
    const prev = samples[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = samples[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    // Right-hand normal (points inside clockwise harbor loop)
    samples[i].nx = -samples[i].ty;
    samples[i].ny = samples[i].tx;
  }
  for (let i = 0; i < n; i += 1) {
    const prev = samples[closed ? (i - 3 + n) % n : Math.max(0, i - 3)];
    const next = samples[closed ? (i + 3) % n : Math.min(n - 1, i + 3)];
    const cross = prev.tx * next.ty - prev.ty * next.tx;
    samples[i].curvature = cross;
    samples[i].kerbLeft = cross < -0.14;
    samples[i].kerbRight = cross > 0.14;
  }
}

export function sampleAtS(samples, total, s) {
  const n = samples.length;
  let ws = s % total;
  if (ws < 0) ws += total;
  const f = (ws / total) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const a = samples[i0];
  const b = samples[i1];
  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tl = Math.hypot(tx, ty) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: tx / tl,
    ty: ty / tl,
    nx: -ty / tl,
    ny: tx / tl,
    s: ws,
    index: i0,
  };
}

export function bakeTrack(def) {
  const dense = sampleDenseClosed(def.points, 32);
  let { points: samples, total } = resampleUniform(dense, SAMPLE_COUNT, true);
  // Rotate array so s = 0 sits right at control point 1 (start/finish gantry line)
  const startPt = def.points[1];
  let bestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const d = (samples[i].x - startPt[0]) ** 2 + (samples[i].y - startPt[1]) ** 2;
    if (d < bestD) { bestD = d; bestIdx = i; }
  }
  const rotated = [];
  for (let i = 0; i < samples.length; i += 1) {
    const src = samples[(bestIdx + i) % samples.length];
    rotated.push({
      x: src.x,
      y: src.y,
      s: (i / samples.length) * total,
      sector: Math.floor((i / samples.length) * SECTORS),
      halfWidth: def.halfWidth,
      gravelWidth: def.gravelWidth,
    });
  }
  samples = rotated;
  computeTangentsAndCurvature(samples, true);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  // Bake shortcuts snapped cleanly to main loop endpoints
  const shortcuts = def.shortcuts.map((sc) => {
    const entryS = sc.entryFrac * total;
    const exitS = sc.exitFrac * total;
    const ePt = sampleAtS(samples, total, entryS);
    const xPt = sampleAtS(samples, total, exitS);
    const ctrl = [[ePt.x, ePt.y], ...sc.midPoints, [xPt.x, xPt.y]];
    const scDense = sampleDenseOpen(ctrl, 24);
    const { points: scPts, total: scLen } = resampleUniform(scDense, 44, false);
    computeTangentsAndCurvature(scPts, false);
    let sx0 = Infinity, sy0 = Infinity, sx1 = -Infinity, sy1 = -Infinity;
    for (const p of scPts) {
      if (p.x < sx0) sx0 = p.x;
      if (p.y < sy0) sy0 = p.y;
      if (p.x > sx1) sx1 = p.x;
      if (p.y > sy1) sy1 = p.y;
    }
    return {
      ...sc,
      entryS,
      exitS,
      length: scLen,
      samples: scPts,
      bounds: { minX: sx0 - 90, minY: sy0 - 90, maxX: sx1 + 90, maxY: sy1 + 90 },
    };
  });

  // Bake Whip-Pylons
  const pylons = def.pylons.map((pd) => {
    const anchor = sampleAtS(samples, total, pd.frac * total);
    const x = anchor.x + anchor.nx * pd.side * pd.offset;
    const y = anchor.y + anchor.ny * pd.side * pd.offset;
    return {
      id: pd.id,
      label: pd.label,
      s: pd.frac * total,
      side: pd.side,
      x,
      y,
      baseRings: pd.chargeInit,
      rings: pd.chargeInit,
      decayTimer: 0,
      lastPassByKart: new Array(KARTS.length).fill(-999),
      pulse: 0,
      anchorX: anchor.x,
      anchorY: anchor.y,
    };
  });

  // Bake 4 fixed pickup pad rows
  const pads = [];
  let padId = 0;
  for (const row of def.padRows) {
    const a = sampleAtS(samples, total, row.frac * total);
    const span = (def.halfWidth - 26) * 2;
    for (let j = 0; j < row.count; j += 1) {
      const f = row.count === 1 ? 0 : (j / (row.count - 1)) - 0.5;
      const lat = f * span;
      pads.push({
        id: padId++,
        s: row.frac * total,
        x: a.x + a.nx * lat,
        y: a.y + a.ny * lat,
        cooldown: 0,
        phase: (padId * 0.9) % (Math.PI * 2),
      });
    }
  }

  return {
    id: def.id,
    name: def.name,
    theme: def.theme,
    halfWidth: def.halfWidth,
    gravelWidth: def.gravelWidth,
    length: total,
    stepS: total / SAMPLE_COUNT,
    samples,
    shortcuts,
    pylons,
    pads,
    landmarks: def.landmarks,
    bounds: { minX: minX - 380, minY: minY - 380, maxX: maxX + 380, maxY: maxY + 380 },
  };
}

function projectToPolyline(pts, x, y, iStart, iEnd, closed) {
  const n = pts.length;
  let bestD2 = Infinity;
  let bestLat = 0;
  let bestSample = pts[0];
  let bestIdx = 0;
  let bestFrac = 0;
  const maxIdx = closed ? iEnd : Math.min(n - 2, iEnd);
  for (let k = iStart; k <= maxIdx; k += 1) {
    const idx = ((k % n) + n) % n;
    const nxt = (idx + 1) % n;
    const a = pts[idx];
    const b = pts[nxt];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    let t = ((x - a.x) * dx + (y - a.y) * dy) / l2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const ex = x - px;
    const ey = y - py;
    const d2 = ex * ex + ey * ey;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestSample = a;
      bestIdx = idx;
      bestFrac = t;
      bestLat = ex * a.nx + ey * a.ny;
    }
  }
  return { d2: bestD2, dist: Math.sqrt(bestD2), lat: bestLat, sample: bestSample, index: bestIdx, frac: bestFrac };
}

export function queryTrack(track, x, y, hintIndex = -1) {
  const n = track.samples.length;
  let main;
  if (hintIndex >= 0) {
    main = projectToPolyline(track.samples, x, y, hintIndex - 28, hintIndex + 28, true);
    // Safety fallback only if extremely far from local window (e.g. test teleport)
    if (main.dist > 340) main = projectToPolyline(track.samples, x, y, 0, n - 1, true);
  } else {
    main = projectToPolyline(track.samples, x, y, 0, n - 1, true);
  }

  const maxMain = track.halfWidth + track.gravelWidth;
  const s = ((main.index + main.frac) / n) * track.length;
  const sector = Math.floor((s / track.length) * SECTORS) % SECTORS;

  // Check unioned shortcut corridors
  let bestSc = null;
  let bestScProj = null;
  for (let i = 0; i < track.shortcuts.length; i += 1) {
    const sc = track.shortcuts[i];
    const b = sc.bounds;
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
    const proj = projectToPolyline(sc.samples, x, y, 0, sc.samples.length - 2, false);
    if (proj.dist <= sc.halfWidth + 14 && (!bestScProj || proj.dist < bestScProj.dist)) {
      bestSc = sc;
      bestScProj = proj;
    }
  }

  const inMain = Math.abs(main.lat) <= maxMain;
  const inSc = bestSc !== null && Math.abs(bestScProj.lat) <= bestSc.halfWidth + 10;

  // Pick effective corridor for surface & boundary push
  if (bestSc && (inSc && (!inMain || Math.abs(main.lat) > track.halfWidth * 0.85))) {
    const scS = bestSc.entryS + ((bestScProj.index + bestScProj.frac) / (bestSc.samples.length - 1)) * (bestSc.exitS - bestSc.entryS);
    const over = Math.abs(bestScProj.lat) - bestSc.halfWidth;
    let pushX = 0, pushY = 0, pnx = 0, pny = 0;
    if (over > 0) {
      const sign = bestScProj.lat >= 0 ? -1 : 1;
      pnx = bestScProj.sample.nx * sign;
      pny = bestScProj.sample.ny * sign;
      pushX = pnx * over;
      pushY = pny * over;
    }
    return {
      sampleIndex: main.index,
      s: scS,
      mainS: s,
      sector,
      tx: bestScProj.sample.tx,
      ty: bestScProj.sample.ty,
      nx: bestScProj.sample.nx,
      ny: bestScProj.sample.ny,
      lateral: bestScProj.lat,
      surface: 'wood',
      outOfBounds: over > 0 && !inMain,
      pushX,
      pushY,
      pushNormalX: pnx,
      pushNormalY: pny,
      onShortcutId: bestSc.id,
      shortcutBridgedSectors: bestSc.bridgedSectors,
      shortcut: bestSc,
    };
  }

  const over = Math.abs(main.lat) - maxMain;
  let surface = 'asphalt';
  if (Math.abs(main.lat) > track.halfWidth) surface = 'gravel';
  let pushX = 0, pushY = 0, pnx = 0, pny = 0;
  if (over > 0) {
    const sign = main.lat >= 0 ? -1 : 1;
    pnx = main.sample.nx * sign;
    pny = main.sample.ny * sign;
    pushX = pnx * over;
    pushY = pny * over;
  }
  return {
    sampleIndex: main.index,
    s,
    mainS: s,
    sector,
    tx: main.sample.tx,
    ty: main.sample.ty,
    nx: main.sample.nx,
    ny: main.sample.ny,
    lateral: main.lat,
    surface,
    outOfBounds: over > 0,
    pushX,
    pushY,
    pushNormalX: pnx,
    pushNormalY: pny,
    onShortcutId: null,
    shortcutBridgedSectors: null,
    shortcut: null,
  };
}

export function spawnKartOnGrid(track, def, slotIndex, rng) {
  // 2x4 staggered grid behind start line (s = 0). Player (slot 0) starts at P5 (inside row 3)
  // or P4? Let's place player in slot 7 (P8) or slot 5 (P6) so cover shot looks dramatic across pack,
  // and wait — player is kart id 0. Placing player at slot 5 (row 3 left, middle-back) lets player
  // see rivals both ahead AND beside on the grid AND pass cleanly to 1st in ?bot=1!
  const gridOrder = [1, 2, 3, 4, 5, 0, 6, 7]; // id 0 starts P6 (row 3 right)
  const gridPos = gridOrder.indexOf(def.id);
  const row = Math.floor(gridPos / 2);
  const col = gridPos % 2;
  const startS = track.length - (78 + row * 78 + (col === 1 ? 22 : 0));
  const lat = col === 0 ? -42 : 42;
  const sp = sampleAtS(track.samples, track.length, startS);
  const angle = Math.atan2(sp.ty, sp.tx);
  const jitter = (rng.next() - 0.5) * 0.012;
  return {
    id: def.id,
    name: def.name,
    full: def.full,
    body: def.body,
    side: def.side,
    helmet: def.helmet,
    visor: def.visor,
    stripe: def.stripe,
    baseSpeed: def.baseSpeed + (def.id === 0 ? 0 : jitter),
    driftSkill: def.driftSkill,
    shortcutBias: def.shortcutBias,
    aggression: def.aggression,
    x: sp.x + sp.nx * lat,
    y: sp.y + sp.ny * lat,
    vx: 0,
    vy: 0,
    angle,
    speed: 0,
    steerVisual: 0,
    sampleIndex: sp.index,
    prevS: startS,
    s: startS,
    sector: SECTORS - 1,
    hasCrossedStart: false,
    highestSector: 0,
    lap: 1,
    lapStartTime: 0,
    bestLapTime: Infinity,
    lapTimes: [],
    finished: false,
    finishTime: Infinity,
    rank: gridPos + 1,
    progressScore: startS - track.length,
    surface: 'asphalt',
    onShortcutId: null,
    lastShortcutId: null,
    wrongWay: false,
    wrongWayTimer: 0,
    // Drift / hop / boost / tether
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    driftTier: 0,
    hopTimer: 0,
    miniTurboTimer: 0,
    miniTurboBonus: 0,
    nitroTimer: 0,
    launchTimer: 0,
    stallTimer: 0,
    tetherBoostTimer: 0,
    tetherBoostBonus: 0,
    tetherPylonId: null,
    preRevTime: 0,
    preRevChecked: false,
    slipstream: false,
    boosting: false,
    // Items / defense / spin contract
    item: null,
    aegisTimer: 0,
    aegisCounterTimer: 0,
    spinTimer: 0,
    invulnTimer: 0,
    visualAngleOffset: 0,
    hitCount: 0,
    discWarning: 0,
    // AI helper state
    stuckTimer: 0,
    recoverTimer: 0,
    aiTargetLane: (gridPos % 2 === 0 ? -18 : 18),
    aiWantShortcut: false,
    aiLastShortcutRollLap: -1,
    lastPadId: -1,
  };
}

function updateProgress(world, kart, q) {
  const L = world.track.length;
  const prevS = kart.prevS;
  const newS = q.s;
  kart.s = newS;
  kart.sampleIndex = q.sampleIndex;
  kart.surface = q.surface;
  kart.onShortcutId = q.onShortcutId;

  // Detect crossing forward from behind start line on lap 1
  if (!kart.hasCrossedStart && prevS > L * 0.8 && newS < L * 0.2 && kart.speed >= 0) {
    kart.hasCrossedStart = true;
    kart.highestSector = 0;
  }

  // Legal shortcut bridging: allow advancing past declared bridged sectors only if entering in order
  if (q.onShortcutId && q.shortcutBridgedSectors && kart.hasCrossedStart) {
    const minBridged = Math.min(...q.shortcutBridgedSectors);
    const maxBridged = Math.max(...q.shortcutBridgedSectors);
    if (kart.highestSector >= minBridged - 1 && kart.highestSector < maxBridged) {
      kart.highestSector = maxBridged;
    }
    if (kart.lastShortcutId !== q.onShortcutId && kart.id === 0) {
      world.pushBanner('SHORTCUT!', '#26f0ff', 1.2);
    }
    kart.lastShortcutId = q.onShortcutId;
  } else if (!q.onShortcutId) {
    kart.lastShortcutId = null;
  }

  // Sequential sector advancement (prevents skipping sectors by teleporting/cutting across water)
  if (kart.hasCrossedStart) {
    if (q.sector === kart.highestSector + 1) {
      kart.highestSector = q.sector;
    }
  }

  // Check forward velocity against track tangent for wrong-way + finish validation
  const fwdDot = Math.cos(kart.angle) * q.tx + Math.sin(kart.angle) * q.ty;
  const velDot = kart.vx * q.tx + kart.vy * q.ty;
  if (world.screen === SCREEN_RACING && !kart.finished && fwdDot < -0.45 && Math.abs(kart.speed) > 40) {
    kart.wrongWayTimer += STEP;
    if (kart.wrongWayTimer > 0.35) kart.wrongWay = true;
  } else {
    kart.wrongWayTimer = 0;
    kart.wrongWay = false;
  }

  // Finish line crossing (must wrap > 0.85L to < 0.15L, forward, with highestSector >= 6)
  if (
    kart.hasCrossedStart &&
    prevS > L * 0.85 &&
    newS < L * 0.15 &&
    kart.highestSector >= 6 &&
    velDot > 0
  ) {
    const lapTime = world.raceTime - kart.lapStartTime;
    kart.lapTimes.push(lapTime);
    if (lapTime < kart.bestLapTime) kart.bestLapTime = lapTime;
    kart.lapStartTime = world.raceTime;
    kart.highestSector = 0;
    if (kart.lap >= LAPS) {
      if (!kart.finished) {
        kart.finished = true;
        kart.finishTime = world.raceTime;
        if (kart.id === 0) {
          world.spawnConfetti(kart.x, kart.y);
          world.events.push({ type: 'finish', rank: kart.rank });
          if (world.screen === SCREEN_RACING) {
            world.screen = SCREEN_FINISH;
          }
        }
      }
    } else {
      kart.lap += 1;
      if (kart.id === 0) {
        world.events.push({ type: 'lap', lap: kart.lap, finalLap: kart.lap === LAPS });
        world.pushBanner(kart.lap === LAPS ? 'FINAL LAP!' : `LAP ${kart.lap}/${LAPS}`, '#ffd147', 1.6);
      }
    }
  }

  // Progress score used for standings (anti-reverse exploit)
  if (kart.finished) {
    kart.progressScore = (LAPS + 2) * L - kart.finishTime;
  } else if (!kart.hasCrossedStart && newS > L * 0.75) {
    kart.progressScore = newS - L;
  } else if (kart.highestSector < 4 && newS > L * 0.78) {
    // Kart reversed across start line on this lap: rank behind start line
    kart.progressScore = (kart.lap - 1) * L + (newS - L);
  } else {
    kart.progressScore = (kart.lap - 1) * L + newS;
  }

  kart.sector = q.sector;
  kart.prevS = newS;
}

function updatePylons(world, dt) {
  for (const p of world.track.pylons) {
    p.pulse = (p.pulse + dt * 4.2) % (Math.PI * 2);
    if (p.rings > 1) {
      p.decayTimer -= dt;
      if (p.decayTimer <= 0) {
        p.rings = Math.max(1, p.rings - 1);
        p.decayTimer = PYLON_DECAY_TIME;
      }
    }
    for (const k of world.karts) {
      const d = Math.hypot(k.x - p.x, k.y - p.y);
      if (d <= PYLON_PASS_RADIUS && world.raceTime - p.lastPassByKart[k.id] > PYLON_PASS_COOLDOWN) {
        p.lastPassByKart[k.id] = world.raceTime;
        if (p.rings < PYLON_MAX_RINGS) {
          p.rings += 1;
        }
        p.decayTimer = PYLON_DECAY_TIME;
      }
    }
  }
}

export function updateStandings(world) {
  const sorted = world.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progressScore - a.progressScore;
  });
  for (let i = 0; i < sorted.length; i += 1) sorted[i].rank = i + 1;
  world.standings = sorted;
}

function updateCamera(world, dt) {
  const player = world.karts[0];
  const lookAhead = Math.min(115, Math.max(0, player.speed * 0.24));
  let tx = player.x + Math.cos(player.angle) * lookAhead;
  let ty = player.y + Math.sin(player.angle) * lookAhead;
  if (world.screen === SCREEN_COUNTDOWN) {
    // Frame the whole 2x4 grid, overhead start gantry, and upcoming item pad row on Shot 1
    const ahead = sampleAtS(world.track.samples, world.track.length, 40);
    tx = ahead.x;
    ty = ahead.y + 70;
  }
  const targetZoom = player.boosting ? 0.93 : 1.0;
  const lerp = 1 - Math.exp(-7.5 * dt);
  world.camera.x += (tx - world.camera.x) * lerp;
  world.camera.y += (ty - world.camera.y) * lerp;
  world.camera.zoom += (targetZoom - world.camera.zoom) * (1 - Math.exp(-4.5 * dt));
}

export function createWorld(trackIndex = 0, seed = 1) {
  const idx = ((trackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
  const track = bakeTrack(TRACKS[idx]);
  const rng = createRandom(seed);
  const karts = KARTS.map((def, i) => spawnKartOnGrid(track, def, i, rng));

  const world = {
    trackIndex: idx,
    track,
    seed: rng.seed,
    rng,
    screen: SCREEN_TITLE,
    tick: 0,
    time: 0,
    countdownTimer: 0,
    countdownStage: 0,
    raceTime: 0,
    karts,
    standings: karts.slice(),
    discs: [],
    mines: [],
    nextEntityId: 1,
    particles: [],
    skidmarks: [],
    confetti: [],
    banners: [],
    events: [],
    camera: { x: karts[0].x, y: karts[0].y, zoom: 1.0, w: VIEW_W, h: VIEW_H },
    botMode: false,

    pushBanner(text, color = '#ffd147', dur = 1.2) {
      this.banners.unshift({ text, color, timer: dur, maxTimer: dur });
      if (this.banners.length > 2) this.banners.length = 2;
    },

    spawnParticle(x, y, vx, vy, color, size, life, kind = 'dot') {
      if (this.particles.length > 260) this.particles.shift();
      this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life, kind });
    },

    spawnSkid(x1, y1, x2, y2, color, width = 4) {
      if (this.skidmarks.length > 220) this.skidmarks.shift();
      this.skidmarks.push({ x1, y1, x2, y2, color, width, life: 5.5 });
    },

    spawnConfetti(x, y) {
      const cols = ['#ffd147', '#26f0ff', '#ff5252', '#ffffff', '#22d178', '#ff9224'];
      for (let i = 0; i < 64; i += 1) {
        const ang = (i / 64) * Math.PI * 2 + rng.range(-0.15, 0.15);
        const spd = rng.range(90, 340);
        this.confetti.push({
          x: x + rng.range(-50, 50),
          y: y + rng.range(-30, 30),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          rot: rng.range(0, Math.PI * 2),
          vrot: rng.range(-8, 8),
          w: rng.range(7, 13),
          h: rng.range(4, 8),
          color: cols[i % cols.length],
          life: rng.range(2.2, 4.0),
        });
      }
    },

    reset(nextTrackIndex = this.trackIndex, nextSeed = this.seed, startCountdown = true) {
      const ti = ((nextTrackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
      this.trackIndex = ti;
      this.track = bakeTrack(TRACKS[ti]);
      this.seed = nextSeed | 0;
      this.rng = createRandom(this.seed);
      this.karts = KARTS.map((def, i) => spawnKartOnGrid(this.track, def, i, this.rng));
      this.discs = [];
      this.mines = [];
      this.nextEntityId = 1;
      this.particles = [];
      this.skidmarks = [];
      this.confetti = [];
      this.banners = [];
      this.events = [];
      this.tick = 0;
      this.time = 0;
      this.raceTime = 0;
      this.countdownTimer = 0;
      this.countdownStage = 0;
      this.screen = startCountdown ? SCREEN_COUNTDOWN : SCREEN_TITLE;
      updateStandings(this);
      const ahead = sampleAtS(this.track.samples, this.track.length, 40);
      this.camera.x = ahead.x;
      this.camera.y = ahead.y + 70;
      this.camera.zoom = 1.0;
    },

    step(dt = STEP, playerControl = null) {
      this.events.length = 0;
      this.tick += 1;
      this.time += dt;

      if (this.screen === SCREEN_TITLE) {
        // Attract mode: all 8 karts cruise smoothly with AI so title screen is alive
        this.raceTime += dt;
        for (const k of this.karts) {
          const ctrl = computeAIControl(this, k, k.id === 0);
          stepKartPhysics(this, k, ctrl, dt, false);
          const q = queryTrack(this.track, k.x, k.y, k.sampleIndex);
          updateProgress(this, k, q);
        }
        updatePylons(this, dt);
        stepItems(this, dt);
        updateStandings(this);
        updateCamera(this, dt);
        this.stepEffects(dt);
        return this.events;
      }

      if (this.screen === SCREEN_COUNTDOWN) {
        this.countdownTimer += dt;
        const stage = Math.min(3, Math.floor(this.countdownTimer / 0.8));
        if (stage > this.countdownStage) {
          this.countdownStage = stage;
          this.events.push({ type: 'countdown', go: stage >= 3 });
        }
        // Track player pre-rev during countdown
        const pCtrl = playerControl || computeAIControl(this, this.karts[0], true);
        if (pCtrl.throttle > 0.5) this.karts[0].preRevTime += dt;
        if (this.countdownTimer >= 2.4) {
          this.screen = SCREEN_RACING;
          this.events.push({ type: 'countdown', go: true });
          this.pushBanner('GO!', '#4df585', 0.9);
          // Apply launch boost / over-rev stall for player
          const pk = this.karts[0];
          if (pk.preRevTime > 0.9) {
            pk.stallTimer = 0.35;
            this.pushBanner('WHEELSPIN STALL', '#ff5252', 1.0);
          } else if (pCtrl.throttle > 0.5 && pk.preRevTime > 0 && pk.preRevTime <= 0.4) {
            pk.launchTimer = 0.6;
            this.pushBanner('LAUNCH BOOST!', '#ffd147', 1.0);
          }
          // AI modest launch variation
          for (let i = 1; i < this.karts.length; i += 1) {
            if (this.rng.next() < 0.35) this.karts[i].launchTimer = 0.42;
          }
        }
        updateCamera(this, dt);
        this.stepEffects(dt);
        return this.events;
      }

      if (this.screen === SCREEN_RACING || this.screen === SCREEN_FINISH) {
        this.raceTime += dt;
        for (const k of this.karts) {
          let ctrl;
          if (k.id === 0 && !k.finished && !this.botMode && playerControl) {
            ctrl = playerControl;
          } else {
            ctrl = computeAIControl(this, k, k.id === 0);
          }
          stepKartPhysics(this, k, ctrl, dt, true);
          const q = queryTrack(this.track, k.x, k.y, k.sampleIndex);
          updateProgress(this, k, q);
        }
        this.resolveKartCollisions();
        updatePylons(this, dt);
        stepItems(this, dt);
        updateStandings(this);
        updateCamera(this, dt);
        this.stepEffects(dt);
      }
      return this.events;
    },

    resolveKartCollisions() {
      const minD = 34;
      for (let i = 0; i < this.karts.length; i += 1) {
        const a = this.karts[i];
        for (let j = i + 1; j < this.karts.length; j += 1) {
          const b = this.karts[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.001 && d < minD) {
            const nx = dx / d;
            const ny = dy / d;
            const push = (minD - d) * 0.52;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
            const imp = 28;
            a.vx -= nx * imp;
            a.vy -= ny * imp;
            b.vx += nx * imp;
            b.vy += ny * imp;
          }
        }
      }
    },

    stepEffects(dt) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.skidmarks.length - 1; i >= 0; i -= 1) {
        this.skidmarks[i].life -= dt;
        if (this.skidmarks[i].life <= 0) this.skidmarks.splice(i, 1);
      }
      for (let i = this.confetti.length - 1; i >= 0; i -= 1) {
        const c = this.confetti[i];
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += 120 * dt;
        c.vx *= 0.98;
        c.rot += c.vrot * dt;
        c.life -= dt;
        if (c.life <= 0) this.confetti.splice(i, 1);
      }
      for (let i = this.banners.length - 1; i >= 0; i -= 1) {
        this.banners[i].timer -= dt;
        if (this.banners[i].timer <= 0) this.banners.splice(i, 1);
      }
    },
  };

  // Initial camera position framed over start grid
  const ahead = sampleAtS(track.samples, track.length, 40);
  world.camera.x = ahead.x;
  world.camera.y = ahead.y + 70;
  updateStandings(world);
  return world;
}
