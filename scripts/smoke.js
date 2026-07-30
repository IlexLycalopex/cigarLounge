#!/usr/bin/env node
/**
 * `npm run smoke` — light one from the humidor.
 *
 * Picks a resting cigar, asks for the details you only know afterwards, and
 * rewrites its frontmatter in place: status becomes `smoked` and the smoke
 * fields are filled in. Same file, same URL, so the entry keeps its history
 * and git shows the whole journey as one record.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { intro, outro, text, select, note, log } from '@clack/prompts';
import {
  ROOT,
  CONTENT_DIR,
  guard,
  todayISO,
  dateValidator,
  ratingOptions,
  splitFrontmatter,
  readField,
  applySmoke,
} from './lib/entry.js';

async function loadHumidorEntries() {
  let filenames = [];
  try {
    filenames = (await readdir(CONTENT_DIR)).filter((f) => f.endsWith('.md'));
  } catch {
    return [];
  }

  const entries = [];
  for (const filename of filenames) {
    const filepath = path.join(CONTENT_DIR, filename);
    const source = await readFile(filepath, 'utf8');
    const parts = splitFrontmatter(source);
    if (!parts) continue;
    if (readField(parts.frontmatter, 'status') !== 'humidor') continue;

    entries.push({
      filename,
      filepath,
      source,
      name: readField(parts.frontmatter, 'name') ?? filename,
      brand: readField(parts.frontmatter, 'brand') ?? '',
      dateAcquired: readField(parts.frontmatter, 'dateAcquired'),
    });
  }

  // Longest-resting first, matching the humidor page.
  return entries.sort((a, b) => (a.dateAcquired ?? '').localeCompare(b.dateAcquired ?? ''));
}

async function main() {
  intro('Smoke one from the humidor');

  const humidor = await loadHumidorEntries();
  if (humidor.length === 0) {
    log.warn('Nothing in the humidor. Add one with `npm run new-entry`.');
    outro('Nothing to do.');
    return;
  }

  const chosen = guard(
    await select({
      message: 'Which one?',
      options: humidor.map((entry) => ({
        value: entry.filename,
        label: `${entry.brand} ${entry.name}`.trim(),
        hint: entry.dateAcquired ? `acquired ${entry.dateAcquired}` : undefined,
      })),
    })
  );

  const entry = humidor.find((e) => e.filename === chosen);

  const dateSmoked = guard(
    await text({
      message: 'Date smoked',
      placeholder: todayISO(),
      defaultValue: todayISO(),
      validate: dateValidator,
    })
  ).trim();

  const smokedAt = guard(
    await text({ message: 'Smoked at (blank to skip)', placeholder: 'Garden, home' })
  ).trim();

  const rating = guard(
    await select({ message: 'Rating', options: ratingOptions(), initialValue: '4' })
  );

  const pairing = guard(
    await text({ message: 'Pairing (blank to skip)', placeholder: 'Espresso' })
  ).trim();

  const noteText = guard(
    await text({
      message: 'Note — occasion, company (blank to skip)',
      placeholder: 'Smoked with Rob Marriott',
    })
  ).trim();

  const output = applySmoke(entry.source, {
    dateSmoked,
    smokedAt,
    rating,
    pairing,
    note: noteText,
  });
  await writeFile(entry.filepath, output, 'utf8');

  note(path.relative(ROOT, entry.filepath), 'Moved to the log');
  outro('Now open it and write the tasting notes.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
