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

import {expect} from '@playwright/test';
import type {FrameLocator, Locator, Page} from '@playwright/test';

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
