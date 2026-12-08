import { NextResponse, type NextRequest } from "next/server";

// One canonical host: www.yearshipped.com -> yearshipped.com.
export function proxy(req: NextRequest) {
  const url = req.nextUrl;
  if (url.hostname.startsWith("www.")) {
    url.hostname = url.hostname.slice(4);
    return NextResponse.redirect(url, 301);
  }
}

export const config = { matcher: "/:path*" };
