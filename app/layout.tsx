import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/components/Badge";
import { IconArrow } from "@/components/icons";
import "./globals.css";

const SEYLO = [
  { name: "Seylo", line: "Private messaging and calls. Free, no ads.", href: "https://seylo.chat", logo: "/seylo/seylo.svg" },
  { name: "BlurChat", line: "Blur your chats from the person next to you.", href: "https://seylo.chat/blurchat", logo: "/seylo/blurchat.svg" },
  { name: "SDM", line: "Fast downloads for Windows and Android.", href: "https://seylo.chat/sdm", logo: "/seylo/sdm.svg" },
  { name: "DebutDeck", line: "A daily launch board for what makers build.", href: "https://debutdeck.com", logo: "/seylo/debutdeck.svg" },
];

// Built per request: on Workers the clock reads 0 (1970) at module load, so a
// year computed at the top level of this file would say "GitHub Wrapped 1970".
export function generateMetadata(): Metadata {
  const YEAR = new Date().getUTCFullYear();
  const TITLE = `GitHub Wrapped ${YEAR}: your year in code | YearShipped`;
  return {
  metadataBase: new URL("https://yearshipped.com"),
  title: TITLE,
  description:
    `Your GitHub Wrapped for ${YEAR}. Type any GitHub username and see the year in code: contributions, streaks, top languages and repos, as story cards, share images and a video with music. Free, no sign-in.`,
  applicationName: "YearShipped",
  keywords: ["GitHub Wrapped", `GitHub Wrapped ${YEAR}`, "GitHub year in review", "year in code", "GitHub stats", "contribution graph", "developer year in review"],
  authors: [{ name: "Seylo", url: "https://seylo.chat" }],
  publisher: "Seylo",
  openGraph: {
    siteName: "YearShipped",
    type: "website",
    url: "/",
    title: TITLE,
    description: `GitHub Wrapped for ${YEAR}: your year in code from any GitHub username, as story cards, share images and a video with music.`,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "YearShipped: see everything you shipped." }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: `GitHub Wrapped for ${YEAR}: your year in code from any GitHub username, as story cards, share images and a video with music.`,
    images: ["/og.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans">
        <header className="mx-auto flex max-w-[1360px] items-center justify-between px-6 py-5 lg:px-10">
          <Link href="/" className="flex items-center gap-2.5" aria-label="YearShipped home">
            <Mark size={30} />
            <span className="font-display text-lg font-bold tracking-tight">YearShipped</span>
          </Link>
          <span className="hidden text-sm text-white/45 sm:block">Your year in code</span>
        </header>
        {children}
        <footer className="mx-auto mt-24 max-w-[1360px] border-t border-white/10 px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] lg:gap-14">
            <div>
              <Link href="/" className="inline-flex items-center gap-2.5" aria-label="YearShipped home">
                <Mark size={26} />
                <span className="font-display text-base font-bold tracking-tight">YearShipped</span>
              </Link>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/50">
                Your year in code from any GitHub username. Public data only, and the current year refreshes every 6 hours.
              </p>
            </div>
            <nav aria-label="More from Seylo">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/45">More from Seylo</h2>
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SEYLO.map((p) => (
                  <li key={p.href}>
                    <a
                      href={p.href}
                      className="group flex h-full items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-white/25 hover:bg-white/[0.06]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.logo} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-xl" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-semibold text-white">
                          {p.name}
                          <IconArrow size={14} className="text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white" />
                        </span>
                        <span className="mt-0.5 block text-sm leading-snug text-white/50">{p.line}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <div className="flex flex-col gap-2 border-t border-white/10 py-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
            <span>
              A{" "}
              <a href="https://seylo.chat" className="font-semibold text-white/65 hover:text-white">
                Seylo
              </a>{" "}
              product. Not affiliated with GitHub.
            </span>
            <span>&copy; {new Date().getFullYear()} Seylo</span>
          </div>
        </footer>
        {/* Cloudflare Web Analytics: visitors, referrers, countries. No cookies. */}
        <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "ff56d4eddda74a97935da05d8edd67d6"}' />
      </body>
    </html>
  );
}
