// Minimal crisp HUD overlay + interactive hit-testable buttons for Slipway GP.
import {
  DRIFT_T1_TIME, DRIFT_T2_TIME, ITEM_META, LAPS, PALETTE,
  SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_TITLE, VIEW_H, VIEW_W,
} from './config.js';
import { TRACKS } from './tracks.js';

function ordinal(n) {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

function roundBox(ctx, x, y, w, h, r, fill, stroke = null, lw = 2) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawMinimap(ctx, world, x, y, w, h) {
  roundBox(ctx, x, y, w, h, 10, PALETTE.uiBg, PALETTE.uiBorder, 2);
  const b = world.track.bounds;
  const tw = b.maxX - b.minX;
  const th = b.maxY - b.minY;
  const pad = 12;
  const sc = Math.min((w - pad * 2) / tw, (h - pad * 2) / th);
  const ox = x + w * 0.5 - ((b.minX + b.maxX) * 0.5) * sc;
  const oy = y + h * 0.5 - ((b.minY + b.maxY) * 0.5) * sc;

  // Main track loop
  ctx.beginPath();
  world.track.samples.forEach((p, i) => {
    const px = ox + p.x * sc;
    const py = oy + p.y * sc;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(220, 232, 245, 0.72)';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Shortcut branches
  for (const s of world.track.shortcuts) {
    ctx.beginPath();
    s.samples.forEach((p, i) => {
      const px = ox + p.x * sc;
      const py = oy + p.y * sc;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = s.requiresTether ? '#26f0ff' : '#d9984c';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Whip-Pylons
  for (const py of world.track.pylons) {
    ctx.fillStyle = py.rings >= 3 ? '#26f0ff' : '#ffd147';
    ctx.beginPath(); ctx.arc(ox + py.x * sc, oy + py.y * sc, 2.8, 0, Math.PI * 2); ctx.fill();
  }

  // 8 Karts (player drawn last with bright ring)
  for (let i = world.karts.length - 1; i >= 0; i -= 1) {
    const k = world.karts[i];
    const px = ox + k.x * sc;
    const py = oy + k.y * sc;
    ctx.fillStyle = k.body;
    ctx.beginPath(); ctx.arc(px, py, k.id === 0 ? 5.2 : 3.4, 0, Math.PI * 2); ctx.fill();
    if (k.id === 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
}

export function drawHUD(ctx, world, opts = {}) {
  const buttons = [];
  const player = world.karts[0];
  const mouseSteer = Boolean(opts.mouseSteer);
  const muted = Boolean(opts.muted);
  const bestTime = opts.bestTime;

  const btn = (id, x, y, w, h, label, bg = 'rgba(18, 42, 68, 0.88)', fg = '#f4f8fc', border = PALETTE.uiBorder, font = 'bold 13px system-ui, sans-serif') => {
    roundBox(ctx, x, y, w, h, 8, bg, border, 1.5);
    ctx.fillStyle = fg;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
    buttons.push({ id, x, y, w, h });
  };

  if (world.screen === SCREEN_TITLE) {
    // Sleek top crest over live attract-mode race
    roundBox(ctx, VIEW_W * 0.5 - 260, 26, 520, 96, 16, 'rgba(9, 24, 42, 0.86)', 'rgba(38, 240, 255, 0.65)', 2.5);
    ctx.fillStyle = '#ffd147';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SLIPWAY GP', VIEW_W * 0.5, 62);
    ctx.fillStyle = '#bfe8f7';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('TETHER-DRIFT HARBOR RACING  •  3 CIRCUITS  •  8 KARTS  •  6 SHORTCUTS', VIEW_W * 0.5, 98);

    // Compact bottom circuit selector + RACE button
    const cy = VIEW_H - 122;
    for (let i = 0; i < TRACKS.length; i += 1) {
      const active = i === world.trackIndex;
      btn(
        `track:${i}`,
        VIEW_W * 0.5 - 306 + i * 208,
        cy,
        196,
        38,
        `${i + 1}. ${TRACKS[i].name}`,
        active ? 'rgba(38, 240, 255, 0.28)' : 'rgba(10, 24, 42, 0.85)',
        active ? '#ffffff' : '#c0d6e8',
        active ? '#26f0ff' : PALETTE.uiBorder,
        'bold 13px system-ui, sans-serif',
      );
    }
    btn('start', VIEW_W * 0.5 - 140, VIEW_H - 72, 280, 48, 'RACE  [SPACE / CLICK]', '#f7b71d', '#0d2238', '#fff2b0', '900 18px system-ui, sans-serif');
    if (opts.onButtons) opts.onButtons(buttons);
    return;
  }

  // Top-left: Rank, Lap, Race Clock
  roundBox(ctx, 18, 16, 224, 88, 12, PALETTE.uiBg, PALETTE.uiBorder, 2);
  const rankCol = player.rank === 1 ? '#ffd147' : player.rank === 2 ? '#e0e9f2' : player.rank === 3 ? '#f0a25a' : '#8ec6ed';
  ctx.fillStyle = rankCol;
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(ordinal(player.rank), 32, 50);

  ctx.fillStyle = '#f4f8fc';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(LAPS, player.lap)}/${LAPS}`, 128, 39);
  ctx.fillStyle = PALETTE.uiMuted;
  ctx.font = '600 13px monospace';
  ctx.fillText(`TIME ${fmtTime(world.raceTime)}`, 128, 62);
  const bestLabel = Number.isFinite(player.bestLapTime) ? player.bestLapTime : bestTime;
  ctx.fillText(`BEST ${fmtTime(bestLabel)}`, 32, 87);

  // Top-right: Minimap
  drawMinimap(ctx, world, VIEW_W - 186, 16, 168, 134);

  // Top-center: Countdown / WRONG WAY / transient banners
  if (world.screen === SCREEN_COUNTDOWN) {
    const rem = 2.4 - world.countdownTimer;
    const label = rem > 1.6 ? '3' : rem > 0.8 ? '2' : rem > 0.05 ? '1' : 'GO!';
    const col = rem > 0.05 ? '#ff5252' : '#4df585';
    roundBox(ctx, VIEW_W * 0.5 - 64, 24, 128, 68, 14, 'rgba(9, 24, 42, 0.88)', col, 3);
    ctx.fillStyle = col;
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, VIEW_W * 0.5, 60);
  } else if (player.wrongWay) {
    const flash = Math.sin(world.time * 18) > 0;
    roundBox(ctx, VIEW_W * 0.5 - 125, 22, 250, 48, 10, flash ? 'rgba(220, 38, 52, 0.92)' : 'rgba(110, 20, 30, 0.88)', '#ffffff', 2.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WRONG WAY!', VIEW_W * 0.5, 47);
  } else if (world.banners.length > 0 && world.screen !== SCREEN_FINISH) {
    const bn = world.banners[0];
    roundBox(ctx, VIEW_W * 0.5 - 130, 20, 260, 40, 10, 'rgba(9, 24, 42, 0.86)', bn.color, 2);
    ctx.fillStyle = bn.color;
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bn.text, VIEW_W * 0.5, 41);
  }

  // Bottom-left: Held Item card + Drift/Boost charge bar + Speed
  roundBox(ctx, 18, VIEW_H - 96, 166, 78, 12, PALETTE.uiBg, player.item ? ITEM_META[player.item].color : PALETTE.uiBorder, 2);
  buttons.push({ id: 'useItem', x: 18, y: VIEW_H - 96, w: 166, h: 78 });
  if (player.item) {
    const im = ITEM_META[player.item];
    ctx.fillStyle = im.color;
    ctx.beginPath(); ctx.arc(54, VIEW_H - 57, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = im.rim; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#0c1c2c';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(im.short.slice(0, 1), 54, VIEW_H - 56);
    ctx.fillStyle = '#f4f8fc';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(im.short, 84, VIEW_H - 64);
    ctx.fillStyle = PALETTE.uiMuted;
    ctx.font = '600 11px monospace';
    ctx.fillText('[E] / CLICK', 84, VIEW_H - 45);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NO ITEM', 101, VIEW_H - 57);
  }

  // Speed & Drift Charge Bar
  roundBox(ctx, 194, VIEW_H - 68, 180, 50, 10, PALETTE.uiBg, PALETTE.uiBorder, 1.5);
  const spdKmh = Math.round(Math.abs(player.speed) * 0.28);
  ctx.fillStyle = player.boosting ? '#ffd147' : '#f4f8fc';
  ctx.font = '900 18px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${spdKmh} km/h`, 206, VIEW_H - 50);
  if (player.tetherPylonId) {
    ctx.fillStyle = '#26f0ff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('TETHER!', 314, VIEW_H - 50);
  }
  // Drift charge track
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(206, VIEW_H - 34, 156, 8);
  const chFrac = Math.min(1, player.driftCharge / DRIFT_T2_TIME);
  ctx.fillStyle = player.driftTier >= 2 ? '#ff9d24' : player.driftTier >= 1 ? '#26f0ff' : '#8ec6ed';
  ctx.fillRect(206, VIEW_H - 34, 156 * chFrac, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(206 + 156 * (DRIFT_T1_TIME / DRIFT_T2_TIME), VIEW_H - 36, 2, 12);

  // Bottom-right: Circuit badge + compact clickable utility pills
  roundBox(ctx, VIEW_W - 320, VIEW_H - 62, 302, 44, 10, PALETTE.uiBg, PALETTE.uiBorder, 1.5);
  btn('mouseToggle', VIEW_W - 314, VIEW_H - 56, 94, 32, mouseSteer ? 'Mouse: ON' : 'Mouse: OFF', mouseSteer ? 'rgba(38,240,255,0.28)' : 'rgba(22,42,64,0.8)', '#f4f8fc', mouseSteer ? '#26f0ff' : PALETTE.uiBorder, 'bold 11px system-ui, sans-serif');
  btn('muteToggle', VIEW_W - 214, VIEW_H - 56, 68, 32, muted ? 'SFX: OFF' : 'SFX: ON', 'rgba(22,42,64,0.8)', '#f4f8fc', PALETTE.uiBorder, 'bold 11px system-ui, sans-serif');
  btn('pause', VIEW_W - 140, VIEW_H - 56, 56, 32, 'Pause', 'rgba(22,42,64,0.8)', '#f4f8fc', PALETTE.uiBorder, 'bold 11px system-ui, sans-serif');
  btn('restart', VIEW_W - 78, VIEW_H - 56, 54, 32, 'Retry', 'rgba(22,42,64,0.8)', '#f4f8fc', PALETTE.uiBorder, 'bold 11px system-ui, sans-serif');

  // Compact control hint pill
  if (world.screen === SCREEN_COUNTDOWN) {
    roundBox(ctx, VIEW_W * 0.5 - 230, VIEW_H - 42, 460, 26, 7, 'rgba(9, 24, 42, 0.72)', null);
    ctx.fillStyle = '#d3e5f5';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD/Arrows: Drive  •  Shift/Space: Drift + Tether  •  E: Item  •  T: Mouse Steer', VIEW_W * 0.5, VIEW_H - 29);
  }

  // Pause overlay
  if (world.screen === SCREEN_PAUSED) {
    ctx.fillStyle = 'rgba(8, 18, 32, 0.58)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    roundBox(ctx, VIEW_W * 0.5 - 190, VIEW_H * 0.5 - 130, 380, 260, 16, 'rgba(10, 26, 46, 0.94)', '#26f0ff', 2.5);
    ctx.fillStyle = '#ffd147';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W * 0.5, VIEW_H * 0.5 - 86);
    btn('resume', VIEW_W * 0.5 - 110, VIEW_H * 0.5 - 46, 220, 42, 'RESUME  [P]', '#f7b71d', '#0d2238', '#fff2b0', '900 15px system-ui, sans-serif');
    btn('restart', VIEW_W * 0.5 - 110, VIEW_H * 0.5 + 8, 220, 38, 'RESTART  [R]', 'rgba(30,54,82,0.92)', '#f4f8fc', PALETTE.uiBorder, 'bold 14px system-ui, sans-serif');
    for (let i = 0; i < TRACKS.length; i += 1) {
      btn(`track:${i}`, VIEW_W * 0.5 - 166 + i * 112, VIEW_H * 0.5 + 64, 106, 36, TRACKS[i].name.split(' ')[0], i === world.trackIndex ? 'rgba(38,240,255,0.28)' : 'rgba(20,38,60,0.9)', '#f4f8fc', i === world.trackIndex ? '#26f0ff' : PALETTE.uiBorder, 'bold 12px system-ui, sans-serif');
    }
  }

  // Finish non-blocking translucent standings strip (keeps finish gantry & karts clearly visible!)
  if (world.screen === SCREEN_FINISH) {
    const sx = VIEW_W - 356;
    const sy = 160;
    const sw = 338;
    const sh = 310;
    roundBox(ctx, sx, sy, sw, sh, 14, 'rgba(9, 24, 42, 0.84)', '#ffd147', 2.5);
    ctx.fillStyle = '#ffd147';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`FINISH • ${ordinal(player.rank)}`, sx + 18, sy + 28);
    ctx.fillStyle = '#b9d4eb';
    ctx.font = '600 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`BEST ${fmtTime(player.bestLapTime)}`, sx + sw - 16, sy + 28);

    world.standings.forEach((k, idx) => {
      const ry = sy + 52 + idx * 25;
      if (k.id === 0) {
        ctx.fillStyle = 'rgba(247, 183, 29, 0.22)';
        ctx.fillRect(sx + 10, ry - 10, sw - 20, 22);
      }
      ctx.fillStyle = idx === 0 ? '#ffd147' : '#d6e4f2';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${idx + 1}.`, sx + 16, ry + 2);
      ctx.fillStyle = k.body;
      ctx.fillRect(sx + 40, ry - 6, 14, 12);
      ctx.fillStyle = '#f4f8fc';
      ctx.font = k.id === 0 ? 'bold 12px system-ui, sans-serif' : '600 12px system-ui, sans-serif';
      ctx.fillText(k.full, sx + 62, ry + 2);
      ctx.textAlign = 'right';
      ctx.font = '600 12px monospace';
      const tStr = k.finished ? fmtTime(k.finishTime) : `L${k.lap}`;
      ctx.fillText(tStr, sx + sw - 16, ry + 2);
    });

    btn('restart', sx + 14, sy + sh - 46, 148, 34, 'RETRY [R]', 'rgba(30,56,84,0.94)', '#f4f8fc', PALETTE.uiBorder, 'bold 12px system-ui, sans-serif');
    btn('nextTrack', sx + 172, sy + sh - 46, 152, 34, 'NEXT CIRCUIT', '#f7b71d', '#0d2238', '#fff2b0', '900 12px system-ui, sans-serif');
  }

  if (opts.onButtons) opts.onButtons(buttons);
}
