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
import type {Page} from '@playwright/test';

// AnalyticsEvent enum values from src/proto/api_messages.ts.
const IMPRESSION_REGWALL_OPT_IN = 34;
const IMPRESSION_NEWSLETTER_OPT_IN = 35;

interface RecordedEvent {
  eventType: number | null;
  configurationId?: string;
}

interface InterventionSummary {
  type: string;
  configurationId: string;
}

async function mountEnterpriseInterventionsPage(
  page: Page,
  path: string,
  productId: string
): Promise<void> {
  const testUrl = `http://localhost:8000${path}`;
  await page.route(testUrl, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html>
        <html>
          <head>
            <meta charset="utf-8">
            <script async subscriptions-control="manual" src="/examples/sample-pub/redirect-to/swg.js"></script>
          </head>
          <body>
            <h1>Enterprise Interventions E2E</h1>
            <script>
              window.__swgEvents = [];
              window.__swgReady = new Promise((resolve, reject) => {
                (self.SWG = self.SWG || []).push(async (subscriptions) => {
                  try {
                    subscriptions.init(${JSON.stringify(productId)});
                    const eventManager = await subscriptions.getEventManager();
                    eventManager.registerEventListener((event) => {
                      window.__swgEvents.push({
                        eventType: event.eventType ?? null,
                        configurationId: event.configurationId,
                      });
                    });
                    const interventions =
                      await subscriptions.getAvailableInterventions();
                    window.__swgInterventions = interventions;
                    resolve(
                      interventions.map((i) => ({
                        type: i.type,
                        configurationId: i.configurationId,
                      }))
                    );
                  } catch (err) {
                    reject(err);
                  }
                });
              });
            </script>
          </body>
        </html>`,
    });
  });

  await page.goto(testUrl);
}

test.describe('Enterprise Interventions API', {tag: '@enterprise'}, () => {
  test('discovers live prod regwall intervention, launches regwalliframe, and emits EventManager logs', async ({
    page,
  }) => {
    await mountEnterpriseInterventionsPage(
      page,
      '/__test__/interventions-regwall.html',
      'CAow6YGuCw:openaccess'
    );

    const interventions = await page.evaluate(
      () =>
        (
          window as unknown as {
            __swgReady: Promise<InterventionSummary[]>;
          }
        ).__swgReady
    );

    const types = interventions.map((i) => i.type);
    expect(types).toContain('TYPE_REGISTRATION_WALL');

    const regwall = interventions.find(
      (i) => i.type === 'TYPE_REGISTRATION_WALL'
    )!;
    expect(regwall.configurationId).toBeTruthy();

    await page.evaluate((configId) => {
      const list = (
        window as unknown as {
          __swgInterventions: Array<{
            configurationId: string;
            show: (opts: {isClosable: boolean}) => void;
          }>;
        }
      ).__swgInterventions;
      list
        .find((i) => i.configurationId === configId)!
        .show({isClosable: true});
    }, regwall.configurationId);

    const frame = getSwgInnerFrame(page, 'regwalliframe');
    await expect(
      frame.getByRole('heading', {
        name: 'Swgjs Subscription Demos',
        exact: true,
      })
    ).toBeVisible();
    const googleButton = frame.getByRole('button', {
      name: /Continue with Google/i,
    });
    await expect(googleButton).toBeVisible();
    await waitForSwgDialogStable(page, 'regwalliframe');

    await expect
      .poll(async () => {
        const events = await page.evaluate(
          () =>
            (window as unknown as {__swgEvents: RecordedEvent[]}).__swgEvents
        );
        return events.some(
          (e) =>
            e.eventType === IMPRESSION_REGWALL_OPT_IN &&
            e.configurationId === regwall.configurationId
        );
      })
      .toBe(true);

    await expectPopupUrl(page, googleButton, GOOGLE_ACCOUNTS_URL);

    await frame.getByRole('button', {name: /Close dialog/i}).click();
    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
  });

  test('discovers live prod newsletter intervention, launches newsletteriframe, and emits EventManager logs', async ({
    page,
  }) => {
    await mountEnterpriseInterventionsPage(
      page,
      '/__test__/interventions-newsletter.html',
      'CAowpJ_ZCw:openaccess'
    );

    const interventions = await page.evaluate(
      () =>
        (
          window as unknown as {
            __swgReady: Promise<InterventionSummary[]>;
          }
        ).__swgReady
    );

    const types = interventions.map((i) => i.type);
    expect(types).toContain('TYPE_NEWSLETTER_SIGNUP');

    const newsletter = interventions.find(
      (i) => i.type === 'TYPE_NEWSLETTER_SIGNUP'
    )!;
    expect(newsletter.configurationId).toBeTruthy();

    await page.evaluate((configId) => {
      const list = (
        window as unknown as {
          __swgInterventions: Array<{
            configurationId: string;
            show: (opts: {isClosable: boolean}) => void;
          }>;
        }
      ).__swgInterventions;
      list
        .find((i) => i.configurationId === configId)!
        .show({isClosable: true});
    }, newsletter.configurationId);

    const frame = getSwgInnerFrame(page, 'newsletteriframe');
    await expect(
      frame.getByText('Enterprise Contribution E2E Test Pub').first()
    ).toBeVisible();
    await expect(
      frame.getByRole('checkbox', {name: /I consent to this newsletter\./i})
    ).toBeVisible();
    await waitForSwgDialogStable(page, 'newsletteriframe');

    await expect
      .poll(async () => {
        const events = await page.evaluate(
          () =>
            (window as unknown as {__swgEvents: RecordedEvent[]}).__swgEvents
        );
        return events.some(
          (e) =>
            e.eventType === IMPRESSION_NEWSLETTER_OPT_IN &&
            e.configurationId === newsletter.configurationId
        );
      })
      .toBe(true);

    await frame.getByRole('button', {name: /Close dialog/i}).click();
    await expect(page.locator('iframe.swg-dialog')).toHaveCount(0);
  });
});
