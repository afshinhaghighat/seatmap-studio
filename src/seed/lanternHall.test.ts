import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateVenue } from 'react-seatmap-kit/core';
import { parseVenue, serializeVenue } from '../core/schema';
import { seatCount } from '../core/commands';
import { buildLanternHall } from './lanternHall';

const file = resolve(import.meta.dirname, '../../examples/lantern-hall.json');

describe('seeded venue', () => {
  const venue = buildLanternHall();

  it('passes the studio schema and React Seatmap Kit validation', () => {
    expect(parseVenue(venue).ok).toBe(true);
    expect(validateVenue(venue).issues).toEqual([]);
  });

  it('has three sections, four tiers and a few hundred seats', () => {
    expect(venue.sections.map((s) => s.name)).toEqual(['Stalls', 'Circle', 'Boxes']);
    expect(venue.priceTiers).toHaveLength(4);
    expect(seatCount(venue)).toBeGreaterThan(250);
  });

  it('matches examples/lantern-hall.json (run `npm run seed` to update)', () => {
    const json = serializeVenue(venue);
    if (process.env.UPDATE_SEED || !existsSync(file)) writeFileSync(file, json);
    expect(readFileSync(file, 'utf8')).toBe(json);
  });
});
