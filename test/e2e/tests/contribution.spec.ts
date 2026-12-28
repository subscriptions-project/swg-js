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

test('Show contribution options', {tag: '@contribution'}, async ({page}) => {
  await page.goto('/examples/sample-pub/1?showContributionOptions');
  await expect(page.locator('.swg-dialog')).toBeVisible();

  const frame = getSwgInnerFrame(page, 'contributionsiframe');
  await expect(
    frame.getByText('Contribute with your Google Account')
  ).toBeVisible();
  await expect(frame.getByText('$0.99').first()).toBeVisible();
  const contributeButton = frame.getByRole('button', {
    name: /Contribute \$0\.99\/week/i,
  });
  await expect(contributeButton).toBeVisible();
  await expectSwgDialogScreenshot(
    page,
    'classic-contribution.png',
    'contributionsiframe'
  );

  await expectPopupUrl(page, contributeButton, GOOGLE_DOMAIN_URL);
});
