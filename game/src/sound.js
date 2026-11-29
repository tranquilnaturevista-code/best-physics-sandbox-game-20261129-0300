// Tiny synthesized sounds: no audio files, just a WebAudio oscillator and a
// noise burst. The context is created lazily on first use (browsers need a
// user gesture), and everything is guarded so a headless screenshot run with
// no audio device never throws.
export function createSound() {
  let ctx = null;
  let muted = false;
  let lastThud = 0;

  function audio() {
    if (muted) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = audio();
    if (!ac) return;
    try {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type ?? 'sine';
      o.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(gain ?? 0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g);
      g.connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + dur);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  function noise(dur, gain) {
    const ac = audio();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      const g = ac.createGain();
      g.gain.setValueAtTime(gain ?? 0.12, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      src.buffer = buf;
      src.connect(g);
      g.connect(ac.destination);
      src.start();
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    click() { tone(660, 0.06, 'triangle', 0.05); },
    pop() { tone(420, 0.09, 'sine', 0.09, 640); },
    thud(strength) {
      const now = performance.now();
      if (now - lastThud < 90) return;
      lastThud = now;
      tone(90 + Math.min(60, strength / 8), 0.12, 'sine', 0.06);
      noise(0.08, 0.04);
    },
    ding() {
      tone(880, 0.25, 'sine', 0.1);
      tone(1318, 0.35, 'sine', 0.07);
    },
    boom() {
      noise(0.4, 0.2);
      tone(70, 0.4, 'sine', 0.16, 38);
    },
    snap() { noise(0.1, 0.08); },
  };
}
