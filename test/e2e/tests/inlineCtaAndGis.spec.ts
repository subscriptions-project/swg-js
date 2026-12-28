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
  GOOGLE_ACCOUNTS_URL,
  expect,
  expectPopupUrl,
  getSwgInnerFrame,
  test,
  waitForSwgDialogStable,
} from '../helpers';

const REGWALL_CONFIG_ID = '468b01a2-9678-4cdc-a068-7a33cb339f20';
const NEWSLETTER_CONFIG_ID = '48b718b4-6d3c-43e8-b21c-08e79d863f6c';
// AnalyticsEvent.ACTION_REGWALL_OPT_IN_BUTTON_CLICK from src/proto/api_messages.ts.
const ACTION_REGWALL_OPT_IN_BUTTON_CLICK = 1054;

test.describe('Inline CTA & GIS Overlay', {tag: '@basic'}, () => {
  test('embeds regwall inline via rrm-inline-cta (CTA_MODE_INLINE) without opening a modal dialog', async ({
    page,
  }) => {
    const testUrl = 'http://localhost:8000/__test__/inline-regwall.html';
    await page.route(testUrl, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
          <html>
            <head>
              <meta charset="utf-8">
              <script async src="/examples/sample-pub/redirect-to/swg-basic.js"></script>
              <script>
                (self.SWG_BASIC = self.SWG_BASIC || []).push((basicSubscriptions) => {
                  basicSubscriptions.init({
                    type: 'NewsArticle',
                    isAccessibleForFree: true,
                    isPartOfType: ['Product'],
                    isPartOfProductId: 'CAow6YGuCw:openaccess',
                    autoPromptType: 'none',
                    clientOptions: {theme: 'light', lang: 'en'},
                  });
                });
              </script>
            </head>
            <body>
              <article style="max-width: 720px; margin: 24px auto;">
                <h1>Inline Regwall Article</h1>
                <div id="inline-slot" rrm-inline-cta="${REGWALL_CONFIG_ID}"></div>
              </article>
            </body>
          </html>`,
      });
    });

    await page.goto(testUrl);

    const inlineIframe = page.locator('#inline-slot iframe');
    await expect(inlineIframe).toBeVisible();
    await expect(inlineIframe).toHaveAttribute(
      'src',
      /regwalliframe.*ctaMode=CTA_MODE_INLINE/
    );

    const frame = page.frameLocator('#inline-slot iframe');
    const googleButton = frame.getByRole('button', {
      name: /Continue with Google/i,
    });
    await expect(googleButton).toBeVisible();

    // Verify WebActivities resized the inline iframe to fit its rendered content.
    await expect
      .poll(async () => {
        const box = await inlineIframe.boundingBox();
        return box?.height ?? 0;
      })
      .toBeGreaterThan(100);

    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
    await expectPopupUrl(page, googleButton, GOOGLE_ACCOUNTS_URL);
  });

  test('embeds newsletter inline via rrm-inline-cta (CTA_MODE_INLINE)', async ({
    page,
  }) => {
    const testUrl = 'http://localhost:8000/__test__/inline-newsletter.html';
    await page.route(testUrl, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
          <html>
            <head>
              <meta charset="utf-8">
              <script async src="/examples/sample-pub/redirect-to/swg-basic.js"></script>
              <script>
                (self.SWG_BASIC = self.SWG_BASIC || []).push((basicSubscriptions) => {
                  basicSubscriptions.init({
                    type: 'NewsArticle',
                    isAccessibleForFree: true,
                    isPartOfType: ['Product'],
                    isPartOfProductId: 'CAowvrHZCw:openaccess',
                    autoPromptType: 'none',
                    clientOptions: {theme: 'light', lang: 'en'},
                  });
                });
              </script>
            </head>
            <body>
              <article style="max-width: 720px; margin: 24px auto;">
                <h1>Inline Newsletter Article</h1>
                <div id="inline-slot" rrm-inline-cta="${NEWSLETTER_CONFIG_ID}"></div>
              </article>
            </body>
          </html>`,
      });
    });

    await page.goto(testUrl);

    const inlineIframe = page.locator('#inline-slot iframe');
    await expect(inlineIframe).toBeVisible();
    await expect(inlineIframe).toHaveAttribute(
      'src',
      /newsletteriframe.*ctaMode=CTA_MODE_INLINE/
    );

    const frame = page.frameLocator('#inline-slot iframe');
    await expect(
      frame.getByRole('checkbox', {name: /Please sign up for my newsletter!/i})
    ).toBeVisible();

    await expect
      .poll(async () => {
        const box = await inlineIframe.boundingBox();
        return box?.height ?? 0;
      })
      .toBeGreaterThan(100);

    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
  });

  test('propagates GIS_MODE_OVERLAY to live regwalliframe, positions GIS overlay from LoginButtonCoordinates, and cleans up on close', async ({
    page,
  }) => {
    const testUrl = 'http://localhost:8000/__test__/gis-overlay.html';
    await page.route(testUrl, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
          <html>
            <head>
              <meta charset="utf-8">
              <script>
                // Minimal GIS renderButton host hook: verifies GisLoginFlow
                // renders a GIS button into the overlay created from real prod
                // regwalliframe LoginButtonCoordinates messages.
                window.__gisRenderCount = 0;
                window.google = {
                  accounts: {
                    id: {
                      renderButton(container, options) {
                        window.__gisRenderCount++;
                        const btn = document.createElement('button');
                        btn.setAttribute('data-gis-overlay-button', 'true');
                        btn.style.width = '100%';
                        btn.style.height = '100%';
                        btn.addEventListener('click', () => {
                          options?.click_listener?.();
                        });
                        container.appendChild(btn);
                      },
                    },
                  },
                };
              </script>
              <script async subscriptions-control="manual" src="/examples/sample-pub/redirect-to/swg.js"></script>
            </head>
            <body>
              <h1>GIS Overlay E2E</h1>
              <script>
                window.__swgEvents = [];
                (self.SWG = self.SWG || []).push(async (subscriptions) => {
                  subscriptions.configure({gisInterop: true});
                  subscriptions.init('CAow6YGuCw:openaccess');
                  const eventManager = await subscriptions.getEventManager();
                  eventManager.registerEventListener((event) => {
                    window.__swgEvents.push({
                      eventType: event.eventType ?? null,
                      configurationId: event.configurationId,
                    });
                  });
                  const interventions =
                    await subscriptions.getAvailableInterventions();
                  const regwall = interventions.find(
                    (i) => i.type === 'TYPE_REGISTRATION_WALL'
                  );
                  regwall.show({isClosable: true});
                });
              </script>
            </body>
          </html>`,
      });
    });

    await page.goto(testUrl);

    // Verify real swg.js requests prod regwalliframe with GIS_MODE_OVERLAY.
    const innerIframe = page
      .frameLocator('iframe[src*="about:blank"]')
      .locator('iframe[src*="regwalliframe"]');
    await expect(innerIframe).toHaveAttribute(
      'src',
      /gisMode=GIS_MODE_OVERLAY/
    );

    const frame = getSwgInnerFrame(page, 'regwalliframe');
    await expect(
      frame.getByRole('heading', {
        name: 'Swgjs Subscription Demos',
        exact: true,
      })
    ).toBeVisible();
    await waitForSwgDialogStable(page, 'regwalliframe');

    // Real prod regwalliframe sends LoginButtonCoordinates over WebActivities,
    // causing GisLoginFlow to mount a fixed transparent overlay over the button
    // and render the GIS button inside it.
    const overlayButton = page.locator('[data-gis-overlay-button="true"]');
    await expect(overlayButton).toBeAttached();

    const gisRenderCount = await page.evaluate(
      () => (window as unknown as {__gisRenderCount: number}).__gisRenderCount
    );
    expect(gisRenderCount).toBe(1);

    const overlayMetrics = await overlayButton.evaluate((btn) => {
      const overlay = btn.parentElement as HTMLElement;
      const rect = overlay.getBoundingClientRect();
      const style = getComputedStyle(overlay);
      return {
        position: style.position,
        zIndex: style.zIndex,
        width: rect.width,
        height: rect.height,
        top: rect.top,
        left: rect.left,
      };
    });
    expect(overlayMetrics.position).toBe('fixed');
    expect(overlayMetrics.zIndex).toBe('2147483647');
    expect(overlayMetrics.width).toBeGreaterThan(100);
    expect(overlayMetrics.height).toBeGreaterThan(20);
    expect(overlayMetrics.top).toBeGreaterThan(0);
    expect(overlayMetrics.left).toBeGreaterThan(0);

    // Clicking the overlay triggers GisLoginFlow's overlayClick handler and
    // logs ACTION_REGWALL_OPT_IN_BUTTON_CLICK via EventManager.
    await overlayButton.click({force: true});
    await expect
      .poll(async () => {
        const events = await page.evaluate(
          () =>
            (
              window as unknown as {
                __swgEvents: Array<{eventType: number | null}>;
              }
            ).__swgEvents
        );
        return events.some(
          (e) => e.eventType === ACTION_REGWALL_OPT_IN_BUTTON_CLICK
        );
      })
      .toBe(true);

    // Closing the regwall must dispose GisLoginFlow and remove the overlay.
    await frame.getByRole('button', {name: /Close dialog/i}).click();
    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
    await expect(overlayButton).toHaveCount(0);
  });
});
