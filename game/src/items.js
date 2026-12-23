// Fixed respawning pickup pads, position-weighted deterministic item rolls,
// Nitro Surge, Ricochet Disc (2 bounces + warning chevron), Barnacle Mine (max 12),
// Aegis Bubble (4.5s, 1-hit block + counter-burst), and exact single-spin hit resolution.
import {
  AEGIS_COUNTER_DUR, AEGIS_DUR, DISC_MAX_BOUNCES, DISC_RADIUS, DISC_SPEED,
  DISC_TTL, DISC_WARN_DIST, ITEM_AEGIS, ITEM_DISC, ITEM_LIST, ITEM_MINE,
  ITEM_NITRO, INVULN_DUR, KART_RADIUS, MINE_ARM_TIME, MINE_MAX_ACTIVE,
  MINE_RADIUS, MINE_TTL, NITRO_DUR, PAD_RADIUS, PAD_RESPAWN, SPIN_DUR,
  SPIN_SPEED, weightsForRank,
} from './config.js';
import { queryTrack } from './world.js';

export function rollItemForRank(rng, rank) {
  return rng.weighted(ITEM_LIST, weightsForRank(rank));
}

export function applyKartHit(world, kart, sourceType) {
  if (kart.invulnTimer > 0) return 'invuln';
  if (kart.aegisTimer > 0) {
    kart.aegisTimer = 0;
    kart.aegisCounterTimer = AEGIS_COUNTER_DUR;
    kart.invulnTimer = 0.4;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      world.spawnParticle(kart.x, kart.y, Math.cos(a) * 160, Math.sin(a) * 160, '#26f0ff', 4.5, 0.35);
    }
    if (kart.id === 0) {
      world.events.push({ type: 'shieldBlock' });
      world.pushBanner('BLOCKED!', '#26f0ff', 0.9);
    }
    return 'blocked';
  }
  kart.spinTimer = SPIN_DUR;
  kart.invulnTimer = INVULN_DUR;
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
  kart.hitCount += 1;
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const col = sourceType === 'mine' ? '#8ee024' : '#ff4757';
    world.spawnParticle(kart.x, kart.y, Math.cos(a) * 130, Math.sin(a) * 130, col, 4.2, 0.38);
  }
  if (kart.id === 0) {
    world.events.push({ type: 'hit' });
    world.pushBanner('SPIN OUT!', '#ff4757', 0.9);
  }
  return 'spin';
}

export function useItem(world, kart) {
  const item = kart.item;
  if (!item) return false;
  kart.item = null;

  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);

  if (item === ITEM_NITRO) {
    kart.nitroTimer = NITRO_DUR;
    for (let i = 0; i < 10; i += 1) {
      world.spawnParticle(
        kart.x - fx * 18, kart.y - fy * 18,
        -fx * (110 + i * 16) + (world.rng.next() - 0.5) * 60,
        -fy * (110 + i * 16) + (world.rng.next() - 0.5) * 60,
        i % 2 === 0 ? '#ff9224' : '#ffd147', 5, 0.32,
      );
    }
    if (kart.id === 0) world.events.push({ type: 'boost', tier: 2 });
    return true;
  }

  if (item === ITEM_DISC) {
    world.discs.push({
      id: world.nextEntityId++,
      ownerId: kart.id,
      x: kart.x + fx * 30,
      y: kart.y + fy * 30,
      vx: fx * DISC_SPEED,
      vy: fy * DISC_SPEED,
      bouncesLeft: DISC_MAX_BOUNCES,
      ttl: DISC_TTL,
      rot: 0,
      armTimer: 0.1,
    });
    if (kart.id === 0) world.events.push({ type: 'disc' });
    return true;
  }

  if (item === ITEM_MINE) {
    world.mines.push({
      id: world.nextEntityId++,
      ownerId: kart.id,
      x: kart.x - fx * 32,
      y: kart.y - fy * 32,
      ttl: MINE_TTL,
      armTimer: MINE_ARM_TIME,
      pulse: 0,
    });
    while (world.mines.length > MINE_MAX_ACTIVE) world.mines.shift();
    if (kart.id === 0) world.events.push({ type: 'mine' });
    return true;
  }

  if (item === ITEM_AEGIS) {
    kart.aegisTimer = AEGIS_DUR;
    if (kart.id === 0) world.events.push({ type: 'shield' });
    return true;
  }

  return false;
}

