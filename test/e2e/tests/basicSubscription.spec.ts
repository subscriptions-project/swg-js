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

test('Basic subscription', {tag: '@basic'}, async ({page}) => {
  await page.goto('/demos/public/prod/subscriptions/button-dark.html');

  const button = page.locator('.swg-button-v2-dark');
  await expect(button).toBeVisible();
  await button.click();

  const frame = getSwgInnerFrame(page, 'subscriptionoffersiframe');
  await expect(
    frame.getByRole('heading', {name: 'Swgjs Subscription Demos', exact: true})
  ).toBeVisible();
  const buyButton = frame.getByRole('button', {name: /Subscribe now/i}).first();
  await expect(buyButton).toBeVisible();
  await expectSwgDialogScreenshot(
    page,
    'basic-subscription.png',
    'subscriptionoffersiframe'
  );

  await expectPopupUrl(page, buyButton, GOOGLE_DOMAIN_URL);
});

test(
  'Basic subscription Already a subscriber opens checkentitlements flow',
  {tag: '@basic'},
  async ({page}) => {
    await page.goto('/demos/public/prod/subscriptions/button-dark.html');

    const button = page.locator('.swg-button-v2-dark');
    await expect(button).toBeVisible();
    await button.click();

    const frame = getSwgInnerFrame(page, 'subscriptionoffersiframe');
    const alreadySubscriber = frame.getByRole('button', {
      name: /Already a subscriber/i,
    });
    await expect(alreadySubscriber).toBeVisible();
    await expectPopupUrl(
      page,
      alreadySubscriber,
      /news\.google\.com\/swg\/ui\/v1\/checkentitlements\?.*publicationId=CAow6YGuCw/
    );
  }
);
