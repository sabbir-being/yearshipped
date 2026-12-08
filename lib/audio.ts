// The video's soundtrack, composed in code and rendered offline with the Web
// Audio API. Every sound is synthesized here: no samples, nothing licensed.
//
// Tempo is chosen so one 3.6 s story card is exactly two bars, so the chords,
// drums and transition whooshes all land on the card changes.
//
// How it stays fast: each distinct sound (the kick, each bass note, each pad
// chord...) is rendered ONCE into a short buffer, and the song then plays those
// buffers, one node per note. Building every note from oscillators and filters
// in one graph took 24 s, and still ~20 s when it had to share the main thread
// with the video encoder.

export type Cue = { id: string; start: number; dur: number };

const BPM = 400 / 3; // 133.33
const BEAT = 60 / BPM; // 0.45 s
const BAR = BEAT * 4; // 1.8 s, a whole number of 128-frame quanta at 48 kHz
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

// Am  F  C  G, one chord a bar.
const PROG = [
  { root: 45, pad: [57, 60, 64], arp: [69, 72, 76, 81] },
  { root: 41, pad: [53, 57, 60], arp: [65, 69, 72, 77] },
  { root: 48, pad: [55, 60, 64], arp: [67, 72, 76, 79] },
  { root: 43, pad: [55, 59, 62], arp: [67, 71, 74, 79] },
];
const ARP_STEPS = [0, 1, 2, 3, 2, 1, 2, 3]; // eighth notes within a bar

// ---------- voices: draw one sound into any context, starting at t ----------

type C = BaseAudioContext;

function g(c: C, v: number, to?: AudioNode) {
  const n = c.createGain();
  n.gain.value = v;
  if (to) n.connect(to);
  return n;
}

function env(n: GainNode, t: number, peak: number, attack: number, release: number) {
  n.gain.setValueAtTime(0.0001, t);
  n.gain.exponentialRampToValueAtTime(peak, t + attack);
  n.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
}

function noiseBuffer(c: C) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function noiseHit(c: C, out: AudioNode, noise: AudioBuffer, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, release: number) {
  const s = c.createBufferSource();
  s.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const e = g(c, 0, out);
  env(e, t, peak, 0.002, release);
  s.connect(f).connect(e);
  s.start(t, Math.random());
  s.stop(t + release + 0.05);
}

function kickVoice(c: C, out: AudioNode) {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(160, 0);
  o.frequency.exponentialRampToValueAtTime(42, 0.13);
  const e = g(c, 0, out);
  env(e, 0, 0.95, 0.002, 0.34);
  o.connect(e);
  o.start(0);
  o.stop(0.4);
}

function hatVoice(c: C, out: AudioNode) {
  noiseHit(c, out, noiseBuffer(c), 0, "highpass", 7500, 0.7, 0.16, 0.045);
}

function clapVoice(c: C, out: AudioNode) {
  const noise = noiseBuffer(c);
  for (const d of [0, 0.011, 0.023]) noiseHit(c, out, noise, d, "bandpass", 1600, 0.9, 0.32, d === 0.023 ? 0.2 : 0.02);
}

function bassVoice(c: C, out: AudioNode, note: number, dur: number) {
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 520;
  const e = g(c, 0, out);
  e.gain.setValueAtTime(0.0001, 0);
  e.gain.exponentialRampToValueAtTime(0.34, 0.01);
  e.gain.exponentialRampToValueAtTime(0.12, dur * 0.8);
  e.gain.exponentialRampToValueAtTime(0.0001, dur);
  f.connect(e);
  for (const [type, level] of [["sine", 1], ["sawtooth", 0.35]] as const) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = hz(note);
    o.connect(g(c, level, f));
    o.start(0);
    o.stop(dur + 0.02);
  }
}

