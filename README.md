# Cigar Journey

A personal cigar log — one markdown file per cigar, version-controlled, built to a
static site with [Astro](https://astro.build) and deployed to GitHub Pages.

Styled with **Oxblood Foil** — deep oxblood grounds, gold foil for anything that carries
value, Space Mono micro-labels doing the signposting. Ported from the Claude Design
project of the same name.

Note that this deliberately *breaks* the shared look with
[listening-party](https://github.com/IlexLycalopex/listening-party) and
[readinglist](https://github.com/IlexLycalopex/readinglist), which still use the
burnt-sienna token set the site launched with.

Live at <https://ilexlycalopex.github.io/cigarLounge/>.

## Quick start

```bash
npm install
npm run dev        # http://localhost:4321/cigarLounge/
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Static build into `dist/` |
| `npm run preview` | Serve the built site locally |
| `npm run check` | Type-check the Astro/TS sources |
| `npm run new-entry` | Interactive prompt that writes a new entry file |
| `npm run smoke` | Move a cigar from the humidor into the log |

## Humidor and log

Every entry has a `status`: `humidor` (bought, not yet smoked) or `smoked` (in the log).
Three things you can do:

```bash
npm run new-entry   # → "One I smoked"        adds straight to the log
npm run new-entry   # → "One for the humidor" adds to the collection
npm run smoke       # picks from the humidor and moves it into the log
```

### Quantities

A humidor entry can stand for several cigars — buying a box is one entry with
`quantity: 5`, not five near-identical files. `npm run new-entry` asks how many.

`npm run smoke` handles both cases:

- **More than one left** — the smoke is split off into its own new entry (so it carries
  its own date, rating and notes) and the humidor entry drops to `quantity: 4`. The new
  record inherits the spec, `boughtAt`, `dateAcquired` and unit price, so you can still
  see how long it rested.
- **The last one** — the entry is rewritten **in place**: same file, same URL. It flips
  `status` to `smoked`, adds `dateSmoked` and whatever else you give it, and swaps the
  `Not smoked yet.` body for the tasting-notes placeholder (anything you've already
  written there is left alone). That cigar keeps one record from purchase to ash, and git
  shows the whole journey as edits to a single file.

`quantity` is only valid on humidor entries — a smoked record is always exactly one
cigar, because each smoke has its own rating. The build rejects `quantity > 1` on a
smoked entry.

The **Log** page shows smoked cigars; the **Humidor** page shows what's resting, longest
first, with how long each has been in there. Humidor counts are cigars, not entries, so a
box of five reads as five. Stats describe smoked cigars only — the humidor gets a count
and its own "tied up" spend, kept out of the totals so buying something doesn't inflate
what you've actually smoked.

## Adding a cigar

```bash
npm run new-entry
```

It asks whether the cigar is smoked or for the humidor, then for each field, and writes
`src/content/cigars/YYYY-MM-DD-slug.md` with the frontmatter filled in and a placeholder
body. Open the file, replace the placeholder with the actual notes, commit, push — the
deploy runs itself.

Writing the file by hand works just as well. The frontmatter schema lives in
`src/content.config.ts`:

```yaml
---
status: smoked                        # smoked (default) | humidor
quantity: 1                           # humidor only — how many you have
name: "Epicure No. 2"                 # required
brand: "Hoyo de Monterrey"            # required
vitola: "Robusto"                     # required
length: "4 7/8\""                     # optional — as written on the box
ringGauge: 50                         # optional — whole number
wrapper: "Colorado Claro"             # optional
country: "Cuba"                       # optional
strength: medium                      # optional — mild | medium | full
boughtAt: "Sautter, Mayfair"          # optional — shop or vendor
smokedAt: "No. 6 Cavendish, London"   # optional — where you smoked it
dateAcquired: 2026-01-18              # optional — when it went in the humidor
dateSmoked: 2026-02-07                # required when status is smoked
pricePaid: ">£40"                     # optional — free text, see below
rating: 4.5                           # optional — 0 to 5, half steps
pairing: "Four Roses Bourbon"         # optional
note: "Smoked with Rob Marriott"      # optional — one-line aside
photo: "cigars/hoyo-epicure.png"      # optional — public/ path or URL
---

Tasting notes go here, as markdown. Paragraphs, lists and links all render.
```

The build fails loudly if an entry doesn't match the schema, so a typo can't reach the
deployed site.

Only `name`, `brand` and `vitola` are always required — log the cigar first, fill in the
spec when you know it. A `smoked` entry additionally needs `dateSmoked`; the build
rejects a `humidor` entry that has one, a `smoked` entry that doesn't, and a
`dateAcquired` later than its `dateSmoked`.

### Locations

`boughtAt` and `smokedAt` are separate and both optional. When it's a lounge you bought
and smoked in, put the same value in both — `new-entry` offers `smokedAt` as the default
for `boughtAt` so that's one keypress. The log filters on both independently; a facet
only appears once at least one entry uses that field.

### Prices

`pricePaid` is free text, so bands and estimates survive as written: `">£40"`, `"~£25"`,
`"£32.50"`. A bare number (`42`) works too. The stats page reads a figure out where it
can and marks totals with `~` when any of them was a band rather than an exact price, so
an estimate never masquerades as a total.

It's the price **per cigar**, not the price of the box — a humidor entry with
`quantity: 5` and `pricePaid: "£38"` counts as £190 tied up.

### Ratings

Optional. Unrated entries appear in the log marked *Unrated*, sort to the end either
direction, and are excluded from every average — the stats page says how many entries
its averages actually cover.

### Photos

Optional, and either a path under `public/` (`cigars/whatever.jpg`) or an absolute URL.

Prefer a local file. Hotlinking a retailer's image often fails — cgarsltd.co.uk, for
one, returns 403 to anything that isn't their own site. If an image does fail to load,
the page drops the whole photo block rather than showing a broken icon, and entries
without a photo render as a compact text card with no dead space.

### Filenames

`YYYY-MM-DD-slug.md`. The filename stem is the URL slug, which is why the date stays in
it: smoke the same cigar twice and the two entries still get distinct URLs.

The date is whenever the record started — acquired for a humidor entry, smoked for one
logged directly. `npm run smoke` deliberately doesn't rename the file, so a cigar that
rested before being smoked keeps the URL it had in the humidor. The date prefix is there
for uniqueness, not as a fact about the entry; read `dateAcquired` / `dateSmoked` for
that.

## Layout

```
src/
  content/cigars/     entries, one markdown file each
  content.config.ts   the Zod schema
  lib/cigars.ts       loading, sorting and the stats maths
  components/         StarRating, StrengthChip, CigarCard, FilterBar, SiteNav
  layouts/Base.astro  shell — head, nav, footer
  pages/
    index.astro       the log, with client-side filter + sort
    humidor.astro     what's resting, longest first
    cigars/[slug]     entry detail, both statuses
    stats.astro       totals, brand tables, rating distribution
  styles/global.css   Oxblood Foil tokens and shared component styles
public/cigars/        entry photos
scripts/
  new-entry.js        the `npm run new-entry` prompt
  smoke.js            the `npm run smoke` prompt
  lib/entry.js        shared prompt helpers + frontmatter rewriting
```

Filtering and sorting on the log are plain vanilla JS over the already-rendered cards —
no framework, no client-side island, no search index. State round-trips through the query
string, so a filtered view is linkable.

Cigar specs aren't auto-fetched. There's no cigar equivalent of the Google Books API the
reading log uses, and the retailer sites that do carry the data block automated requests,
so `length` / `ringGauge` / `country` are entered by hand.

## Deployment

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to
`main`. It type-checks first, so a broken entry stops the deploy rather than shipping.

The workflow passes `enablement: true` to `actions/configure-pages`, so it switches Pages
on itself the first time it runs — no manual **Settings → Pages** step. If that ever
fails (it needs permission to enable Pages on the repo), set **Settings → Pages → Source
→ GitHub Actions** by hand and re-run the workflow.

`astro.config.mjs` sets `base: '/cigarLounge'` to match the repo name. If the site ever
moves to a custom domain under grackles.co.uk, override with the `SITE_URL` and
`BASE_PATH` environment variables rather than editing the config.

## Content

There's one entry: `2026-02-07-hoyo-de-monterrey-epicure-no-2.md`. Its specs were checked
against the Habanos figures (Robusto, 4 7/8" / 124 mm, ring gauge 50, Cuba). It still
needs its tasting notes, a rating, and a local copy of the photo — cgarsltd.co.uk blocks
hotlinking, so the URL is left as a comment in the file rather than a broken image.

The humidor is empty. `npm run new-entry` → *One for the humidor* fills it.
