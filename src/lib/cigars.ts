import { getCollection, type CollectionEntry } from 'astro:content';

export type Cigar = CollectionEntry<'cigars'>;

/** All entries, newest smoke first. Ties break on name so the order is stable. */
export async function loadCigars(): Promise<Cigar[]> {
  const entries = await getCollection('cigars');
  return entries.sort((a, b) => {
    const diff = b.data.dateSmoked.getTime() - a.data.dateSmoked.getTime();
    return diff !== 0 ? diff : a.data.name.localeCompare(b.data.name);
  });
}

/** Resolve a frontmatter `photo` value — absolute URLs pass through untouched. */
export function photoUrl(photo: string): string {
  if (/^https?:\/\//i.test(photo)) return photo;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${photo.replace(/^\//, '')}`;
}

/** Build a site URL from a root-relative path, honouring the base path. */
export function url(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export interface ParsedPrice {
  /** The figure to use in sums, or null if none could be read. */
  value: number | null;
  /** True when the source was a band or estimate (">£40", "~£25") rather than exact. */
  approximate: boolean;
  /** The original text, for display. */
  display: string;
}

/**
 * Prices are free text so bands survive as written. Pull a number out where
 * one exists, and remember whether it was exact — the stats page says so
 * rather than presenting an estimate as a total.
 */
export function parsePrice(raw: string | number | undefined): ParsedPrice | null {
  if (raw === undefined) return null;

  if (typeof raw === 'number') {
    return { value: raw, approximate: false, display: formatGBP(raw) };
  }

  const text = raw.trim();
  if (!text) return null;

  const approximate = /[>~<≈]|approx|about|around|over|under|\bc\.\s/i.test(text);
  const match = text.match(/\d+(?:[.,]\d+)?/);
  const value = match ? Number(match[0].replace(',', '')) : null;

  return { value: Number.isFinite(value) ? value : null, approximate, display: text };
}

export function formatGBP(p: number): string {
  return `£${p.toFixed(2)}`;
}

export interface SpendSummary {
  total: number;
  average: number;
  /** How many entries contributed a figure. */
  counted: number;
  /** True if any contributing figure was a band or estimate. */
  approximate: boolean;
}

export function spendSummary(cigars: Cigar[]): SpendSummary {
  const parsed = cigars
    .map((c) => parsePrice(c.data.pricePaid))
    .filter((p): p is ParsedPrice => p !== null && p.value !== null);

  const total = parsed.reduce((sum, p) => sum + (p.value ?? 0), 0);
  return {
    total,
    average: parsed.length ? total / parsed.length : 0,
    counted: parsed.length,
    approximate: parsed.some((p) => p.approximate),
  };
}

/** Entries carrying a rating. Unrated ones are excluded from every average. */
export function rated(cigars: Cigar[]): Cigar[] {
  return cigars.filter((c) => c.data.rating !== undefined);
}

export interface BrandStat {
  brand: string;
  count: number;
  /** Null when no entry for the brand has been rated. */
  averageRating: number | null;
  ratedCount: number;
}

/** One row per brand, with count and mean rating over its rated entries. */
export function brandStats(cigars: Cigar[]): BrandStat[] {
  const byBrand = new Map<string, Cigar[]>();
  for (const cigar of cigars) {
    const list = byBrand.get(cigar.data.brand) ?? [];
    list.push(cigar);
    byBrand.set(cigar.data.brand, list);
  }

  return Array.from(byBrand, ([brand, list]) => {
    const ratings = rated(list).map((c) => c.data.rating!);
    return {
      brand,
      count: list.length,
      averageRating: ratings.length ? mean(ratings) : null,
      ratedCount: ratings.length,
    };
  });
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Counts for every half-star bucket from 0 to 5, low to high. */
export function ratingDistribution(cigars: Cigar[]): { rating: number; count: number }[] {
  const buckets = new Map<number, number>();
  for (let r = 0; r <= 5; r += 0.5) buckets.set(r, 0);
  for (const cigar of rated(cigars)) {
    const r = cigar.data.rating!;
    buckets.set(r, (buckets.get(r) ?? 0) + 1);
  }
  return Array.from(buckets, ([rating, count]) => ({ rating, count }));
}

/**
 * Sorted, de-duplicated values of a frontmatter field — for filter dropdowns.
 * Entries missing the field are simply absent from the list.
 */
export function facetValues(cigars: Cigar[], field: 'brand' | 'boughtAt' | 'smokedAt'): string[] {
  const values = cigars.map((c) => c.data[field]).filter((v): v is string => Boolean(v));
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

/** "4 7/8\" · RG 50" — whichever of the two is present. */
export function formatSize(length?: string, ringGauge?: number): string | null {
  const parts = [length, ringGauge ? `RG ${ringGauge}` : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}
