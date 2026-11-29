// Check accessible content, keyboard use, responsive layouts, and axe results.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

function contrastRatio(foreground: string, background: string): number {
  function luminance(color: string): number {
    const channels = color.match(/[\d.]+/g)?.slice(0, 3).map(Number);
    if (!channels || channels.length !== 3) {
      throw new Error(`Unexpected computed color: ${color}`);
    }

    const linearChannel = (index: number) => {
      const value = Number(channels[index]) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linearChannel(0) + 0.7152 * linearChannel(1) + 0.0722 * linearChannel(2);
  }

  const luminances = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (luminances[0] + 0.05) / (luminances[1] + 0.05);
}

test('the published page has a strict Content Security Policy', async ({ page }) => {
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("form-action 'none'");
});

// Choose a file with a real mouse click, the way people do. setInputFiles skips the click,
// so the browser treats the later focus move as keyboard focus and shows the focus ring.
async function chooseFileWithMouse(
  page: Page,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByText('Choose a file', { exact: true }).click(),
  ]);
  await chooser.setFiles(file);
}

test('keeps error, opted-out, and zero-count colors distinct and readable', async ({ page, browserName }) => {
  // Safari does not focus the file button on click, so when the page moves focus to the
  // message it counts as keyboard-style focus and Safari shows the ring. That is Safari's
  // accessibility behavior, so the "no ring for mouse users" check runs in Chromium and Firefox.
  const mouseFocusHidesRing = browserName !== 'webkit';
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.goto('./');
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await chooseFileWithMouse(page, {
      name: 'missing-contact.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('first_name,last_name\nAna,Reyes'),
    });
    await expect(page.locator('#file-status')).toHaveClass(/file-status--error/);
    if (mouseFocusHidesRing) {
      await expect(page.locator('#file-status')).toHaveCSS('outline-style', 'none');
    }
    const errorColors = await page.evaluate(() => {
      const status = document.querySelector<HTMLElement>('#file-status')!;
      const icon = document.querySelector<SVGElement>('#file-status-icon')!;
      const tile = document.querySelector<HTMLElement>('#opted-out-tile')!;
      return {
        text: getComputedStyle(status).color,
        background: getComputedStyle(status).backgroundColor,
        border: getComputedStyle(status).borderLeftColor,
        icon: getComputedStyle(icon).color,
        optedOut: getComputedStyle(tile).color,
      };
    });
    expect(contrastRatio(errorColors.text, errorColors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(errorColors.icon, errorColors.background)).toBeGreaterThanOrEqual(3);
    expect(errorColors.icon).not.toBe(errorColors.optedOut);
    expect(errorColors.border).toBe(errorColors.icon);

    await page.goto('./');
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.locator('#file-input').setInputFiles({
      name: 'opted-out.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('email,opt_out\nana@example.com,Yes'),
    });
    await expect(page.locator('#opted-out-tile')).not.toHaveClass(/stat-tile--empty/);
    let tileColors = await page.locator('#opted-out-tile').evaluate((tile) => ({
      text: getComputedStyle(tile).color,
      background: getComputedStyle(tile).backgroundColor,
    }));
    expect(contrastRatio(tileColors.text, tileColors.background)).toBeGreaterThanOrEqual(4.5);

    await page.goto('./');
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.locator('#file-input').setInputFiles({
      name: 'ready.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('email,opt_out\nana@example.com,No'),
    });
    await expect(page.locator('#opted-out-tile')).toHaveClass(/stat-tile--empty/);
    tileColors = await page.locator('#opted-out-tile').evaluate((tile) => ({
      text: getComputedStyle(tile).color,
      background: getComputedStyle(tile).backgroundColor,
    }));
    expect(contrastRatio(tileColors.text, tileColors.background)).toBeGreaterThanOrEqual(4.5);
  }
});

