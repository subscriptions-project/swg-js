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

test('Enterprise Newsletter', {tag: '@enterprise'}, async ({page}) => {
  await page.goto(
    '/examples/sample-pub/config/rrme-contributions-prod/1?showNewsletterSignup'
  );

  const frame = getSwgInnerFrame(page, 'newsletteriframe');
  await expect(frame.locator('[jsname="ekWun"]')).toContainText(
    'Enterprise Contribution E2E Test Pub'
  );
  await expect(frame.locator('[jsname="ERYeZe"] label')).toContainText(
    'I consent to this newsletter.'
  );
  await expect(page).toHaveScreenshot('enterprise-newsletter.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.1,
  });

  await frame.locator('[jsname="ERYeZe"] input').click();
  await expectPopupUrl(
    page,
    frame.locator('[jsname="ykYhEd"]'),
    GOOGLE_ACCOUNTS_URL
  );
});
