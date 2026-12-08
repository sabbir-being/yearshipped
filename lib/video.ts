// Makes the story video in the visitor's own browser. No server, no cost.
// Path 1: WebCodecs + mp4-muxer, faster than real time, real MP4.
// Path 2 (older browsers): record the canvas in real time as WebM.

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { buildScenes, drawFrame, H, W, type Assets } from "./scenes";
import type { Wrap } from "./wrap";

const FPS = 30;
const SCENE_SECONDS = 3.6;
const OUTRO_SECONDS = 4.5;

export type VideoResult = { blob: Blob; ext: "mp4" | "webm" };

function timeline(w: Wrap) {
  const scenes = buildScenes(w);
  const frames: { index: number; t: number }[] = [];
  scenes.forEach((s, index) => {
    const n = Math.round((s.id === "outro" ? OUTRO_SECONDS : SCENE_SECONDS) * FPS);
    for (let f = 0; f < n; f++) frames.push({ index, t: f / (n - 1) });
  });
  return { scenes, frames };
}

export async function makeVideo(w: Wrap, assets: Assets, onProgress: (p: number) => void): Promise<VideoResult> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const { scenes, frames } = timeline(w);

  if ("VideoEncoder" in window) {
    const codec = "avc1.640028";
    const support = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 4_500_000, framerate: FPS });
    if (support.supported) return encodeMp4(ctx, canvas, scenes, frames, w, assets, codec, onProgress);
  }
  return recordWebm(ctx, canvas, scenes, frames, w, assets, onProgress);
}

async function encodeMp4(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  scenes: ReturnType<typeof buildScenes>,
  frames: { index: number; t: number }[],
  w: Wrap,
  assets: Assets,
  codec: string,
  onProgress: (p: number) => void,
): Promise<VideoResult> {
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: W, height: H, frameRate: FPS },
    fastStart: "in-memory",
  });
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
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
    // Keep the encoder queue short and let the page breathe.
    if (encoder.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
    if (i % 10 === 0) {
      onProgress(i / frames.length);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  await encoder.flush();
  if (failure) throw failure;
  encoder.close();
  muxer.finalize();
  onProgress(1);
  return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), ext: "mp4" };
}

async function recordWebm(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  scenes: ReturnType<typeof buildScenes>,
  frames: { index: number; t: number }[],
  w: Wrap,
  assets: Assets,
  onProgress: (p: number) => void,
): Promise<VideoResult> {
  const stream = canvas.captureStream(FPS);
  const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error("This browser can't make videos. Try Chrome, Edge or Safari.");
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_500_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const i = Math.min(frames.length - 1, Math.floor(((performance.now() - start) / 1000) * FPS));
      drawFrame(ctx, scenes, frames[i].index, frames[i].t, w, assets);
      onProgress(i / frames.length);
      if (i >= frames.length - 1) return resolve();
      requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop();
  await done;
  onProgress(1);
  return { blob: new Blob(chunks, { type: "video/webm" }), ext: "webm" };
}