test('shows the upload action, privacy promise, and example', async ({ page }) => {
  const header = await page.locator('.site-header').boundingBox();
  const card = await page.locator('#choose-card').boundingBox();
  expect(header).not.toBeNull();
  expect(card).not.toBeNull();
  expect(Math.abs(header!.x - card!.x)).toBeLessThanOrEqual(1);

  await expect(page.getByRole('heading', { name: 'Make a member list safe to text' })).toBeVisible();
  await expect(page.locator('#privacy-note')).toHaveText(
    'CSV files only. Runs on your computer. Nothing is uploaded.',
  );
  await expect(page.locator('.privacy-note')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'What it does, in one example' })).toBeVisible();
  await expect(page.locator('.example-outcome')).toHaveCount(3);
  await expect(page.locator('.example-file')).toContainText('Omar Hassan · 571-555-01');
  await expect(page.getByRole('link', { name: 'View the code on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/duranbeverly/list-check',
  );
  await expect(page.locator('.how-it-works summary')).toHaveText('How it works');
  await expect(page.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '#privacy-note');
  await expect(page.locator('.site-footer a')).toHaveCount(2);
  const footerLinkHeights = await page.locator('.site-footer a').evaluateAll((links) =>
    links.map((link) => link.getBoundingClientRect().height),
  );
  expect(footerLinkHeights.every((height) => height >= 40)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.footer-separator--after-credit')).toBeVisible();
});

test('shows the sample report and review table', async ({ page }) => {
  await expect(page.locator('#results-card')).toBeHidden();
  await page.getByRole('button', { name: 'No file handy? Try a sample list' }).click();

  await expect(page.getByRole('heading', { name: 'Your results' })).toBeVisible();
  await expect(page.locator('#summary')).toHaveText(
    '5 ready, 8 to review, 3 opted out.',
  );
  await expect(page.locator('#summary')).toHaveAttribute('aria-live', 'polite');
  await expect(page.locator('#summary')).toHaveClass(/visually-hidden/);
  await expect(page.locator('#checked-file-name')).toHaveText('sample-members.csv · 16 people');
  await expect(page.locator('#opt-out-note-text')).toHaveText('opt-outs from opt_out');
  await expect(page.locator('#ready-count')).toHaveText('5');
  await expect(page.locator('#review-count')).toHaveText('8');
  await expect(page.locator('#opted-out-count')).toHaveText('3');
  await expect(page.locator('#next-step')).toHaveText(
    'Next: import the 5 ready people. Fix the 8 below when you can.',
  );
  await expect(page.locator('#review-heading')).toHaveText('8 people to review');
  await expect(page.locator('#review-note')).toHaveText(
    'Showing 5 of 8. The download has all of them, with these notes in a why column.',
  );
  await expect(page.locator('#review-table-body tr')).toHaveCount(5);
  const firstFinding = page.locator('#review-table-body tr').first();
  await expect(firstFinding.locator('[data-label="Rows"]')).toHaveText('2, 9');
  await expect(firstFinding.locator('[data-label="Name"]')).toHaveText('Maria Lopez');
  await expect(firstFinding.locator('[data-label="What we found"]')).toHaveText(
    'Maria.Lopez@example.com appears on multiple rows.',
  );
  await expect(firstFinding.locator('[data-label="What we found"] code.review-value'))
    .toHaveText('Maria.Lopez@example.com');
  await expect(firstFinding.locator('[data-label="What to do"]')).toHaveText(
    'Check whether this is a shared address or a duplicate person.',
  );
  await expect(page.locator('#download-ready')).toHaveClass(/button-primary/);
  await expect(page.locator('#download-review')).toHaveClass(/button-secondary/);
  await expect(page.locator('#download-opted-out')).toHaveClass(/button-secondary/);
  await expect(page.locator('.button-primary:visible')).toHaveCount(1);
});

test('checks a file without contacting another host or posting data', async ({ page }) => {
  const requests: Array<{ url: string; method: string }> = [];
  page.on('request', (request) => {
    requests.push({ url: request.url(), method: request.method() });
  });
  await page.reload();

  await page.locator('#file-input').setInputFiles({
    name: 'local-only.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('first_name,email,phone,opt_out\nAna,ana@example.com,571-555-0101,No'),
  });
  await expect(page.locator('#ready-count')).toHaveText('1');

  const pageOrigin = new URL(page.url()).origin;
  expect(requests.every(({ url }) => new URL(url).origin === pageOrigin)).toBe(true);
  expect(requests.every(({ method }) => method !== 'POST')).toBe(true);
});

test('respects reduced motion for transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const [buttonDuration, uploadDuration] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('#sample-button')!).transitionDuration,
    getComputedStyle(document.querySelector('#upload-zone')!).transitionDuration,
  ]);
  expect(buttonDuration).toBe('0s');
  expect(uploadDuration).toBe('0s');
});

