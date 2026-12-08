declare const __COMMIT__: string;

export function GET() {
  return Response.json({ commit: __COMMIT__ }, { headers: { "cache-control": "no-store" } });
}
