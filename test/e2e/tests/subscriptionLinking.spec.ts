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

import {expect, test} from '@playwright/test';

const LINK_SAVE_IFRAME_URL =
  'https://news.google.com/swg/ui/v1/linksaveiframe*';

test.describe('Subscription Linking', {tag: '@subscriptionLinking'}, () => {
  test('opens linksaveiframe for single subscription linking with PPID', async ({
    page,
  }) => {
    const requestedUrls: URL[] = [];
    await page.route(LINK_SAVE_IFRAME_URL, async (route) => {
      requestedUrls.push(new URL(route.request().url()));
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>Link Save Stub</title>',
      });
    });

    await page.goto('/demos/public/link-subscription.html');

    await page.locator('#ppid-input1').fill('ppid-single-123');
    await page.getByRole('button', {name: 'Link 1 Subscription'}).click();

    await expect(page.locator('iframe.swg-dialog')).toBeVisible();
    const innerIframe = page
      .frameLocator('iframe.swg-dialog')
      .locator('iframe[src*="linksaveiframe"]');
    await expect(innerIframe).toBeAttached();

    await expect.poll(() => requestedUrls.length).toBe(1);
    const url = requestedUrls[0];
    expect(url.searchParams.get('subscriptionLinking')).toBe('true');
    expect(url.searchParams.getAll('linkTo')).toEqual([
      'CAowz7enCw,ppid-single-123',
    ]);
  });

  test('opens linksaveiframe with multiple publication/PPID linkTo params', async ({
    page,
  }) => {
    const requestedUrls: URL[] = [];
    await page.route(LINK_SAVE_IFRAME_URL, async (route) => {
      requestedUrls.push(new URL(route.request().url()));
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>Link Save Stub</title>',
      });
    });

    await page.goto('/demos/public/link-subscription.html');

    await page.locator('#publication-id-input1').fill('CAowz7enCw');
    await page.locator('#ppid-input1').fill('ppid-one');
    await page.locator('#publication-id-input2').fill('pub-two');
    await page.locator('#ppid-input2').fill('ppid-two');
    await page.getByRole('button', {name: 'Link 2 Subscriptions'}).click();

    await expect(page.locator('iframe.swg-dialog')).toBeVisible();
    await expect.poll(() => requestedUrls.length).toBe(1);
    const url = requestedUrls[0];
    expect(url.searchParams.get('subscriptionLinking')).toBe('true');
    expect(url.searchParams.getAll('linkTo')).toEqual([
      'CAowz7enCw,ppid-one',
      'pub-two,ppid-two',
    ]);
  });

  test('rejects invalid linkSubscription and linkSubscriptions requests', async ({
    page,
  }) => {
    await page.goto('/demos/public/link-subscription.html');

    const errors = await page.evaluate(async () => {
      type SwgApi = {
        linkSubscription: (req: {
          publisherProvidedId: string;
        }) => Promise<unknown>;
        linkSubscriptions: (req: {linkTo: unknown[]}) => Promise<unknown>;
      };
      const swg = await new Promise<SwgApi>((resolve) => {
        const win = window as unknown as {
          SWG: Array<(api: SwgApi) => void>;
        };
        win.SWG.push(resolve);
      });

      const results: string[] = [];
      try {
        await swg.linkSubscription({publisherProvidedId: ''});
      } catch (err) {
        results.push((err as Error).message);
      }
      try {
        await swg.linkSubscriptions({linkTo: []});
      } catch (err) {
        results.push((err as Error).message);
      }
      return results;
    });

    expect(errors).toEqual([
      'Missing required field: publisherProvidedId',
      'Missing required field: linkTo',
    ]);
  });
});
