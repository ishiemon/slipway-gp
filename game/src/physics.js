// Fixed-timestep kart physics: acceleration, gravel cap, initiation hop, locked drift direction
// with counter-steer modulation, anti-snaking 2-stage mini-turbo, drift-gated Whip-Pylon tether
// latch, max-stacking boost rules, slipstream draft, exact 360-deg spin-out, and barrier bounce.
import {
  ACCEL, AEGIS_COUNTER_BONUS, BRAKE, DRAFT_BONUS_MULT, DRAFT_DIST,
  DRIFT_COUNTER_MULT, DRIFT_INSIDE_MULT, DRIFT_MIN_SPEED, DRIFT_MIN_STEER,
  DRIFT_NEUTRAL_MULT, DRIFT_T1_BONUS, DRIFT_T1_DUR, DRIFT_T1_TIME,
  DRIFT_T2_BONUS, DRIFT_T2_DUR, DRIFT_T2_TIME, FRICTION, GRAVEL_CAP,
  HOP_DURATION, LAUNCH_BONUS, NITRO_BONUS, PYLON_ARC_RADIUS,
  PYLON_PULL_K, PYLON_RADIUS, PYLON_RELEASE_RADIUS, PYLON_RING_BOOST,
  REVERSE_MAX, SPIN_DUR, SPIN_SPEED, TETHER_CHARGE_MULT, TOP_SPEED,
  TURN_RATE, WALL_RESTITUTION,
} from './config.js';
import { queryTrack } from './world.js';
import { useItem } from './items.js';

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

function findBestPylon(world, kart) {
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  let best = null;
  let bestD = PYLON_RADIUS;
  for (const p of world.track.pylons) {
    const dx = p.x - kart.x;
    const dy = p.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d > bestD || d < 20) continue;
    const fwdDot = (dx * fx + dy * fy) / d;
    if (fwdDot < -0.25) continue;
    // Pylon must sit on the inside flank matching locked drift direction
    const cross = fx * dy - fy * dx;
    if (Math.sign(cross) !== kart.driftDir) continue;
    best = p;
    bestD = d;
  }
  return best;
}

function releaseTether(world, kart, grantSurge) {
  if (!kart.tetherPylonId) return;
  const p = world.track.pylons.find((x) => x.id === kart.tetherPylonId);
  kart.tetherPylonId = null;
  if (grantSurge && p) {
    const rings = p.rings;
    const surgeDur = rings * PYLON_RING_BOOST;
    kart.tetherBoostTimer = Math.max(kart.tetherBoostTimer, surgeDur);
    kart.tetherBoostBonus = Math.max(kart.tetherBoostBonus, 115 + rings * 20);
    if (rings >= 3) {
      p.rings = 1;
      p.decayTimer = 0;
    }
    if (kart.id === 0) {
      world.events.push({ type: 'boost', tier: rings >= 2 ? 2 : 1 });
      world.pushBanner(`WHIP SURGE ×${rings}!`, '#26f0ff', 1.0);
    }
  }
}

