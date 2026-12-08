"use client";

import { useEffect, useRef, useState } from "react";
import { cardFileName, drawCard, SIZES, STYLES, THEMES, type CardSize, type CardStyle, type CardTheme } from "@/lib/cards";
import { loadFonts, loadImage } from "@/lib/scenes";
import type { VideoFormat } from "@/lib/video";
import type { Wrap } from "@/lib/wrap";
import { track } from "@/lib/track";
import { IconCheck, IconDownload, IconLink, IconLinkedIn, IconVideo, IconX } from "./icons";

type Props = { wrap: Wrap; avatarSrc: string; pageUrl: string };

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** On phones, the share sheet beats a download that lands in a files app. */
async function deliver(blob: Blob, name: string, forceShare = false) {
  const file = new File([blob], name, { type: blob.type });
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if ((coarse || forceShare) && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  save(blob, name);
}

const label = "mb-2 block text-xs font-semibold uppercase tracking-wider text-white/45";
const seg = (on: boolean) =>
  `rounded-xl px-3.5 py-2 text-sm font-semibold transition ${on ? "bg-white text-[#0A0B10]" : "border border-white/10 text-white/70 hover:border-white/30 hover:text-white"}`;

export default function ShareActions({ wrap, avatarSrc, pageUrl }: Props) {
  const [style, setStyle] = useState<CardStyle>("summary");
  const [theme, setTheme] = useState<CardTheme>("ink");
  const [size, setSize] = useState<CardSize>("story");
  const [format, setFormat] = useState<VideoFormat>("vertical");
  const [video, setVideo] = useState<{ state: "idle" | "working" | "done" | "error"; p: number; msg?: string; note?: string }>({ state: "idle", p: 0 });
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const avatar = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false);
  const base = `yearshipped-${wrap.login}-${wrap.year}`;
  const shareText = `Here's what I shipped in ${wrap.year}: ${wrap.total.toLocaleString("en-US")} contributions.`;

  useEffect(() => {
    Promise.all([loadImage(avatarSrc), loadFonts()]).then(([img]) => {
      avatar.current = img;
      setReady(true);
    });
    setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] }));
  }, [avatarSrc]);

  // The preview IS the full-size image, scaled down by CSS: what you see is what you save.
  useEffect(() => {
    const c = preview.current;
    if (!c || !ready) return;
    const d = SIZES[size];
    c.width = d.w;
    c.height = d.h;
    drawCard(c.getContext("2d")!, wrap, { avatar: avatar.current }, style, theme, size);
  }, [ready, wrap, style, theme, size]);

  async function saveImage(share = false) {
    const c = preview.current;
    if (!c) return;
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (!blob) return;
    track(share ? "image_shared" : "image_saved", `${style}.${theme}.${size}`);
    await deliver(blob, cardFileName(wrap, style, theme, size), share);
  }

  async function makeVideo() {
    // Created during the tap, before any await: iOS only lets audio run in a
    // context a tap started. Only the real-time recording fallback uses it.
    const unlocked = typeof AudioContext !== "undefined" ? new AudioContext() : undefined;
    unlocked?.resume().catch(() => null);
    setVideo({ state: "working", p: 0 });
    try {
      const [{ makeVideo }, img] = await Promise.all([import("@/lib/video"), loadImage(avatarSrc), loadFonts()]);
      const { blob, ext, sound } = await makeVideo(wrap, { avatar: img }, (p, note) => setVideo({ state: "working", p, note }), unlocked, format);
      track("video_made", format);
      if (sound === "none") track("video_silent", format);
      setVideo({
        state: "done",
        p: 1,
        note: sound === "none" ? "This browser couldn't add the music, so the video is silent. Chrome or Edge on a computer can." : undefined,
      });
      await deliver(blob, `${base}${format === "square" ? "-square" : ""}.${ext}`);
    } catch (e) {
      console.error(e);
      setVideo({ state: "error", p: 0, msg: (e as Error).message || "The video couldn't be made in this browser." });
    } finally {
      unlocked?.close().catch(() => null);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(pageUrl);
    track("link_copied");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const d = SIZES[size];
  const btn =
    "flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.08] disabled:opacity-60";

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      {/* Live preview, in a fixed box so switching sizes doesn't jump the page. */}
      <div className="flex h-[440px] items-center justify-center rounded-2xl bg-black/30 p-4 xl:h-[480px]">
        <canvas
          ref={preview}
          aria-label={`Preview: ${STYLES.find((s) => s.id === style)!.label}, ${THEMES[theme].label}, ${d.label}`}
          role="img"
          className="max-h-full max-w-full rounded-xl shadow-xl shadow-black/40"
          style={{ aspectRatio: `${d.w} / ${d.h}` }}
        />
      </div>

      <div className="min-w-0 space-y-5">
        <div>
          <span className={label}>Style</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Card style">
            {STYLES.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={style === s.id} onClick={() => setStyle(s.id)} className={seg(style === s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className={label}>Colour</span>
          <div className="flex gap-3" role="radiogroup" aria-label="Colour theme">
            {(Object.keys(THEMES) as CardTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={theme === t}
                aria-label={THEMES[t].label}
                title={THEMES[t].label}
                onClick={() => setTheme(t)}
                className={`relative h-10 w-10 rounded-full ring-offset-2 ring-offset-[#0A0B10] transition ${theme === t ? "ring-2 ring-white" : "ring-1 ring-white/15 hover:ring-white/40"}`}
                style={{ background: `linear-gradient(135deg, ${THEMES[t].bg} 0 52%, ${THEMES[t].accent} 52% 100%)` }}
              />
            ))}
          </div>
        </div>

        <div>
          <span className={label}>Size</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Image size">
            {(Object.keys(SIZES) as CardSize[]).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={size === s} onClick={() => setSize(s)} className={seg(size === s)}>
                {SIZES[s].label} <span className="font-normal opacity-60">{SIZES[s].hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => saveImage(false)} disabled={!ready} className={`${btn} border-lime-300/40 bg-lime-300 text-[#0A0B10] hover:bg-lime-200`}>
            <IconDownload size={18} />
            Save image
          </button>
          {canShare && (
            <button type="button" onClick={() => saveImage(true)} disabled={!ready} className={btn}>
              Share image
            </button>
          )}
          <span className="self-center text-xs text-white/40">
            {d.w} x {d.h} PNG
          </span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-300 text-[#0A0B10]">
              <IconVideo />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {video.state === "working" ? `Making your video... ${Math.round(video.p * 100)}%` : video.state === "done" ? "Video saved" : "Video with music"}
              </p>
              <p className="text-xs text-white/55">{video.state === "error" ? video.msg : (video.note ?? "About 30 seconds, made right here in your browser.")}</p>
            </div>
          </div>
          {video.state === "working" && (
            <span className="mt-3 block h-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full bg-lime-300 transition-[width]" style={{ width: `${video.p * 100}%` }} />
            </span>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="flex gap-2" role="radiogroup" aria-label="Video shape">
              {(["vertical", "square"] as const).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => setFormat(f)} disabled={video.state === "working"} className={seg(format === f)}>
                  {f === "vertical" ? "Vertical" : "Square"} <span className="font-normal opacity-60">{f === "vertical" ? "9:16" : "1:1"}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={makeVideo} disabled={video.state === "working"} className={`${btn} ml-auto`}>
              <IconDownload size={18} />
              {video.state === "done" ? "Make again" : "Make video"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button type="button" className={btn} onClick={copy}>
            {copied ? <IconCheck size={18} className="text-lime-300" /> : <IconLink size={18} />}
            {copied ? "Link copied" : "Copy link"}
          </button>
          <a className={btn} href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl)}`} target="_blank" rel="noreferrer" onClick={() => track("share_x")}>
            <IconX size={16} />
            Post
          </a>
          <a className={btn} href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`} target="_blank" rel="noreferrer" onClick={() => track("share_linkedin")}>
            <IconLinkedIn size={16} />
            Share
          </a>
        </div>
      </div>
    </div>
  );
}
