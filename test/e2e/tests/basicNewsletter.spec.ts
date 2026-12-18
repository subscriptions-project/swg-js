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
  GOOGLE_ACCOUNTS_URL,
  expectPopupUrl,
  getSwgInnerFrame,
} from '../helpers';
import {expect, test} from '@playwright/test';

test('Basic newsletter', {tag: '@basic'}, async ({page}) => {
  await page.goto('/demos/public/newsletter.html');
  await expect(page.locator('.swg-dialog')).toBeVisible();

  const frame = getSwgInnerFrame(page, 'newsletteriframe');
  await expect(frame.locator('[jsname="ERYeZe"] label')).toContainText(
    'Please sign up for my newsletter!'
  );
  await expect(page).toHaveScreenshot('basic-newsletter.png', {
    animations: 'disabled',
  });

  await frame.locator('[jsname="ERYeZe"] input').click();
  await expectPopupUrl(
    page,
    frame.locator('[jsname="ykYhEd"]'),
    GOOGLE_ACCOUNTS_URL
  );
});
