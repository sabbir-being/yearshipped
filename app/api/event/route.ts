import { countEvent, EVENTS, type EventName } from "@/lib/events";

const DETAIL = /^[a-z0-9.]{1,40}$/;

// Browser events (music, saves, shares). Server-side events are counted where they happen.
export async function POST(req: Request) {
  let body: { n?: string; d?: string } = {};
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  const name = body.n as EventName;
  if (!EVENTS.includes(name) || name === "lookup" || name === "lookup_new" || name === "card_served") return new Response(null, { status: 400 });
  const detail = body.d && DETAIL.test(body.d) ? body.d : undefined;
  await countEvent(name, detail);
  return new Response(null, { status: 204 });
}
