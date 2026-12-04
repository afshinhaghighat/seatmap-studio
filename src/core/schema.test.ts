import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateVenue } from 'react-seatmap-kit/core';
import { parseVenue, parseVenueJson, serializeVenue, toStudioFile } from './schema';
import { buildLanternHall } from '../seed/lanternHall';

const example = (name: string) => readFileSync(resolve(import.meta.dirname, '../../examples', name), 'utf8');

describe('parseVenue', () => {
  it('accepts a plain React Seatmap Kit venue', () => {
    const r = parseVenueJson(example('lantern-hall.json'));
    expect(r.ok).toBe(true);
    expect(r.ok && r.source).toBe('venue');
  });

  it('accepts a studio save file and unwraps the venue', () => {
    const r = parseVenueJson(example('studio-theatre.studio.json'));
    expect(r.ok).toBe(true);
    expect(r.ok && r.source).toBe('studio-file');
    expect(r.venue?.name).toBe('Studio Theatre');
  });

  it('rejects duplicate seat IDs and says where the first one was', () => {
    const r = parseVenueJson(example('broken-duplicate-ids.json'));
    expect(r.ok).toBe(false);
    expect(r.issues).toEqual([
      {
        path: 'sections[0].rows[1].seats[0].id',
        message: 'Duplicate seat ID "main-A-1" (first used at sections[0].rows[0].seats[0]).',
      },
    ]);
  });

  it('rejects seats that point at a missing price tier', () => {
    const r = parseVenueJson(example('broken-unknown-tier.json'));
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ path: 'sections[0].rows[0].seats[1].priceTierId' });
  });

  it('reports JSON syntax errors as one issue', () => {
    const r = parseVenueJson('{"schemaVersion": 1,');
    expect(r.ok).toBe(false);
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]!.message).toMatch(/^Not valid JSON/);
  });

  it('collects every shape problem with JSON paths', () => {
    const r = parseVenue({ schemaVersion: 2, id: '', name: 'x', currency: 'pounds', viewBox: { width: 0, height: 10 }, priceTiers: [], sections: [] });
    expect(r.ok).toBe(false);
    const paths = r.issues.map((i) => i.path);
    expect(paths).toEqual(expect.arrayContaining(['schemaVersion', 'id', 'currency', 'viewBox.width', 'priceTiers', 'sections']));
  });

  it('prefixes paths inside a studio file with venue.', () => {
    const venue = buildLanternHall();
    const broken = structuredClone(venue);
    broken.sections[0]!.rows[0]!.seats[1]!.id = broken.sections[0]!.rows[0]!.seats[0]!.id;
    const r = parseVenue(toStudioFile(broken));
    expect(r.issues[0]!.path).toBe('venue.sections[0].rows[0].seats[1].id');
  });

  it('rejects a studio file from a future format version', () => {
    const r = parseVenue({ format: 'seatmap-studio', formatVersion: 2, venue: buildLanternHall() });
    expect(r.ok).toBe(false);
    expect(r.issues[0]!.path).toBe('formatVersion');
  });
});

describe('serializeVenue', () => {
  it('round-trips and stays valid for React Seatmap Kit', () => {
    const venue = buildLanternHall();
    const back = parseVenueJson(serializeVenue(venue));
    expect(back.ok).toBe(true);
    expect(back.venue).toEqual(venue);
    expect(validateVenue(back.venue).ok).toBe(true);
  });
});
