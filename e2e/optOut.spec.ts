// Cover opt-out detection, confirmation, and column changes.
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('blocks a ready list until the organizer confirms opt-out handling', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'missing-opt-outs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('first_name,email,phone\nAna,ana@example.com,571-555-0101'),
  });

  await expect(page.locator('#opt-out-setup')).toBeVisible();
  await expect(page.locator('#opt-out-warning')).toHaveText(
    "We couldn't tell which column records opt-outs. People who said stop must never get a text, so please choose.",
  );
  await expect(page.locator('#opt-out-warning')).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  );
  await expect(page.locator('#opt-out-warning')).toHaveCSS('border-left-style', 'none');
  await expect(page.locator('#example-preview')).toBeHidden();
  await expect(page.locator('#opt-out-question')).toBeFocused();
  await expect(page.locator('#opt-out-column-controls')).toBeHidden();
  await expect(page.locator('#confirm-no-opt-outs-controls')).toBeHidden();
  await expect(page.locator('#opt-out-column-card')).toBeVisible();
  await expect(page.locator('#opt-out-none-card')).toBeVisible();
  await expect(page.locator('#results-card')).toBeHidden();
  await expect(page.locator('#download-ready')).toBeHidden();
  await expect(page.locator('#opt-out-continue')).toBeDisabled();
  await expect(page.locator('#opt-out-continue-reason')).toHaveText('Choose one option to continue.');

  await page.getByRole('radio', { name: /It has no opt-out information/ }).check();
  await expect(page.locator('#confirm-no-opt-outs-controls')).toBeVisible();
  await expect(page.locator('#opt-out-column-controls')).toBeHidden();
  await expect(page.locator('#opt-out-none-card')).toHaveClass(/is-selected/);
  const continueButton = page.locator('#opt-out-continue');
  await expect(continueButton).toHaveCSS('cursor', 'not-allowed');
  await expect(page.locator('#opt-out-continue-reason')).toHaveText('Tick the box to continue.');
  await page.getByRole('checkbox', {
    name: 'I checked the list. It has no opt-out information.',
  }).check();
  await expect(continueButton).toBeEnabled();
  await continueButton.click();
  await expect(page.locator('#opt-out-setup')).toBeHidden();
  await expect(page.locator('#opt-out-note-text')).toHaveText('No opt-out column');
  await expect(page.locator('#ready-count')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Download ready list (1)' })).toBeVisible();
});

test('lets organizers choose which custom-column values mean opted out', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'custom-opt-outs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'first_name,email,phone,custom_opt_out_flag\nAna,ana@example.com,571-555-0101,STOP texts\nBea,bea@example.com,571-555-0102,No',
    ),
  });

  await expect(page.locator('#opt-out-warning')).toContainText(
    'We found a possible opt-out column: custom_opt_out_flag.',
  );
  await page.getByRole('radio', { name: /It has an opt-out column/ }).check();
  await expect(page.locator('#opt-out-column-controls')).toBeVisible();
  await expect(page.locator('#opt-out-column')).toHaveValue('');
  await expect(page.locator('#opt-out-continue')).toBeDisabled();
  await expect(page.locator('#opt-out-continue-reason')).toHaveText('Select a column to continue.');

  await page.locator('#opt-out-column').selectOption('custom_opt_out_flag');
  await expect(page.locator('#opt-out-value-selection')).toBeVisible();
  await expect(page.locator('#opt-out-value-selection legend')).toHaveText(
    'Which values mean opted out?',
  );
  await expect(page.getByRole('checkbox', { name: 'STOP texts (1)' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'No (1)' })).toBeVisible();
  await expect(page.locator('#opt-out-continue')).toBeDisabled();
  await expect(page.locator('#opt-out-continue-reason')).toHaveText(
    'Choose at least one value that means opted out.',
  );
  await page.getByRole('checkbox', { name: 'STOP texts (1)' }).check();
  await expect(page.locator('#opt-out-column-card')).toHaveClass(/is-selected/);
  await expect(page.locator('#opt-out-continue')).toBeEnabled();
  await expect(page.locator('#results-card')).toBeHidden();

  await page.locator('#opt-out-continue').click();
  await expect(page.locator('#ready-count')).toHaveText('1');
  await expect(page.locator('#review-count')).toHaveText('None');
  await expect(page.locator('#opted-out-count')).toHaveText('1');
  await expect(page.locator('#opt-out-note-text')).toHaveText('opt-outs from custom_opt_out_flag');
});

test('interprets Action Network subscription statuses safely', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'action-network.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'first_name,email,can2_phone,can2_sms_status\nAna,ana@example.com,571-555-0101,subscribed\nOmar,omar@example.com,571-555-0102,unsubscribed\nRae,rae@example.com,571-555-0103,pending',
    ),
  });

  await expect(page.locator('#ready-count')).toHaveText('1');
  await expect(page.locator('#review-count')).toHaveText('1');
  await expect(page.locator('#opted-out-count')).toHaveText('1');
  await expect(page.locator('#review-table-body [data-label="What we found"]')).toHaveText(
    'pending has an unclear subscription status.',
  );
  await expect(page.locator('#review-table-body [data-label="What to do"]')).toHaveText(
    'Confirm permission before texting.',
  );
});

