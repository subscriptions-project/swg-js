/**
 * Copyright 2026 The Subscribe with Google Authors. All Rights Reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS-IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {
  expect,
  getSwgInnerFrame,
  test,
  waitForSwgDialogStable,
} from '../helpers';

test.describe('Basic Autoprompt & Button Variants', {tag: '@basic'}, () => {
  test.describe('Mobile viewport (<= 480px)', () => {
    test.use({viewport: {width: 390, height: 844}});

    test('shows mini prompt on free article and opens offers on click', async ({
      page,
    }) => {
      await page.goto('/demos/public/autoprompt-free.html');

      await expect(
        page.locator('head link[href*="swg-mini-prompt.css"]')
      ).toBeAttached();

      const miniPrompt = page.locator('.swg-mini-prompt-dark[role="dialog"]');
      await expect(miniPrompt).toBeVisible();
      await expect(miniPrompt).toContainText('Contribute with Google');

      await miniPrompt.locator('.swg-mini-prompt-title-container').click();
      await expect(miniPrompt).toBeHidden();

      const frame = getSwgInnerFrame(page, 'contributionoffersiframe');
      await expect(frame.getByText('$1').first()).toBeVisible();
      await expect(
        frame.getByRole('button', {name: /Contribute \$1 \/ month/i})
      ).toBeVisible();
      await waitForSwgDialogStable(page, 'contributionoffersiframe');
    });

    test('dismisses mini prompt when close button is clicked', async ({
      page,
    }) => {
      await page.goto('/demos/public/autoprompt-free.html');

      const miniPrompt = page.locator('.swg-mini-prompt-dark[role="dialog"]');
      await expect(miniPrompt).toBeVisible();

      await miniPrompt
        .locator('.swg-mini-prompt-close-button-container')
        .click();
      await expect(miniPrompt).toBeHidden();
      await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
    });

    test('opens full contribution dialog for contribution_large even on mobile', async ({
      page,
    }) => {
      await page.goto('/demos/public/autoprompt-large-free.html');

      const frame = getSwgInnerFrame(page, 'contributionoffersiframe');
      await expect(frame.getByText('$1').first()).toBeVisible();
      await expect(
        frame.getByRole('button', {name: /Contribute \$1 \/ month/i})
      ).toBeVisible();
      await waitForSwgDialogStable(page, 'contributionoffersiframe');
      await expect(
        page.locator('.swg-mini-prompt-dark[role="dialog"]')
      ).toHaveCount(0);
    });
  });

  test('upgrades mini prompt to full contribution dialog on desktop (> 480px)', async ({
    page,
  }) => {
    await page.goto('/demos/public/autoprompt-free.html');

    const frame = getSwgInnerFrame(page, 'contributionoffersiframe');
    await expect(frame.getByText('$1').first()).toBeVisible();
    await expect(
      frame.getByRole('button', {name: /Contribute \$1 \/ month/i})
    ).toBeVisible();
    await waitForSwgDialogStable(page, 'contributionoffersiframe');
    await expect(
      page.locator('.swg-mini-prompt-dark[role="dialog"]')
    ).toHaveCount(0);
  });

  test('renders light English and localized French buttons and propagates hl=fr to offers iframe', async ({
    page,
  }) => {
    await page.goto('/demos/public/button-light.html');
    const enButton = page.locator('.swg-button-v2-light');
    await expect(enButton).toBeVisible();
    await expect(enButton).toContainText('Contribute with Google');

    await page.goto('/demos/public/button-french.html');
    const frButton = page.locator('.swg-button-v2-light');
    await expect(frButton).toBeVisible();
    await expect(frButton).toContainText('Contribuer avec Google');
    await frButton.click();

    const frame = getSwgInnerFrame(page, 'contributionoffersiframe');
    await expect(
      frame.getByRole('button', {name: /Contribuer/i})
    ).toBeVisible();
    await expect(frame.getByText('Déjà contributeur')).toBeVisible();
    await waitForSwgDialogStable(page, 'contributionoffersiframe');
  });
});
