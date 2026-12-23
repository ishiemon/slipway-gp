// Procedural Web Audio synthesizer — zero external assets, unlocked lazily on first gesture,
// safe silent no-op in headless browsers or when muted.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let unlocked = false;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let driftNode = null;
  let driftGain = null;

  function ensureContext() {
    if (muted || unlocked === false) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try {
      ctx = new AC();
      // Engine hum oscillator
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 65;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();

      // Drift tire hiss buffer
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = buf.getChannelData(0);
      let s = 1337;
      for (let i = 0; i < data.length; i += 1) {
        s = (s * 16807) % 2147483647;
        data[i] = (s / 2147483647) * 2 - 1;
      }
      driftNode = ctx.createBufferSource();
      driftNode.buffer = buf;
      driftNode.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 2.0;
      driftGain = ctx.createGain();
      driftGain.gain.value = 0;
      driftNode.connect(bp);
      bp.connect(driftGain);
      driftGain.connect(ctx.destination);
      driftNode.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, endFreq, dur, type = 'triangle', vol = 0.08, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    try {
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // ignore audio scheduling errors
    }
  }

  return {
    get muted() {
      return muted;
    },
    unlock() {
      if (unlocked) return;
      unlocked = true;
      ensureContext();
    },
    setMuted(m) {
      muted = Boolean(m);
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      if (driftGain && ctx) driftGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    },
    toggleMute() {
      this.setMuted(!muted);
      return muted;
    },
    updateEngine(speedRatio, drifting, boosting, active) {
      if (!ctx || muted || !active) {
        if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        if (driftGain && ctx) driftGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        return;
      }
      const now = ctx.currentTime;
      const freq = 58 + speedRatio * 140 + (boosting ? 35 : 0);
      engineOsc.frequency.setTargetAtTime(freq, now, 0.04);
      engineFilter.frequency.setTargetAtTime(220 + speedRatio * 480 + (boosting ? 320 : 0), now, 0.05);
      engineGain.gain.setTargetAtTime(0.022 + speedRatio * 0.026, now, 0.05);
      driftGain.gain.setTargetAtTime(drifting ? 0.035 : 0, now, 0.04);
    },
    playCountdown(go) {
      tone(go ? 880 : 440, go ? 1100 : 440, go ? 0.28 : 0.14, 'square', go ? 0.08 : 0.05);
    },
    playHop() {
      tone(190, 310, 0.08, 'triangle', 0.07);
    },
    playBoost(tier) {
      tone(tier >= 2 ? 320 : 240, tier >= 2 ? 780 : 560, 0.22, 'sawtooth', 0.07);
    },
    playTether(rings) {
      tone(420, 920 + rings * 180, 0.16, 'sawtooth', 0.065);
      tone(640, 1280, 0.14, 'sine', 0.045, 0.03);
    },
    playPickup() {
      tone(520, 520, 0.06, 'sine', 0.06, 0);
      tone(660, 660, 0.06, 'sine', 0.06, 0.055);
      tone(880, 880, 0.09, 'triangle', 0.06, 0.11);
    },
    playDisc() {
      tone(720, 360, 0.14, 'sawtooth', 0.06);
    },
    playBounce() {
      tone(560, 290, 0.08, 'square', 0.04);
    },
    playMineDrop() {
      tone(210, 120, 0.1, 'triangle', 0.06);
    },
    playShield() {
      tone(380, 760, 0.2, 'sine', 0.06);
    },
    playShieldBlock() {
      tone(680, 280, 0.18, 'square', 0.06);
    },
    playHit() {
      tone(380, 85, 0.34, 'sawtooth', 0.09);
    },
    playLap(finalLap) {
      if (finalLap) {
        tone(523, 523, 0.1, 'triangle', 0.07, 0);
        tone(659, 659, 0.1, 'triangle', 0.07, 0.09);
        tone(784, 784, 0.18, 'triangle', 0.08, 0.18);
      } else {
        tone(587, 880, 0.18, 'triangle', 0.07);
      }
    },
    playFinish(win) {
      const notes = win ? [523, 659, 784, 1046] : [440, 523, 659];
      notes.forEach((n, idx) => tone(n, n, idx === notes.length - 1 ? 0.4 : 0.12, 'triangle', 0.08, idx * 0.1));
    },
  };
}
