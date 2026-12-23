// Elevated 2.5D Oblique Scrolling Canvas2D Renderer for Slipway GP.
import {
  ITEM_META, MINE_RADIUS, PYLON_RADIUS, SCREEN_COUNTDOWN, SCREEN_FINISH,
  VIEW_H, VIEW_W,
} from './config.js';
import { sampleAtS } from './world.js';

function drawTrackSurface(ctx, track, time) {
  const s = track.samples;
  const hw = track.halfWidth;
  const gw = track.gravelWidth;
  const th = track.theme;

  // Helper to stroke wide smooth closed track path
  function strokeMain(width, color, yOff = 0, dash = null) {
    ctx.beginPath();
    for (let i = 0; i < s.length; i += 1) {
      if (i === 0) ctx.moveTo(s[i].x, s[i].y + yOff);
      else ctx.lineTo(s[i].x, s[i].y + yOff);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Shallow water foam apron hugging the entire track island
  const foamPulse = Math.sin(time * 2.2) * 5;
  strokeMain((hw + gw + 68) * 2 + foamPulse, 'rgba(72, 148, 198, 0.45)', 12);
  strokeMain((hw + gw + 46) * 2 + foamPulse * 0.6, 'rgba(141, 212, 242, 0.55)', 10);

  // Extruded 2.5D stone seawall drop (+24 px Y depth)
  strokeMain((hw + gw + 28) * 2, '#5d5345', 26);
  strokeMain((hw + gw + 28) * 2, th.seawallSide, 14);
  strokeMain((hw + gw + 26) * 2, th.seawallTop, 0);

  // Subtle dark coping outline on outer seawall
  strokeMain((hw + gw + 18) * 2, '#7d705e', 0);

  // Gravel shoulder
  strokeMain((hw + gw) * 2, '#c8b389', 0);

  // Shortcut bridges & timber wharves (drawn between main track & asphalt overlay so merges look seamless)
  for (const sc of track.shortcuts) {
    const pts = sc.samples;
    // Wooden pilings beneath bridge
    for (let i = 3; i < pts.length - 3; i += 5) {
      const p = pts[i];
      for (const side of [-1, 1]) {
        const px = p.x + p.nx * (sc.halfWidth - 6) * side;
        const py = p.y + p.ny * (sc.halfWidth - 6) * side;
        ctx.fillStyle = '#5c3c22';
        ctx.fillRect(px - 6, py + 2, 12, 24);
        ctx.fillStyle = '#3f2816';
        ctx.fillRect(px - 6, py + 18, 12, 8);
      }
    }
    // Bridge deck shadow & base
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const traceSc = (yOff) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y + yOff);
        else ctx.lineTo(pts[i].x, pts[i].y + yOff);
      }
    };
    traceSc(12);
    ctx.lineWidth = sc.halfWidth * 2 + 12;
    ctx.strokeStyle = '#59371c';
    ctx.stroke();

    traceSc(0);
    ctx.lineWidth = sc.halfWidth * 2 + 10;
    ctx.strokeStyle = '#e0be92'; // timber side rail
    ctx.stroke();

    traceSc(0);
    ctx.lineWidth = sc.halfWidth * 2;
    ctx.strokeStyle = '#ab703e'; // weathered deck
    ctx.stroke();

    // Transverse wooden plank lines
    ctx.strokeStyle = '#804f28';
    ctx.lineWidth = 2.5;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const p = pts[i];
      ctx.beginPath();
      ctx.moveTo(p.x - p.nx * (sc.halfWidth - 1), p.y - p.ny * (sc.halfWidth - 1));
      ctx.lineTo(p.x + p.nx * (sc.halfWidth - 1), p.y + p.ny * (sc.halfWidth - 1));
      ctx.stroke();
    }

    // Glowing cyan chevron cues on tether-chute shortcuts
    if (sc.requiresTether) {
      ctx.strokeStyle = 'rgba(38, 240, 255, 0.72)';
      ctx.lineWidth = 4;
      for (let i = 5; i < pts.length - 5; i += 7) {
        const p = pts[i];
        const cx = p.x;
        const cy = p.y;
        const fx = p.tx * 11;
        const fy = p.ty * 11;
        const rx = p.nx * 14;
        const ry = p.ny * 14;
        ctx.beginPath();
        ctx.moveTo(cx - fx - rx, cy - fy - ry);
        ctx.lineTo(cx + fx, cy + fy);
        ctx.lineTo(cx - fx + rx, cy - fy + ry);
        ctx.stroke();
      }
    }
  }

  // Main asphalt road surface
  strokeMain(hw * 2, th.asphalt, 0);
  // Crisp inner white track-edge pinstripes
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < s.length; i += 1) {
      const p = s[i];
      const x = p.x + p.nx * (hw - 4) * side;
      const y = p.y + p.ny * (hw - 4) * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ece6d8';
    ctx.stroke();
  }

  // Subtle dashed centerline
  strokeMain(4, 'rgba(242, 236, 222, 0.36)', 0, [22, 26]);

  // Painted alternating red/cream kerbs at corners
  for (let i = 0; i < s.length; i += 1) {
    const a = s[i];
    const b = s[(i + 1) % s.length];
    const col = i % 2 === 0 ? th.kerbRed : th.kerbCream;
    if (a.kerbLeft) {
      ctx.beginPath();
      ctx.moveTo(a.x - a.nx * (hw + 6), a.y - a.ny * (hw + 6));
      ctx.lineTo(b.x - b.nx * (hw + 6), b.y - b.ny * (hw + 6));
      ctx.strokeStyle = col;
      ctx.lineWidth = 14;
      ctx.lineCap = 'butt';
      ctx.stroke();
    }
    if (a.kerbRight) {
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * (hw + 6), a.y + a.ny * (hw + 6));
      ctx.lineTo(b.x + b.nx * (hw + 6), b.y + b.ny * (hw + 6));
      ctx.strokeStyle = col;
      ctx.lineWidth = 14;
      ctx.lineCap = 'butt';
      ctx.stroke();
    }
  }

  // Bold checkered start/finish line + 2x4 staggered grid boxes
  const st = s[0];
  const ang = Math.atan2(st.ty, st.tx);
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(ang);
  const cols = 12;
  const rows = 2;
  const cellW = 14;
  const cellH = (hw * 2 - 4) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f7f8fa' : '#1b222c';
      ctx.fillRect(-cellW + r * cellW, -hw + 2 + c * cellH, cellW, cellH);
    }
  }
  ctx.restore();

  // Painted starting grid brackets (2x4 staggered)
  for (let slot = 0; slot < 8; slot += 1) {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const gs = track.length - (78 + row * 78 + (col === 1 ? 22 : 0));
    const lat = col === 0 ? -42 : 42;
    const gp = sampleAtS(track.samples, track.length, gs);
    const gx = gp.x + gp.nx * lat;
    const gy = gp.y + gp.ny * lat;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(Math.atan2(gp.ty, gp.tx));
    ctx.strokeStyle = 'rgba(246, 238, 220, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, -20);
    ctx.lineTo(24, -20);
    ctx.lineTo(24, 20);
    ctx.lineTo(8, 20);
    ctx.stroke();
    ctx.restore();
  }
}

