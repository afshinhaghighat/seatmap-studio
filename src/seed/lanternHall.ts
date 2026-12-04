import type { Venue } from 'react-seatmap-kit/core';
import { addRow, setSeatFeature, setSeatTier } from '../core/commands';

/**
 * The seeded demo venue: a 400-seat-ish proscenium house with curved stalls, a
 * raised circle and two side boxes. Built with the same commands the editor
 * uses, so it exercises the real code path. `npm run seed` writes it to
 * examples/lantern-hall.json.
 */
export function buildLanternHall(): Venue {
  let venue: Venue = {
    schemaVersion: 1,
    id: 'lantern-hall',
    name: 'The Lantern Hall',
    currency: 'GBP',
    viewBox: { width: 1000, height: 780 },
    seatRadius: 10,
    stage: { x: 330, y: 34, width: 340, height: 64, label: 'Stage' },
    priceTiers: [
      { id: 'premium', name: 'Premium', priceMinor: 6800, color: '#c2410c' },
      { id: 'standard', name: 'Standard', priceMinor: 4500, color: '#0f766e' },
      { id: 'value', name: 'Value', priceMinor: 2400, color: '#4f46e5' },
      { id: 'box', name: 'Box', priceMinor: 8500, color: '#a16207' },
    ],
    sections: [
      { id: 'stalls', name: 'Stalls', rows: [] },
      { id: 'circle', name: 'Circle', rows: [] },
      { id: 'boxes', name: 'Boxes', rows: [] },
    ],
  };

  const spacing = 26;
  const add = (sectionId: string, label: string, y: number, halfWidth: number, curve: number, tier: string) => {
    const r = addRow(venue, {
      sectionId,
      label,
      start: { x: 500 - halfWidth, y },
      end: { x: 500 + halfWidth, y },
      spacing,
      curve,
      priceTierId: tier,
    });
    venue = r.venue;
    return r.seatIds;
  };

  // Stalls: ten curved rows widening towards the back.
  const stallRows: string[][] = [];
  const letters = 'ABCDEFGHJK'; // theatres often skip I
  for (let i = 0; i < letters.length; i++) {
    const tier = i >= 2 && i <= 5 ? 'premium' : i >= 8 ? 'value' : 'standard';
    stallRows.push(add('stalls', letters[i]!, 150 + i * 31, 150 + i * 13, 22 + i * 2.2, tier));
  }

  // Circle: four deeper-curved rows above a cross aisle.
  const circleRows: string[][] = [];
  for (let i = 0; i < 4; i++) {
    circleRows.push(add('circle', 'ABCD'[i]!, 520 + i * 32, 300 + i * 12, 46 + i * 3, i === 0 ? 'standard' : 'value'));
  }

  // Side boxes near the stage, numbered towards the stage.
  for (const [label, x0, x1, reverse] of [
    ['L', 70, 70, false],
    ['R', 930, 930, true],
  ] as const) {
    const r = addRow(venue, {
      sectionId: 'boxes',
      label,
      start: { x: x0, y: 150 },
      end: { x: x1, y: 228 },
      spacing,
      priceTierId: 'box',
      reverseNumbering: reverse,
    });
    venue = r.venue;
  }

  // Aisle seats at both ends of every stalls and circle row.
  const ends = [...stallRows, ...circleRows].flatMap((ids) => [ids[0]!, ids[ids.length - 1]!]);
  venue = setSeatFeature(venue, ends, 'aisle', true);

  // Step-free wheelchair spaces with companion seats at the rear of the stalls.
  const lastStalls = stallRows[stallRows.length - 1]!;
  const wheelchair = [lastStalls[0]!, lastStalls[lastStalls.length - 1]!];
  const companions = [lastStalls[1]!, lastStalls[lastStalls.length - 2]!];
  venue = setSeatFeature(venue, wheelchair, 'wheelchair', true);
  venue = setSeatFeature(venue, wheelchair, 'step-free', true);
  venue = setSeatFeature(venue, companions, 'companion', true);
  venue = setSeatTier(venue, [...wheelchair, ...companions], 'standard');

  // The back circle row sits behind a pillar at the far ends.
  const back = circleRows[circleRows.length - 1]!;
  venue = setSeatFeature(venue, [back[0]!, back[1]!, back[back.length - 2]!, back[back.length - 1]!], 'restricted-view', true);

  return venue;
}
