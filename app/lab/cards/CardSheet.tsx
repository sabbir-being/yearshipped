"use client";

import { useEffect, useRef, useState } from "react";
import { drawCard, SIZES, STYLES, THEMES, type CardSize, type CardTheme } from "@/lib/cards";
import { loadFonts, loadImage } from "@/lib/scenes";
import type { Wrap } from "@/lib/wrap";

/** ?theme=ink shows one theme at every size; ?size=portrait shows every theme at one size. */
export default function CardSheet({ login, theme, size }: { login: string; theme?: string; size?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [msg, setMsg] = useState("Loading...");

  useEffect(() => {
    (async () => {
      const w = (await (await fetch(`/api/wrap/${login}`)).json()) as Wrap;
      const [avatar] = await Promise.all([loadImage(`/api/avatar/${login}?y=${w.year}`), loadFonts()]);
      const host = ref.current!;
      host.innerHTML = "";
      const rows: { label: string; theme: CardTheme; size: CardSize }[] = [];
      if (size) for (const t of Object.keys(THEMES) as CardTheme[]) rows.push({ label: `${t} / ${size}`, theme: t, size: size as CardSize });
      else for (const s of Object.keys(SIZES) as CardSize[]) rows.push({ label: `${theme ?? "ink"} / ${s}`, theme: (theme ?? "ink") as CardTheme, size: s });
      for (const r of rows) {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;gap:12px;align-items:flex-start;margin:0 0 14px";
        const tag = document.createElement("div");
        tag.textContent = r.label;
        tag.style.cssText = "width:110px;font:12px monospace;color:#bbb";
        row.appendChild(tag);
        for (const st of STYLES) {
          const d = SIZES[r.size];
          const c = document.createElement("canvas");
          c.width = d.w;
          c.height = d.h;
          drawCard(c.getContext("2d")!, w, { avatar }, st.id, r.theme, r.size);
          c.style.width = `${r.size === "wide" ? 300 : 260 * (d.w / 1080)}px`;
          c.style.height = "auto";
          row.appendChild(c);
        }
        host.appendChild(row);
      }
      setMsg("");
    })().catch((e) => setMsg(String(e)));
  }, [login, theme, size]);

  return (
    <main style={{ padding: 16, background: "#3a3a3a", minHeight: "100vh" }}>
      {msg && <p style={{ color: "#fff" }}>{msg}</p>}
      <div ref={ref} />
    </main>
  );
}
