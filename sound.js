// Background music and sound effects, made live with Web Audio (no sound files, so it works offline).
// iPhone/iPad only allow sound after the first tap, so everything starts on the first touch.
(function () {
  const KEY = 'hoops-sound';
  let on = localStorage.getItem(KEY) !== 'off';
  let ctx = null, master = null, musicBus = null, sfxBus = null, timer = null, nextTime = 0, step = 0, noiseBuf = null;

  const BPM = 92, STEP = 60 / BPM / 4; // 16th notes
  // A relaxed 4-bar loop: Am7 - Dm7 - G7 - Cmaj7 (MIDI notes).
  const CHORDS = [[57, 60, 64, 67], [50, 57, 60, 65], [55, 59, 62, 65], [48, 55, 59, 64]];
  const BASS = [45, 38, 43, 36];
  const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
  const SNARE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1];
  const freq = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.22; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function tone(t, f, dur, type, vol, bus, glideTo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, vol, hp, bus) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus || musicBus);
    s.start(t); s.stop(t + dur + 0.05);
  }

  function playStep(t, i) {
    const bar = Math.floor(i / 16) % 4, s = i % 16;
    if (KICK[s]) tone(t, 120, 0.25, 'sine', 0.9, musicBus, 40);
    if (SNARE[s]) { noise(t, 0.16, 0.45, 1500); tone(t, 200, 0.08, 'triangle', 0.2); }
    if (s % 2 === 0) noise(t, 0.04, s % 4 === 2 ? 0.18 : 0.09, 7000);
    if (s === 0 || s === 10) tone(t, freq(BASS[bar]), s === 0 ? 0.5 : 0.3, 'triangle', 0.5);
    if (s === 0 || s === 7) for (const n of CHORDS[bar]) tone(t, freq(n), 0.9, 'sine', 0.06);
  }

  function schedule() {
    while (nextTime < ctx.currentTime + 0.2) { playStep(nextTime, step++); nextTime += STEP; }
  }
  function startMusic() {
    if (!on || !init() || timer) return;
    if (ctx.state === 'suspended') ctx.resume();
    nextTime = ctx.currentTime + 0.05;
    timer = setInterval(schedule, 50);
  }
  function stopMusic() { clearInterval(timer); timer = null; }

  // Sound effects for game moments.
  const FX = {
    play() { tone(ctx.currentTime, 300, 0.15, 'triangle', 0.5, sfxBus, 600); },
    hit() { const t = ctx.currentTime; tone(t, 160, 0.18, 'square', 0.25, sfxBus, 60); noise(t, 0.1, 0.4, 800, sfxBus); },
    legend() { const t = ctx.currentTime; [60, 64, 67, 72].forEach((n, k) => tone(t + k * 0.08, freq(n), 0.8, 'sawtooth', 0.12, sfxBus)); noise(t, 0.6, 0.25, 3000, sfxBus); },
    heal() { const t = ctx.currentTime; [72, 76, 79].forEach((n, k) => tone(t + k * 0.06, freq(n), 0.3, 'sine', 0.25, sfxBus)); },
    lock() { tone(ctx.currentTime, 900, 0.12, 'square', 0.15, sfxBus, 300); },
    turn() { noise(ctx.currentTime, 0.25, 0.2, 2500, sfxBus); },
    win() { const t = ctx.currentTime; [60, 64, 67, 72, 76, 79, 84].forEach((n, k) => tone(t + k * 0.1, freq(n), 0.4, 'triangle', 0.3, sfxBus)); },
    swish() { const t = ctx.currentTime + 1.6; noise(t, 0.35, 0.3, 4000, sfxBus); },
    buzzer() { const t = ctx.currentTime; tone(t, 110, 1.1, 'sawtooth', 0.35, sfxBus); tone(t, 116, 1.1, 'square', 0.15, sfxBus);
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1200;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
      s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 2.6); },
    trade() { const t = ctx.currentTime; [67, 71, 74].forEach((n, k) => tone(t + k * 0.07, freq(n), 0.25, 'triangle', 0.3, sfxBus)); },
  };

  const Sound = {
    get on() { return on; },
    toggle() {
      on = !on; localStorage.setItem(KEY, on ? 'on' : 'off');
      if (on) startMusic(); else stopMusic();
      return on;
    },
    fx(name) { if (on && ctx && FX[name]) try { FX[name](); } catch (e) {} },
  };

  // Start after the first touch; pause when the app goes to the background.
  const first = () => { startMusic(); if (ctx && ctx.state === 'suspended') ctx.resume(); };
  document.addEventListener('pointerdown', first, true);
  document.addEventListener('touchend', first, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { stopMusic(); ctx.suspend(); } else if (on) { ctx.resume(); startMusic(); }
  });

  window.Sound = Sound;
})();
