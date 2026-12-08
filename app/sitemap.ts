import type { MetadataRoute } from "next";

// Only the home page. Profile pages are reached through the links people
// share; listing every looked-up username would be thin, near-duplicate pages.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: "https://yearshipped.com/", lastModified: new Date(), changeFrequency: "weekly", priority: 1 }];
}
