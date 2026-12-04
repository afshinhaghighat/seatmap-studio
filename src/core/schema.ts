import { z } from 'zod';
import type { Venue } from 'react-seatmap-kit/core';

/**
 * Zod schemas for the venue format React Seatmap Kit renders (`schemaVersion: 1`)
 * and for the studio's own save file, which wraps a venue in a versioned envelope.
 *
 * The studio never invents fields: whatever it exports is a plain kit venue, so
 * `<SeatPicker venue={json} />` works with no adapter.
 */

const id = z.string().trim().min(1, 'Expected a non-empty string.');
const finite = z.number().refine(Number.isFinite, 'Expected a finite number.');

export const SEAT_FEATURES = ['wheelchair', 'companion', 'step-free', 'aisle', 'restricted-view'] as const;
export type KnownSeatFeature = (typeof SEAT_FEATURES)[number];

export const seatSchema = z.object({
  id,
  label: id,
  x: finite,
  y: finite,
  priceTierId: id,
  features: z.array(z.string()).optional(),
});

export const rowSchema = z.object({
  id,
  label: id,
  seats: z.array(seatSchema),
});

export const sectionSchema = z.object({
  id,
  name: id,
  rows: z.array(rowSchema),
});

export const priceTierSchema = z.object({
  id,
  name: id,
  priceMinor: z.number().int('Expected integer minor units (e.g. pence).').min(0, 'Prices cannot be negative.'),
  color: z.string().optional(),
});

export const stageSchema = z.object({
  x: finite,
  y: finite,
  width: finite.refine((n) => n > 0, 'Must be positive.'),
  height: finite.refine((n) => n > 0, 'Must be positive.'),
  label: z.string().optional(),
});

export const venueSchema = z.object({
  schemaVersion: z.literal(1, 'Expected schemaVersion 1 (the React Seatmap Kit format).'),
  id,
  name: id,
  currency: z.string().regex(/^[A-Z]{3}$/, 'Expected an ISO 4217 code such as "GBP".'),
  viewBox: z.object({
    width: finite.refine((n) => n > 0, 'Must be positive.'),
    height: finite.refine((n) => n > 0, 'Must be positive.'),
  }),
  seatRadius: finite.refine((n) => n > 0, 'Must be positive.').optional(),
  stage: stageSchema.optional(),
  priceTiers: z.array(priceTierSchema).min(1, 'A venue needs at least one price tier.'),
  sections: z.array(sectionSchema).min(1, 'A venue needs at least one section.'),
});

/** Current version of the studio save-file envelope. */
export const STUDIO_FORMAT_VERSION = 1 as const;

export const studioFileSchema = z.object({
  format: z.literal('seatmap-studio'),
  formatVersion: z.literal(STUDIO_FORMAT_VERSION),
  savedAt: z.string().optional(),
  venue: z.unknown(),
});

export type StudioFile = {
  format: 'seatmap-studio';
  formatVersion: typeof STUDIO_FORMAT_VERSION;
  savedAt?: string;
  venue: Venue;
};

export interface Issue {
  /** JSON path, e.g. `sections[0].rows[2].seats[4].id`. Empty for the root. */
  path: string;
  message: string;
}

function formatPath(path: readonly PropertyKey[]): string {
  return path
    .map((p, i) => (typeof p === 'number' ? `[${p}]` : i === 0 ? String(p) : `.${String(p)}`))
    .join('');
}

/**
 * Cross-reference checks Zod's shape validation can't express: unique IDs at every
 * level and seats pointing at real price tiers. Returns every problem found.
 */
export function referentialIssues(venue: Venue): Issue[] {
  const issues: Issue[] = [];
  const tierIds = new Set<string>();
  venue.priceTiers.forEach((t, i) => {
    if (tierIds.has(t.id)) issues.push({ path: `priceTiers[${i}].id`, message: `Duplicate price tier ID "${t.id}".` });
    tierIds.add(t.id);
  });

  const sectionIds = new Set<string>();
  const rowIds = new Set<string>();
  const seatIds = new Map<string, string>();
  venue.sections.forEach((section, si) => {
    const sp = `sections[${si}]`;
    if (sectionIds.has(section.id)) issues.push({ path: `${sp}.id`, message: `Duplicate section ID "${section.id}".` });
    sectionIds.add(section.id);
    section.rows.forEach((row, ri) => {
      const rp = `${sp}.rows[${ri}]`;
      if (rowIds.has(row.id)) issues.push({ path: `${rp}.id`, message: `Duplicate row ID "${row.id}".` });
      rowIds.add(row.id);
      row.seats.forEach((seat, ci) => {
        const cp = `${rp}.seats[${ci}]`;
        const first = seatIds.get(seat.id);
        if (first) {
          issues.push({ path: `${cp}.id`, message: `Duplicate seat ID "${seat.id}" (first used at ${first}).` });
        } else {
          seatIds.set(seat.id, cp);
        }
        if (!tierIds.has(seat.priceTierId)) {
          issues.push({ path: `${cp}.priceTierId`, message: `Unknown price tier "${seat.priceTierId}".` });
        }
      });
    });
  });
  return issues;
}

export type VenueResult =
  | { ok: true; venue: Venue; source: 'venue' | 'studio-file'; issues: [] }
  | { ok: false; venue: undefined; issues: Issue[] };

/**
 * Validate an unknown value as a venue. Accepts either a bare kit venue or a
 * studio save file (`{ format: 'seatmap-studio', formatVersion: 1, venue }`).
 */
export function parseVenue(input: unknown): VenueResult {
  let candidate = input;
  let source: 'venue' | 'studio-file' = 'venue';
  let prefix = '';

  if (typeof input === 'object' && input !== null && 'format' in input) {
    const file = studioFileSchema.safeParse(input);
    if (!file.success) {
      return { ok: false, venue: undefined, issues: zodIssues(file.error) };
    }
    candidate = file.data.venue;
    source = 'studio-file';
    prefix = 'venue.';
  }

  const parsed = venueSchema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, venue: undefined, issues: zodIssues(parsed.error, prefix) };
  }
  const venue = parsed.data as Venue;
  const refs = referentialIssues(venue);
  if (refs.length > 0) {
    return { ok: false, venue: undefined, issues: refs.map((i) => ({ ...i, path: prefix + i.path })) };
  }
  return { ok: true, venue, source, issues: [] };
}

/** Parse JSON text, then {@link parseVenue}. Syntax errors become a single issue. */
export function parseVenueJson(text: string): VenueResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return {
      ok: false,
      venue: undefined,
      issues: [{ path: '', message: `Not valid JSON: ${(err as Error).message}` }],
    };
  }
  return parseVenue(data);
}

function zodIssues(error: z.ZodError, prefix = ''): Issue[] {
  return error.issues.map((i) => ({
    path: prefix + formatPath(i.path),
    message: i.message,
  }));
}

/** Wrap a venue in the studio save-file envelope. */
export function toStudioFile(venue: Venue, savedAt = new Date().toISOString()): StudioFile {
  return { format: 'seatmap-studio', formatVersion: STUDIO_FORMAT_VERSION, savedAt, venue };
}

/** Serialize a venue for React Seatmap Kit. Stable key order, two-space indent. */
export function serializeVenue(venue: Venue): string {
  return `${JSON.stringify(venue, null, 2)}\n`;
}
