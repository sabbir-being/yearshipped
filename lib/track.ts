"use client";

/** Count a product action. Fire and forget; never throws. */
export function track(n: string, d?: string) {
  try {
    const body = JSON.stringify({ n, d });
    if (navigator.sendBeacon?.("/api/event", new Blob([body], { type: "application/json" }))) return;
    fetch("/api/event", { method: "POST", body, keepalive: true }).catch(() => null);
  } catch {
    // ignore
  }
}