function padVoice(c: C, out: AudioNode, notes: number[], dur: number, cutoff: [number, number], level: number) {
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.Q.value = 0.6;
  f.frequency.setValueAtTime(cutoff[0], 0);
  f.frequency.linearRampToValueAtTime(cutoff[1], dur);
  const e = g(c, 0, out);
  e.gain.setValueAtTime(0.0001, 0);
  e.gain.linearRampToValueAtTime(level, 0.25);
  e.gain.setValueAtTime(level, dur - 0.15);
  e.gain.linearRampToValueAtTime(0.0001, dur + 0.25);
  f.connect(e);
  for (const n of notes) {
    for (const cents of [-8, 8]) {
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = hz(n);
      o.detune.value = cents;
      o.connect(f);
      o.start(0);
      o.stop(dur + 0.3);
    }
  }
}

function pluckVoice(c: C, out: AudioNode, note: number) {
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(4200, 0);
  f.frequency.exponentialRampToValueAtTime(900, 0.2);
  const e = g(c, 0, out);
  env(e, 0, 0.11, 0.003, 0.26);
  f.connect(e);
  for (const [type, level] of [["triangle", 1], ["square", 0.18]] as const) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = hz(note);
    o.connect(g(c, level, f));
    o.start(0);
    o.stop(0.3);
  }
}

async function renderVoice(seconds: number, sampleRate: number, draw: (c: C, out: AudioNode) => void) {
  const c = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
  draw(c, c.destination);
  return c.startRendering();
}

// ---------- the song ----------

type Bus = "drums" | "clap" | "bass" | "pad" | "pluck";
type Note = { t: number; key: string; bus: Bus; level: number };
type Voice = { seconds: number; draw: (c: C, out: AudioNode) => void };

