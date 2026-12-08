// Makes the story video in the visitor's own browser. No server, no cost.
//
// Paths, best first:
//   1. WebCodecs video + WebCodecs audio, muxed to MP4. Faster than real time.
//   2. No audio encoder (iPhones before iOS 26): record the canvas and the
//      soundtrack together in real time with MediaRecorder. Slower, has sound.
//   3. Neither can carry sound: a silent WebCodecs MP4, and we SAY so.

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { renderSoundtrack, type Cue } from "./audio";
import { backdrop, buildScenes, drawFrame, H, rr, W, type Assets, type Scene } from "./scenes";
import type { Wrap } from "./wrap";

const FPS = 30;
const SCENE_SECONDS = 3.6; // two bars of the soundtrack
const OUTRO_SECONDS = 4.5;
const SAMPLE_RATE = 48000;
const VIDEO_CODEC = "avc1.640028";

export type Sound = "aac" | "opus" | "recorded" | "none";
export type VideoResult = { blob: Blob; ext: "mp4" | "webm"; sound: Sound; path: "webcodecs" | "recorder" };
export type Progress = (p: number, note?: string) => void;
export type VideoFormat = "vertical" | "square";
type Paint = (index: number, t: number) => void;

type Frames = { index: number; t: number }[];
type Timeline = { scenes: Scene[]; frames: Frames; cues: Cue[] };

function timeline(w: Wrap, maxScenes = Infinity): Timeline {
  const scenes = buildScenes(w).slice(0, maxScenes);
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

/**
 * `unlocked` is an AudioContext created inside the click handler. iOS only
 * lets audio run in a context started by a tap, and by the time this function
 * has awaited anything the tap no longer counts. Only the recorder path uses it.
 */
export async function makeVideo(w: Wrap, assets: Assets, onProgress: Progress, unlocked?: AudioContext, format: VideoFormat = "vertical"): Promise<VideoResult> {
  return produce(timeline(w), w, assets, onProgress, unlocked, format);
}

/** A two-card clip (about 7 s), for the sound test page. */
export async function makeTestClip(w: Wrap, assets: Assets, onProgress: Progress, unlocked?: AudioContext, format: VideoFormat = "vertical"): Promise<VideoResult> {
  return produce(timeline(w, 2), w, assets, onProgress, unlocked, format);
}

/** What this browser can do. Shown on the sound test page. */
export async function capabilities() {
  const out: Record<string, string | boolean> = {
    VideoEncoder: "VideoEncoder" in window,
    AudioEncoder: "AudioEncoder" in window,
    MediaRecorder: "MediaRecorder" in window,
    "canvas.captureStream": typeof HTMLCanvasElement.prototype.captureStream === "function",
    OfflineAudioContext: "OfflineAudioContext" in window,
  };
  if ("VideoEncoder" in window) {
    out["H.264 encode"] = !!(await VideoEncoder.isConfigSupported({ codec: VIDEO_CODEC, width: W, height: H, bitrate: 4_500_000, framerate: FPS }).catch(() => null))?.supported;
  }
  const a = await pickAudio();
  out["audio encoder"] = a ? a.mux : "none";
  out["recorder format"] = recorderType(true) ?? "none";
  return out;
}

/**
 * The frame painter. Vertical draws the story as is. Square draws the story
 * card, then sets it in the middle of a square filled with that card's own
 * background, so nine tall layouts don't have to be redesigned for 1:1.
 */
function painter(tl: Timeline, w: Wrap, assets: Assets, format: VideoFormat) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false })!;
  if (format === "vertical") {
    canvas.width = W;
    canvas.height = H;
    return { canvas, ctx, paint: ((i, t) => drawFrame(ctx, tl.scenes, i, t, w, assets)) as Paint };
  }
  const S = 1080;
  canvas.width = S;
  canvas.height = S;
  const story = document.createElement("canvas");
  story.width = W;
  story.height = H;
  const sctx = story.getContext("2d", { alpha: false })!;
  const m = 44;
  const h = S - 2 * m;
  const sw = (h * W) / H;
  const x = (S - sw) / 2;
  const paint: Paint = (i, t) => {
    drawFrame(sctx, tl.scenes, i, t, w, assets);
    ctx.save();
    backdrop(ctx, tl.scenes[i], t, i + 3); // same colours as the card, offset dots
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 0, S, S);
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 48;
    ctx.shadowOffsetY = 16;
    rr(ctx, x, m, sw, h, 30);
    ctx.fillStyle = tl.scenes[i].bg;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.clip();
    ctx.drawImage(story, x, m, sw, h);
    ctx.restore();
  };
  return { canvas, ctx, paint };
}

async function produce(tl: Timeline, w: Wrap, assets: Assets, onProgress: Progress, unlocked?: AudioContext, format: VideoFormat = "vertical"): Promise<VideoResult> {
  const { canvas, ctx, paint } = painter(tl, w, assets, format);
  const dims = { width: canvas.width, height: canvas.height };

  // The soundtrack renders on the audio thread while the frames encode.
  const audioPromise = renderSoundtrack(tl.cues, SAMPLE_RATE).catch((e) => {
    console.warn("soundtrack failed", e);
    return null;
  });

  const videoOk =
    "VideoEncoder" in window &&
    !!(await VideoEncoder.isConfigSupported({ codec: VIDEO_CODEC, ...dims, bitrate: 4_500_000, framerate: FPS }).catch(() => null))?.supported;
  const audioCodec = await pickAudio();

  if (videoOk && audioCodec) return encodeMp4(ctx, canvas, tl, paint, audioPromise, audioCodec, onProgress);

  // No way to encode audio: record in real time if the recorder can carry it.
  const audio = await audioPromise;
  if (audio && recorderType(true)) return record(ctx, canvas, tl, paint, audio, onProgress, unlocked);
  if (videoOk) return encodeMp4(ctx, canvas, tl, paint, Promise.resolve(null), null, onProgress);
  return record(ctx, canvas, tl, paint, null, onProgress, unlocked);
}

