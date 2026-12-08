"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildScenes, drawFrame, H, loadFonts, loadImage, W, type Assets } from "@/lib/scenes";
import { track } from "@/lib/track";
import type { Wrap } from "@/lib/wrap";

type Props = {
  wrap: Wrap;
  avatarSrc: string | null;
  sceneMs?: number;
  loop?: boolean;
  /** Play the soundtrack along with the cards (profile page only). */
  music?: boolean;
  className?: string;
};

type MusicState = "none" | "loading" | "blocked" | "playing" | "off";
const PREF = "ys-music";

export default function StoryPlayer({ wrap, avatarSrc, sceneMs = 6000, loop = false, music = false, className = "" }: Props) {
  const scenes = useMemo(() => buildScenes(wrap), [wrap]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  const state = useRef({ index: 0, elapsed: 0, paused: false, last: 0 });
  const assets = useRef<Assets>({ avatar: null });
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);
  const [ended, setEnded] = useState(false);

  // ---------- music ----------
  // The soundtrack is laid out on the same cards, so while it plays, the
  // cards follow the music's clock and the two can never drift apart.
  const sec = sceneMs / 1000;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const m = useRef({ want: false, src: "", silent: "", unlocked: false, pending: false, counted: false });
  const [musicState, setMusicState] = useState<MusicState>(music ? "loading" : "none");
  const musicLive = useRef(false); // the cards follow the audio clock

  const position = () => state.current.index * sec + state.current.elapsed / 1000;

  const startAudio = useCallback(() => {
    const a = audioRef.current;
    if (!a || !m.current.src) return;
    if (a.src !== m.current.src) a.src = m.current.src;
    const seek = () => {
      a.currentTime = Math.min(position(), Math.max(0, scenes.length * sec - 0.05));
    };
    if (a.readyState >= 1) seek();
    else a.addEventListener("loadedmetadata", seek, { once: true });
    if (state.current.paused) return;
    a.play()
      .then(() => {
        if (!musicLive.current && !m.current.counted) {
          m.current.counted = true;
          track("music_on");
        }
        musicLive.current = true;
        m.current.unlocked = true;
        setMusicState("playing");
      })
      .catch(() => {
        musicLive.current = false;
        setMusicState("blocked");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenes.length, sec]);

  // Called from inside a tap or key press: the only moment iOS allows sound.
  const unlockAndPlay = useCallback(() => {
    const a = audioRef.current;
    if (!a || !m.current.want) return;
    if (m.current.src) return startAudio();
    // Soundtrack still rendering: play silence now to unlock the element,
    // then start the music the moment it is ready.
    m.current.pending = true;
    a.src = m.current.silent;
    a.play()
      .then(() => (m.current.unlocked = true))
      .catch(() => null);
  }, [startAudio]);

  useEffect(() => {
    if (!music) return;
    let alive = true;
    const a = new Audio();
    a.preload = "auto";
    a.setAttribute("playsinline", "");
    a.volume = 0.8;
    audioRef.current = a;
    m.current.want = localStorage.getItem(PREF) !== "off";
    if (!m.current.want) setMusicState("off");

    let url = "";
    (async () => {
      const [{ renderSoundtrack }, { wavBlob, silentWav }] = await Promise.all([import("@/lib/audio"), import("@/lib/wav")]);
      m.current.silent = URL.createObjectURL(silentWav());
      const cues = scenes.map((s, i) => ({ id: s.id, start: i * sec, dur: sec }));
      // 32 kHz keeps the WAV small (about 8 MB for nine cards) and is plenty for this mix.
      const buf = await renderSoundtrack(cues, 32000);
      if (!alive) return;
      url = URL.createObjectURL(wavBlob(buf));
      m.current.src = url;
      if (!m.current.want) return;
      setMusicState("blocked");
      // Autoplay where the browser allows it (e.g. the visitor typed their
      // username on our home page); otherwise the first tap starts it.
      startAudio();
    })().catch((e) => {
      console.warn("page music unavailable", e);
      if (alive) setMusicState("none");
    });

    a.addEventListener("ended", () => {
      musicLive.current = false;
    });

    return () => {
      alive = false;
      a.pause();
      musicLive.current = false;
      if (url) URL.revokeObjectURL(url);
      if (m.current.silent) URL.revokeObjectURL(m.current.silent);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [music, scenes, sec]);

  // When the music is ready and a tap already unlocked the element, start it.
  useEffect(() => {
    if (musicState === "blocked" && m.current.pending && m.current.unlocked) {
      m.current.pending = false;
      startAudio();
    }
  }, [musicState, startAudio]);

  // Any tap or key on the page counts as permission to start the music.
  useEffect(() => {
    if (!music) return;
    const onGesture = (e: Event) => {
      // The speaker button handles itself; starting here would undo its tap.
      if ((e.target as Element | null)?.closest?.("[data-music-toggle]")) return;
      if (m.current.want && !musicLive.current) unlockAndPlay();
    };
    document.addEventListener("pointerdown", onGesture, true);
    document.addEventListener("keydown", onGesture, true);
    return () => {
      document.removeEventListener("pointerdown", onGesture, true);
      document.removeEventListener("keydown", onGesture, true);
    };
  }, [music, unlockAndPlay]);

  const toggleMusic = () => {
    const a = audioRef.current;
    if (!a) return;
    if (m.current.want) {
      m.current.want = false;
      localStorage.setItem(PREF, "off");
      track("music_off");
      a.pause();
      musicLive.current = false;
      setMusicState("off");
    } else {
      m.current.want = true;
      localStorage.removeItem(PREF);
      if (!m.current.src) setMusicState("loading");
      unlockAndPlay();
    }
  };

  // ---------- cards ----------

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
      const a = audioRef.current;
      if (a && m.current.want && m.current.src) {
        a.currentTime = s.index * sec;
        if (a.paused && !s.paused && m.current.unlocked) startAudio();
      }
    },
    [scenes.length, sec, startAudio],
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
      const a = audioRef.current;
      let t: number;

      if (musicLive.current && a && !a.paused) {
        // Follow the music.
        const T = a.currentTime;
        const i = Math.min(scenes.length - 1, Math.floor(T / sec));
        if (i !== s.index) {
          s.index = i;
          setIndex(i);
        }
        s.elapsed = (T - i * sec) * 1000;
        t = Math.min(1, s.elapsed / sceneMs);
      } else {
        if (!s.paused) s.elapsed += dt;
        t = s.elapsed / sceneMs;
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
          }
        }
      }
      if (!loop && s.index === scenes.length - 1 && t >= 1) setEnded(true);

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
  }, [ready, scenes, wrap, sceneMs, sec, loop]);

  const setPause = (p: boolean) => {
    state.current.paused = p;
    setPaused(p);
    const a = audioRef.current;
    if (!a || !m.current.want || !m.current.src) return;
    if (p) {
      musicLive.current = false;
      a.pause();
    } else if (m.current.unlocked) startAudio();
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

  const controlBtn = "flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25";
  const soundOn = musicState === "playing";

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

      {musicState === "blocked" && (
        <div className="pointer-events-none absolute bottom-[10.5%] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/45 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur">
          <SpeakerIcon on />
          Tap for sound
        </div>
      )}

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
          <button type="button" onClick={() => setPause(!paused)} aria-label={paused ? "Play" : "Pause"} className={controlBtn}>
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
        {musicState !== "none" && (
          <button
            type="button"
            onClick={toggleMusic}
            data-music-toggle=""
            aria-label={soundOn ? "Turn music off" : "Turn music on"}
            aria-pressed={soundOn}
            className={`${controlBtn} ${musicState === "loading" ? "opacity-60" : ""}`}
          >
            <SpeakerIcon on={soundOn} />
          </button>
        )}
      </div>
    </div>
  );
}

function SpeakerIcon({ on }: { on?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      {on ? (
        <>
          <path d="M15.5 9a4 4 0 0 1 0 6" />
          <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" />
        </>
      ) : (
        <>
          <path d="m16 9.5 5 5" />
          <path d="m21 9.5-5 5" />
        </>
      )}
    </svg>
  );
}