test('keeps results and downloads hidden before a file is checked', async ({ page }) => {
  await expect(page.locator('#results-card')).toBeHidden();
  await expect(page.locator('#download-ready')).toBeHidden();
  await expect(page.locator('#download-review')).toBeHidden();
  await expect(page.locator('#download-opted-out')).toBeHidden();
  await expect(page.locator('.upload-action')).toBeVisible();
});

test('supports keyboard navigation with a visible focus outline', async ({ page, browserName }) => {
  // Safari (WebKit) skips links on Tab unless the user turns on "Press Tab to highlight
  // each item", so in WebKit the test moves focus to the link directly.
  const isWebKit = browserName === 'webkit';
  const fileInput = page.locator('#file-input');
  await fileInput.focus();
  await expect(fileInput).toBeFocused();
  await page.keyboard.press('Tab');
  const sampleButton = page.getByRole('button', { name: 'No file handy? Try a sample list' });
  await expect(sampleButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#summary')).toHaveText(
    '5 ready, 8 to review, 3 opted out.',
  );

  const readyButton = page.getByRole('button', { name: 'Download ready list (5)' });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Change' })).toBeFocused();
  const checkAnother = page.getByRole('link', { name: 'Check another file' });
  if (isWebKit) await checkAnother.focus();
  else await page.keyboard.press('Tab');
  await expect(checkAnother).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(readyButton).toBeFocused();
  expect(await readyButton.evaluate((button) => getComputedStyle(button).outlineStyle)).toBe('solid');

  const readyDownload = page.waitForEvent('download');
  await page.keyboard.press('Space');
  await readyDownload;

  await page.keyboard.press('Tab');
  const solidarityButton = page.getByRole('button', { name: 'For Solidarity Tech (5)' });
  await expect(solidarityButton).toBeFocused();
  const solidarityDownload = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  expect((await solidarityDownload).suggestedFilename()).toMatch(/-ready-solidarity-tech\.csv$/);

  await page.keyboard.press('Tab');
  const reviewButton = page.getByRole('button', { name: 'To review (8)' });
  await expect(reviewButton).toBeFocused();
  const reviewDownload = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  await reviewDownload;

  await page.keyboard.press('Tab');
  const optedOutButton = page.getByRole('button', { name: 'Opted out (3)' });
  await expect(optedOutButton).toBeFocused();
  const optedOutDownload = page.waitForEvent('download');
  await page.keyboard.press('Space');
  await optedOutDownload;
});

test('fits a phone-width screen at 200% zoom and supports dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.example-preview')).toBeVisible();

  await page.getByRole('button', { name: 'No file handy? Try a sample list' }).click();
  await expect(page.locator('#summary')).toHaveText(
    '5 ready, 8 to review, 3 opted out.',
  );

  const buttonHeights = await page.locator('button:visible').evaluateAll((buttons) =>
    buttons.map((button) => button.getBoundingClientRect().height),
  );
  expect(buttonHeights.every((height) => height >= 44)).toBe(true);
  const rowCell = await page.locator('#review-table td[data-label="Row"], #review-table td[data-label="Rows"]').first().boundingBox();
  const nameCell = await page.locator('#review-table td[data-label="Name"]').first().boundingBox();
  const groupedRow = page.locator('#review-table td[data-label="Rows"]').first();
  await expect(groupedRow).toBeVisible();
  // Browsers report generated content differently ("Rows " vs "Rows" " "), so compare
  // the text itself: the label must end in a non-breaking space, which flex layout keeps.
  const rowsLabel = await groupedRow.evaluate((element) =>
    getComputedStyle(element, '::before').content,
  );
  expect(rowsLabel.replace(/"\s*"/g, '').replace(/"/g, '')).toBe('Rows ');
  expect(rowCell).not.toBeNull();
  expect(nameCell).not.toBeNull();
  expect(Math.abs(rowCell!.y - nameCell!.y)).toBeLessThanOrEqual(1);
  const tilePositions = await page.locator('.stat-tile').evaluateAll((tiles) =>
    tiles.map((tile) => tile.getBoundingClientRect().y),
  );
  expect(new Set(tilePositions).size).toBe(1);

  await page.evaluate(() => {
    document.documentElement.style.zoom = '200%';
  });
  const pageWidths = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(pageWidths.scroll).toBeLessThanOrEqual(pageWidths.client);

  await page.emulateMedia({ colorScheme: 'dark' });
  const [pageBackground, cardBackground] = await page.evaluate(() => [
    getComputedStyle(document.documentElement).backgroundColor,
    getComputedStyle(document.querySelector('.card')!).backgroundColor,
  ]);
  expect(pageBackground).not.toBe(cardBackground);
});

