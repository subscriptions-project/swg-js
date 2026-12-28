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

import {
  expect,
  getSwgInnerFrame,
  test,
  waitForSwgDialogStable,
} from '../helpers';

test.describe('Autoprompt Lifecycle & Fail-Safes', {tag: '@basic'}, () => {
  test('shows meteriframe on paywalled subscription article and transitions to subscription offers', async ({
    page,
  }) => {
    await page.goto(
      '/demos/public/prod/subscriptions/autoprompt-paywalled.html'
    );

    const meterFrame = getSwgInnerFrame(page, 'meteriframe');
    await expect(
      meterFrame.getByRole('heading', {
        name: 'Swgjs Subscription Demos',
        exact: true,
      })
    ).toBeVisible();
    await expect(
      meterFrame.getByText('You are getting access to this article for free')
    ).toBeVisible();
    await waitForSwgDialogStable(page, 'meteriframe');

    const subscribeButton = meterFrame.getByRole('button', {
      name: /Become a subscriber/i,
    });
    await expect(subscribeButton).toBeVisible();
    await subscribeButton.click();

    const offersDialog = page.locator('iframe.swg-dialog.swg-wide-dialog');
    await expect(offersDialog).toBeVisible();
    await expect(page.locator('iframe.swg-dialog')).toHaveCount(1);

    const offersFrame = getSwgInnerFrame(page, 'subscriptionoffersiframe');
    await expect(
      offersFrame.getByRole('heading', {
        name: 'Swgjs Subscription Demos',
        exact: true,
      })
    ).toBeVisible();
    await expect(
      offersFrame.getByRole('button', {name: /Subscribe now/i}).first()
    ).toBeVisible();
    await waitForSwgDialogStable(page, 'subscriptionoffersiframe');
  });

  test('opens non-closable blocking subscription paywall on isAccessibleForFree=false', async ({
    page,
  }) => {
    await page.goto('/examples/sample-pub/config/rrme-subscriptions-prod/1');

    const frame = getSwgInnerFrame(page, 'subscriptionoffersiframe');
    await expect(
      frame.getByText('Enterprise Subscription E2E Test Pub').first()
    ).toBeVisible();
    await expect(
      frame.getByRole('button', {name: /Subscribe now/i}).first()
    ).toBeVisible();
    await waitForSwgDialogStable(page, 'subscriptionoffersiframe');

    // Blocking paywall offers "Back to homepage" instead of a close button and
    // must ignore Escape and backdrop clicks outside the modal.
    await expect(
      frame.getByRole('button', {name: /Close dialog/i})
    ).toHaveCount(0);
    await expect(frame.getByText('Back to homepage')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.mouse.click(10, 10);
    // Allow enough time for DialogManager.completeView (100ms delay + 300ms
    // close transition) to settle before asserting the paywall stayed open.
    await page.waitForTimeout(500);
    await expect(page.locator('iframe.swg-dialog')).toBeVisible();
  });

  test('dismissing a closable newsletter prompt persists frequency-capping state across reload', async ({
    page,
  }) => {
    await page.goto('/demos/public/newsletter.html');

    const frame = getSwgInnerFrame(page, 'newsletteriframe');
    await expect(
      frame.getByRole('checkbox', {name: /Please sign up for my newsletter!/i})
    ).toBeVisible();
    await waitForSwgDialogStable(page, 'newsletteriframe');

    const closeButton = frame.getByRole('button', {name: /Close dialog/i});
    await expect(closeButton).toBeVisible();
    await closeButton.click();

    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);

    // Real SwG Storage must persist prompt impression/dismissal timestamps in
    // localStorage so a subsequent page load suppresses re-prompting.
    const storedSwgKeys = await page.evaluate(() =>
      Object.keys(localStorage).filter((k) =>
        k.startsWith('subscribe.google.com:')
      )
    );
    expect(storedSwgKeys.length).toBeGreaterThan(0);

    const articleReloaded = page.waitForResponse(
      (res) => res.url().includes('/article') && res.status() === 200
    );
    await page.reload();
    await articleReloaded;

    // Give AutoPromptManager a beat to evaluate eligibility after article load.
    await page.waitForTimeout(1000);
    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
  });

  test('fails silently with no prompt for an inactive publication and matches button state to uiPredicates', async ({
    page,
  }) => {
    const autopromptArticle = page.waitForResponse(
      (res) => res.url().includes('/CAowmLOrCw/article') && res.status() === 200
    );
    await page.goto('/demos/public/prod/inactive/autoprompt-free.html');
    await autopromptArticle;
    await page.waitForTimeout(1000);

    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
    await expect(
      page.locator('.swg-mini-prompt-dark[role="dialog"]')
    ).toHaveCount(0);

    const paywalledArticle = page.waitForResponse(
      (res) => res.url().includes('/CAowmLOrCw/article') && res.status() === 200
    );
    await page.goto('/demos/public/prod/inactive/autoprompt-paywalled.html');
    await paywalledArticle;
    await page.waitForTimeout(1000);

    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);

    const buttonArticle = page.waitForResponse(
      (res) => res.url().includes('/CAowmLOrCw/article') && res.status() === 200
    );
    await page.goto('/demos/public/prod/inactive/button-dark.html');
    const buttonArticleResponse = await buttonArticle;
    const rawBody = (await buttonArticleResponse.text()).replace(
      /^\)\]\}'\n/,
      ''
    );
    const canDisplayButton = Boolean(
      JSON.parse(rawBody)?.clientConfig?.uiPredicates?.canDisplayButton
    );
    await page.waitForTimeout(1000);

    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
    const button = page.locator('.swg-button-v2-dark');
    await expect(button).toBeVisible();
    if (canDisplayButton) {
      await expect(button).not.toHaveAttribute('disabled');
    } else {
      await expect(button).toHaveAttribute('disabled', 'disabled');
      await button.click({force: true});
      await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
    }
  });
});
