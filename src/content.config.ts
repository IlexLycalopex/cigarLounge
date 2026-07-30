import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
// Astro 6 deprecates re-exporting `z` from astro:content — import zod directly.
import { z } from 'zod';

// Entries live in src/content/cigars/, one markdown file per cigar, named
// YYYY-MM-DD-slug.md. The filename stem becomes the entry id (and therefore
// the URL slug), which keeps two smokes of the same cigar from colliding.
const cigars = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/cigars' }),
  schema: z.object({
    name: z.string(),
    brand: z.string(),
    vitola: z.string(),

    // Physical spec — worth recording when known, not worth blocking an entry on.
    wrapper: z.string().optional(),
    length: z.string().optional(), // as written on the box, e.g. '4 7/8"' or '124mm'
    ringGauge: z.number().int().positive().optional(),
    country: z.string().optional(),
    strength: z.enum(['mild', 'medium', 'full']).optional(),

    // Where it came from and where it was smoked. Often the same place (a
    // lounge), sometimes neither is known — so both are optional.
    boughtAt: z.string().optional(),
    smokedAt: z.string().optional(),

    dateSmoked: z.date(),

    // Free text so bands and estimates survive as written — ">£40", "~£25",
    // "£32.50". A bare number is accepted and coerced. See parsePrice().
    pricePaid: z.union([z.string(), z.number()]).optional(),

    rating: z.number().min(0).max(5).multipleOf(0.5).optional(),
    pairing: z.string().optional(),

    // A one-line aside — who you smoked it with, the occasion. Distinct from
    // the markdown body, which is for tasting notes.
    note: z.string().optional(),

    // Either a path under public/ ("cigars/foo.jpg") or an absolute URL.
    photo: z.string().optional(),
  }),
});

export const collections = { cigars };
