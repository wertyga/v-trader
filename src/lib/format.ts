const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatPrice = (cents: number) => usd.format(cents / 100);

/** "12.5" → 1250; null when not a valid non-negative amount. */
export function parsePriceToCents(input: string): number | null {
  const value = Number(input.trim().replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

/** The rendition the feed plays: 720p if present, otherwise the closest one. */
export function pickRendition<T extends { height: number }>(renditions: T[], preferred = 720): T | undefined {
  return [...renditions].sort((a, b) => Math.abs(a.height - preferred) - Math.abs(b.height - preferred))[0];
}
