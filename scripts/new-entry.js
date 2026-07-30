#!/usr/bin/env node
/**
 * `npm run new-entry` — writes a cigar entry, either straight into the log as
 * something you've smoked, or into the humidor to be smoked later.
 *
 * Tasting notes (the markdown body) are left as a placeholder to fill in by
 * hand afterwards. To move a humidor entry into the log, use `npm run smoke`.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { intro, outro, text, select, note, log } from '@clack/prompts';
import {
  ROOT,
  CONTENT_DIR,
  guard,
  required,
  slugify,
  todayISO,
  dateValidator,
  yamlString,
  uniqueFilename,
  ratingOptions,
  STRENGTH_OPTIONS,
  HUMIDOR_BODY,
  NOTES_BODY,
} from './lib/entry.js';

async function main() {
  intro('New cigar entry');

  const status = guard(
    await select({
      message: 'What is this?',
      options: [
        { value: 'smoked', label: 'One I smoked', hint: 'goes straight into the log' },
        { value: 'humidor', label: 'One for the humidor', hint: 'to be smoked later' },
      ],
      initialValue: 'smoked',
    })
  );
  const forHumidor = status === 'humidor';

  // Boxes and handfuls are one entry with a count — `npm run smoke` splits
  // them off one at a time.
  const quantity = forHumidor
    ? guard(
        await text({
          message: 'How many?',
          placeholder: '1',
          defaultValue: '1',
          validate: (value) => {
            if (!value || !value.trim()) return; // defaultValue kicks in
            if (!/^\d+$/.test(value.trim()) || Number(value) < 1) {
              return 'Enter a whole number of 1 or more.';
            }
          },
        })
      ).trim()
    : '1';

  const name = guard(
    await text({
      message: 'Cigar name',
      placeholder: 'Epicure No. 2',
      validate: required('Name'),
    })
  ).trim();

  const brand = guard(
    await text({ message: 'Brand', placeholder: 'Hoyo de Monterrey', validate: required('Brand') })
  ).trim();

  const vitola = guard(
    await text({ message: 'Vitola', placeholder: 'Robusto', validate: required('Vitola') })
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
    await select({ message: 'Strength', options: STRENGTH_OPTIONS, initialValue: 'medium' })
  );

  // A humidor cigar hasn't been smoked anywhere yet.
  const smokedAt = forHumidor
    ? ''
    : guard(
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

  const dateAcquired = forHumidor
    ? guard(
        await text({
          message: 'Date acquired',
          placeholder: todayISO(),
          defaultValue: todayISO(),
          validate: dateValidator,
        })
      ).trim()
    : '';

  const dateSmoked = forHumidor
    ? ''
    : guard(
        await text({
          message: 'Date smoked',
          placeholder: todayISO(),
          defaultValue: todayISO(),
          validate: dateValidator,
        })
      ).trim();

  // Free text so bands survive as written — ">£40" beats a fake exact figure.
  const pricePaid = guard(
    await text({
      message: 'Price paid (blank to skip)',
      placeholder: '£32.50, >£40, ~£25',
    })
  ).trim();

  const rating = forHumidor
    ? ''
    : guard(await select({ message: 'Rating', options: ratingOptions(), initialValue: '4' }));

  const pairing = forHumidor
    ? ''
    : guard(await text({ message: 'Pairing (blank to skip)', placeholder: 'Espresso' })).trim();

  const noteText = guard(
    await text({
      message: forHumidor
        ? 'Note — where it came from, why (blank to skip)'
        : 'Note — occasion, company (blank to skip)',
      placeholder: forHumidor ? 'Birthday gift from Rob' : 'Smoked with Rob Marriott',
    })
  ).trim();

  const photo = guard(
    await text({
      message: 'Photo — path under public/ or a URL (blank to skip)',
      placeholder: 'cigars/hoyo-epicure.jpg',
    })
  ).trim();

  const isUrl = /^https?:\/\//i.test(photo);

  const lines = ['---'];
  if (forHumidor) lines.push('status: humidor');
  if (Number(quantity) > 1) lines.push(`quantity: ${Number(quantity)}`);
  lines.push(
    `name: ${yamlString(name)}`,
    `brand: ${yamlString(brand)}`,
    `vitola: ${yamlString(vitola)}`
  );
  if (length) lines.push(`length: ${yamlString(length)}`);
  if (ringGauge) lines.push(`ringGauge: ${Number(ringGauge)}`);
  if (wrapper) lines.push(`wrapper: ${yamlString(wrapper)}`);
  if (country) lines.push(`country: ${yamlString(country)}`);
  if (strength) lines.push(`strength: ${strength}`);
  if (boughtAt && boughtAt !== '-') lines.push(`boughtAt: ${yamlString(boughtAt)}`);
  if (smokedAt) lines.push(`smokedAt: ${yamlString(smokedAt)}`);
  if (dateAcquired) lines.push(`dateAcquired: ${dateAcquired}`);
  if (dateSmoked) lines.push(`dateSmoked: ${dateSmoked}`);
  if (pricePaid) lines.push(`pricePaid: ${yamlString(pricePaid)}`);
  if (rating) lines.push(`rating: ${rating}`);
  if (pairing) lines.push(`pairing: ${yamlString(pairing)}`);
  if (noteText) lines.push(`note: ${yamlString(noteText)}`);
  if (photo) lines.push(`photo: ${yamlString(isUrl ? photo : photo.replace(/^\//, ''))}`);
  lines.push('---', '', forHumidor ? HUMIDOR_BODY : NOTES_BODY, '');

  await mkdir(CONTENT_DIR, { recursive: true });
  // Humidor entries are filed under the date they were acquired; the filename
  // never changes afterwards, so the URL survives the move into the log.
  const filename = await uniqueFilename(
    CONTENT_DIR,
    forHumidor ? dateAcquired : dateSmoked,
    slugify(name)
  );
  const filepath = path.join(CONTENT_DIR, filename);
  await writeFile(filepath, lines.join('\n'), 'utf8');

  note(path.relative(ROOT, filepath), 'Written');
  if (photo && !isUrl) {
    log.info(`Remember to drop the image at public/${photo.replace(/^\//, '')}`);
  }
  outro(
    forHumidor
      ? `In the humidor. Run \`npm run smoke\` when you light ${Number(quantity) > 1 ? 'one' : 'it'}.`
      : 'Now open it and write the tasting notes.'
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
