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

import {
  GOOGLE_DOMAIN_URL,
  expect,
  expectPopupUrl,
  expectSwgDialogScreenshot,
  getSwgInnerFrame,
  test,
} from '../helpers';

test.describe('Buyflow', {tag: '@buyflow'}, () => {
  test('Show offers on web', async ({page}) => {
    await page.goto('/examples/sample-pub/1');
    await expect(page).toHaveTitle('16 Top Spots for Hiking - The Scenic');
    await expect(page.locator('iframe.swg-dialog')).toBeVisible();

    const frame = getSwgInnerFrame(page, 'offersiframe');
    await expect(
      frame.getByText('Subscribe with your Google Account')
    ).toBeVisible();
    await expect(
      frame.getByRole('button', {name: /Already subscribed\?/i})
    ).toBeVisible();
    await expect(frame.getByText('Weekly').first()).toBeVisible();
    await expect(frame.getByText('$9.99/week').first()).toBeVisible();
    await expectSwgDialogScreenshot(
      page,
      'classic-subscription.png',
      'offersiframe'
    );
  });

  test('Selecting an offer triggers Google Sign-In prompt', async ({page}) => {
    await page.goto('/examples/sample-pub/1');
    await expect(page).toHaveTitle('16 Top Spots for Hiking - The Scenic');

    const frame = getSwgInnerFrame(page, 'offersiframe');
    const offer = frame.locator('[data-sku]').first();
    await expect(offer).toBeVisible();
    await expectPopupUrl(page, offer, GOOGLE_DOMAIN_URL);
  });

  test('Clicking Already subscribed opens account linking flow', async ({
    page,
  }) => {
    await page.goto('/examples/sample-pub/1');

    const frame = getSwgInnerFrame(page, 'offersiframe');
    const alreadySubscribed = frame.getByRole('button', {
      name: /Already subscribed\?/i,
    });
    await expect(alreadySubscribed).toBeVisible();
    await expectPopupUrl(
      page,
      alreadySubscribed,
      /news\.google\.com\/swg\/ui\/v1\/linkbackstart/
    );
  });
});
