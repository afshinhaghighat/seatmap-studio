import type { Venue } from './types';

export interface ValidationIssue {
  /** JSON path to the problem, e.g. `sections[0].rows[2].seats[4].id`. */
  path: string;
  message: string;
}

export type ValidationResult =
  | { ok: true; venue: Venue; issues: [] }
  | { ok: false; venue: undefined; issues: ValidationIssue[] };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/**
 * Validate untrusted venue JSON (for example a fixture fetched at runtime)
 * before handing it to the picker. Collects every issue rather than stopping
 * at the first one, so a broken fixture can be fixed in one pass.
 *
 * Checks performed:
 * - required fields and types
 * - unique seat, row and section IDs
 * - every seat references an existing price tier
 * - prices are non-negative integer minor units
 * - seat coordinates are finite numbers
 */
export function validateVenue(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  const push = (path: string, message: string) => issues.push({ path, message });

  if (!isObject(input)) {
    return { ok: false, venue: undefined, issues: [{ path: '', message: 'Venue must be an object.' }] };
  }

  if (input.schemaVersion !== 1) push('schemaVersion', 'Expected schemaVersion 1.');
  if (!isNonEmptyString(input.id)) push('id', 'Expected a non-empty string.');
  if (!isNonEmptyString(input.name)) push('name', 'Expected a non-empty string.');
  if (typeof input.currency !== 'string' || !/^[A-Z]{3}$/.test(input.currency)) {
    push('currency', 'Expected an ISO 4217 currency code such as "GBP".');
  }

  if (!isObject(input.viewBox) || !isFiniteNumber(input.viewBox.width) || !isFiniteNumber(input.viewBox.height)) {
    push('viewBox', 'Expected { width: number, height: number }.');
  } else if (input.viewBox.width <= 0 || input.viewBox.height <= 0) {
    push('viewBox', 'width and height must be positive.');
  }

  if (input.seatRadius !== undefined && (!isFiniteNumber(input.seatRadius) || input.seatRadius <= 0)) {
    push('seatRadius', 'Expected a positive number.');
  }

  if (input.stage !== undefined) {
    const s = input.stage;
    if (!isObject(s) || ![s.x, s.y, s.width, s.height].every(isFiniteNumber)) {
      push('stage', 'Expected { x, y, width, height } numbers.');
    }
  }

  const tierIds = new Set<string>();
  if (!Array.isArray(input.priceTiers) || input.priceTiers.length === 0) {
    push('priceTiers', 'Expected a non-empty array.');
  } else {
    input.priceTiers.forEach((t, i) => {
      const p = `priceTiers[${i}]`;
      if (!isObject(t)) return push(p, 'Expected an object.');
      if (!isNonEmptyString(t.id)) push(`${p}.id`, 'Expected a non-empty string.');
      else if (tierIds.has(t.id)) push(`${p}.id`, `Duplicate price tier id "${t.id}".`);
      else tierIds.add(t.id);
      if (!isNonEmptyString(t.name)) push(`${p}.name`, 'Expected a non-empty string.');
      if (!Number.isInteger(t.priceMinor) || (t.priceMinor as number) < 0) {
        push(`${p}.priceMinor`, 'Expected a non-negative integer in minor units (e.g. pence).');
      }
    });
  }

  const sectionIds = new Set<string>();
  const rowIds = new Set<string>();
  const seatIds = new Set<string>();

  if (!Array.isArray(input.sections) || input.sections.length === 0) {
    push('sections', 'Expected a non-empty array.');
  } else {
    input.sections.forEach((section, si) => {
      const sp = `sections[${si}]`;
      if (!isObject(section)) return push(sp, 'Expected an object.');
      if (!isNonEmptyString(section.id)) push(`${sp}.id`, 'Expected a non-empty string.');
      else if (sectionIds.has(section.id)) push(`${sp}.id`, `Duplicate section id "${section.id}".`);
      else sectionIds.add(section.id);
      if (!isNonEmptyString(section.name)) push(`${sp}.name`, 'Expected a non-empty string.');
      if (!Array.isArray(section.rows)) return push(`${sp}.rows`, 'Expected an array.');

      section.rows.forEach((row, ri) => {
        const rp = `${sp}.rows[${ri}]`;
        if (!isObject(row)) return push(rp, 'Expected an object.');
        if (!isNonEmptyString(row.id)) push(`${rp}.id`, 'Expected a non-empty string.');
        else if (rowIds.has(row.id)) push(`${rp}.id`, `Duplicate row id "${row.id}".`);
        else rowIds.add(row.id);
        if (!isNonEmptyString(row.label)) push(`${rp}.label`, 'Expected a non-empty string.');
        if (!Array.isArray(row.seats)) return push(`${rp}.seats`, 'Expected an array.');

        row.seats.forEach((seat, ci) => {
          const cp = `${rp}.seats[${ci}]`;
          if (!isObject(seat)) return push(cp, 'Expected an object.');
          if (!isNonEmptyString(seat.id)) push(`${cp}.id`, 'Expected a non-empty string.');
          else if (seatIds.has(seat.id)) push(`${cp}.id`, `Duplicate seat id "${seat.id}".`);
          else seatIds.add(seat.id);
          if (!isNonEmptyString(seat.label)) push(`${cp}.label`, 'Expected a non-empty string.');
          if (!isFiniteNumber(seat.x) || !isFiniteNumber(seat.y)) push(cp, 'x and y must be finite numbers.');
          if (typeof seat.priceTierId !== 'string' || !tierIds.has(seat.priceTierId)) {
            push(`${cp}.priceTierId`, `Unknown price tier "${String(seat.priceTierId)}".`);
          }
          if (seat.features !== undefined && (!Array.isArray(seat.features) || !seat.features.every((f) => typeof f === 'string'))) {
            push(`${cp}.features`, 'Expected an array of strings.');
          }
        });
      });
    });
  }

  if (issues.length > 0) return { ok: false, venue: undefined, issues };
  return { ok: true, venue: input as unknown as Venue, issues: [] };
}

/** Like {@link validateVenue} but throws a readable error. Handy in tests and build scripts. */
export function assertValidVenue(input: unknown): Venue {
  const result = validateVenue(input);
  if (!result.ok) {
    const lines = result.issues.map((i) => `  - ${i.path || '(root)'}: ${i.message}`).join('\n');
    throw new Error(`Invalid venue:\n${lines}`);
  }
  return result.venue;
}
