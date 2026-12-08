"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildScenes, drawFrame, H, loadFonts, loadImage, W, type Assets } from "@/lib/scenes";
import type { Wrap } from "@/lib/wrap";

type Props = {
  wrap: Wrap;
  avatarSrc: string | null;
  sceneMs?: number;
  loop?: boolean;
  className?: string;
};

export default function StoryPlayer({ wrap, avatarSrc, sceneMs = 6000, loop = false, className = "" }: Props) {
  const scenes = useMemo(() => buildScenes(wrap), [wrap]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  const state = useRef({ index: 0, elapsed: 0, paused: false, last: 0 });
  const assets = useRef<Assets>({ avatar: null });
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);
  const [ended, setEnded] = useState(false);

  // Fonts and avatar first, so the first frame is already right.
  useEffect(() => {
    let alive = true;
    Promise.all([loadFonts(), avatarSrc ? loadImage(avatarSrc) : Promise.resolve(null)]).then(([, img]) => {
      if (!alive) return;
      assets.current.avatar = img;
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [avatarSrc]);

  const go = useCallback(
    (i: number) => {
      const s = state.current;
      s.index = Math.max(0, Math.min(scenes.length - 1, i));
      s.elapsed = 0;
      setIndex(s.index);
      setEnded(false);
    },
    [scenes.length],
  );

  useEffect(() => {
    if (!ready) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const frame = (now: number) => {
      const s = state.current;
      const dt = s.last ? Math.min(100, now - s.last) : 0;
      s.last = now;
      if (!s.paused) s.elapsed += dt;
      let t = s.elapsed / sceneMs;
      if (t >= 1) {
        if (s.index < scenes.length - 1) {
          s.index++;
          s.elapsed = 0;
          t = 0;
          setIndex(s.index);
        } else if (loop) {
          s.index = 0;
          s.elapsed = 0;
          t = 0;
          setIndex(0);
        } else {
          t = 1;
          setEnded(true);
        }
      }
      const k = canvas.width / W;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      drawFrame(ctx, scenes, s.index, Math.min(1, t), wrap, assets.current);
      barsRef.current?.style.setProperty("--p", String(Math.min(1, t)));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [ready, scenes, wrap, sceneMs, loop]);

  const setPause = (p: boolean) => {
    state.current.paused = p;
    setPaused(p);
  };

  // Tap left third = back, elsewhere = forward, hold = pause.
  const hold = useRef<{ at: number; timer: number | null }>({ at: 0, timer: null });
  const onDown = () => {
    hold.current.at = performance.now();
    hold.current.timer = window.setTimeout(() => setPause(true), 220);
  };
  const onUp = (e: React.PointerEvent) => {
    if (hold.current.timer) clearTimeout(hold.current.timer);
    const held = performance.now() - hold.current.at;
    if (held >= 220) {
      setPause(false);
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - rect.left < rect.width / 3) go(state.current.index - 1);
    else go(state.current.index + 1);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") go(state.current.index + 1);
    else if (e.key === "ArrowLeft") go(state.current.index - 1);
    else if (e.key === " ") {
      e.preventDefault();
      setPause(!state.current.paused);
    } else return;
  };

  return (
    <div
      className={`relative overflow-hidden rounded-[28px] bg-[#0A0B10] shadow-2xl shadow-black/50 ring-1 ring-white/10 outline-none focus-visible:ring-2 focus-visible:ring-lime-300 ${className}`}
      style={{ aspectRatio: `${W} / ${H}` }}
      tabIndex={0}
      role="region"
      aria-roledescription="story"
      aria-label={`${wrap.login}'s ${wrap.year}: ${scenes[index].label}, card ${index + 1} of ${scenes.length}`}
      onKeyDown={onKey}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {!ready && <div className="absolute inset-0 animate-pulse bg-white/[0.03]" />}

      <div ref={barsRef} className="pointer-events-none absolute inset-x-4 top-3 flex gap-1.5" style={{ ["--p" as string]: 0 }}>
        {scenes.map((s, i) => (
          <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-white"
              style={{ width: i < index ? "100%" : i > index ? "0%" : "calc(var(--p) * 100%)" }}
            />
          </div>
        ))}
      </div>

      <div
        className="absolute inset-0 cursor-pointer select-none"
        style={{ touchAction: "manipulation" }}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerLeave={() => {
          if (hold.current.timer) clearTimeout(hold.current.timer);
          if (hold.current.at && performance.now() - hold.current.at >= 220) setPause(false);
          hold.current.at = 0;
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      <div className="absolute bottom-[3.2%] left-1/2 flex -translate-x-1/2 gap-2">
        {ended ? (
          <button
            type="button"
            onClick={() => go(0)}
            className="flex h-10 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold text-white backdrop-blur hover:bg-white/25"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 4v5h5" />
            </svg>
            Replay
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setPause(!paused)}
            aria-label={paused ? "Play" : "Pause"}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25"
          >
            {paused ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="5" y="4" width="5" height="16" rx="1.5" />
                <rect x="14" y="4" width="5" height="16" rx="1.5" />
              </svg>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
