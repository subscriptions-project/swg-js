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
import {getSwgInnerFrame} from '../helpers';

test('Show regwall', {tag: '@extendedAccess'}, async ({page}) => {
  await page.goto('/examples/sample-pub/1?metering');

  await expect(page.locator('#swg-regwall-dialog')).toBeVisible();
  await expect(page.locator('.gaa-metering-regwall--title')).toContainText(
    'Get more with Google'
  );
  await expect(
    page.locator('.gaa-metering-regwall--description')
  ).toContainText('This content usually requires payment');
  await expect(page).toHaveScreenshot('regwall.png', {
    animations: 'disabled',
  });
});

test(
  'Show regwall via simplified GaaMetering.init API',
  {tag: '@extendedAccess'},
  async ({page}) => {
    await page.goto('/examples/sample-pub/ea-simplified-api?metering');

    await expect(page.locator('#swg-regwall-dialog')).toBeVisible();
    await expect(page.locator('.gaa-metering-regwall--title')).toContainText(
      'Get more with Google'
    );
    await expect(
      page.locator(
        '#swg-regwall-dialog iframe[src*="accounts.google.com/gsi/button"]'
      )
    ).toBeAttached();
    await expect(
      page.locator('.gaa-metering-regwall--publisher-sign-in-button')
    ).toContainText('Already registered? Sign in');
  }
);

test(
  'Consumes Showcase entitlement JWT with meter toast and unlocks article',
  {tag: '@extendedAccess'},
  async ({page}) => {
    await page.goto(
      '/examples/sample-pub/1?consumeShowcaseEntitlementFromServer'
    );

    await expect(page.locator('.paywalled-section')).toBeHidden();

    const frame = getSwgInnerFrame(page, 'metertoastiframe');
    await expect(frame.locator('body')).toContainText(
      "You're getting more with Google"
    );

    await frame.getByLabel('Close dialog').click();
    await expect(page.locator('iframe.swg-dialog')).toBeHidden();
    await expect(page.locator('.paywalled-section')).toBeVisible();
  }
);
