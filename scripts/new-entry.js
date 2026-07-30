#!/usr/bin/env node
/**
 * `npm run new-entry` — prompts for the frontmatter of a cigar entry and
 * writes src/content/cigars/YYYY-MM-DD-slug.md. The tasting notes (the
 * markdown body) are left as a placeholder to fill in by hand afterwards.
 */
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  intro,
  outro,
  text,
  select,
  isCancel,
  cancel,
  note,
  log,
} from '@clack/prompts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'cigars');

/** Bail out cleanly on Ctrl-C / Esc. */
function guard(value) {
  if (isCancel(value)) {
    cancel('Nothing written.');
    process.exit(0);
  }
  return value;
}

const required = (label) => (value) => {
  if (!value || !value.trim()) return `${label} is required.`;
};

function slugify(input) {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function todayISO() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** True only for a real calendar date in YYYY-MM-DD form. */
function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Quote a string for YAML — always, so ':' and '#' can't break the parse. */
function yamlString(value) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Pick a filename that doesn't collide with an existing entry. */
async function uniqueFilename(dir, date, slug) {
  let existing = [];
  try {
    existing = await readdir(dir);
  } catch {
    // Directory not created yet — nothing can collide.
  }
  const base = `${date}-${slug}`;
  if (!existing.includes(`${base}.md`)) return `${base}.md`;
  for (let n = 2; ; n++) {
    if (!existing.includes(`${base}-${n}.md`)) return `${base}-${n}.md`;
  }
}

const RATINGS = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0];

async function main() {
  intro('New cigar entry');

  const name = guard(
    await text({
      message: 'Cigar name',
      placeholder: 'Padron 1964 Anniversary',
      validate: required('Name'),
    })
  ).trim();

  const brand = guard(
    await text({ message: 'Brand', placeholder: 'Padron', validate: required('Brand') })
  ).trim();

  const vitola = guard(
    await text({ message: 'Vitola', placeholder: 'Toro', validate: required('Vitola') })
  ).trim();

  const length = guard(
    await text({ message: 'Length (blank to skip)', placeholder: '4 7/8"' })
  ).trim();

  const ringGauge = guard(
    await text({
      message: 'Ring gauge (blank to skip)',
      placeholder: '50',
      validate: (value) => {
        if (!value || !value.trim()) return;
        if (!/^\d+$/.test(value.trim())) return 'Enter a whole number, e.g. 50.';
      },
    })
  ).trim();

  const wrapper = guard(
    await text({ message: 'Wrapper (blank to skip)', placeholder: 'Maduro' })
  ).trim();

  const country = guard(
    await text({ message: 'Country (blank to skip)', placeholder: 'Cuba' })
  ).trim();

  const strength = guard(
    await select({
      message: 'Strength',
      options: [
        { value: 'medium', label: 'Medium' },
        { value: 'mild', label: 'Mild' },
        { value: 'full', label: 'Full' },
        { value: '', label: 'Skip' },
      ],
      initialValue: 'medium',
    })
  );

  const smokedAt = guard(
    await text({
      message: 'Smoked at (blank to skip)',
      placeholder: 'No. 6 Cavendish, London',
    })
  ).trim();

  // Usually the same place when it's a lounge, so offer that as the default.
  const boughtAt = guard(
    await text({
      message: smokedAt
        ? 'Bought at (Enter to reuse "smoked at", "-" to skip)'
        : 'Bought at (blank to skip)',
      placeholder: smokedAt || 'Sautter, Mayfair',
      defaultValue: smokedAt,
    })
  ).trim();

  const dateSmoked = guard(
    await text({
      message: 'Date smoked',
      placeholder: todayISO(),
      defaultValue: todayISO(),
      validate: (value) => {
        if (!value) return; // defaultValue kicks in
        if (!isValidDate(value.trim())) return 'Use YYYY-MM-DD, e.g. 2026-07-30.';
      },
    })
  ).trim();

  // Free text so bands survive as written — ">£40" beats a fake exact figure.
  const pricePaid = guard(
    await text({
      message: 'Price paid (blank to skip)',
      placeholder: '£32.50, >£40, ~£25',
    })
  ).trim();

  const rating = guard(
    await select({
      message: 'Rating',
      options: [
        ...RATINGS.map((r) => ({
          value: String(r),
          label: `${'★'.repeat(Math.floor(r))}${r % 1 ? '½' : ''} ${r.toFixed(1)}`.trim(),
        })),
        { value: '', label: 'Not rated yet' },
      ],
      initialValue: '4',
    })
  );

  const note = guard(
    await text({
      message: 'Note — occasion, company (blank to skip)',
      placeholder: 'Smoked with Rob Marriott',
    })
  ).trim();

  const pairing = guard(
    await text({ message: 'Pairing (blank to skip)', placeholder: 'Espresso' })
  ).trim();

  const photo = guard(
    await text({
      message: 'Photo — path under public/ or a URL (blank to skip)',
      placeholder: 'cigars/padron-1964.jpg',
    })
  ).trim();

  const isUrl = /^https?:\/\//i.test(photo);

  const lines = [
    '---',
    `name: ${yamlString(name)}`,
    `brand: ${yamlString(brand)}`,
    `vitola: ${yamlString(vitola)}`,
  ];
  if (length) lines.push(`length: ${yamlString(length)}`);
  if (ringGauge) lines.push(`ringGauge: ${Number(ringGauge)}`);
  if (wrapper) lines.push(`wrapper: ${yamlString(wrapper)}`);
  if (country) lines.push(`country: ${yamlString(country)}`);
  if (strength) lines.push(`strength: ${strength}`);
  if (boughtAt && boughtAt !== '-') lines.push(`boughtAt: ${yamlString(boughtAt)}`);
  if (smokedAt) lines.push(`smokedAt: ${yamlString(smokedAt)}`);
  lines.push(`dateSmoked: ${dateSmoked}`);
  if (pricePaid) lines.push(`pricePaid: ${yamlString(pricePaid)}`);
  if (rating) lines.push(`rating: ${rating}`);
  if (pairing) lines.push(`pairing: ${yamlString(pairing)}`);
  if (note) lines.push(`note: ${yamlString(note)}`);
  if (photo) lines.push(`photo: ${yamlString(isUrl ? photo : photo.replace(/^\//, ''))}`);
  lines.push('---', '', 'Tasting notes go here.', '');

  await mkdir(CONTENT_DIR, { recursive: true });
  const filename = await uniqueFilename(CONTENT_DIR, dateSmoked, slugify(name));
  const filepath = path.join(CONTENT_DIR, filename);
  await writeFile(filepath, lines.join('\n'), 'utf8');

  note(path.relative(ROOT, filepath), 'Written');
  if (photo && !isUrl) {
    log.info(`Remember to drop the image at public/${photo.replace(/^\//, '')}`);
  }
  outro('Now open it and write the tasting notes.');
}

main().catch((err) => {
  cancel(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
