/**
 * Copyright 2019 The Subscribe with Google Authors. All Rights Reserved.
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

import {expect, test} from '@playwright/test';

test.describe('Smart Button', {tag: '@smart'}, () => {
  test('Show Smart Button', async ({page}) => {
    await page.goto('/examples/sample-pub/1?smartbutton');

    await expect(page.locator('#smartButton')).toBeVisible();
    const frame = page.frameLocator('iframe[src*="smartboxiframe"]');
    const label = frame.locator('.swg-button-light');
    await expect(label).toBeVisible();
    await expect(label).toHaveAttribute('aria-label', /Subscribe with Google/);
    await expect(frame.locator('.Z40VLd')).toBeVisible();
  });

  test('Show offers after clicking smart button', async ({page}) => {
    await page.goto('/examples/sample-pub/1?smartbutton');

    const frame = page.frameLocator('iframe[src*="smartboxiframe"]');
    await frame.locator('.swg-button-light').click();
    await expect(page.locator('iframe.swg-dialog')).toBeVisible();
  });
});
