import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/components/Badge";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://yearshipped.com"),
  title: "YearShipped: your year in code",
  description: "Type a GitHub username and get your year in code as story cards, a share image and a video.",
  openGraph: { siteName: "YearShipped", type: "website" },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg" },
};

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
        <footer className="mx-auto mt-24 flex max-w-[1360px] flex-col gap-3 border-t border-white/10 px-6 py-8 text-sm text-white/45 sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <span>
            A{" "}
            <a href="https://seylo.chat" className="font-semibold text-white/70 hover:text-white">
              Seylo
            </a>{" "}
            product. Not affiliated with GitHub.
          </span>
          <span>Public data only. The current year refreshes every 6 hours.</span>
        </footer>
      </body>
    </html>
  );
}
