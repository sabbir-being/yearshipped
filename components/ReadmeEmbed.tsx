"use client";

import { useState } from "react";
import { track } from "@/lib/track";
import { IconCheck, IconLink } from "./icons";

const SITE = "https://yearshipped.com";

/** The snippet people paste into their GitHub profile README. */
export function readmeSnippet(login: string) {
  const card = `${SITE}/card/${login}.svg`;
  return `<a href="${SITE}/${login}"><picture><source media="(prefers-color-scheme: dark)" srcset="${card}"><img alt="My year in code on YearShipped" src="${card}?theme=light"></picture></a>`;
}

export default function ReadmeEmbed({ login }: { login: string }) {
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const snippet = readmeSnippet(login);

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      track("readme_copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the text is selectable below.
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,495px)_minmax(0,1fr)] xl:items-start">
      <div>
        <div className={`overflow-hidden rounded-2xl p-3 ${theme === "light" ? "bg-white" : "bg-[#0d1117]"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/card/${login}.svg${theme === "light" ? "?theme=light" : ""}`}
            alt="Your YearShipped profile card"
            width={495}
            height={215}
            className="h-auto w-full"
          />
        </div>
        <div className="mt-3 flex gap-2" role="group" aria-label="Preview theme">
          {(["dark", "light"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              aria-pressed={theme === t}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                theme === t ? "bg-lime-300 text-[#0A0B10]" : "border border-white/10 text-white/65 hover:border-white/30 hover:text-white"
              }`}
            >
              {t === "dark" ? "Dark GitHub" : "Light GitHub"}
            </button>
          ))}
        </div>
      </div>

      <div className="min-w-0">
        <p className="leading-relaxed text-white/60">
          Paste this into your profile README (the repository named <span className="font-mono text-white/80">{login}</span>). The card updates
          itself as you ship and follows the visitor's light or dark theme.
        </p>
        <pre className="mt-4 overflow-x-auto whitespace-pre-wrap break-all rounded-2xl border border-white/10 bg-black/40 p-4 font-mono text-xs leading-relaxed text-white/75">
          {snippet}
        </pre>
        <button
          type="button"
          onClick={copy}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-lime-300 px-5 py-2.5 text-sm font-bold text-[#0A0B10] transition hover:bg-lime-200"
        >
          {copied ? <IconCheck size={16} /> : <IconLink size={16} />}
          {copied ? "Copied" : "Copy for README"}
        </button>
      </div>
    </div>
  );
}
