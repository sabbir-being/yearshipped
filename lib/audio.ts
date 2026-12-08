// The video's soundtrack, composed in code and rendered offline with the Web
// Audio API. Every sound is synthesized here: no samples, nothing licensed.
//
// Tempo is chosen so one 3.6 s story card is exactly two bars, so the chords,
// drums and transition whooshes all land on the card changes.

export type Cue = { id: string; start: number; dur: number };

const BPM = 400 / 3; // 133.33
const BEAT = 60 / BPM; // 0.45 s
const BAR = BEAT * 4; // 1.8 s
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

// Am  F  C  G, one chord a bar.
const PROG = [
  { root: 45, pad: [57, 60, 64], arp: [69, 72, 76, 81] },
  { root: 41, pad: [53, 57, 60], arp: [65, 69, 72, 77] },
  { root: 48, pad: [55, 60, 64], arp: [67, 72, 76, 79] },
  { root: 43, pad: [55, 59, 62], arp: [67, 71, 74, 79] },
];
const ARP_STEPS = [0, 1, 2, 3, 2, 1, 2, 3]; // eighth notes within a bar

export async function renderSoundtrack(cues: Cue[], sampleRate = 48000, reverbSeconds = 2.6): Promise<AudioBuffer> {
  const last = cues[cues.length - 1];
  const total = last.start + last.dur;
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sampleRate), sampleRate);

  // ---------- buses ----------
  const gain = (v: number, to?: AudioNode) => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };
  const master = gain(0.9, ctx.destination);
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
  reverb.buffer = impulse(ctx, reverbSeconds);
  const reverbSend = gain(1);
  reverbSend.connect(reverb);
  reverb.connect(gain(0.3, comp));

  // Eighth-dotted echo for the arp.
  const delay = ctx.createDelay(1);
  delay.delayTime.value = BEAT * 0.75;
  const fb = gain(0.32);
  const fbFilter = ctx.createBiquadFilter();
  fbFilter.type = "lowpass";
  fbFilter.frequency.value = 2800;
  delay.connect(fbFilter).connect(fb).connect(delay);
  fbFilter.connect(gain(0.5, comp));
  const delaySend = gain(1);
  delaySend.connect(delay);

  const music = gain(0.85, comp);
  const sfx = gain(1, comp);
  // Pad and bass duck on every kick, the classic "pumping" feel.
  const pump = gain(1, music);

  const noise = noiseBuffer(ctx);

  // Every note is queued, and its nodes are only created shortly before it
  // plays (see the suspend loop at the end). Building all ~3000 nodes up front
  // made the browser process every filter for the whole track: 24 s to render.
  const events: { t: number; run: () => void }[] = [];
  const at = (t: number, run: () => void) => events.push({ t: Math.max(0, t), run });

  // ---------- instruments ----------
  const env = (g: GainNode, t: number, peak: number, attack: number, release: number) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  };

  const kick = (t: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    const g = gain(0, music);
    env(g, t, 0.95, 0.002, 0.34);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.4);
    pump.gain.setValueAtTime(0.4, t);
    pump.gain.linearRampToValueAtTime(1, t + BEAT * 0.55);
  };

  const noiseHit = (t: number, type: BiquadFilterType, freq: number, q: number, peak: number, release: number, to: AudioNode, send = 0) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = gain(0, to);
    env(g, t, peak, 0.002, release);
    s.connect(f).connect(g);
    if (send) f.connect(gain(send, reverbSend));
    s.start(t, Math.random());
    s.stop(t + release + 0.05);
  };

  const hat = (t: number, v: number) => noiseHit(t, "highpass", 7500, 0.7, 0.16 * v, 0.045, music);
  const clap = (t: number) => {
    for (const d of [0, 0.011, 0.023]) noiseHit(t + d, "bandpass", 1600, 0.9, 0.32, d === 0.023 ? 0.2 : 0.02, music, 0.25);
  };

  const bass = (t: number, note: number, dur: number) => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 520;
    const g = gain(0, pump);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.34, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.12, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g);
    for (const [type, level] of [["sine", 1], ["sawtooth", 0.35]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = hz(note);
      const og = gain(level, f);
      o.connect(og);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  };

  const pad = (t: number, notes: number[], dur: number, cutoff: [number, number], level = 0.045) => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 0.6;
    f.frequency.setValueAtTime(cutoff[0], t);
    f.frequency.linearRampToValueAtTime(cutoff[1], t + dur);
    const g = gain(0, pump);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.25);
    g.gain.setValueAtTime(level, t + dur - 0.15);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.25);
    f.connect(g);
    g.connect(gain(0.6, reverbSend));
    for (const n of notes) {
      for (const cents of [-8, 8]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(n);
        o.detune.value = cents;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.3);
      }
    }
  };

  const pluck = (t: number, note: number, v: number) => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(4200, t);
    f.frequency.exponentialRampToValueAtTime(900, t + 0.2);
    const g = gain(0, music);
    env(g, t, 0.11 * v, 0.003, 0.26);
    f.connect(g);
    g.connect(delaySend);
    g.connect(gain(0.3, reverbSend));
    for (const [type, level] of [["triangle", 1], ["square", 0.18]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = hz(note);
      o.connect(gain(level, f));
      o.start(t);
      o.stop(t + 0.3);
    }
  };

  // ---------- sound effects ----------
  const sweep = (from: number, to: number, f0: number, f1: number, peak: number) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(f0, from);
    f.frequency.exponentialRampToValueAtTime(f1, to);
    const g = gain(0, sfx);
    g.gain.setValueAtTime(0.0001, from);
    g.gain.exponentialRampToValueAtTime(peak, to - 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, to + 0.14);
    s.connect(f).connect(g);
    g.connect(gain(0.4, reverbSend));
    s.start(from);
    s.stop(to + 0.2);
  };

  const blip = (t: number, freq: number, peak: number, release: number, type: OscillatorType = "sine") => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = gain(0, sfx);
    env(g, t, peak, 0.002, release);
    o.connect(g);
    o.start(t);
    o.stop(t + release + 0.05);
  };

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

  const bell = (t: number, base: number, peak: number) => {
    const partials: [number, number][] = [[1, 1], [2, 0.45], [3.01, 0.25], [4.2, 0.14], [5.43, 0.08]];
    for (const [ratio, level] of partials) {
      const o = ctx.createOscillator();
      o.frequency.value = base * ratio;
      const g = gain(0, sfx);
      env(g, t, peak * level, 0.003, 1.6 / ratio + 0.4);
      g.connect(gain(0.8, reverbSend));
      o.connect(g);
      o.start(t);
      o.stop(t + 2.2);
    }
  };

  const impact = (t: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.9);
    const g = gain(0, sfx);
    env(g, t, 0.75, 0.004, 1.3);
    o.connect(g);
    o.start(t);
    o.stop(t + 1.4);
    noiseHit(t, "highpass", 3200, 0.5, 0.22, 1.7, sfx, 0.5);
  };

  // ---------- arrangement ----------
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

  const beats = Math.floor(total / BEAT);
  for (let k = 0; k < beats; k++) {
    const t = k * BEAT;
    if (!drumsOn(t)) continue;
    at(t, () => kick(t));
    if (k % 2 === 1) at(t, () => clap(t));
    at(t + BEAT / 2, () => hat(t + BEAT / 2, 1));
    at(t + BEAT * 0.75, () => hat(t + BEAT * 0.75, 0.45));
  }

  const bars = Math.ceil(total / BAR);
  for (let b = 0; b < bars; b++) {
    const t = b * BAR;
    const chord = PROG[b % 4];
    const i = sceneAt(t);
    const intro = i === 0;
    const end = Math.min(total, t + BAR);
    // The intro filter opens up across both of its bars.
    const cutoff: [number, number] = intro ? [b === 0 ? 350 : 900, b === 0 ? 900 : 2200] : [1400, 1700];
    at(t, () => pad(t, chord.pad, end - t, cutoff, intro ? 0.05 : 0.04));
    if (!intro) {
      for (let e = 0; e < 8; e++) {
        const bt = t + e * (BEAT / 2);
        if (bt >= total - 0.3) break;
        at(bt, () => bass(bt, chord.root, BEAT / 2 - 0.03));
      }
    }
    for (let e = 0; e < 8; e++) {
      const bt = t + e * (BEAT / 2);
      if (bt >= total - 0.6) break;
      const note = chord.arp[ARP_STEPS[e]];
      at(bt, () => pluck(bt, note, intro ? 0.6 : 1));
    }
  }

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

  // Create each window's nodes when the render reaches it. 0.6 s is a whole
  // number of 128-frame render quanta at 48 kHz, so suspends land exactly.
  const WIN = 0.6;
  events.sort((x, y) => x.t - y.t);
  let next = 0;
  const runUntil = (end: number) => {
    while (next < events.length && events[next].t < end) events[next++].run();
  };
  runUntil(WIN);
  for (let k = 1; k * WIN < total; k++) {
    const t = k * WIN;
    ctx.suspend(t).then(() => {
      runUntil(t + WIN);
      ctx.resume();
    });
  }

  const out = await ctx.startRendering();
  normalize(out, 0.89); // peak at about -1 dBFS
  return out;
}

function noiseBuffer(ctx: BaseAudioContext) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function impulse(ctx: BaseAudioContext, seconds: number) {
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
