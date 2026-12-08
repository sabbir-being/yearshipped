import { notFound } from "next/navigation";
import CardSheet from "./CardSheet";

// Development-only review sheet: every card style, theme and size at once.
export const metadata = { robots: { index: false } };

export default async function CardsLab({ searchParams }: { searchParams: Promise<{ u?: string; theme?: string; size?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  return <CardSheet login={sp.u ?? "sabbir-being"} theme={sp.theme} size={sp.size} />;
}
