import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { PARKING, chooseDestination, expect, test } from './fixtures';

/** Fails on serious or critical WCAG A/AA problems in whatever is on screen now. */
async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
  expect(serious, `${label}: accessibility problems`).toEqual([]);
}

test('plan, drive, park, walk and arrive, then find the car again', async ({ app: page, context }, testInfo) => {
  await expectAccessible(page, 'home screen');

  await chooseDestination(page);
  // Rank, rating, open status and a single best-match badge reach the card.
  const card = page.getByRole('button', { name: /Dolmen Executive Tower Parking/ });
  await expect(card).toContainText('Open now');
  await expect(card).toContainText('4.3');
  await expect(page.getByText('Best match')).toHaveCount(1);
  await expectAccessible(page, 'parking results');

  await card.click();
  const start = page.getByRole('button', { name: 'Start driving' });
  await expect(start).toBeEnabled();
  await start.click();

  // Driving: banner, ETA, stepper and the Google Maps hand-off.
  const banner = page.getByRole('region', { name: 'Next instruction' });
  await expect(banner).toContainText('Head northwest');
  await expect(page.getByRole('group', { name: 'Trip progress' })).toContainText('left');
  await expect(page.getByRole('listitem').filter({ hasText: 'Drive' }).first()).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('link', { name: /Open in Google Maps/ })).toHaveAttribute('href', /travelmode=driving/);
  await expectAccessible(page, 'driving');

  // Reaching the parking spot asks, but never assumes.
  await context.setGeolocation(PARKING);
  await expect(page.getByText(/Have you parked/)).toBeVisible();
  await page.getByRole('button', { name: 'Not yet' }).click();
  await expect(page.getByText(/Have you parked/)).toHaveCount(0);
  await page.getByRole('button', { name: /I.ve parked/ }).click();

  // Parked: remember the car with a note, then walk.
  await expect(page.getByRole('heading', { name: /You.re parked/ })).toBeVisible();
  await page.getByLabel('Where did you leave the car?').fill('Level 2 near the lift');
  await page.getByRole('button', { name: 'Save my parked car' }).click();
  await expect(page.getByText(/you can find your car from the home screen/)).toBeVisible();
  await page.getByRole('button', { name: 'Start walking' }).click();

  await expect(page.getByRole('heading', { name: /Walk to your destination/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Next instruction' })).toContainText('Head east');
  await expect(page.getByRole('link', { name: /Open in Google Maps/ })).toHaveAttribute('href', /travelmode=walking/);
  await page.getByRole('button', { name: /I.ve arrived/ }).click();

  // Arrival summary, then back home with the saved car.
  await expect(page.getByRole('heading', { name: /You.ve arrived/ })).toBeVisible();
  await expect(page.getByText('Planned total')).toBeVisible();
  await expectAccessible(page, 'arrival');
  await page.getByRole('button', { name: 'Plan another trip' }).click();

  const carCard = page.getByRole('region', { name: 'Your parked car' });
  await expect(carCard).toContainText('Level 2 near the lift');
  await expect(carCard.getByRole('link', { name: 'Walk to it' })).toHaveAttribute('href', /travelmode=walking/);
  await carCard.getByRole('button', { name: 'Clear' }).click();
  await expect(carCard).toHaveCount(0);

  await page.screenshot({ path: testInfo.outputPath('home.png') });
});

test('sort and filter the parking options', async ({ app: page }) => {
  await chooseDestination(page);
  const names = () => page.locator('.sp-parking-card .sp-option-title').allTextContents();

  // The place reported closed is listed last whatever the sort.
  expect(await names()).toHaveLength(3);
  expect((await names())[2]).toBe('PMI Parking');
  await page.getByRole('button', { name: 'Top rated' }).click();
  expect((await names())[0]).toBe('Harbour Front Valet Parking');
  expect(await names()).toHaveLength(3);
  expect((await names())[2]).toBe('PMI Parking');

  await page.getByRole('button', { name: 'Open now', exact: true }).click();
  expect(await names()).toEqual(['Dolmen Executive Tower Parking']);
  await page.getByRole('button', { name: 'Open now', exact: true }).click();
  expect(await names()).toHaveLength(3);
});

test('saved Home comes back by name after a reload', async ({ app: page }) => {
  await chooseDestination(page);
  await page.getByRole('button', { name: /Save this place as Home or Work/ }).click();
  await page.getByRole('button', { name: 'Save as Home' }).click();
  await expect(page.getByRole('button', { name: 'Home · saved' })).toBeVisible();

  // Only the place ID is stored, never the name.
  const stored = await page.evaluate(() => localStorage.getItem('smartpark.places.v1'));
  expect(stored).toContain('ChIJdolmenPlace1');
  expect(stored).not.toContain('Dolmen');

  await page.reload();
  await page.getByRole('combobox', { name: 'Destination' }).click();
  await expect(page.getByRole('option', { name: /Home/ })).toBeVisible();
});

test('shows a notice while offline', async ({ app: page, context }) => {
  await expect(page.getByText(/You.re offline/)).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: /offline/ })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/You.re offline/)).toHaveCount(0);
});

test('the phone route editor keeps keyboard focus inside', async ({ app: page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone'), 'The route editor is the phone layout.');
  await page.getByRole('button', { name: /From:/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Plan your route' });
  await expect(dialog).toBeFocused();
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the app shell opens again while offline', async ({ app: page, context }) => {
    // Wait until the worker controls the page and has cached the shell and the built assets.
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect
      .poll(() => page.evaluate(async () => (await caches.keys()).length), { timeout: 10_000 })
      .toBeGreaterThan(0);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('combobox', { name: /Destination/ })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /offline/ })).toBeVisible();
  });
});