export function stepKartPhysics(world, kart, ctrl, dt, allowItems = true) {
  const prevX = kart.x;
  const prevY = kart.y;

  // Timers
  if (kart.hopTimer > 0) kart.hopTimer = Math.max(0, kart.hopTimer - dt);
  if (kart.miniTurboTimer > 0) kart.miniTurboTimer = Math.max(0, kart.miniTurboTimer - dt);
  if (kart.nitroTimer > 0) kart.nitroTimer = Math.max(0, kart.nitroTimer - dt);
  if (kart.launchTimer > 0) kart.launchTimer = Math.max(0, kart.launchTimer - dt);
  if (kart.stallTimer > 0) kart.stallTimer = Math.max(0, kart.stallTimer - dt);
  if (kart.tetherBoostTimer > 0) kart.tetherBoostTimer = Math.max(0, kart.tetherBoostTimer - dt);
  if (kart.aegisTimer > 0) kart.aegisTimer = Math.max(0, kart.aegisTimer - dt);
  if (kart.aegisCounterTimer > 0) kart.aegisCounterTimer = Math.max(0, kart.aegisCounterTimer - dt);
  if (kart.invulnTimer > 0) kart.invulnTimer = Math.max(0, kart.invulnTimer - dt);

  if (kart.miniTurboTimer <= 0) kart.miniTurboBonus = 0;
  if (kart.tetherBoostTimer <= 0) kart.tetherBoostBonus = 0;

  // Item trigger
  if (allowItems && ctrl.useItem && kart.item && kart.spinTimer <= 0) {
    useItem(world, kart);
  }

  // Exact single-spin hit contract: 2*PI rotation over SPIN_DUR (0.65s)
  if (kart.spinTimer > 0) {
    kart.spinTimer = Math.max(0, kart.spinTimer - dt);
    kart.drifting = false;
    kart.driftDir = 0;
    kart.driftCharge = 0;
    kart.driftTier = 0;
    kart.tetherPylonId = null;
    kart.miniTurboTimer = 0;
    kart.miniTurboBonus = 0;
    kart.nitroTimer = 0;
    kart.tetherBoostTimer = 0;
    kart.tetherBoostBonus = 0;
    kart.speed = Math.min(kart.speed, SPIN_SPEED);
    kart.speed = Math.max(0, kart.speed - 90 * dt);
    const p = 1 - kart.spinTimer / SPIN_DUR;
    kart.visualAngleOffset = kart.spinTimer > 0 ? Math.PI * 2 * easeOutCubic(p) : 0;
    kart.vx = Math.cos(kart.angle) * kart.speed;
    kart.vy = Math.sin(kart.angle) * kart.speed;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.boosting = false;
    const q = queryTrack(world.track, kart.x, kart.y, kart.sampleIndex);
    if (q.outOfBounds) {
      kart.x += q.pushX;
      kart.y += q.pushY;
    }
    return;
  }
  kart.visualAngleOffset = 0;

  const steer = Math.max(-1, Math.min(1, ctrl.steer || 0));
  const throttle = kart.stallTimer > 0 ? 0 : Math.max(0, Math.min(1, ctrl.throttle || 0));
  const brake = Math.max(0, Math.min(1, ctrl.brake || 0));
  kart.steerVisual = steer;

  // Drift initiation / continuation / release
  const wantsDrift = Boolean(ctrl.drift);
  if (wantsDrift && !kart.drifting && kart.speed >= DRIFT_MIN_SPEED && Math.abs(steer) > DRIFT_MIN_STEER) {
    kart.drifting = true;
    kart.driftDir = steer >= 0 ? 1 : -1;
    kart.driftCharge = 0;
    kart.driftTier = 0;
    kart.hopTimer = HOP_DURATION;
    if (kart.id === 0) world.events.push({ type: 'hop' });
  } else if (!wantsDrift && kart.drifting) {
    // Release drift: grant mini-turbo if charged
    if (kart.driftCharge >= DRIFT_T2_TIME) {
      kart.miniTurboBonus = DRIFT_T2_BONUS;
      kart.miniTurboTimer = DRIFT_T2_DUR;
      if (kart.id === 0) world.events.push({ type: 'boost', tier: 2 });
    } else if (kart.driftCharge >= DRIFT_T1_TIME) {
      kart.miniTurboBonus = DRIFT_T1_BONUS;
      kart.miniTurboTimer = DRIFT_T1_DUR;
      if (kart.id === 0) world.events.push({ type: 'boost', tier: 1 });
    }
    releaseTether(world, kart, true);
    kart.drifting = false;
    kart.driftDir = 0;
    kart.driftCharge = 0;
    kart.driftTier = 0;
  } else if (kart.drifting && kart.speed < 140) {
    releaseTether(world, kart, false);
    kart.drifting = false;
    kart.driftDir = 0;
    kart.driftCharge = 0;
    kart.driftTier = 0;
  }

  // Strict drift-only Whip-Pylon tether latch
  if (!kart.drifting) {
    kart.tetherPylonId = null;
  } else if (!kart.tetherPylonId) {
    const p = findBestPylon(world, kart);
    if (p) {
      kart.tetherPylonId = p.id;
      if (kart.id === 0) world.events.push({ type: 'tether', rings: p.rings });
    }
  }

  // Turning
  const speedSteerScale = Math.min(1, Math.max(0.28, Math.abs(kart.speed) / 180));
  const revSign = kart.speed < -5 ? -1 : 1;
  if (kart.drifting) {
    const inside = steer * kart.driftDir > 0.12;
    const counter = steer * kart.driftDir < -0.12;
    const mult = inside ? DRIFT_INSIDE_MULT : counter ? DRIFT_COUNTER_MULT : DRIFT_NEUTRAL_MULT;
    kart.angle += kart.driftDir * TURN_RATE * mult * 0.62 * dt;
    // Slight fine modulation from player steer inside drift
    kart.angle += steer * TURN_RATE * 0.25 * dt;

    // Anti-snaking lateral-slip charge gating
    const slipFactor = inside ? 1.0 : counter ? 0.35 : 0.7;
    const tetherMult = kart.tetherPylonId ? TETHER_CHARGE_MULT : 1.0;
    kart.driftCharge += dt * slipFactor * tetherMult;
    kart.driftTier = kart.driftCharge >= DRIFT_T2_TIME ? 2 : kart.driftCharge >= DRIFT_T1_TIME ? 1 : 0;

    // Emit spark particles
    if (world.tick % 2 === 0 && kart.driftTier > 0) {
      const col = kart.driftTier >= 2 ? '#ff9d24' : '#26f0ff';
      const bx = kart.x - Math.cos(kart.angle) * 16;
      const by = kart.y - Math.sin(kart.angle) * 16;
      const spAng = kart.angle + Math.PI + (world.rng.next() - 0.5) * 1.1;
      const spd = 70 + world.rng.next() * 110;
      world.spawnParticle(bx, by, Math.cos(spAng) * spd, Math.sin(spAng) * spd, col, kart.driftTier >= 2 ? 4.2 : 3.2, 0.26);
    }
  } else {
    kart.angle += steer * TURN_RATE * speedSteerScale * revSign * dt;
  }

  // Boost stacking via max() (never runaway multiplicative)
  const boostBonus = Math.max(
    kart.miniTurboTimer > 0 ? kart.miniTurboBonus : 0,
    kart.nitroTimer > 0 ? NITRO_BONUS : 0,
    kart.launchTimer > 0 ? LAUNCH_BONUS : 0,
    kart.aegisCounterTimer > 0 ? AEGIS_COUNTER_BONUS : 0,
    kart.tetherBoostTimer > 0 ? kart.tetherBoostBonus : 0,
  );
  kart.boosting = boostBonus > 0;

  // Slipstream draft check (+4% within 160 px directly behind another kart)
  kart.slipstream = false;
  if (kart.speed > 260) {
    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    for (const o of world.karts) {
      if (o.id === kart.id) continue;
      const dx = o.x - kart.x;
      const dy = o.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d > 24 && d <= DRAFT_DIST) {
        const dot = (dx * fx + dy * fy) / d;
        if (dot > 0.96) {
          kart.slipstream = true;
          break;
        }
      }
    }
  }

  // Fair pacing speed factor (player is strictly 1.00)
  let paceFactor = kart.baseSpeed;
  if (kart.id !== 0 && !world.botMode) {
    const player = world.karts[0];
    const diff = player.progressScore - kart.progressScore;
    // Mild ±3.5% anti-runaway cap (no teleport rubber-banding)
    const adj = Math.max(-0.035, Math.min(0.035, diff / 28000));
    paceFactor = Math.max(0.91, Math.min(1.01, paceFactor + adj));
  }

  let targetMax = TOP_SPEED * paceFactor * (kart.slipstream ? (1 + DRAFT_BONUS_MULT) : 1) + boostBonus;
  if (kart.surface === 'gravel' && boostBonus <= 0 && kart.nitroTimer <= 0) {
    targetMax = Math.min(targetMax, GRAVEL_CAP);
  }

  // Accelerate / brake / friction (never runaway past targetMax during boost)
  if (throttle > 0) {
    const boostAccel = boostBonus > 0 ? 1.85 : 1.0;
    if (kart.speed < targetMax) {
      kart.speed = Math.min(targetMax, kart.speed + ACCEL * throttle * boostAccel * dt);
    }
  } else if (brake > 0) {
    if (kart.speed > 10) kart.speed = Math.max(0, kart.speed - BRAKE * brake * dt);
    else kart.speed = Math.max(-REVERSE_MAX, kart.speed - BRAKE * 0.75 * brake * dt);
  } else {
    if (kart.speed > 0) kart.speed = Math.max(0, kart.speed - FRICTION * dt);
    else if (kart.speed < 0) kart.speed = Math.min(0, kart.speed + FRICTION * dt);
  }

  // Smooth bleed-down when leaving boost or entering gravel
  if (kart.speed > targetMax) {
    const decel = boostBonus > 0 ? 280 : 380;
    kart.speed = Math.max(targetMax, kart.speed - decel * dt);
  }

  // Active velocity vector (slight drift slip)
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  let targetVx = fx * kart.speed;
  let targetVy = fy * kart.speed;

  // Apply Whip-Pylon centripetal pull when tethered (guides ~85 px apex arc)
  if (kart.tetherPylonId) {
    const p = world.track.pylons.find((x) => x.id === kart.tetherPylonId);
    if (!p) {
      kart.tetherPylonId = null;
    } else {
      const dx = p.x - kart.x;
      const dy = p.y - kart.y;
      const dist = Math.hypot(dx, dy) || 1;
      const fwdDot = (dx * fx + dy * fy) / dist;
      if (dist > PYLON_RELEASE_RADIUS || fwdDot < -0.58) {
        releaseTether(world, kart, true);
      } else {
        const pullErr = (dist - PYLON_ARC_RADIUS) / 45;
        const pullStrength = Math.max(-180, Math.min(340, PYLON_PULL_K * 65 * pullErr));
        const px = dx / dist;
        const py = dy / dist;
        targetVx += px * pullStrength;
        targetVy += py * pullStrength;
        // Maintain smooth whip corner speed without scrub loss
        const curSpd = Math.hypot(targetVx, targetVy) || 1;
        const wantSpd = Math.max(kart.speed, Math.min(targetMax, TOP_SPEED * 0.96));
        targetVx = (targetVx / curSpd) * wantSpd;
        targetVy = (targetVy / curSpd) * wantSpd;
        // Turn gently around the pylon
        kart.angle += kart.driftDir * 0.85 * dt;
        if (world.tick % 2 === 0) {
          world.spawnParticle(
            kart.x + (world.rng.next() - 0.5) * 18,
            kart.y + (world.rng.next() - 0.5) * 18,
            -fx * 40, -fy * 40, '#26f0ff', 3.4, 0.22,
          );
        }
      }
    }
  }

  const grip = kart.drifting ? 6.5 : 11.0;
  const gLerp = 1 - Math.exp(-grip * dt);
  kart.vx += (targetVx - kart.vx) * gLerp;
  kart.vy += (targetVy - kart.vy) * gLerp;

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Track barrier collision with restitution = 0.25 + smooth wall-slide heading deflection
  const q = queryTrack(world.track, kart.x, kart.y, kart.sampleIndex);
  if (q.outOfBounds) {
    kart.x += q.pushX;
    kart.y += q.pushY;
    const vn = kart.vx * q.pushNormalX + kart.vy * q.pushNormalY;
    if (vn < 0) {
      kart.vx -= (1 + WALL_RESTITUTION) * vn * q.pushNormalX;
      kart.vy -= (1 + WALL_RESTITUTION) * vn * q.pushNormalY;
      kart.speed *= 0.9;
      // Nudge heading gently along track tangent so karts never nose-pin into barriers
      const tangAng = Math.atan2(q.ty, q.tx);
      let dAng = tangAng - kart.angle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      kart.angle += dAng * 0.28;
    }
  }

  // Dual skidmarks / boost heat trails
  if ((kart.drifting || kart.boosting) && Math.hypot(kart.x - prevX, kart.y - prevY) > 1.5) {
    const rx = -Math.sin(kart.angle) * 10;
    const ry = Math.cos(kart.angle) * 10;
    const col = kart.boosting ? 'rgba(255, 168, 52, 0.55)' : 'rgba(22, 26, 32, 0.45)';
    const w = kart.boosting ? 4.5 : 3.5;
    world.spawnSkid(prevX + rx, prevY + ry, kart.x + rx, kart.y + ry, col, w);
    world.spawnSkid(prevX - rx, prevY - ry, kart.x - rx, kart.y - ry, col, w);
  }
}