type AudioPick = { mux: "aac" | "opus"; config: AudioEncoderConfig };

/** AAC where the browser can encode it, else Opus (also valid inside MP4). */
async function pickAudio(): Promise<AudioPick | null> {
  if (!("AudioEncoder" in window)) return null;
  const options = [
    { codec: "mp4a.40.2", mux: "aac" as const },
    { codec: "opus", mux: "opus" as const },
  ];
  for (const o of options) {
    const config = { codec: o.codec, sampleRate: SAMPLE_RATE, numberOfChannels: 2, bitrate: 160_000 };
    try {
      if ((await AudioEncoder.isConfigSupported(config)).supported) return { mux: o.mux, config };
    } catch {
      // try the next one
    }
  }
  return null;
}

// AAC-LC, 48 kHz, stereo: the 2-byte AudioSpecificConfig, written by us.
// Safari's AudioEncoder has been reported to emit a wrong one, and players then
// silently drop the audio track. Object type 2, frequency index 3, 2 channels.
const AAC_LC_48K_STEREO = new Uint8Array([0x11, 0x90]);

async function encodeMp4(
  _ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  tl: Timeline,
  paint: Paint,
  audioPromise: Promise<AudioBuffer | null>,
  a: AudioPick | null,
  onProgress: Progress,
): Promise<VideoResult> {
  const { frames } = tl;
  const VW = canvas.width;
  const VH = canvas.height;
  let failure: unknown = null;

  // 1. Video. Chunks are held until the soundtrack is ready, because the
  //    muxer has to know up front whether there is an audio track.
  const videoChunks: [EncodedVideoChunk, EncodedVideoChunkMetadata | undefined][] = [];
  const encoder = new VideoEncoder({
    output: (chunk, meta) => videoChunks.push([chunk, meta]),
    error: (e) => (failure = e),
  });
  encoder.configure({ codec: VIDEO_CODEC, width: VW, height: VH, bitrate: 4_500_000, framerate: FPS });

  for (let i = 0; i < frames.length; i++) {
    if (failure) throw failure;
    const { index, t } = frames[i];
    paint(index, t);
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
  const audio = a ? await audioPromise : null;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: VW, height: VH, frameRate: FPS },
    ...(a && audio ? { audio: { codec: a.mux, numberOfChannels: 2, sampleRate: SAMPLE_RATE } } : {}),
    fastStart: "in-memory",
  });

  let audioChunks = 0;
  if (a && audio) {
    const enc = new AudioEncoder({
      output: (chunk, meta) => {
        audioChunks++;
        // For AAC, always hand the muxer a known-good decoder config.
        const fixed: EncodedAudioChunkMetadata =
          a.mux === "aac"
            ? { decoderConfig: { codec: "mp4a.40.2", sampleRate: SAMPLE_RATE, numberOfChannels: 2, description: AAC_LC_48K_STEREO } }
            : (meta ?? {});
        muxer.addAudioChunk(chunk, fixed);
      },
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
  return {
    blob: new Blob([muxer.target.buffer], { type: "video/mp4" }),
    ext: "mp4",
    sound: a && audioChunks > 0 ? a.mux : "none",
    path: "webcodecs",
  };
}

function recorderType(withAudio: boolean) {
  if (typeof MediaRecorder === "undefined") return null;
  const types = withAudio
    ? ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

async function record(
  _ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  tl: Timeline,
  paint: Paint,
  audio: AudioBuffer | null,
  onProgress: Progress,
  unlocked?: AudioContext,
): Promise<VideoResult> {
  const { frames } = tl;
  const type = recorderType(!!audio);
  if (!type) throw new Error("This browser can't make videos. Try Chrome, Edge or Safari.");
  const stream = canvas.captureStream(FPS);

  // Play the soundtrack into the recording (not the speakers) in real time.
  let player: { ac: AudioContext; src: AudioBufferSourceNode; own: boolean } | null = null;
  if (audio) {
    const own = !unlocked;
    const ac = unlocked ?? new AudioContext();
    const dest = ac.createMediaStreamDestination();
    const src = ac.createBufferSource();
    src.buffer = audio; // resampled by the context if its rate differs
    src.connect(dest);
    for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
    player = { ac, src, own };
    // resume() never settles if the browser refuses to start audio (no tap),
    // so give it a second rather than hang the whole video.
    await Promise.race([ac.resume().catch(() => null), new Promise((r) => setTimeout(r, 1000))]);
  }

  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_500_000, audioBitsPerSecond: 160_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));

  rec.start(250);
  player?.src.start();
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const step = () => {
      const i = Math.min(frames.length - 1, Math.floor(((performance.now() - start) / 1000) * FPS));
      paint(frames[i].index, frames[i].t);
      onProgress(i / frames.length, "Recording in real time. Keep this page open.");
      if (i >= frames.length - 1) return resolve();
      requestAnimationFrame(step);
    };
    step();
  });
  rec.stop();
  await done;
  if (player?.own) await player.ac.close();
  onProgress(1);
  const mp4 = type.startsWith("video/mp4");
  return {
    blob: new Blob(chunks, { type: mp4 ? "video/mp4" : "video/webm" }),
    ext: mp4 ? "mp4" : "webm",
    sound: audio && player?.ac.state === "running" ? "recorded" : "none",
    path: "recorder",
  };
}
