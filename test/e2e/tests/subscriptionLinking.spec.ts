/**
 * Copyright 2026 The Subscribe with Google Authors. All Rights Reserved.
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

import {GOOGLE_ACCOUNTS_URL, getSwgInnerFrame} from '../helpers';
import {expect, test} from '@playwright/test';

test.describe('Subscription Linking', {tag: '@subscriptionLinking'}, () => {
  test('links a single subscription via linksaveiframe and opens Google Sign-In', async ({
    page,
  }) => {
    await page.goto('/demos/public/link-subscription.html');

    await page.locator('#ppid-input1').fill('ppid-single-123');
    await page.getByRole('button', {name: 'Link 1 Subscription'}).click();

    await expect(page.locator('iframe.swg-dialog')).toBeVisible();
    const frame = getSwgInnerFrame(page, 'linksaveiframe');
    await expect(frame.locator('body')).toContainText(
      'Connect your premium content to Google'
    );
    await expect(frame.locator('body')).toContainText(
      'Swgjs Contribution Demos'
    );

    const continueButton = frame.getByRole('button', {
      name: /Continue with Google/i,
    });
    const [popup] = await Promise.all([
      page.context().waitForEvent('page'),
      continueButton.click(),
    ]);
    await expect(popup).toHaveURL(GOOGLE_ACCOUNTS_URL);

    const continueUrl = new URL(
      new URL(popup.url()).searchParams.get('continue') || ''
    );
    expect(continueUrl.pathname).toContain('/subscriptionlinking');
    expect(continueUrl.searchParams.getAll('publicationIds')).toEqual([
      'CAowz7enCw',
    ]);
    expect(continueUrl.searchParams.getAll('ppids')).toEqual([
      'ppid-single-123',
    ]);
    await popup.close();
  });

  test('links multiple subscriptions via linksaveiframe and passes all publicationIds and ppids', async ({
    page,
  }) => {
    await page.goto('/demos/public/link-subscription.html');

    await page.locator('#publication-id-input1').fill('CAowz7enCw');
    await page.locator('#ppid-input1').fill('ppid-one');
    await page.locator('#publication-id-input2').fill('CAow6YGuCw');
    await page.locator('#ppid-input2').fill('ppid-two');
    await page.getByRole('button', {name: 'Link 2 Subscriptions'}).click();

    await expect(page.locator('iframe.swg-dialog')).toBeVisible();
    const frame = getSwgInnerFrame(page, 'linksaveiframe');
    await expect(frame.locator('body')).toContainText(
      'Connect your premium content to Google'
    );
    await expect(frame.locator('body')).toContainText(
      'Swgjs Contribution Demos'
    );
    await expect(frame.locator('body')).toContainText(
      'Swgjs Subscription Demos'
    );

    const continueButton = frame.getByRole('button', {
      name: /Continue with Google/i,
    });
    const [popup] = await Promise.all([
      page.context().waitForEvent('page'),
      continueButton.click(),
    ]);
    await expect(popup).toHaveURL(GOOGLE_ACCOUNTS_URL);

    const continueUrl = new URL(
      new URL(popup.url()).searchParams.get('continue') || ''
    );
    expect(continueUrl.pathname).toContain('/subscriptionlinking');
    expect(continueUrl.searchParams.getAll('publicationIds')).toEqual([
      'CAowz7enCw',
      'CAow6YGuCw',
    ]);
    expect(continueUrl.searchParams.getAll('ppids')).toEqual([
      'ppid-one',
      'ppid-two',
    ]);
    await popup.close();
  });
});
