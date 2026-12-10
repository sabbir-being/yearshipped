export const dynamic = "force-dynamic";

export const metadata = { alternates: { canonical: "/" } };

// Tells search engines what this is: a free web app, made by Seylo.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      name: "YearShipped",
      url: "https://yearshipped.com/",
      description: "Your GitHub year in review: contributions, streaks, top languages and repos as story cards, share images and a video with music.",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Any (web browser)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@id": "https://seylo.chat/#org" },
    },
    { "@type": "Organization", "@id": "https://seylo.chat/#org", name: "Seylo", url: "https://seylo.chat" },
    { "@type": "WebSite", name: "YearShipped", url: "https://yearshipped.com/" },
  ],
};

import { headers } from "next/headers";
import StoryPlayer from "@/components/StoryPlayer";
import { countView } from "@/lib/events";
import UsernameForm from "@/components/UsernameForm";
import { IconBolt, IconCards, IconImage, IconLock, IconVideo } from "@/components/icons";
import { demoWrap } from "@/lib/demo";

export default async function Home() {
  await countView("home", await headers());
  const year = new Date().getUTCFullYear();
  const demo = demoWrap(year);

  const features = [
    { icon: <IconCards size={22} />, title: "Story cards", body: "Your year as tap-through cards: totals, streaks, your power day, top languages and repos." },
    { icon: <IconImage size={22} />, title: "Share images", body: "Four card styles, five colour themes, and every size from stories to wide link posts. Preview it, then save." },
    { icon: <IconVideo size={22} />, title: "A video of your year", body: "A 30-second video with music, vertical or square, made in your own browser. Nothing to upload." },
    { icon: <IconLock size={22} />, title: "Public data only", body: "No sign-in, no access to your account. Private repos are a count at most, never a name." },
  ];

  return (
    <main className="mx-auto max-w-[1360px] px-6 lg:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <section className="grid grid-cols-1 items-center gap-12 pt-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-20 lg:pt-10 xl:grid-cols-[minmax(0,1fr)_480px]">
        <div>
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-sm font-medium text-white/70">
            <IconBolt size={16} className="text-lime-300" />
            Your GitHub Wrapped for {year} is ready
          </p>
          <h1 className="font-display text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl xl:text-[84px]">
            See everything
            <br />
            you <span className="text-lime-300">shipped</span> in {year}.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/60">
            Type any GitHub username. Get the year in story cards, a share image and a video you can post anywhere.
          </p>
          <div className="mt-10 max-w-xl">
            <UsernameForm autoFocus />
          </div>
        </div>

        <div className="mx-auto w-full max-w-[380px] lg:max-w-none">
          <StoryPlayer wrap={demo} avatarSrc={null} sceneMs={4200} loop />
          <p className="mt-4 text-center text-sm text-white/40">A made-up developer. Yours will be real.</p>
        </div>
      </section>

      <section className="mt-28 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {features.map((f) => (
          <div key={f.title} className="rounded-3xl border border-white/10 bg-white/[0.03] p-7">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-300/12 text-lime-300">{f.icon}</span>
            <h2 className="mt-5 font-display text-xl font-bold">{f.title}</h2>
            <p className="mt-2 leading-relaxed text-white/55">{f.body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
