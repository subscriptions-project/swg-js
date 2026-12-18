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

import {GOOGLE_DOMAIN_URL, expectPopupUrl, getSwgInnerFrame} from '../helpers';
import {expect, test} from '@playwright/test';

test('Enterprise Contributions', {tag: '@enterprise'}, async ({page}) => {
  await page.goto(
    '/examples/sample-pub/config/rrme-contributions-prod/1?showContributionOptions'
  );

  const frame = getSwgInnerFrame(page, 'contributionoffersiframe');
  await expect(frame.locator('.jNru1c')).toContainText(
    'Enterprise Contribution E2E Test Pub'
  );
  const contributeButton = frame.locator('.PNojLb button');
  await expect(contributeButton).toContainText('Contribute $10.00 / month');
  await expect(page).toHaveScreenshot('enterprise-contribution.png', {
    animations: 'disabled',
  });

  await expectPopupUrl(page, contributeButton, GOOGLE_DOMAIN_URL);
});