test('keeps the file picker above the fold on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const box = await page.locator('#upload-zone').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  const example = await page.locator('#example-preview').boundingBox();
  expect(example).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(example!.y);
});

test('shows only the file button on a coarse-pointer device', async ({ browser, page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Touch-pointer behavior is emulated in Chromium.');
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const touchPage = await context.newPage();
    await touchPage.goto(new URL('./', page.url()).toString());
    expect(await touchPage.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    await expect(touchPage.locator('#upload-prompt')).toBeHidden();
    await expect(touchPage.locator('#drop-instruction')).toBeHidden();
    await expect(touchPage.locator('.upload-action')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('mutes zero-count tiles and keeps Check another in one place', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'ready.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('first_name,email,opt_out\nAna,ana@example.com,No'),
  });
  await expect(page.locator('#ready-tile')).not.toHaveClass(/stat-tile--empty/);
  await expect(page.locator('#review-tile')).toHaveClass(/stat-tile--empty/);
  await expect(page.locator('#opted-out-tile')).toHaveClass(/stat-tile--empty/);
  await expect(page.locator('#review-count')).toHaveText('None');
  await expect(page.locator('#review-tile .status-icon')).toBeVisible();
  expect(await page.locator('#check-another').evaluate((link) => link.parentElement?.className))
    .toBe('results-header');
  await expect(page.locator('#header-check-another')).toBeHidden();
  expect(await page.locator('#check-another').evaluate((link) =>
    Boolean(link.closest('.download-actions')),
  )).toBe(false);
  expect(await page.locator('.stat-number').first().evaluate((element) =>
    getComputedStyle(element).fontFamily,
  )).toContain('system-ui');
});

test('shows local how-it-works help and a visible review value', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'short-phone.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('first_name,email,phone,opt_out\nAna,ana@example.com,703-555-01,No'),
  });
  await expect(page.locator('#review-table-body td[data-label="What we found"]'))
    .toContainText('703-555-01');
  await expect(page.locator('.how-it-works')).toBeVisible();
  await page.locator('.how-it-works summary').click();
  await expect(page.locator('.how-it-works p')).toHaveCount(3);
  await expect(page.locator('.how-it-works')).toHaveAttribute('open', '');
  await expect.poll(() => page.locator('.how-it-works summary svg').evaluate((svg) =>
    new DOMMatrixReadOnly(getComputedStyle(svg).transform).m11,
  )).toBeCloseTo(-1);
});

test('has no axe accessibility violations on Step 1', async ({ page }) => {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('has no axe accessibility violations on opt-out confirmation', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'missing-opt-outs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('email\nana@example.com'),
  });
  await expect(page.locator('#opt-out-setup')).toBeVisible();
  await expect(page.locator('#progress-step-opt-out')).toHaveAttribute('aria-current', 'step');

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('has no axe accessibility violations on the results', async ({ page }) => {
  await page.getByRole('button', { name: 'No file handy? Try a sample list' }).click();
  await expect(page.locator('#summary')).toHaveText(
    '5 ready, 8 to review, 3 opted out.',
  );

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
