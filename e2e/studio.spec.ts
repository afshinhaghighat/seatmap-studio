import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const exportedVenue = async (page: Page) => JSON.parse((await page.getByTestId('export-json').textContent()) ?? '{}');

const seatCountText = (page: Page) => page.getByTestId('status-venue');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear();
      localStorage.setItem('seatmap-studio:tour', JSON.stringify({ open: false, done: [] }));
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('./');
  await expect(seatCountText(page)).toContainText('The Lantern Hall · 285 seats');
});

test('draw a row, then undo it', async ({ page }) => {
  await page.getByTestId('tool-row').click();
  const box = (await page.getByTestId('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.93);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.93, { steps: 10 });
  await page.mouse.up();

  await expect(page.getByTestId('history-panel')).toContainText(/Draw row L \(\d+ seats\)/);
  await expect(seatCountText(page)).not.toContainText('285 seats');

  await page.getByTestId('undo').click();
  await expect(seatCountText(page)).toContainText('285 seats');
});

test('adjust a single seat: relabel, reprice, mark wheelchair', async ({ page }) => {
  await page.locator('[data-seat-id="stalls-e-9"]').click();
  await expect(page.getByTestId('seat-id')).toHaveText('stalls-e-9');
  await page.getByTestId('seat-label').fill('9A');
  await page.getByTestId('seat-label').press('Enter');
  await page.getByTestId('tier-box').click();
  await page.getByTestId('feature-wheelchair').check({ force: true });

  await page.getByTestId('view-json').click();
  const venue = await exportedVenue(page);
  const seat = venue.sections[0].rows[4].seats.find((s: { id: string }) => s.id === 'stalls-e-9');
  expect(seat).toMatchObject({ label: '9A', priceTierId: 'box', features: ['wheelchair'] });
});

test('undoing a bulk row operation restores the original coordinates and price assignments', async ({ page }) => {
  await page.getByTestId('view-json').click();
  const original = (await exportedVenue(page)).sections[0].rows[6];
  await page.getByTestId('view-editor').click();

  await page.locator('[data-seat-id="stalls-g-5"]').dblclick();
  await expect(page.getByTestId('row-panel')).toContainText('Row G');
  await page.getByTestId('row-panel-curve').fill('-80');
  await page.getByTestId('tier-premium').click();
  await expect(page.getByTestId('history-panel')).toContainText('Set 19 seats to Premium');

  await page.getByTestId('view-json').click();
  const changed = (await exportedVenue(page)).sections[0].rows[6];
  expect(changed).not.toEqual(original);

  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  expect((await exportedVenue(page)).sections[0].rows[6]).toEqual(original);
});

test('export a venue, reimport it, and select the same seat in buyer preview', async ({ page }, info) => {
  // Change something so the round trip is meaningful.
  await page.locator('[data-seat-id="stalls-d-4"]').click();
  await page.getByTestId('seat-label').fill('4★');
  await page.getByTestId('seat-label').press('Enter');

  await page.getByTestId('view-json').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('download-json').click();
  const file = info.outputPath('lantern-hall.json');
  await (await download).saveAs(file);
  const exported = JSON.parse(readFileSync(file, 'utf8'));
  expect(exported.schemaVersion).toBe(1);

  // Start from a different venue, then bring the export back.
  await page.getByTestId('sample-studio').click();
  await expect(seatCountText(page)).toContainText('Studio Theatre');
  await page.getByTestId('import-file').setInputFiles(file);
  await expect(page.getByTestId('import-ok')).toContainText('Imported 285 seats');
  expect(await exportedVenue(page)).toEqual(exported);

  await page.getByTestId('view-preview').click();
  await page.getByTestId('sold-slider').fill('0');
  await page.getByTestId('lookup-input').fill('stalls-d-4');
  await page.getByTestId('lookup-button').click();
  await expect(page.getByTestId('preview-selected')).toHaveText('stalls-d-4');
  await expect(page.getByTestId('buyer-preview').locator('[data-seat-id="stalls-d-4"]').first()).toHaveAttribute('data-status', 'selected');
  await expect(page.getByTestId('buyer-preview')).toContainText('Row D');
});

test('a broken import is rejected and the current layout is kept', async ({ page }) => {
  await page.getByTestId('view-json').click();
  const before = await exportedVenue(page);
  await page.getByTestId('sample-dup').click();
  await expect(page.getByTestId('import-error')).toContainText('Duplicate seat ID "main-A-1"');
  await expect(page.getByTestId('import-error')).toContainText('Your current layout is unchanged');
  expect(await exportedVenue(page)).toEqual(before);
});

test('edits survive a reload', async ({ page }) => {
  await page.getByTestId('venue-name').fill('The Lantern Hall (draft)');
  await page.getByTestId('venue-name').press('Enter');
  await page.reload();
  await expect(seatCountText(page)).toContainText('The Lantern Hall (draft)');
});
