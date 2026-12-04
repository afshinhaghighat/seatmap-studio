import type { Venue } from 'react-seatmap-kit/core';

/** "A", "B", … "Z", "AA", "AB", … — the usual row lettering. */
export function rowLetter(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** Convert a row letter back to its index, or -1 when it isn't a plain letter label. */
export function rowLetterIndex(label: string): number {
  if (!/^[A-Z]+$/.test(label)) return -1;
  let n = 0;
  for (const ch of label) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** The next unused row letter in a section, after the highest one already used. */
export function nextRowLabel(venue: Venue, sectionId: string): string {
  const section = venue.sections.find((s) => s.id === sectionId);
  const used = new Set(section?.rows.map((r) => r.label) ?? []);
  let i = Math.max(-1, ...(section?.rows.map((r) => rowLetterIndex(r.label)) ?? [])) + 1;
  while (used.has(rowLetter(i))) i++;
  return rowLetter(i);
}

/** Lower-case, dash-separated, safe for IDs. */
export function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

export interface IdPool {
  seats: Set<string>;
  rows: Set<string>;
  sections: Set<string>;
  tiers: Set<string>;
}

export function collectIds(venue: Venue): IdPool {
  const pool: IdPool = { seats: new Set(), rows: new Set(), sections: new Set(), tiers: new Set() };
  for (const t of venue.priceTiers) pool.tiers.add(t.id);
  for (const s of venue.sections) {
    pool.sections.add(s.id);
    for (const r of s.rows) {
      pool.rows.add(r.id);
      for (const seat of r.seats) pool.seats.add(seat.id);
    }
  }
  return pool;
}

/**
 * Return `base` if unused, otherwise `base~2`, `base~3`, … and reserve it.
 * Seat IDs are permanent once created: relabelling a seat never changes its ID,
 * because tickets and orders refer to it.
 */
export function uniqueId(base: string, used: Set<string>): string {
  let candidate = base;
  let n = 2;
  while (used.has(candidate)) candidate = `${base}~${n++}`;
  used.add(candidate);
  return candidate;
}
