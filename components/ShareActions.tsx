"use client";

import { useState } from "react";
import { drawStoryImage, H, loadFonts, loadImage, W } from "@/lib/scenes";
import type { Wrap } from "@/lib/wrap";
import { IconCheck, IconDownload, IconImage, IconLink, IconLinkedIn, IconPhone, IconVideo, IconX } from "./icons";

type Props = { wrap: Wrap; avatarSrc: string; pageUrl: string; ogUrl: string };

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
async function deliver(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  save(blob, name);
}

export default function ShareActions({ wrap, avatarSrc, pageUrl, ogUrl }: Props) {
  const [video, setVideo] = useState<{ state: "idle" | "working" | "done" | "error"; p: number; msg?: string; note?: string }>({ state: "idle", p: 0 });
  const [copied, setCopied] = useState(false);
  const [busyImg, setBusyImg] = useState(false);
  const base = `yearshipped-${wrap.login}-${wrap.year}`;
  const shareText = `Here's what I shipped in ${wrap.year}: ${wrap.total.toLocaleString("en-US")} contributions.`;

  async function makeVideo() {
    // Created during the tap, before any await: iOS only lets audio run in a
    // context a tap started. Only the real-time recording fallback uses it.
    const unlocked = typeof AudioContext !== "undefined" ? new AudioContext() : undefined;
    unlocked?.resume().catch(() => null);
    setVideo({ state: "working", p: 0 });
    try {
      const [{ makeVideo }, avatar] = await Promise.all([import("@/lib/video"), loadImage(avatarSrc), loadFonts()]);
      const { blob, ext, sound } = await makeVideo(wrap, { avatar }, (p, note) => setVideo({ state: "working", p, note }), unlocked);
      setVideo({
        state: "done",
        p: 1,
        note: sound === "none" ? "This browser couldn't add the music, so the video is silent. Chrome or Edge on a computer can." : undefined,
      });
      await deliver(blob, `${base}.${ext}`);
    } catch (e) {
      console.error(e);
      setVideo({ state: "error", p: 0, msg: (e as Error).message || "The video couldn't be made in this browser." });
    } finally {
      unlocked?.close().catch(() => null);
    }
  }

  async function storyImage() {
    setBusyImg(true);
    try {
      const [avatar] = await Promise.all([loadImage(avatarSrc), loadFonts()]);
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      drawStoryImage(c.getContext("2d")!, wrap, { avatar });
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
      if (blob) await deliver(blob, `${base}-story.png`);
    } finally {
      setBusyImg(false);
    }
  }

  async function postImage() {
    const res = await fetch(ogUrl);
    if (res.ok) await deliver(await res.blob(), `${base}.png`);
  }

  async function copy() {
    await navigator.clipboard.writeText(pageUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const btn =
    "group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-left text-sm font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.08] disabled:opacity-60";

  const social =
    "flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-3.5 text-sm font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.08]";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <button type="button" className={`${btn} sm:col-span-2 border-lime-300/30 bg-lime-300/10 hover:bg-lime-300/15`} onClick={makeVideo} disabled={video.state === "working"}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-300 text-[#0A0B10]">
          <IconVideo />
        </span>
        <span className="flex-1">
          <span className="block">
            {video.state === "working" ? `Making your video... ${Math.round(video.p * 100)}%` : video.state === "done" ? "Video saved. Make it again" : "Make my video"}
          </span>
          <span className="block text-xs font-normal text-white/55">
            {video.state === "error" ? video.msg : (video.note ?? "Vertical, about 30 seconds, with music. Made right here in your browser.")}
          </span>
          {video.state === "working" && (
            <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full bg-lime-300 transition-[width]" style={{ width: `${video.p * 100}%` }} />
            </span>
          )}
        </span>
        <IconDownload className="text-white/50 group-hover:text-white" />
      </button>

      <button type="button" className={btn} onClick={storyImage} disabled={busyImg}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
          <IconPhone />
        </span>
        <span className="flex-1">
          Story image
          <span className="block text-xs font-normal text-white/55">1080 x 1920, for stories</span>
        </span>
      </button>

      <button type="button" className={btn} onClick={postImage}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
          <IconImage />
        </span>
        <span className="flex-1">
          Post image
          <span className="block text-xs font-normal text-white/55">1200 x 630, for X and LinkedIn</span>
        </span>
      </button>

      <button type="button" className={btn} onClick={copy}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
          {copied ? <IconCheck className="text-lime-300" /> : <IconLink />}
        </span>
        <span className="flex-1">
          {copied ? "Link copied" : "Copy link"}
          <span className="block truncate text-xs font-normal text-white/55">{pageUrl.replace(/^https?:\/\//, "")}</span>
        </span>
      </button>

      <div className="grid grid-cols-2 gap-3">
        <a
          className={social}
          href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl)}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Share on X"
        >
          <IconX />
          <span>Post</span>
        </a>
        <a
          className={social}
          href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Share on LinkedIn"
        >
          <IconLinkedIn />
          <span>Share</span>
        </a>
      </div>
    </div>
  );
}