export function stepItems(world, dt) {
  // Update pickup pads & check kart pickups
  for (const pad of world.track.pads) {
    pad.phase = (pad.phase + dt * 3.0) % (Math.PI * 2);
    if (pad.cooldown > 0) {
      pad.cooldown = Math.max(0, pad.cooldown - dt);
      continue;
    }
    for (const k of world.karts) {
      if (k.item !== null) continue;
      const d = Math.hypot(k.x - pad.x, k.y - pad.y);
      if (d <= PAD_RADIUS + KART_RADIUS * 0.6) {
        k.item = rollItemForRank(world.rng, k.rank);
        pad.cooldown = PAD_RESPAWN;
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          world.spawnParticle(pad.x, pad.y, Math.cos(a) * 90, Math.sin(a) * 90, '#ffd147', 3.5, 0.3);
        }
        if (k.id === 0) world.events.push({ type: 'pickup', item: k.item });
        break;
      }
    }
  }

  // Clear per-kart incoming disc warnings
  for (const k of world.karts) k.discWarning = 0;

  // Step Ricochet Discs
  for (let i = world.discs.length - 1; i >= 0; i -= 1) {
    const d = world.discs[i];
    d.ttl -= dt;
    d.armTimer = Math.max(0, d.armTimer - dt);
    d.rot += dt * 18;
    d.x += d.vx * dt;
    d.y += d.vy * dt;

    if (d.ttl <= 0) {
      world.discs.splice(i, 1);
      continue;
    }

    // Barrier reflection (up to 2 bounces)
    const q = queryTrack(world.track, d.x, d.y, -1);
    if (q.outOfBounds) {
      if (d.bouncesLeft > 0) {
        d.x += q.pushX;
        d.y += q.pushY;
        const dot = d.vx * q.pushNormalX + d.vy * q.pushNormalY;
        if (dot < 0) {
          d.vx -= 2 * dot * q.pushNormalX;
          d.vy -= 2 * dot * q.pushNormalY;
        }
        d.bouncesLeft -= 1;
        world.events.push({ type: 'bounce' });
        for (let p = 0; p < 6; p += 1) {
          const a = world.rng.next() * Math.PI * 2;
          world.spawnParticle(d.x, d.y, Math.cos(a) * 110, Math.sin(a) * 110, '#ffb3b8', 3, 0.2);
        }
      } else {
        world.discs.splice(i, 1);
        continue;
      }
    }

    // Warning chevron threat detection (180 px cone) & kart hit check
    const spd = Math.hypot(d.vx, d.vy) || 1;
    const dxn = d.vx / spd;
    const dyn = d.vy / spd;
    let consumed = false;
    for (const k of world.karts) {
      if (k.id === d.ownerId && d.armTimer > 0) continue;
      const ex = k.x - d.x;
      const ey = k.y - d.y;
      const dist = Math.hypot(ex, ey);
      if (dist <= DISC_RADIUS + KART_RADIUS) {
        const res = applyKartHit(world, k, 'disc');
        if (res === 'spin' || res === 'blocked') {
          consumed = true;
          break;
        }
      } else if (dist <= DISC_WARN_DIST * 1.45 && k.id !== d.ownerId) {
        const fwdDot = (ex * dxn + ey * dyn) / dist;
        if (fwdDot > 0.72) {
          k.discWarning = Math.max(k.discWarning, 1 - dist / (DISC_WARN_DIST * 1.6));
        }
      }
    }
    if (consumed) world.discs.splice(i, 1);
  }

  // Step Barnacle Mines
  for (let i = world.mines.length - 1; i >= 0; i -= 1) {
    const m = world.mines[i];
    m.ttl -= dt;
    m.armTimer = Math.max(0, m.armTimer - dt);
    m.pulse = (m.pulse + dt * 5.2) % (Math.PI * 2);
    if (m.ttl <= 0) {
      world.mines.splice(i, 1);
      continue;
    }
    let exploded = false;
    for (const k of world.karts) {
      if (k.id === m.ownerId && m.armTimer > 0) continue;
      const dist = Math.hypot(k.x - m.x, k.y - m.y);
      if (dist <= MINE_RADIUS + KART_RADIUS * 0.55) {
        const res = applyKartHit(world, k, 'mine');
        if (res === 'spin' || res === 'blocked') {
          exploded = true;
          break;
        }
      }
    }
    if (exploded) world.mines.splice(i, 1);
  }
}
