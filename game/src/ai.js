// Deterministic AI driver & ?bot=1 scripted playthrough pilot.
// Handles spline lookahead, Whip-Pylon tether-chute entry, shortcut selection,
// 220 px Barnacle Mine avoidance, smart item usage, and stuck recovery.
import { ITEM_AEGIS, ITEM_DISC, ITEM_MINE, ITEM_NITRO, PYLON_RADIUS, STEP } from './config.js';
import { queryTrack, sampleAtS } from './world.js';

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function chooseShortcutTarget(world, kart, curS, isBot) {
  const L = world.track.length;
  for (const sc of world.track.shortcuts) {
    if (kart.onShortcutId === sc.id) {
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < sc.samples.length; i += 1) {
        const p = sc.samples[i];
        const d = (p.x - kart.x) ** 2 + (p.y - kart.y) ** 2;
        if (d < bestD) { bestD = d; bestIdx = i; }
      }
      const pt = sc.samples[Math.min(sc.samples.length - 1, bestIdx + 6)];
      return { x: pt.x, y: pt.y, inShortcut: true };
    }
    let dEntry = sc.entryS - curS;
    if (dEntry < -L * 0.5) dEntry += L;
    if (dEntry > L * 0.5) dEntry -= L;
    if (dEntry > -20 && dEntry < 240 && (isBot || kart.shortcutBias >= 0.7)) {
      const idx = dEntry > 95 ? 0 : dEntry > 20 ? 3 : 8;
      const tgt = sc.samples[Math.min(sc.samples.length - 1, idx)];
      return { x: tgt.x, y: tgt.y, inShortcut: false };
    }
  }
  return null;
}

function shouldUseItem(world, kart, isBot) {
  const item = kart.item;
  if (!item) return false;

  if (item === ITEM_AEGIS) {
    if (kart.discWarning > 0.1) return true;
    return isBot && kart.rank <= 2;
  }

  if (item === ITEM_NITRO) {
    if (kart.surface === 'gravel') return true;
    const ahead = sampleAtS(world.track.samples, world.track.length, kart.s + 140);
    const cur = sampleAtS(world.track.samples, world.track.length, kart.s);
    const turn = Math.abs(normAngle(Math.atan2(ahead.ty, ahead.tx) - Math.atan2(cur.ty, cur.tx)));
    return turn < 0.35 && !kart.boosting;
  }

  if (item === ITEM_DISC) {
    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    for (const o of world.karts) {
      if (o.id === kart.id || o.invulnTimer > 0) continue;
      const dx = o.x - kart.x;
      const dy = o.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d >= 90 && d <= 380) {
        const dot = (dx * fx + dy * fy) / d;
        if (dot > Math.cos(0.32)) return true; // ±18° forward cone
      }
    }
    return false;
  }

  if (item === ITEM_MINE) {
    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    for (const o of world.karts) {
      if (o.id === kart.id) continue;
      const dx = o.x - kart.x;
      const dy = o.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d <= 145) {
        const dot = (dx * fx + dy * fy) / d;
        if (dot < -0.5) return true;
      }
    }
    const sample = world.track.samples[kart.sampleIndex % world.track.samples.length];
    return Math.abs(sample.curvature) > 0.25 && kart.rank === 1;
  }

  return false;
}

export function computeAIControl(world, kart, isBot = false) {
  const track = world.track;
  const q = queryTrack(track, kart.x, kart.y, kart.sampleIndex);

  // Smooth non-oscillating stuck recovery: steer onto centerline tangent & throttle forward
  if (kart.speed < 75 && world.screen >= 2 && kart.spinTimer <= 0) kart.stuckTimer += STEP;
  else kart.stuckTimer = Math.max(0, kart.stuckTimer - STEP * 2);
  if (kart.stuckTimer > 0.35) {
    const center = sampleAtS(track.samples, track.length, (q.mainS ?? q.s) + 120);
    const toC = Math.atan2(center.y - kart.y, center.x - kart.x);
    const errC = normAngle(toC - kart.angle);
    if (Math.abs(errC) > 1.2) kart.angle += Math.sign(errC) * 0.14;
    return { throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, errC * 2.8)), drift: false, useItem: false };
  }

  // Lookahead point along shortcut or main spline
  const scTarget = chooseShortcutTarget(world, kart, q.mainS ?? q.s, isBot);
  let targetX;
  let targetY;
  const lookDist = 145 + Math.min(85, kart.speed * 0.18);

  if (scTarget) {
    targetX = scTarget.x;
    targetY = scTarget.y;
  } else {
    const ahead = sampleAtS(track.samples, track.length, (q.mainS ?? q.s) + lookDist);
    // Corner-apex lateral bias for crisp racing line
    let lane = kart.aiTargetLane;
    if (isBot) {
      const kIdx = ahead.index;
      const curv = track.samples[kIdx].curvature;
      lane = Math.abs(curv) > 0.08 ? Math.sign(curv) * 52 : 0;
    }
    targetX = ahead.x + ahead.nx * lane;
    targetY = ahead.y + ahead.ny * lane;
  }

  // 220 px Barnacle Mine avoidance ray check
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  for (const m of world.mines) {
    const dx = m.x - kart.x;
    const dy = m.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d < 220 && d > 12) {
      const fwd = (dx * fx + dy * fy) / d;
      if (fwd > 0.72) {
        const cross = fx * dy - fy * dx;
        const sidePush = cross >= 0 ? -1 : 1;
        targetX += -fy * sidePush * 85;
        targetY += fx * sidePush * 85;
        break;
      }
    }
  }

  // Desired steering angle
  const desired = Math.atan2(targetY - kart.y, targetX - kart.x);
  const err = normAngle(desired - kart.angle);
  let steer = Math.max(-1, Math.min(1, err * 2.6));

  // Decide drift on smooth sweeping bends (avoid over-steering on sharp corners)
  let drift = false;
  if (kart.speed >= 285 && Math.abs(err) > 0.26 && Math.abs(err) < 0.72 && kart.driftSkill > 0.72 && !scTarget?.inShortcut) {
    drift = true;
  }
  // Active Whip-Pylon latch on inside flank for bot & aggressive rivals
  if ((isBot || kart.shortcutBias >= 0.75) && kart.speed >= 260) {
    for (const p of track.pylons) {
      const dx = p.x - kart.x;
      const dy = p.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d <= PYLON_RADIUS - 6 && d >= 55) {
        const fwdDot = (dx * fx + dy * fy) / d;
        const cross = fx * dy - fy * dx;
        if (fwdDot > 0.2 && Math.abs(cross) > 22 && Math.abs(err) < 0.8) {
          if (!kart.drifting) steer = Math.sign(cross) * 0.55;
          drift = true;
          break;
        }
      }
    }
  }
  if (kart.drifting && !kart.tetherPylonId && Math.abs(err) < 0.16 && kart.driftCharge >= 0.76) {
    drift = false;
  }

  const throttle = Math.abs(err) > 1.2 ? 0.65 : 1.0;

  return {
    throttle,
    brake: 0,
    steer,
    drift,
    useItem: shouldUseItem(world, kart, isBot),
  };
}
