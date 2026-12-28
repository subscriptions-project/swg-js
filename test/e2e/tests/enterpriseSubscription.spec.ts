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

test('Enterprise Subscriptions', {tag: '@enterprise'}, async ({page}) => {
  await page.goto('/examples/sample-pub/config/rrme-subscriptions-prod/1');

  const frame = getSwgInnerFrame(page, 'subscriptionoffersiframe');
  await expect(
    frame.getByText('Enterprise Subscription E2E Test Pub').first()
  ).toBeVisible();
  const buyButton = frame.getByRole('button', {name: /Subscribe now/i}).first();
  await expect(buyButton).toBeVisible();
  await expectSwgDialogScreenshot(
    page,
    'enterprise-subscription.png',
    'subscriptionoffersiframe'
  );

  await expectPopupUrl(page, buyButton, GOOGLE_DOMAIN_URL);
});
