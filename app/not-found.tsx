import Link from "next/link";
import UsernameForm from "@/components/UsernameForm";

export const metadata = { title: "Not found | YearShipped", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="mx-auto grid max-w-[1360px] grid-cols-1 gap-12 px-6 pt-10 lg:grid-cols-2 lg:px-10">
      <div>
        <p className="font-display text-sm font-bold uppercase tracking-widest text-lime-300">404</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">Nothing shipped here</h1>
        <p className="mt-4 max-w-lg text-lg text-white/60">
          That page doesn&apos;t exist. Look up a GitHub username instead, or go back to the{" "}
          <Link href="/" className="text-white underline-offset-4 hover:underline">
            home page
          </Link>
          .
        </p>
        <div className="mt-8 max-w-xl">
          <UsernameForm />
        </div>
      </div>
    </main>
  );
}
