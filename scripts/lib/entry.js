/** Shared helpers for the entry-writing scripts (new-entry, smoke). */
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { isCancel, cancel } from '@clack/prompts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'cigars');

/** Bail out cleanly on Ctrl-C / Esc. */
export function guard(value) {
  if (isCancel(value)) {
    cancel('Nothing written.');
    process.exit(0);
  }
  return value;
}

export const required = (label) => (value) => {
  if (!value || !value.trim()) return `${label} is required.`;
};

export function slugify(input) {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function todayISO() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** True only for a real calendar date in YYYY-MM-DD form. */
export function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export const dateValidator = (value) => {
  if (!value) return; // defaultValue kicks in
  if (!isValidDate(value.trim())) return 'Use YYYY-MM-DD, e.g. 2026-07-30.';
};

/** Quote a string for YAML — always, so ':' and '#' can't break the parse. */
export function yamlString(value) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Pick a filename that doesn't collide with an existing entry. */
export async function uniqueFilename(dir, date, slug) {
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

export const RATINGS = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0];

export function ratingOptions({ includeSkip = true } = {}) {
  const options = RATINGS.map((r) => ({
    value: String(r),
    label: `${'★'.repeat(Math.floor(r))}${r % 1 ? '½' : ''} ${r.toFixed(1)}`.trim(),
  }));
  if (includeSkip) options.push({ value: '', label: 'Not rated yet' });
  return options;
}

export const STRENGTH_OPTIONS = [
  { value: 'medium', label: 'Medium' },
  { value: 'mild', label: 'Mild' },
  { value: 'full', label: 'Full' },
  { value: '', label: 'Skip' },
];

/** The body text a not-yet-smoked entry starts with. */
export const HUMIDOR_BODY = 'Not smoked yet.';
export const NOTES_BODY = 'Tasting notes go here.';

/* ── Frontmatter rewriting ─────────────────────────────────────────────
   Deliberately not a general YAML parser. These files are written by the
   scripts in this directory, so top-level `key: value` lines are all we
   ever need to read or change. Kept pure and exported so it can be tested
   without driving the prompts. */

export function splitFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;
  return { frontmatter: match[1], body: match[2] };
}

export function readField(frontmatter, key) {
  const line = frontmatter.split('\n').find((l) => l.startsWith(`${key}:`));
  if (!line) return null;
  const raw = line.slice(key.length + 1).trim();
  // Unquote and unescape, matching what yamlString() writes.
  if (raw.startsWith('"') && raw.endsWith('"')) {
    return raw.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return raw;
}

/** Drop a key's line if present. */
export function removeField(lines, key) {
  return lines.filter((l) => !l.startsWith(`${key}:`));
}

/**
 * Insert `line` after the last of `afterKeys` that exists, so the rewritten
 * frontmatter keeps roughly the schema's field order instead of appending
 * everything to the bottom.
 */
export function insertAfter(lines, afterKeys, line) {
  let index = -1;
  for (const key of afterKeys) {
    const found = lines.findIndex((l) => l.startsWith(`${key}:`));
    if (found > index) index = found;
  }
  const out = [...lines];
  out.splice(index + 1, 0, line);
  return out;
}

/** Read `quantity`, defaulting to 1 when absent or unparseable. */
export function readQuantity(frontmatter) {
  const raw = readField(frontmatter, 'quantity');
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/**
 * Set an entry's `quantity`, replacing the existing line or inserting one.
 * Used to decrement stock when one is taken from a multi-cigar entry.
 */
export function setQuantity(source, quantity) {
  const parts = splitFrontmatter(source);
  if (!parts) throw new Error('No frontmatter found.');

  let lines = removeField(parts.frontmatter.split('\n'), 'quantity');
  lines = insertAfter(lines, ['status'], `quantity: ${quantity}`);
  return `---\n${lines.join('\n')}\n---\n\n${parts.body.replace(/^\n+/, '')}`;
}

/**
 * Turn a humidor entry's file contents into a smoked one. Pure — takes the
 * source text, returns the new source text.
 *
 * Also used to split one cigar off a multi-cigar humidor entry: the result is
 * a standalone smoked record, and the caller decrements the original's stock.
 */
export function applySmoke(source, { dateSmoked, smokedAt, rating, pairing, note }) {
  const parts = splitFrontmatter(source);
  if (!parts) throw new Error('No frontmatter found.');

  let lines = parts.frontmatter.split('\n');

  // Drop the humidor marker and anything we're about to rewrite, so re-running
  // against a part-edited file can't leave duplicate keys. `quantity` goes too:
  // a smoked entry always stands for exactly one cigar.
  lines = removeField(lines, 'status');
  lines = removeField(lines, 'quantity');
  for (const key of ['dateSmoked', 'smokedAt', 'rating', 'pairing']) {
    lines = removeField(lines, key);
  }
  if (note) lines = removeField(lines, 'note');

  if (smokedAt) {
    lines = insertAfter(lines, ['boughtAt', 'strength', 'vitola'], `smokedAt: ${yamlString(smokedAt)}`);
  }
  lines = insertAfter(lines, ['dateAcquired', 'smokedAt', 'boughtAt'], `dateSmoked: ${dateSmoked}`);
  if (rating) lines = insertAfter(lines, ['pricePaid', 'dateSmoked'], `rating: ${rating}`);
  if (pairing) {
    lines = insertAfter(lines, ['rating', 'dateSmoked'], `pairing: ${yamlString(pairing)}`);
  }
  if (note) {
    lines = insertAfter(lines, ['pairing', 'rating', 'dateSmoked'], `note: ${yamlString(note)}`);
  }

  // Swap the "not smoked yet" placeholder for the tasting-notes one, but never
  // overwrite anything already written there.
  const body = parts.body.trim() === HUMIDOR_BODY ? `${NOTES_BODY}\n` : parts.body;

  return `---\n${lines.join('\n')}\n---\n\n${body.replace(/^\n+/, '')}`;
}
