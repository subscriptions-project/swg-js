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
  GOOGLE_NEWS_URL,
  expect,
  expectPopupUrl,
  expectSwgDialogScreenshot,
  getSwgInnerFrame,
  test,
} from '../helpers';

const ENTERPRISE_NEWSLETTER_URL =
  '/examples/sample-pub/config/rrme-contributions-prod/1?showNewsletterSignup';

test.describe('Enterprise Newsletter', {tag: '@enterprise'}, () => {
  test('Enterprise newsletter with Google Sign-In', async ({page}) => {
    await page.goto(ENTERPRISE_NEWSLETTER_URL);

    const frame = getSwgInnerFrame(page, 'newsletteriframe');
    await expect(
      frame.getByText('Enterprise Contribution E2E Test Pub').first()
    ).toBeVisible();
    const consentCheckbox = frame.getByRole('checkbox', {
      name: /I consent to this newsletter\./i,
    });
    await expect(consentCheckbox).toBeVisible();
    await expectSwgDialogScreenshot(
      page,
      'enterprise-newsletter.png',
      'newsletteriframe'
    );

    await consentCheckbox.click();
    await expectPopupUrl(
      page,
      frame.getByRole('button', {name: /Continue with Google/i}),
      GOOGLE_ACCOUNTS_URL
    );
  });

  test('Enterprise BYOE newsletter with email', async ({page}) => {
    await page.goto(ENTERPRISE_NEWSLETTER_URL);

    const frame = getSwgInnerFrame(page, 'newsletteriframe');
    await expect(
      frame.getByText('Enterprise Contribution E2E Test Pub').first()
    ).toBeVisible();
    const consentCheckbox = frame.getByRole('checkbox', {
      name: /I consent to this newsletter\./i,
    });
    await expect(consentCheckbox).toBeVisible();

    await consentCheckbox.click();
    await expectPopupUrl(
      page,
      frame.getByRole('button', {name: /Continue with email/i}),
      GOOGLE_NEWS_URL
    );
  });
});
