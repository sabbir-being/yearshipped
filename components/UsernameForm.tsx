"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconArrow, IconGitHub } from "./icons";

const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export default function UsernameForm({ autoFocus = false, size = "lg" }: { autoFocus?: boolean; size?: "lg" | "md" }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const login = value
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
      .replace(/^@/, "")
      .replace(/\/.*$/, "");
    if (!LOGIN_RE.test(login)) {
      setError("Type a GitHub username, like the part after github.com/");
      return;
    }
    setError(null);
    setBusy(true);
    router.push(`/${login}`);
  }

  const h = size === "lg" ? "h-16 text-lg" : "h-13 text-base";
  return (
    <form onSubmit={submit} className="w-full">
      <div className={`flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] p-2 pl-5 focus-within:border-lime-300/60 focus-within:bg-white/[0.08] ${h}`}>
        <IconGitHub size={22} className="shrink-0 text-white/50" />
        <label htmlFor="login" className="sr-only">
          GitHub username
        </label>
        <input
          id="login"
          name="login"
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="GitHub username"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-0 min-w-0 flex-1 bg-transparent font-medium text-white placeholder:text-white/35 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="flex h-full shrink-0 items-center gap-2 rounded-xl bg-lime-300 px-4 font-semibold sm:px-5 text-[#0A0B10] transition hover:bg-lime-200 disabled:opacity-70"
        >
          {busy ? (
            <>
              <span className="hidden sm:inline">Loading your year...</span>
              <span className="sm:hidden">Loading...</span>
            </>
          ) : (
            <>
              <span className="hidden sm:inline">Show my year</span>
              <span className="sm:hidden">Go</span>
            </>
          )}
          {!busy && <IconArrow size={18} />}
        </button>
      </div>
      <p className={`mt-3 text-sm ${error ? "text-rose-300" : "text-white/50"}`}>
        {error ?? "No sign-in. We only read public GitHub data."}
      </p>
    </form>
  );
}
