// Makes the story video in the visitor's own browser. No server, no cost.
// Path 1: WebCodecs + mp4-muxer, faster than real time, real MP4.
// Path 2 (older browsers): record the canvas in real time as WebM.
// Both carry the soundtrack from ./audio, timed to the same scene cues.

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { renderSoundtrack, type Cue } from "./audio";
import { buildScenes, drawFrame, H, W, type Assets } from "./scenes";
import type { Wrap } from "./wrap";

const FPS = 30;
const SCENE_SECONDS = 3.6; // two bars of the soundtrack
const OUTRO_SECONDS = 4.5;
const SAMPLE_RATE = 48000;

export type VideoResult = { blob: Blob; ext: "mp4" | "webm" };

type Frames = { index: number; t: number }[];

function timeline(w: Wrap) {
  const scenes = buildScenes(w);
  const frames: Frames = [];
  const cues: Cue[] = [];
  scenes.forEach((s, index) => {
    const n = Math.round((s.id === "outro" ? OUTRO_SECONDS : SCENE_SECONDS) * FPS);
    cues.push({ id: s.id, start: frames.length / FPS, dur: n / FPS });
    for (let f = 0; f < n; f++) frames.push({ index, t: f / (n - 1) });
  });
  return { scenes, frames, cues };
}

// Yield to the page. Not setTimeout: background tabs clamp timers to one a
// second, which made a video take minutes if the visitor switched tabs.
const channel = typeof MessageChannel !== "undefined" ? new MessageChannel() : null;
const tick = () =>
  new Promise<void>((r) => {
    if (!channel) return setTimeout(r, 0);
    channel.port1.onmessage = () => r();
    channel.port2.postMessage(0);
  });

export async function makeVideo(w: Wrap, assets: Assets, onProgress: (p: number) => void): Promise<VideoResult> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const { scenes, frames, cues } = timeline(w);

  // The soundtrack renders on the audio thread while the frames encode.
  // A video without sound beats no video, so an audio failure is not fatal.
  const audio = renderSoundtrack(cues, SAMPLE_RATE).catch((e) => {
    console.warn("soundtrack failed, making a silent video", e);
    return null;
  });

  if ("VideoEncoder" in window) {
    const codec = "avc1.640028";
    const support = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 4_500_000, framerate: FPS });
    if (support.supported) return encodeMp4(ctx, canvas, scenes, frames, w, assets, codec, audio, onProgress);
  }
  return recordWebm(ctx, canvas, scenes, frames, w, assets, await audio, onProgress);
}

/** AAC where the browser can encode it, else Opus (also valid inside MP4). */
async function pickAudio() {
  if (!("AudioEncoder" in window)) return null;
  const options = [
    { codec: "mp4a.40.2", mux: "aac" as const },
    { codec: "opus", mux: "opus" as const },
  ];
  for (const o of options) {
    const config = { codec: o.codec, sampleRate: SAMPLE_RATE, numberOfChannels: 2, bitrate: 160_000 };
    try {
      if ((await AudioEncoder.isConfigSupported(config)).supported) return { ...o, config };
    } catch {
      // try the next one
    }
  }
  return null;
}

async function encodeMp4(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  scenes: ReturnType<typeof buildScenes>,
  frames: Frames,
  w: Wrap,
  assets: Assets,
  codec: string,
  audioPromise: Promise<AudioBuffer | null>,
  onProgress: (p: number) => void,
): Promise<VideoResult> {
  let failure: unknown = null;

  // 1. Video. Chunks are held until the soundtrack is ready, because the
  //    muxer has to know up front whether there is an audio track.
  const videoChunks: [EncodedVideoChunk, EncodedVideoChunkMetadata | undefined][] = [];
  const encoder = new VideoEncoder({
    output: (chunk, meta) => videoChunks.push([chunk, meta]),
    error: (e) => (failure = e),
  });
  encoder.configure({ codec, width: W, height: H, bitrate: 4_500_000, framerate: FPS });

  for (let i = 0; i < frames.length; i++) {
    if (failure) throw failure;
    const { index, t } = frames[i];
    drawFrame(ctx, scenes, index, t, w, assets);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    encoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
    frame.close();
    // Wait for the encoder whenever it falls behind. Drawing is far faster
    // than encoding (Edge encodes ~70 fps at this size), so without this the
    // frames pile up in memory and the progress bar lies.
    while (encoder.encodeQueueSize > 4) {
      if ("ondequeue" in encoder) await new Promise((r) => encoder.addEventListener("dequeue", r, { once: true }));
      else await tick();
    }
    if (i % 10 === 0) {
      onProgress(0.92 * (i / frames.length));
      await tick();
    }
  }
  await encoder.flush();
  if (failure) throw failure;
  encoder.close();

  // 2. Audio.
  const audio = await audioPromise;
  const a = audio ? await pickAudio() : null;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: W, height: H, frameRate: FPS },
    ...(a ? { audio: { codec: a.mux, numberOfChannels: 2, sampleRate: SAMPLE_RATE } } : {}),
    fastStart: "in-memory",
  });

  if (a && audio) {
    const enc = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (e) => (failure = e),
    });
    enc.configure(a.config);
    const L = audio.getChannelData(0);
    const R = audio.getChannelData(1);
    const step = 4800; // 0.1 s
    for (let i = 0; i < audio.length; i += step) {
      const n = Math.min(step, audio.length - i);
      const data = new Float32Array(n * 2);
      data.set(L.subarray(i, i + n), 0);
      data.set(R.subarray(i, i + n), n);
      const ad = new AudioData({
        format: "f32-planar",
        sampleRate: SAMPLE_RATE,
        numberOfFrames: n,
        numberOfChannels: 2,
        timestamp: Math.round((i / SAMPLE_RATE) * 1e6),
        data,
      });
      enc.encode(ad);
      ad.close();
    }
    await enc.flush();
    enc.close();
    if (failure) throw failure;
  }
  onProgress(0.97);

  for (const [chunk, meta] of videoChunks) muxer.addVideoChunk(chunk, meta);
  muxer.finalize();
  onProgress(1);
  return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), ext: "mp4" };
}

async function recordWebm(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  scenes: ReturnType<typeof buildScenes>,
  frames: Frames,
  w: Wrap,
  assets: Assets,
  audio: AudioBuffer | null,
  onProgress: (p: number) => void,
): Promise<VideoResult> {
  const stream = canvas.captureStream(FPS);

  // Play the soundtrack into the recording (not the speakers) in real time.
  let player: { ac: AudioContext; src: AudioBufferSourceNode } | null = null;
  if (audio) {
    const ac = new AudioContext({ sampleRate: SAMPLE_RATE });
    const dest = ac.createMediaStreamDestination();
    const src = ac.createBufferSource();
    src.buffer = audio;
    src.connect(dest);
    for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
    player = { ac, src };
  }

  const types = audio
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const type = types.find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error("This browser can't make videos. Try Chrome, Edge or Safari.");
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_500_000, audioBitsPerSecond: 160_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));

  if (player) await player.ac.resume();
  rec.start(250);
  player?.src.start();
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const step = () => {
      const i = Math.min(frames.length - 1, Math.floor(((performance.now() - start) / 1000) * FPS));
      drawFrame(ctx, scenes, frames[i].index, frames[i].t, w, assets);
      onProgress(0.05 + 0.95 * (i / frames.length));
      if (i >= frames.length - 1) return resolve();
      requestAnimationFrame(step);
    };
    step();
  });
  rec.stop();
  await done;
  await player?.ac.close();
  onProgress(1);
  return { blob: new Blob(chunks, { type: "video/webm" }), ext: "webm" };
}
