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

const GIS_INTEROP_IFRAME_URL =
  'https://news.google.com/swg/ui/v1/rrmgisinterop*';

test.describe('GIS Interop', {tag: '@gis'}, () => {
  test('completes PING/ACK handshake and forwards stored user token to communication iframe', async ({
    page,
  }) => {
    const requestedUrls: URL[] = [];
    await page.route(GIS_INTEROP_IFRAME_URL, async (route) => {
      const url = new URL(route.request().url());
      requestedUrls.push(url);
      const sessionId = url.searchParams.get('sessionId') || '';
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html><script>
          const sessionId = ${JSON.stringify(sessionId)};
          window.addEventListener('message', (e) => {
            if (!e.data) return;
            if (e.data.type === 'TEST_TRIGGER_TOKEN_UPDATE') {
              window.parent.postMessage({
                type: 'RRM_GIS_TOKEN_UPDATE_START',
                sessionId,
              }, '*');
            } else if (e.data.type === 'RRM_GIS_SWG_USER_TOKEN') {
              window.parent.postMessage({
                type: 'TEST_TOKEN_RECEIVED',
                payload: e.data,
              }, '*');
            }
          });
          window.parent.postMessage({
            type: 'RRM_GIS_IFRAME_LOADED_RRM',
            sessionId,
          }, '*');
        </script>`,
      });
    });

    await page.addInitScript(() => {
      window.localStorage.setItem(
        'subscribe.google.com:USER_TOKEN:CAowz7enCw',
        'e2e-swg-user-token'
      );
    });

    await page.goto('/demos/public/link-subscription.html');

    // Wait for subscriptions.js to finish initializing before starting GIS handshake.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const win = window as unknown as {
            SWG: Array<() => void>;
          };
          win.SWG.push(() => resolve());
        })
    );

    const handshakeResult = await page.evaluate(
      () =>
        new Promise<{
          receivedTypes: string[];
          hasGisConnection: string | null;
          tokenPayload: Record<string, unknown> | null;
        }>((resolve) => {
          const sessionId = 'e2e-gis-session-42';
          const receivedTypes: string[] = [];
          let tokenPayload: Record<string, unknown> | null = null;

          window.addEventListener('message', (e) => {
            if (!e.data || typeof e.data !== 'object') {
              return;
            }
            if (e.data.type === 'RRM_GIS_ACK') {
              receivedTypes.push(e.data.type);
            } else if (e.data.type === 'RRM_GIS_READY_RRM') {
              receivedTypes.push(e.data.type);
              window.postMessage(
                {type: 'RRM_GIS_READY_GIS', sessionId},
                window.location.origin
              );
            } else if (e.data.type === 'RRM_GIS_READY_GIS') {
              const iframe = document.querySelector<HTMLIFrameElement>(
                'iframe[src*="rrmgisinterop"]'
              );
              iframe?.contentWindow?.postMessage(
                {type: 'TEST_TRIGGER_TOKEN_UPDATE'},
                '*'
              );
            } else if (e.data.type === 'TEST_TOKEN_RECEIVED') {
              tokenPayload = e.data.payload;
              resolve({
                receivedTypes,
                hasGisConnection: window.sessionStorage.getItem(
                  'subscribe.google.com:hasgisconnection:CAowz7enCw'
                ),
                tokenPayload,
              });
            }
          });

          window.postMessage(
            {type: 'RRM_GIS_PING', sessionId},
            window.location.origin
          );
        })
    );

    expect(handshakeResult.receivedTypes).toEqual([
      'RRM_GIS_ACK',
      'RRM_GIS_READY_RRM',
    ]);
    expect(handshakeResult.hasGisConnection).toBe('true');
    expect(handshakeResult.tokenPayload).toMatchObject({
      type: 'RRM_GIS_SWG_USER_TOKEN',
      sessionId: 'e2e-gis-session-42',
      swgUserToken: 'e2e-swg-user-token',
      publicationId: 'CAowz7enCw',
      gisOrigin: 'http://localhost:8000',
    });

    expect(requestedUrls).toHaveLength(1);
    expect(requestedUrls[0].searchParams.get('sessionId')).toBe(
      'e2e-gis-session-42'
    );
    expect(requestedUrls[0].searchParams.get('role')).toBe('RRM');

    const commIframe = page.locator('iframe[src*="rrmgisinterop"]');
    await expect(commIframe).toHaveAttribute('aria-hidden', 'true');
    await expect(commIframe).toHaveAttribute('tabindex', '-1');
  });
});