function drawWater(ctx, cam, time, th) {
  ctx.fillStyle = th.waterDeep;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Subtle depth stripes for rich ocean surface without noisy texture
  const gx = Math.floor((cam.x - VIEW_W / cam.zoom) / 140) * 140;
  const gy = Math.floor((cam.y - VIEW_H / cam.zoom) / 96) * 96;
  const ex = cam.x + VIEW_W / cam.zoom;
  const ey = cam.y + VIEW_H / cam.zoom;

  ctx.save();
  ctx.translate(VIEW_W * 0.5, VIEW_H * 0.5);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  ctx.fillStyle = th.waterMid;
  for (let y = gy; y < ey; y += 96) {
    const shift = Math.sin(time * 0.8 + y * 0.01) * 18;
    ctx.fillRect(gx - 200, y + shift * 0.1, ex - gx + 400, 30);
  }

  ctx.strokeStyle = 'rgba(141, 212, 242, 0.25)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let y = gy; y < ey; y += 72) {
    for (let x = gx; x < ex; x += 140) {
      const waveOff = ((y / 72) % 2) * 60 + Math.sin(time * 1.4 + x * 0.02 + y * 0.01) * 14;
      ctx.beginPath();
      ctx.moveTo(x + waveOff, y);
      ctx.lineTo(x + waveOff + 34, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawLandmarks(ctx, track, time) {
  for (const lm of track.landmarks) {
    if (lm.type === 'lighthouse') {
      const r = lm.r || 42;
      // Stone headland pad
      ctx.fillStyle = '#5c5243';
      ctx.beginPath(); ctx.ellipse(lm.x, lm.y + 18, r + 26, r + 22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9ceb8';
      ctx.beginPath(); ctx.ellipse(lm.x, lm.y + 4, r + 24, r + 20, 0, 0, Math.PI * 2); ctx.fill();
      // Rotating subtle beam
      ctx.save();
      ctx.translate(lm.x, lm.y - 46);
      ctx.rotate(time * 0.65);
      const grad = ctx.createLinearGradient(0, 0, 220, 0);
      grad.addColorStop(0, 'rgba(255, 244, 179, 0.45)');
      grad.addColorStop(1, 'rgba(255, 244, 179, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(220, -48);
      ctx.lineTo(220, 48);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // Extruded red/white tower bands
      const bands = ['#f4f1ea', '#d93829', '#f4f1ea', '#d93829'];
      for (let b = 0; b < 4; b += 1) {
        const bw = r * (1 - b * 0.14);
        ctx.fillStyle = bands[b];
        ctx.strokeStyle = '#332b24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(lm.x, lm.y - b * 12, bw, bw * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Lantern dome
      ctx.fillStyle = '#ffe97a';
      ctx.beginPath(); ctx.arc(lm.x, lm.y - 46, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c83426';
      ctx.beginPath(); ctx.arc(lm.x, lm.y - 52, 10, Math.PI, 0); ctx.fill();
    } else if (lm.type === 'crane') {
      ctx.save();
      ctx.translate(lm.x, lm.y);
      ctx.rotate(lm.angle || 0);
      ctx.fillStyle = 'rgba(10,20,32,0.3)';
      ctx.fillRect(-20, 12, 110, 18);
      ctx.fillStyle = '#d98a1c';
      ctx.strokeStyle = '#402607';
      ctx.lineWidth = 2;
      ctx.fillRect(-26, -18, 36, 36);
      ctx.strokeRect(-26, -18, 36, 36);
      ctx.fillStyle = '#f2b138';
      ctx.fillRect(-10, -7, 112, 14);
      ctx.strokeRect(-10, -7, 112, 14);
      ctx.restore();
    } else if (lm.type === 'boat') {
      const bob = Math.sin(time * 2.0 + lm.x * 0.01) * 3;
      ctx.save();
      ctx.translate(lm.x, lm.y + bob);
      ctx.rotate(lm.angle || 0);
      ctx.fillStyle = 'rgba(6, 26, 46, 0.35)';
      ctx.beginPath(); ctx.ellipse(4, 10, 38, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lm.color || '#f2f5f8';
      ctx.strokeStyle = '#1f2b38';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(38, 0);
      ctx.quadraticCurveTo(18, -16, -34, -13);
      ctx.lineTo(-34, 13);
      ctx.quadraticCurveTo(18, 16, 38, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c89b6e';
      ctx.fillRect(-26, -8, 42, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-12, -6, 16, 12);
      ctx.restore();
    } else if (lm.type === 'crates') {
      ctx.fillStyle = 'rgba(10, 20, 32, 0.3)';
      ctx.fillRect(lm.x - 16, lm.y - 6, 48, 36);
      const boxes = [[0, 0, '#c4833f'], [20, 6, '#a96c30'], [8, -12, '#d89b52']];
      for (const [bx, by, col] of boxes) {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#4a2e13';
        ctx.lineWidth = 2;
        ctx.fillRect(lm.x + bx - 12, lm.y + by - 12, 22, 22);
        ctx.strokeRect(lm.x + bx - 12, lm.y + by - 12, 22, 22);
      }
    } else if (lm.type === 'bollardRow') {
      for (let i = 0; i < lm.count; i += 1) {
        const bx = lm.x + (lm.dx || 0) * i;
        const by = lm.y + (lm.dy || 0) * i;
        ctx.fillStyle = '#2c333d';
        ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e6c25e';
        ctx.beginPath(); ctx.arc(bx, by - 3, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawPadsAndMines(ctx, world) {
  // Pickup pads (octagonal glowing tiles with radial recharge ring)
  for (const pad of world.track.pads) {
    const ready = pad.cooldown <= 0;
    const pulse = 1 + Math.sin(pad.phase) * 0.08;
    ctx.save();
    ctx.translate(pad.x, pad.y);
    const r = 20 * (ready ? pulse : 0.9);
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = ready ? '#ffca2c' : 'rgba(40, 56, 72, 0.72)';
    ctx.strokeStyle = ready ? '#fff3b8' : '#708496';
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();

    if (ready) {
      ctx.fillStyle = '#182436';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
    } else {
      const frac = 1 - pad.cooldown / 4.0;
      ctx.strokeStyle = '#ffca2c';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Barnacle Mines (toxic-lime pulsing ring telegraph)
  for (const m of world.mines) {
    const pr = MINE_RADIUS + 4 + Math.sin(m.pulse) * 6;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.strokeStyle = 'rgba(142, 224, 36, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, pr, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = 'rgba(10, 20, 14, 0.45)';
    ctx.beginPath(); ctx.ellipse(2, 6, 16, 12, 0, 0, Math.PI * 2); ctx.fill();

    // Spikes
    ctx.fillStyle = '#5da110';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + m.pulse * 0.08;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.lineTo(Math.cos(a + 0.35) * 9, Math.sin(a + 0.35) * 9);
      ctx.lineTo(Math.cos(a - 0.35) * 9, Math.sin(a - 0.35) * 9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#8ee024';
    ctx.strokeStyle = '#1f3607';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e5ffb3';
    ctx.beginPath(); ctx.arc(-3, -3, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawKart(ctx, k, time) {
  const hopLift = k.hopTimer > 0 ? Math.sin((k.hopTimer / 0.12) * Math.PI) * 14 : 0;
  const drawAngle = k.angle + k.visualAngleOffset;

  ctx.save();
  ctx.translate(k.x, k.y);

  // Oblique ground shadow
  ctx.save();
  ctx.translate(5, 9);
  ctx.rotate(drawAngle);
  ctx.fillStyle = 'rgba(8, 18, 30, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Apply hop Z-lift
  ctx.translate(0, -hopLift);

  // Dual exhaust flame cones when boosting
  if (k.boosting) {
    const fl = 20 + Math.sin(time * 42 + k.id) * 8;
    ctx.save();
    ctx.rotate(drawAngle);
    for (const wy of [-7, 7]) {
      ctx.fillStyle = '#ff7b1c';
      ctx.beginPath();
      ctx.moveTo(-20, wy - 4);
      ctx.lineTo(-20 - fl, wy);
      ctx.lineTo(-20, wy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe678';
      ctx.beginPath();
      ctx.moveTo(-20, wy - 2);
      ctx.lineTo(-20 - fl * 0.58, wy);
      ctx.lineTo(-20, wy + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Docked held item behind tail
  if (k.item) {
    const im = ITEM_META[k.item];
    const ix = -Math.cos(drawAngle) * 28;
    const iy = -Math.sin(drawAngle) * 28;
    ctx.fillStyle = im.color;
    ctx.strokeStyle = '#101824';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ix, iy, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  ctx.save();
  ctx.rotate(drawAngle);

  // 4 tires (front wheels visibly turn with steer)
  ctx.fillStyle = '#1b2028';
  for (const wy of [-13, 13]) {
    ctx.fillRect(-15, wy - 4, 12, 8); // rear
  }
  for (const wy of [-13, 13]) {
    ctx.save();
    ctx.translate(10, wy);
    ctx.rotate(k.steerVisual * 0.42);
    ctx.fillRect(-5, -3.5, 10, 7);
    ctx.restore();
  }

  // Extruded chassis underside
  ctx.fillStyle = k.side;
  ctx.strokeStyle = '#121821';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(14, -10);
  ctx.lineTo(-17, -12);
  ctx.lineTo(-20, -6);
  ctx.lineTo(-20, 6);
  ctx.lineTo(-17, 12);
  ctx.lineTo(14, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper painted fairing body
  ctx.fillStyle = k.body;
  ctx.beginPath();
  ctx.moveTo(20, -2);
  ctx.lineTo(12, -9);
  ctx.lineTo(-15, -10);
  ctx.lineTo(-17, 6);
  ctx.lineTo(12, 7);
  ctx.closePath();
  ctx.fill();

  // Racing stripe
  ctx.fillStyle = k.stripe;
  ctx.fillRect(-14, -2.5, 28, 5);

  // Bold front nose chevron (southbound steering readability cue!)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(11, -5);
  ctx.lineTo(11, 5);
  ctx.closePath();
  ctx.fill();

  // Driver shoulders + glossy helmet + visor
  ctx.fillStyle = k.side;
  ctx.beginPath(); ctx.ellipse(-2, -1, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.helmet;
  ctx.strokeStyle = '#121821';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(-1, -2, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = k.visor;
  ctx.beginPath(); ctx.arc(2.5, -2, 4.4, -Math.PI * 0.45, Math.PI * 0.45); ctx.fill();

  ctx.restore();

  // Player crisp gold beacon arrow above helmet
  if (k.id === 0) {
    ctx.fillStyle = '#ffd147';
    ctx.strokeStyle = '#1a202c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(-6, -30);
    ctx.lineTo(6, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Tier-1 / Tier-2 drift spark glow around rear tires
  if (k.drifting && k.driftTier > 0) {
    const col = k.driftTier >= 2 ? '#ff9d24' : '#26f0ff';
    const sr = k.driftTier >= 2 ? 12 : 8;
    const rx = -Math.cos(drawAngle) * 16;
    const ry = -Math.sin(drawAngle) * 16;
    ctx.fillStyle = col;
    for (let i = 0; i < 4; i += 1) {
      const a = time * 18 + i * 1.57;
      ctx.beginPath();
      ctx.arc(rx + Math.cos(a) * sr, ry + Math.sin(a) * sr * 0.65, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Aegis Bubble cyan dome
  if (k.aegisTimer > 0) {
    ctx.fillStyle = 'rgba(38, 240, 255, 0.24)';
    ctx.strokeStyle = '#26f0ff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -2, 29, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-6, -8, 20, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
  }

  // Spin-out stars
  if (k.spinTimer > 0) {
    for (let i = 0; i < 3; i += 1) {
      const a = time * 12 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffd147';
      ctx.beginPath(); ctx.arc(Math.cos(a) * 20, -22 + Math.sin(a) * 7, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Incoming Ricochet Disc warning pip
  if (k.discWarning > 0.1) {
    ctx.fillStyle = '#ff3b47';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(-10, -50);
    ctx.lineTo(10, -50);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -40);
  }

  ctx.restore();
}

function drawPylonsAndTethers(ctx, world) {
  const player = world.karts[0];

  for (const p of world.track.pylons) {
    const dPlayer = Math.hypot(player.x - p.x, player.y - p.y);
    const active = world.karts.some((k) => k.tetherPylonId === p.id);

    // Subtle ground range ring when player is near or pylon is active
    if (dPlayer < PYLON_RADIUS * 1.85 || active) {
      ctx.strokeStyle = active ? 'rgba(38, 240, 255, 0.7)' : 'rgba(38, 240, 255, 0.30)';
      ctx.lineWidth = active ? 3.5 : 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath(); ctx.arc(p.x, p.y, PYLON_RADIUS, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Shadow
    ctx.fillStyle = 'rgba(8, 18, 30, 0.42)';
    ctx.beginPath(); ctx.ellipse(p.x + 8, p.y + 12, 26, 16, 0, 0, Math.PI * 2); ctx.fill();

    // Brass pedestal base
    ctx.fillStyle = '#6e4e15';
    ctx.strokeStyle = '#241806';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, 22, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e2a935';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 3, 18, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Vertical brass dynamo shaft
    ctx.fillStyle = '#b07b1d';
    ctx.fillRect(p.x - 8, p.y - 52, 16, 48);
    ctx.strokeRect(p.x - 8, p.y - 52, 16, 48);
    ctx.fillStyle = '#ffd978';
    ctx.fillRect(p.x - 4, p.y - 50, 5, 44);

    // 1–3 stacked glowing capacitor rings
    for (let r = 0; r < p.rings; r += 1) {
      const ry = p.y - 16 - r * 14;
      const glow = 1 + Math.sin(p.pulse + r) * 0.1;
      ctx.strokeStyle = '#26f0ff';
      ctx.lineWidth = 6 * glow;
      ctx.beginPath(); ctx.ellipse(p.x, ry, 17, 7, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#d9fcff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, ry, 17, 7, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // Crown finial orb
    ctx.fillStyle = p.rings >= 3 ? '#26f0ff' : '#ffd978';
    ctx.strokeStyle = '#1b2733';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y - 56, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Crackling electric-cyan tether arcs from latched karts to their Whip-Pylon
  for (const k of world.karts) {
    if (!k.tetherPylonId) continue;
    const p = world.track.pylons.find((x) => x.id === k.tetherPylonId);
    if (!p) continue;
    const x0 = p.x;
    const y0 = p.y - 34;
    const x1 = k.x;
    const y1 = k.y - 6;
    const segs = 7;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    const strokeBolt = (color, width, amp) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let i = 1; i < segs; i += 1) {
        const f = i / segs;
        const j = Math.sin(world.time * 48 + i * 2.7 + k.id) * amp;
        ctx.lineTo(x0 + dx * f + nx * j, y0 + dy * f + ny * j);
      }
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    strokeBolt('rgba(38, 240, 255, 0.45)', 12, 11);
    strokeBolt('#26f0ff', 5.5, 9);
    strokeBolt('#ffffff', 2.2, 6);
  }
}

function drawDiscs(ctx, world) {
  for (const d of world.discs) {
    const spd = Math.hypot(d.vx, d.vy) || 1;
    const nx = d.vx / spd;
    const ny = d.vy / spd;
    const ang = Math.atan2(ny, nx);

    // 180 px forward warning chevron lane
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(ang);
    ctx.strokeStyle = 'rgba(255, 59, 71, 0.65)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(180, 0); ctx.stroke();
    ctx.setLineDash([]);
    for (const cx of [70, 120, 170]) {
      ctx.strokeStyle = '#ff4757';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - 12, -12);
      ctx.lineTo(cx, 0);
      ctx.lineTo(cx - 12, 12);
      ctx.stroke();
    }
    ctx.restore();

    // Spinning crimson Ricochet Disc body
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.fillStyle = 'rgba(10, 15, 22, 0.35)';
    ctx.beginPath(); ctx.arc(3, 6, 12, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(d.rot);
    ctx.fillStyle = '#ef3340';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffb3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 1.2); ctx.stroke();
    ctx.restore();
  }
}

function drawStartGantry(ctx, world) {
  const st = world.track.samples[0];
  const hw = world.track.halfWidth + 22;
  const ang = Math.atan2(st.ty, st.tx);

  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(ang);

  // Overhead beam shadow on road
  ctx.fillStyle = 'rgba(8, 16, 26, 0.25)';
  ctx.fillRect(6, -hw, 26, hw * 2);

  // Support truss towers
  for (const sy of [-hw - 8, hw - 8]) {
    ctx.fillStyle = '#2f3b4a';
    ctx.strokeStyle = '#121820';
    ctx.lineWidth = 2;
    ctx.fillRect(-16, sy, 32, 16);
    ctx.strokeRect(-16, sy, 32, 16);
  }

  // Overhead steel gantry span elevated upward in screen Y (-48 px in gantry local X if northbound)
  const beamW = 30;
  ctx.fillStyle = '#263445';
  ctx.strokeStyle = '#101824';
  ctx.lineWidth = 2.5;
  ctx.fillRect(36, -hw - 4, beamW, (hw + 4) * 2);
  ctx.strokeRect(36, -hw - 4, beamW, (hw + 4) * 2);

  // Checkered trim strip on gantry
  for (let i = 0; i < 12; i += 1) {
    const sy = -hw + i * ((hw * 2) / 12);
    ctx.fillStyle = i % 2 === 0 ? '#f4f6f9' : '#d93829';
    ctx.fillRect(36, sy, 7, (hw * 2) / 12);
  }

  // 3 red + 1 green bulbs or FINISH label
  const isFinish = world.screen === SCREEN_FINISH || world.karts[0].lap === 3;
  if (isFinish && world.screen === SCREEN_FINISH) {
    ctx.save();
    ctx.translate(52, 0);
    ctx.rotate(Math.PI * 0.5);
    ctx.fillStyle = '#ffd147';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', 0, 0);
    ctx.restore();
  } else {
    const goLit = world.screen >= 2 || world.countdownTimer >= 2.4;
    const redCount = world.screen === SCREEN_COUNTDOWN ? Math.min(3, Math.floor(world.countdownTimer / 0.8) + 1) : 0;
    const bulbYs = [-54, -18, 18, 54];
    for (let i = 0; i < 4; i += 1) {
      const lit = i < 3 ? (goLit ? false : i < redCount) : goLit;
      ctx.fillStyle = i < 3 ? (lit ? '#ff3842' : '#4d1f22') : (lit ? '#36f07e' : '#183d28');
      ctx.beginPath(); ctx.arc(52, bulbYs[i], 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0e1722'; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });

  function resize(forceFixed = false) {
    if (forceFixed) {
      canvas.width = VIEW_W;
      canvas.height = VIEW_H;
      return;
    }
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.floor(window.innerWidth * dpr));
    const h = Math.max(240, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function draw(world, hudFn, extra) {
    const cw = canvas.width;
    const ch = canvas.height;
    const scaleX = cw / VIEW_W;
    const scaleY = ch / VIEW_H;
    const fit = Math.min(scaleX, scaleY);
    const offX = (cw - VIEW_W * fit) * 0.5;
    const offY = (ch - VIEW_H * fit) * 0.5;

    ctx.save();
    ctx.fillStyle = world.track.theme.waterDeep;
    ctx.fillRect(0, 0, cw, ch);
    ctx.translate(offX, offY);
    ctx.scale(fit, fit);
    ctx.beginPath(); ctx.rect(0, 0, VIEW_W, VIEW_H); ctx.clip();

    const cam = world.camera;
    drawWater(ctx, cam, world.time, world.track.theme);

    ctx.save();
    ctx.translate(VIEW_W * 0.5, VIEW_H * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    drawTrackSurface(ctx, world.track, world.time);

    // Skidmarks & boost tire heat trails
    for (const sk of world.skidmarks) {
      ctx.strokeStyle = sk.color;
      ctx.lineWidth = sk.width;
      ctx.beginPath();
      ctx.moveTo(sk.x1, sk.y1);
      ctx.lineTo(sk.x2, sk.y2);
      ctx.stroke();
    }

    drawLandmarks(ctx, world.track, world.time);
    drawPadsAndMines(ctx, world);

    // Particles beneath/around karts
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Karts Y-sorted for crisp 2.5D overlap
    const sortedKarts = world.karts.slice().sort((a, b) => a.y - b.y);
    for (const k of sortedKarts) drawKart(ctx, k, world.time);

    drawPylonsAndTethers(ctx, world);
    drawDiscs(ctx, world);
    drawStartGantry(ctx, world);

    // Finish confetti burst
    for (const c of world.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
      ctx.restore();
    }

    ctx.restore();

    // Radial screen-edge boost speed lines
    if (world.karts[0].boosting) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 3;
      const cx = VIEW_W * 0.5;
      const cy = VIEW_H * 0.5;
      for (let i = 0; i < 18; i += 1) {
        const a = (i / 18) * Math.PI * 2 + Math.sin(world.time * 12 + i) * 0.04;
        const r0 = 430 + (i % 3) * 40;
        const r1 = 680;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.72);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (hudFn) hudFn(ctx, world, extra);
    ctx.restore();
  }

  return { resize, draw };
}
