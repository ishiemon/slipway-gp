// Boot & fixed 1/60s simulation loop for Slipway GP.
// URL flags: ?seed=<int>, ?track=0|1|2, ?shot=cover|drift|tether|finish, ?bot=1.
import {
  BEST_KEY, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED,
  SCREEN_RACING, SCREEN_TITLE, STEP,
} from './config.js';
import { parseSeed } from './random.js';
import { createWorld } from './world.js';
import {
  ACT_CONFIRM, ACT_PAUSE, ACT_RESTART, ACT_TRACK_0, ACT_TRACK_1,
  ACT_TRACK_2, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { drawHUD } from './hud.js';
import { stageShot } from './shots.js';
import { TRACKS } from './tracks.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = parseSeed(window.location.search);
const trackParam = Number.parseInt(params.get('track') ?? '0', 10);
const initialTrack = Number.isInteger(trackParam) ? ((trackParam % TRACKS.length) + TRACKS.length) % TRACKS.length : 0;
const botMode = params.get('bot') === '1';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);
const world = createWorld(initialTrack, seed);
world.botMode = botMode;

function readBestMap() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveBest(trackId, sec) {
  if (!Number.isFinite(sec)) return;
  try {
    const map = readBestMap();
    if (!map[trackId] || sec < map[trackId]) {
      map[trackId] = sec;
      window.localStorage.setItem(BEST_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage errors
  }
}

function exposeDebug() {
  const p = world.karts[0];
  window.__gameDebug = {
    screen: world.screen,
    trackIndex: world.trackIndex,
    trackName: world.track.name,
    seed: world.seed,
    tick: world.tick,
    raceTime: Number(world.raceTime.toFixed(3)),
    botMode: world.botMode,
    player: {
      x: Number(p.x.toFixed(1)),
      y: Number(p.y.toFixed(1)),
      speed: Number(p.speed.toFixed(1)),
      lap: p.lap,
      rank: p.rank,
      sector: p.sector,
      highestSector: p.highestSector,
      wrongWay: p.wrongWay,
      drifting: p.drifting,
      driftTier: p.driftTier,
      tetherPylonId: p.tetherPylonId,
      item: p.item,
      finished: p.finished,
      finishTime: Number.isFinite(p.finishTime) ? Number(p.finishTime.toFixed(3)) : null,
      bestLapTime: Number.isFinite(p.bestLapTime) ? Number(p.bestLapTime.toFixed(3)) : null,
      hitCount: p.hitCount,
    },
    standings: world.standings.map((k) => ({ id: k.id, name: k.name, rank: k.rank, lap: k.lap, finished: k.finished })),
  };
}

function runShot(name) {
  audio.setMuted(true);
  renderer.resize(true);
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, drawHUD, { mouseSteer: false, muted: true, bestTime: world.karts[0].bestLapTime });
    exposeDebug();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, () => audio.unlock());
  let bestMap = readBestMap();
  let accumulator = 0;
  let last = performance.now();
  let savedFinish = false;

  function announce(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function startRace(trackIdx = world.trackIndex) {
    savedFinish = false;
    world.reset(trackIdx, seed, true);
    world.botMode = botMode;
    accumulator = 0;
    announce(`Racing ${world.track.name}.`);
  }

  function dispatchEvents(evts) {
    for (const ev of evts) {
      if (ev.type === 'countdown') audio.playCountdown(ev.go);
      else if (ev.type === 'hop') audio.playHop();
      else if (ev.type === 'boost') audio.playBoost(ev.tier);
      else if (ev.type === 'tether') audio.playTether(ev.rings);
      else if (ev.type === 'pickup') audio.playPickup();
      else if (ev.type === 'disc') audio.playDisc();
      else if (ev.type === 'bounce') audio.playBounce();
      else if (ev.type === 'mine') audio.playMineDrop();
      else if (ev.type === 'shield') audio.playShield();
      else if (ev.type === 'shieldBlock') audio.playShieldBlock();
      else if (ev.type === 'hit') audio.playHit();
      else if (ev.type === 'lap') {
        audio.playLap(ev.finalLap);
        announce(ev.finalLap ? 'Final lap!' : `Lap ${ev.lap} of 3.`);
      } else if (ev.type === 'finish') {
        audio.playFinish(ev.rank === 1);
        if (!savedFinish) {
          savedFinish = true;
          saveBest(world.track.id, world.karts[0].bestLapTime);
          bestMap = readBestMap();
        }
        announce(`Finished in position ${ev.rank}.`);
      }
    }
  }

  function handleActions() {
    const a = input.takeActions();
    if (a & ACT_TRACK_0) {
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_PAUSED) startRace(0);
    } else if (a & ACT_TRACK_1) {
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_PAUSED) startRace(1);
    } else if (a & ACT_TRACK_2) {
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_PAUSED) startRace(2);
    }
    if (a & ACT_PAUSE) {
      if (world.screen === SCREEN_RACING || world.screen === SCREEN_COUNTDOWN) {
        world.screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (world.screen === SCREEN_PAUSED) {
        world.screen = world.countdownTimer < 2.4 ? SCREEN_COUNTDOWN : SCREEN_RACING;
        announce('Resumed.');
      }
    }
    if (a & ACT_RESTART && world.screen !== SCREEN_TITLE) {
      startRace(world.trackIndex);
    }
    if ((a & ACT_CONFIRM) && (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISH)) {
      startRace(world.trackIndex);
    }

    const bid = input.takeButton();
    if (!bid) return;
    if (bid === 'start') startRace(world.trackIndex);
    else if (bid === 'restart') startRace(world.trackIndex);
    else if (bid === 'nextTrack') startRace((world.trackIndex + 1) % TRACKS.length);
    else if (bid === 'resume') {
      world.screen = world.countdownTimer < 2.4 ? SCREEN_COUNTDOWN : SCREEN_RACING;
      announce('Resumed.');
    } else if (bid === 'pause') {
      if (world.screen === SCREEN_RACING || world.screen === SCREEN_COUNTDOWN) world.screen = SCREEN_PAUSED;
      else if (world.screen === SCREEN_PAUSED) world.screen = world.countdownTimer < 2.4 ? SCREEN_COUNTDOWN : SCREEN_RACING;
    } else if (bid === 'muteToggle') audio.toggleMute();
    else if (bid === 'mouseToggle') input.toggleMouseSteer();
    else if (bid === 'useItem') input.triggerItemUse();
    else if (bid.startsWith('track:')) {
      const idx = Number.parseInt(bid.slice(6), 10);
      if (world.screen === SCREEN_TITLE) world.reset(idx, seed, false);
      else startRace(idx);
    }
  }

  // If ?bot=1 is set, launch directly into countdown so scripted playthrough starts automatically
  if (botMode) {
    startRace(initialTrack);
  }

  window.addEventListener('resize', () => renderer.resize(false));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (world.screen === SCREEN_RACING || world.screen === SCREEN_COUNTDOWN)) {
      world.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  renderer.resize(false);
  announce('Slipway GP. Press Space or click Race to start.');

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();

    if (world.screen !== SCREEN_PAUSED) {
      while (accumulator >= STEP) {
        const ctrl = world.screen === SCREEN_RACING || world.screen === SCREEN_COUNTDOWN
          ? (world.botMode ? null : input.getControl(world, world.karts[0]))
          : null;
        const evts = world.step(STEP, ctrl);
        dispatchEvents(evts);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    const p = world.karts[0];
    audio.updateEngine(Math.min(1, Math.abs(p.speed) / 480), p.drifting, p.boosting, world.screen === SCREEN_RACING);
    renderer.draw(world, drawHUD, {
      mouseSteer: input.mouseSteer,
      muted: audio.muted,
      bestTime: bestMap[world.track.id],
      onButtons: (list) => input.setButtons(list),
    });
    exposeDebug();
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
