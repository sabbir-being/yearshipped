import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    // Share images (/og/) stay crawlable: X and LinkedIn fetch them for previews.
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/lab/"] }],
    sitemap: "https://yearshipped.com/sitemap.xml",
    host: "https://yearshipped.com",
  };
}
