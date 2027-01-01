// All of the game's sounds. They are made by this code, so there are no sound files.
// The page (index.html) tells it what the ship is doing.
window.sound = (() => {
  // ---- Change these however you like! 0 is silent, 1 is loud ----
  const MUSIC = 0.5;
  const ENGINE = 0.5;
  const EFFECTS = 0.6;
  const TEMPO = 76;          // beats per minute

  // The tune. Notes are piano key numbers: 60 is middle C, and one more is one key higher.
  // Each bar has 4 beats: [low note, three notes of the chord]
  const BARS = [
    [45, 57, 60, 64], [45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64],
    [38, 57, 62, 65], [45, 57, 60, 64], [40, 56, 59, 64], [45, 57, 60, 64]
  ];
  // The melody: [beat it starts on, note, how many beats it lasts]
  // It has 30 notes, and you hear as many as you have collected in the game.
  const MELODY = [
    [0, 69, 0.5], [0.5, 72, 0.5], [1, 76, 1.5], [2.5, 74, 0.5], [3, 72, 1],
    [4, 69, 2], [6, 71, 1], [7, 72, 1],
    [8, 77, 1.5], [9.5, 76, 0.5], [10, 74, 1], [11, 72, 1],
    [12, 79, 1], [13, 76, 2], [15, 74, 1],
    [16, 77, 1], [17, 74, 0.5], [17.5, 76, 0.5], [18, 77, 1], [19, 81, 1],
    [20, 76, 2.5], [22.5, 74, 0.5], [23, 72, 1],
    [24, 71, 1], [25, 68, 1], [26, 71, 0.5], [26.5, 74, 0.5], [27, 76, 1],
    [28, 72, 1], [29, 69, 3]
  ];
  const FIRST_HALF = 15;     // the second half of the song starts once you have more notes than this
  // Each place greets you with its own four notes.
  const GREETING = {
    Sun: [57, 64, 69, 73], Mercury: [76, 79, 83, 88], Venus: [65, 69, 72, 76],
    Earth: [60, 64, 67, 72], Mars: [57, 60, 64, 69], Jupiter: [45, 52, 57, 60],
    Saturn: [62, 66, 69, 74], Uranus: [63, 67, 70, 77], Neptune: [52, 59, 64, 67]
  };

  let on = true, ctx = null, music, effects, hiss, hissTone, rumble, rumbleTone, echo;
  let beat = 0, beatAt = 0, have = 0;
  const plucks = {};
  try { on = localStorage.getItem('solar-sound') !== 'off'; } catch (e) { }

  const pitch = (note) => 440 * Math.pow(2, (note - 69) / 12);
  const volume = (amount, into) => {
    const g = ctx.createGain();
    g.gain.value = amount;
    g.connect(into);
    return g;
  };

  function build() {
    const Maker = window.AudioContext || window.webkitAudioContext;
    if (!Maker) return;
    ctx = new Maker();
    const limit = ctx.createDynamicsCompressor();   // keeps loud moments from crackling
    limit.connect(ctx.destination);
    const all = volume(0.8, limit);
    music = volume(MUSIC, all);
    effects = volume(EFFECTS, all);

    // A soft echo, for a big empty sky
    echo = ctx.createDelay(1);
    echo.delayTime.value = 45 / TEMPO;
    const fade = volume(0.35, echo);
    echo.connect(fade);
    echo.connect(volume(0.5, all));

    // The engine: a hiss and a low rumble, both silent while parked
    const engine = volume(ENGINE, all);
    hiss = volume(0, engine);
    hissTone = ctx.createBiquadFilter();
    hissTone.frequency.value = 150;
    hissTone.connect(hiss);
    const noise = ctx.createBufferSource();
    noise.buffer = static_();
    noise.loop = true;
    noise.connect(hissTone);
    noise.start();
    rumble = volume(0, engine);
    const soft = ctx.createBiquadFilter();
    soft.frequency.value = 260;
    soft.connect(rumble);
    rumbleTone = [0, 9].map((detune) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 42;
      o.detune.value = detune;
      o.connect(soft);
      o.start();
      return o;
    });

    beat = 0;
    beatAt = ctx.currentTime + 0.3;
    setInterval(playAhead, 100);
  }

  function static_() {
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // A plucked guitar string: a short burst of noise that rings around a loop and mellows.
  function pluck(note, at, loud, into) {
    if (!plucks[note]) {
      const rate = ctx.sampleRate, loop = Math.round(rate / pitch(note) - 0.5);
      const b = ctx.createBuffer(1, rate * 3, rate), d = b.getChannelData(0);
      let before = 0;
      for (let i = 0; i < loop; i++) { before += 0.5 * (Math.random() * 2 - 1 - before); d[i] = before; }
      for (let i = loop; i < d.length; i++) d[i] = 0.498 * (d[i - loop] + d[Math.max(0, i - loop - 1)]);
      for (let i = 1; i <= 2000; i++) d[d.length - i] *= i / 2000;
      plucks[note] = { b, tune: pitch(note) * (loop + 0.5) / rate };   // tune: a tiny nudge so it's in key
    }
    const s = ctx.createBufferSource(), g = volume(loud, into);
    s.buffer = plucks[note].b;
    s.playbackRate.value = plucks[note].tune;
    g.connect(echo);
    s.connect(g);
    s.start(at);
    s.onended = () => g.disconnect();
  }

  function tone(type, note, at, long, loud, attack, into, wobble) {
    const o = ctx.createOscillator(), g = volume(0, into);
    o.type = type;
    o.frequency.value = pitch(note);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + attack);
    g.gain.setTargetAtTime(0, at + Math.max(attack, long * 0.75), long * 0.12);
    o.connect(g);
    if (wobble) {
      g.connect(echo);
      const w = ctx.createOscillator(), depth = ctx.createGain();
      w.frequency.value = 5.2;
      depth.gain.value = wobble;
      w.connect(depth).connect(o.detune);
      w.start(at);
      w.stop(at + long * 1.6);
    }
    o.start(at);
    o.stop(at + long * 1.6);
    o.onended = () => g.disconnect();
  }

  // Lines up the next bit of music, half a beat at a time.
  function playAhead() {
    const length = 60 / TEMPO;
    while (beatAt < ctx.currentTime + 0.4) {
      if (beat >= (have > FIRST_HALF ? 32 : 16)) beat = 0;
      const bar = BARS[Math.floor(beat / 4)], inBar = beat % 4;
      if (inBar === 0) {
        pluck(bar[0], beatAt, 0.55, music);
        for (const n of bar.slice(1)) tone('triangle', n, beatAt, length * 4, 0.035, 1.2, music);
      }
      if (inBar === 2) pluck(bar[0] + 12, beatAt, 0.35, music);
      if (inBar === 1 || inBar === 3) bar.slice(1).forEach((n, i) => pluck(n, beatAt + i * 0.025, 0.2, music));
      if (inBar === 2.5) pluck(bar[3], beatAt, 0.18, music);
      const i = MELODY.findIndex((m) => m[0] === beat);
      if (i >= 0 && i < have) {
        const [, n, long] = MELODY[i];
        tone('sine', n, beatAt, long * length, 0.16, 0.05, music, 14);
        pluck(n, beatAt, 0.3, music);
        // With the whole song found, a second voice sings along underneath.
        if (have >= MELODY.length) {
          const under = Math.max(...bar.slice(1).flatMap((c) => [c, c + 12]).filter((c) => c <= n - 3));
          tone('triangle', under, beatAt, long * length, 0.08, 0.05, music, 10);
        }
      }
      beat += 0.5;
      beatAt += length / 2;
    }
  }

  const ready = () => on && ctx && ctx.state === 'running';

  // Browsers only allow sound after a key press, a click or a tap.
  function wake() {
    if (!on || document.hidden) return;
    if (!ctx) build();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => { });
  }
  for (const what of ['keydown', 'pointerdown', 'pointerup', 'click']) window.addEventListener(what, wake, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else wake();
  });

  return {
    isOn: () => on,
    toggle() {
      on = !on;
      try { localStorage.setItem('solar-sound', on ? 'on' : 'off'); } catch (e) { }
      if (on) wake(); else if (ctx) ctx.suspend();
      return on;
    },
    // How fast the ship is going, from 0 to 100
    speed(percent) {
      if (!ready()) return;
      const s = Math.min(1, Math.max(0, percent / 100)), t = ctx.currentTime;
      hiss.gain.setTargetAtTime(0.45 * Math.sqrt(s), t, 0.25);
      hissTone.frequency.setTargetAtTime(150 + 1100 * s, t, 0.25);
      rumble.gain.setTargetAtTime(0.3 * Math.sqrt(s), t, 0.25);
      for (const o of rumbleTone) o.frequency.setTargetAtTime(42 + 50 * s, t, 0.3);
    },
    // Setting off on a trip: a rising whoosh
    launch() {
      if (!ready()) return;
      const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = volume(0, effects);
      s.buffer = static_();
      f.type = 'bandpass';
      f.Q.value = 1.2;
      f.frequency.setValueAtTime(180, t);
      f.frequency.exponentialRampToValueAtTime(2400, t + 1.1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.8, t + 0.7);
      g.gain.linearRampToValueAtTime(0, t + 1.7);
      s.connect(f).connect(g);
      s.start(t);
      s.stop(t + 1.8);
      s.onended = () => g.disconnect();
    },
    arrive(name) {
      if (!ready()) return;
      (GREETING[name] || GREETING.Earth).forEach((n, i) => {
        pluck(n, ctx.currentTime + i * 0.16, 0.7, effects);
        tone('sine', n + 12, ctx.currentTime + i * 0.16, 1.2, 0.12, 0.01, effects);
      });
    },
    // How many music notes the player has
    notes(count) { have = count; },
    // Caught one: plays the melody note it adds, with a sparkle on top
    collect() {
      if (!ready()) return;
      const t = ctx.currentTime, n = MELODY[Math.min(have, MELODY.length) - 1][1];
      pluck(n, t, 0.9, effects);
      tone('sine', n + 12, t, 0.9, 0.2, 0.01, effects);
      tone('sine', n + 24, t + 0.09, 0.7, 0.1, 0.01, effects);
      // The very last one sets off a run of notes up to the top.
      if (have >= MELODY.length) [57, 60, 64, 69, 72, 76, 81].forEach((k, i) => pluck(k, t + 0.3 + i * 0.11, 0.7, effects));
    },
    // Engines off: two falling notes
    stop() {
      if (!ready()) return;
      pluck(52, ctx.currentTime, 0.7, effects);
      pluck(45, ctx.currentTime + 0.14, 0.8, effects);
    },
    click() { if (ready()) tone('sine', 84, ctx.currentTime, 0.07, 0.18, 0.005, effects); }
  };
})();