export async function renderSoundtrack(cues: Cue[], sampleRate = 48000): Promise<AudioBuffer> {
  const last = cues[cues.length - 1];
  const total = last.start + last.dur;

  // 1. Arrangement: which sound plays when.
  const voices = new Map<string, Voice>();
  const notes: Note[] = [];
  const play = (t: number, bus: Bus, key: string, voice: () => Voice, level = 1) => {
    if (!voices.has(key)) voices.set(key, voice());
    notes.push({ t, key, bus, level });
  };
  const kicks: number[] = [];

  const sceneAt = (t: number) => cues.findIndex((c) => t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6);
  const outroIndex = cues.length - 1;
  const outro = cues[outroIndex];

  // Drums: none on the intro, a one-bar breakdown when the shipping style is
  // revealed, and only the first bar of the outro.
  const drumsOn = (t: number) => {
    const i = sceneAt(t);
    if (i <= 0) return false;
    const c = cues[i];
    if (c.id === "persona" && t < c.start + BAR - 1e-6) return false;
    if (i === outroIndex && t >= c.start + BAR - 1e-6) return false;
    return true;
  };

  const kick = () => ({ seconds: 0.42, draw: kickVoice });
  const hat = () => ({ seconds: 0.1, draw: hatVoice });
  const clap = () => ({ seconds: 0.3, draw: clapVoice });

  const beats = Math.floor(total / BEAT);
  for (let k = 0; k < beats; k++) {
    const t = k * BEAT;
    if (!drumsOn(t)) continue;
    play(t, "drums", "kick", kick);
    kicks.push(t);
    if (k % 2 === 1) play(t, "clap", "clap", clap);
    play(t + BEAT / 2, "drums", "hat", hat);
    play(t + BEAT * 0.75, "drums", "hat", hat, 0.45);
  }

  const bassDur = BEAT / 2 - 0.03;
  // The epsilon stops 7.2 / 1.8 = 4.000000000000001 adding an empty fifth bar.
  const bars = Math.ceil(total / BAR - 1e-6);
  for (let b = 0; b < bars; b++) {
    const t = b * BAR;
    if (total - t < 0.3) break; // too short for a chord
    const ci = b % 4;
    const chord = PROG[ci];
    const intro = sceneAt(t) === 0;
    const dur = Math.min(total, t + BAR) - t;
    // The intro filter opens up across both of its bars.
    const cutoff: [number, number] = intro ? [b === 0 ? 350 : 900, b === 0 ? 900 : 2200] : [1400, 1700];
    const level = intro ? 0.05 : 0.04;
    play(t, "pad", `pad-${ci}-${cutoff.join("-")}-${dur.toFixed(3)}`, () => ({
      seconds: dur + 0.4,
      draw: (c, out) => padVoice(c, out, chord.pad, dur, cutoff, level),
    }));
    for (let e = 0; e < 8; e++) {
      const bt = t + e * (BEAT / 2);
      if (!intro && bt < total - 0.3) {
        play(bt, "bass", `bass-${chord.root}`, () => ({ seconds: bassDur + 0.05, draw: (c, out) => bassVoice(c, out, chord.root, bassDur) }));
      }
      if (bt < total - 0.6) {
        const note = chord.arp[ARP_STEPS[e]];
        play(bt, "pluck", `pluck-${note}`, () => ({ seconds: 0.32, draw: (c, out) => pluckVoice(c, out, note) }), intro ? 0.6 : 1);
      }
    }
  }

  // 2. Render each distinct sound once (about 25 of them), in parallel.
  const buffers = new Map(
    await Promise.all([...voices].map(async ([key, v]) => [key, await renderVoice(v.seconds, sampleRate, v.draw)] as const)),
  );

  // 3. Mix.
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sampleRate), sampleRate);

  const master = g(ctx, 0.9, ctx.destination);
  master.gain.setValueAtTime(0, 0);
  master.gain.linearRampToValueAtTime(0.9, 0.4);
  master.gain.setValueAtTime(0.9, total - 1.6);
  master.gain.linearRampToValueAtTime(0, total);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  comp.attack.value = 0.008;
  comp.release.value = 0.2;
  comp.connect(master);

  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, 2.6);
  const reverbSend = g(ctx, 1);
  reverbSend.connect(reverb);
  reverb.connect(g(ctx, 0.3, comp));

  // Eighth-dotted echo for the arp.
  const delay = ctx.createDelay(1);
  delay.delayTime.value = BEAT * 0.75;
  const fbFilter = ctx.createBiquadFilter();
  fbFilter.type = "lowpass";
  fbFilter.frequency.value = 2800;
  delay.connect(fbFilter).connect(g(ctx, 0.32)).connect(delay);
  fbFilter.connect(g(ctx, 0.5, comp));
  const delaySend = g(ctx, 1);
  delaySend.connect(delay);

  const music = g(ctx, 0.85, comp);
  const sfx = g(ctx, 1, comp);

  // Pad and bass duck on every kick, the classic "pumping" feel.
  const pump = g(ctx, 1, music);
  for (const t of kicks) {
    pump.gain.setValueAtTime(0.4, t);
    pump.gain.linearRampToValueAtTime(1, t + BEAT * 0.55);
  }

  const buses: Record<Bus, AudioNode> = {
    drums: music,
    clap: g(ctx, 1, music),
    bass: g(ctx, 1, pump),
    pad: g(ctx, 1, pump),
    pluck: g(ctx, 1, music),
  };
  buses.clap.connect(g(ctx, 0.5, reverbSend));
  buses.pad.connect(g(ctx, 0.6, reverbSend));
  buses.pluck.connect(delaySend);
  buses.pluck.connect(g(ctx, 0.3, reverbSend));

  const noise = noiseBuffer(ctx);

  // ---------- sound effects, drawn straight into the mix ----------
  const sweep = (from: number, to: number, f0: number, f1: number, peak: number) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(f0, from);
    f.frequency.exponentialRampToValueAtTime(f1, to);
    const e = g(ctx, 0, sfx);
    e.gain.setValueAtTime(0.0001, from);
    e.gain.exponentialRampToValueAtTime(peak, to - 0.02);
    e.gain.exponentialRampToValueAtTime(0.0001, to + 0.14);
    s.connect(f).connect(e);
    e.connect(g(ctx, 0.4, reverbSend));
    s.start(from);
    s.stop(to + 0.2);
  };

  const blip = (t: number, freq: number, peak: number, release: number, type: OscillatorType = "sine") => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const e = g(ctx, 0, sfx);
    env(e, t, peak, 0.002, release);
    o.connect(e);
    o.start(t);
    o.stop(t + release + 0.05);
  };

  const bell = (t: number, base: number, peak: number) => {
    const partials: [number, number][] = [[1, 1], [2, 0.45], [3.01, 0.25], [4.2, 0.14], [5.43, 0.08]];
    for (const [ratio, level] of partials) {
      const o = ctx.createOscillator();
      o.frequency.value = base * ratio;
      const e = g(ctx, 0, sfx);
      env(e, t, peak * level, 0.003, 1.6 / ratio + 0.4);
      e.connect(g(ctx, 0.8, reverbSend));
      o.connect(e);
      o.start(t);
      o.stop(t + 2.2);
    }
  };

  const impact = (t: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.9);
    const e = g(ctx, 0, sfx);
    env(e, t, 0.75, 0.004, 1.3);
    o.connect(e);
    o.start(t);
    o.stop(t + 1.4);
    const crash = g(ctx, 1, sfx);
    crash.connect(g(ctx, 0.5, reverbSend));
    noiseHit(ctx, crash, noise, t, "highpass", 3200, 0.5, 0.22, 1.7);
  };

  // Everything is queued, then created a bar before it plays (step 4).
  const events: { t: number; run: () => void }[] = [];
  const at = (t: number, run: () => void) => events.push({ t: Math.max(0, t), run });

  for (const n of notes) {
    at(n.t, () => {
      const s = ctx.createBufferSource();
      s.buffer = buffers.get(n.key)!;
      if (n.level === 1) s.connect(buses[n.bus]);
      else s.connect(g(ctx, n.level, buses[n.bus]));
      s.start(n.t);
    });
  }

  // A counter ticking up, ending on a bright ding.
  const countUp = (from: number, to: number) => {
    const n = Math.max(6, Math.floor((to - from) / 0.055));
    for (let i = 0; i < n; i++) {
      const p = i / (n - 1);
      const t = from + p * (to - from);
      at(t, () => blip(t, 700 + 900 * p * p, 0.05 + 0.04 * p, 0.035, "triangle"));
    }
    at(to, () => {
      blip(to, hz(93), 0.12, 0.6);
      blip(to, hz(100), 0.06, 0.5);
    });
  };

  // Effects tied to what is on screen.
  for (let i = 1; i < cues.length; i++) {
    const b = cues[i].start;
    if (i === 1) at(b - 1.6, () => sweep(b - 1.6, b, 250, 7000, 0.3)); // the intro builds into the first card
    else at(b - 0.45, () => sweep(b - 0.45, b, 500, 5500, 0.2));
  }
  for (const c of cues) {
    if (c.id === "total") countUp(c.start + 0.05 * c.dur, c.start + 0.55 * c.dur);
    if (c.id === "streak") countUp(c.start + 0.05 * c.dur, c.start + 0.45 * c.dur);
    if (c.id === "persona") {
      const t = c.start + 0.12 * c.dur;
      at(t, () => bell(t, hz(81), 0.22));
      at(t + BEAT, () => bell(t + BEAT, hz(88), 0.16));
    }
  }
  at(outro.start, () => impact(outro.start));
  at(outro.start + BEAT * 2, () => bell(outro.start + BEAT * 2, hz(76), 0.12));

  // 4. Create each bar's nodes when the render reaches it. With cheap nodes,
  //    one main-thread handoff per bar (not per 0.6 s) is plenty.
  events.sort((x, y) => x.t - y.t);
  let next = 0;
  const runUntil = (end: number) => {
    while (next < events.length && events[next].t < end) events[next++].run();
  };
  runUntil(BAR);
  for (let k = 1; k * BAR < total; k++) {
    const t = k * BAR;
    ctx.suspend(t).then(() => {
      runUntil(t + BAR);
      ctx.resume();
    });
  }

  const out = await ctx.startRendering();
  normalize(out, 0.89); // peak at about -1 dBFS
  return out;
}

function impulse(ctx: C, seconds: number) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}

function normalize(buf: AudioBuffer, target: number) {
  let peak = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  if (peak === 0) return;
  const k = target / peak;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
}
