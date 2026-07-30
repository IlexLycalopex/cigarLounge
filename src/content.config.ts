import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
// Astro 6 deprecates re-exporting `z` from astro:content — import zod directly.
import { z } from 'zod';

// Entries live in src/content/cigars/, one markdown file per cigar, named
// YYYY-MM-DD-slug.md. The filename stem becomes the entry id (and therefore
// the URL slug), which keeps two smokes of the same cigar from colliding.
const cigars = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/cigars' }),
  schema: z
    .object({
      // Where the cigar is in its life. A humidor entry becomes a smoked one
      // in place — same file, same URL — so the record keeps its history.
      // Defaults to 'smoked' so entries written before this existed still load.
      status: z.enum(['humidor', 'smoked']).default('smoked'),

      // How many of this cigar are in the humidor. Buying a box or a handful
      // is one entry with a count, not N near-identical files. Always 1 for a
      // smoked entry — each smoke is its own record, with its own rating.
      quantity: z.number().int().positive().default(1),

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

      // When it went into the humidor, and when it was smoked. A humidor
      // entry has the first; a smoked entry must have the second.
      dateAcquired: z.date().optional(),
      dateSmoked: z.date().optional(),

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
    })
    .superRefine((data, ctx) => {
      // The build is the only guard against a half-migrated entry, so be strict
      // about the combinations that would render as nonsense.
      if (data.status === 'smoked' && !data.dateSmoked) {
        ctx.addIssue({
          code: 'custom',
          path: ['dateSmoked'],
          message: 'A smoked cigar needs a dateSmoked (or set status: humidor).',
        });
      }
      if (data.status === 'humidor' && data.dateSmoked) {
        ctx.addIssue({
          code: 'custom',
          path: ['status'],
          message: 'This entry has a dateSmoked — set status: smoked.',
        });
      }
      if (data.status === 'smoked' && data.quantity > 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['quantity'],
          message: 'A smoked entry records one cigar — keep the rest in a humidor entry.',
        });
      }
      if (data.dateAcquired && data.dateSmoked && data.dateAcquired > data.dateSmoked) {
        ctx.addIssue({
          code: 'custom',
          path: ['dateAcquired'],
          message: 'dateAcquired is after dateSmoked.',
        });
      }
    }),
});

export const collections = { cigars };
