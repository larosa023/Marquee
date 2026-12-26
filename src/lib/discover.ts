// Routes into Discover: a mood, genre or person page lives at /discover/<feature>.

/** The route for a feature: `/discover/t%3Acozy`. */
export function discoverPath(feature: string): string {
  return `/discover/${encodeURIComponent(feature)}`;
}

/** The feature for a person's name, matching the engine's slug (`c:denis-villeneuve`). */
export function personFeature(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return `c:${slug}`;
}