test('treats "Opted Out" in an sms_opt_out column as opted out', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'sms-opt-outs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'first_name,email,phone,sms_opt_out\nAna,ana@example.com,571-555-0101,Opted Out\nBea,bea@example.com,571-555-0102,No',
    ),
  });

  await expect(page.locator('#ready-count')).toHaveText('1');
  await expect(page.locator('#opted-out-count')).toHaveText('1');
});

test('clears the opt-out warning after a later file has a recognized column', async ({ page }) => {
  const input = page.locator('#file-input');
  await input.setInputFiles({
    name: 'unknown-opt-outs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('first_name,email,phone\nAna,ana@example.com,571-555-0101'),
  });
  await expect(page.locator('#opt-out-warning')).not.toBeEmpty();

  await input.setInputFiles({
    name: 'known-opt-outs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'first_name,email,phone,opt_out\nBea,bea@example.com,571-555-0102,No',
    ),
  });
  await expect(page.locator('#opt-out-setup')).toBeHidden();
  await expect(page.locator('#opt-out-warning')).toBeEmpty();
});

test('allows changing the opt-out column from the results', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'change-opt-out.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'first_name,email,phone,opt_out\nAna,ana@example.com,571-555-0101,No',
    ),
  });

  await page.getByRole('button', { name: 'Change' }).click();
  await expect(page.locator('#progress-step-opt-out')).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('#results-card')).toBeHidden();
  await expect(page.locator('#opt-out-setup')).toBeVisible();
  await expect(page.locator('#opt-out-column')).toHaveValue('');
});

test('sizes the opt-out question for desktop and phones', async ({ page }) => {
  const upload = page.locator('#file-input');
  await upload.setInputFiles({
    name: 'missing-opt-outs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('email,phone\nana@example.com,571-555-0101'),
  });
  await expect(page.locator('#opt-out-question')).toHaveCSS('font-size', '31px');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#opt-out-question')).toHaveCSS('font-size', '25px');
  await expect(page.locator('#opt-out-value-selection legend')).toHaveCSS('font-size', '18px');
});

test('keeps blank cells out of the opt-out value choices', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'custom-column.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'first_name,phone,notes_2024\nAna,7035550101,\nSam,7035550144,\nLee,5715550188,STOP texts\nMaria,5715550120,moved',
    ),
  });
  await page.getByRole('radio', { name: /It has an opt-out column/ }).check();
  await page.locator('#opt-out-column').selectOption('notes_2024');

  const choices = page.locator('#opt-out-value-options input[type="checkbox"]');
  await expect(choices).toHaveCount(2);
  await expect(page.locator('#opt-out-value-options')).not.toContainText('Blank');
  await expect(page.locator('#opt-out-value-counts')).toContainText('Blank cells (2) count as not opted out.');

  await page.getByRole('checkbox', { name: 'STOP texts (1)' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#ready-count')).toHaveText('2');
  await expect(page.locator('#review-count')).toHaveText('1');
  await expect(page.locator('#opted-out-count')).toHaveText('1');
});

test('explains an empty opt-out column instead of offering no choices', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'empty-column.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('first_name,phone,notes\nAna,7035550101,\nSam,7035550144,'),
  });
  await page.getByRole('radio', { name: /It has an opt-out column/ }).check();
  await page.locator('#opt-out-column').selectOption('notes');

  await expect(page.locator('#opt-out-value-selection')).toBeHidden();
  await expect(page.locator('#opt-out-value-counts')).toContainText('This column is empty.');
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
});

test('collapses the upload area to the selected file and replacement action', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'members.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('first_name,email,opt_out\nAna,ana@example.com,No'),
  });
  await expect(page.locator('#selected-file')).toHaveText(
    'members.csv · Choose a different file',
  );
  await expect(page.locator('.upload-content')).toBeHidden();
  await expect(page.locator('#sample-button')).toBeHidden();
});

test('opts out everyone who shares a phone with someone who says STOP', async ({ page }) => {
  await page.locator('#file-input').setInputFiles({
    name: 'shared-stop.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'first_name,last_name,phone,opt_out\nAna,Reyes,571-555-0101,No\nLuis,Reyes,571-555-0101,STOP',
    ),
  });

  await expect(page.locator('#ready-count')).toHaveText('None');
  await expect(page.locator('#review-count')).toHaveText('None');
  await expect(page.locator('#opted-out-count')).toHaveText('2');
  await expect(page.getByRole('button', { name: 'Opted out (2)' })).toBeVisible();
});
