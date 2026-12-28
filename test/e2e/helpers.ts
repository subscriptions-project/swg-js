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

import {test as base, expect} from '@playwright/test';
import type {FrameLocator, Locator, Page} from '@playwright/test';

/**
 * Shared Playwright test fixture that fails any test if an uncaught JS
 * `pageerror` is thrown on the host page. Ignores `AbortError` rejections
 * rethrown by `DialogManager.handleCancellations` on expected dialog closes.
 */
const test = base.extend<{failOnPageError: void}>({
  failOnPageError: [
    async ({page}, use) => {
      const pageErrors: Error[] = [];
      const onPageError = (err: Error) => {
        if (err.name !== 'AbortError') {
          pageErrors.push(err);
        }
      };
      page.on('pageerror', onPageError);
      await use();
      page.off('pageerror', onPageError);
      expect(pageErrors, 'Unexpected uncaught page errors').toEqual([]);
    },
    {auto: true},
  ],
});

export {expect, test};

export const GOOGLE_ACCOUNTS_URL = /accounts\.google\.com/;
export const GOOGLE_DOMAIN_URL = /google\.com/;
export const GOOGLE_NEWS_URL = /news\.google\.com/;

/**
 * Returns a FrameLocator targeting an inner SwG iframe nested inside the outer
 * `about:blank` SwG dialog iframe.
 */
export function getSwgInnerFrame(
  page: Page,
  innerSrcSubstring: string
): FrameLocator {
  return page
    .frameLocator('iframe[src*="about:blank"]')
    .frameLocator(`iframe[src*="${innerSrcSubstring}"]`);
}

/**
 * Waits for `iframe.swg-dialog` to resize via WebActivities to a non-zero box,
 * waits for fonts to finish loading on the host page and inner iframe, and
 * verifies the dialog's bounding box has stabilized before snapshotting.
 */
export async function waitForSwgDialogStable(
  page: Page,
  innerSrcSubstring?: string
): Promise<void> {
  const dialog = page.locator('iframe.swg-dialog');
  await expect(dialog).toBeVisible();

  await page.evaluate(() => document.fonts.ready);
  if (innerSrcSubstring) {
    const innerFrame = getSwgInnerFrame(page, innerSrcSubstring);
    await innerFrame
      .locator(':root')
      .evaluate(() => document.fonts.ready)
      .catch(() => {});
  }

  let previousBox = '';
  let stableChecks = 0;
  await expect
    .poll(
      async () => {
        const box = await dialog.boundingBox();
        if (!box || box.width < 100 || box.height < 100) {
          previousBox = '';
          stableChecks = 0;
          return false;
        }
        const serialized = `${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.width)},${Math.round(box.height)}`;
        if (serialized === previousBox) {
          stableChecks++;
        } else {
          previousBox = serialized;
          stableChecks = 1;
        }
        return stableChecks >= 2;
      },
      {intervals: [150], timeout: 10000}
    )
    .toBe(true);
}

/**
 * Waits for the SwG dialog to finish resizing and font loading, then takes a
 * full-page visual regression screenshot using the global pixel diff threshold.
 */
export async function expectSwgDialogScreenshot(
  page: Page,
  snapshotName: string,
  innerSrcSubstring?: string
): Promise<void> {
  await waitForSwgDialogStable(page, innerSrcSubstring);
  await expect(page).toHaveScreenshot(snapshotName, {
    animations: 'disabled',
  });
}

/**
 * Clicks `trigger`, waits for a popup/tab in the current browser context,
 * asserts its URL matches `expectedUrl`, and closes the popup.
 */
export async function expectPopupUrl(
  page: Page,
  trigger: Locator,
  expectedUrl: RegExp
): Promise<void> {
  const [popup] = await Promise.all([
    page.context().waitForEvent('page'),
    trigger.click(),
  ]);
  await expect(popup).toHaveURL(expectedUrl);
  await popup.close();
}
