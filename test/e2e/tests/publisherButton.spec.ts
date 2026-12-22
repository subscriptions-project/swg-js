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

import {GOOGLE_DOMAIN_URL} from '../helpers';
import {expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';

const ADD_PREFERRED_SOURCE_URL =
  'https://news.google.com/swg/ui/v1/addpreferredsource*';

/**
 * Intercepts `/addpreferredsource` popups with a minimal stub page and returns
 * the requested URLs so tests can verify query parameters deterministically.
 */
async function stubPreferredSourcePopup(page: Page): Promise<URL[]> {
  const requestedUrls: URL[] = [];
  await page.context().route(ADD_PREFERRED_SOURCE_URL, async (route) => {
    requestedUrls.push(new URL(route.request().url()));
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Preferred Source Stub</title>',
    });
  });
  return requestedUrls;
}

test.describe('Publisher Button', {tag: '@publisher'}, () => {
  test('renders Favorites button variants via publisher.js IIFE and opens popup', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const requestedUrls = await stubPreferredSourcePopup(page);

    await page.goto('/demos/public/publisher-button.html');

    const containers = page.locator('[google-favorites-btn]');
    await expect(containers).toHaveCount(3);

    const expectedLabels = [
      'Add to favorites',
      'Add source to favorites',
      'Add creator to favorites',
    ];

    for (let i = 0; i < expectedLabels.length; i++) {
      const container = containers.nth(i);
      await expect(container).toHaveAttribute('data-initialized', 'true');
      await expect(container).toHaveAttribute('aria-live', 'polite');

      const button = container.locator('publisher-md-outlined-button');
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute('title', expectedLabels[i]);
      await expect(
        container.getByRole('button', {name: expectedLabels[i]})
      ).toBeVisible();
      await expect(button.locator('.publisher-btn-text')).toHaveText(
        expectedLabels[i]
      );

      await expect
        .poll(() =>
          button
            .locator('img.publisher-logo')
            .evaluate(
              (img: HTMLImageElement) => img.complete && img.naturalWidth > 0
            )
        )
        .toBe(true);
    }

    // Verify custom element registration and global API surface.
    const runtimeState = await page.evaluate(() => {
      const win = window as unknown as {
        PREFERRED_SOURCE?: {
          api?: {init?: unknown; addPreferredSource?: unknown};
          push?: unknown;
        };
      };
      return {
        defined: Boolean(customElements.get('publisher-md-outlined-button')),
        hasApi:
          typeof win.PREFERRED_SOURCE?.api?.init === 'function' &&
          typeof win.PREFERRED_SOURCE?.api?.addPreferredSource === 'function',
        hasPush: typeof win.PREFERRED_SOURCE?.push === 'function',
      };
    });
    expect(runtimeState).toEqual({
      defined: true,
      hasApi: true,
      hasPush: true,
    });

    // Synthetic untrusted click events must be ignored synchronously before
    // preventDefault() or opening a popup.
    const untrustedClickResult = await containers
      .first()
      .locator('publisher-md-outlined-button')
      .evaluate((el) => {
        const origOpen = window.open;
        let openCalls = 0;
        window.open = () => {
          openCalls++;
          return null;
        };
        try {
          const event = new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
          });
          el.dispatchEvent(event);
          return {
            defaultPrevented: event.defaultPrevented,
            openCalls,
          };
        } finally {
          window.open = origOpen;
        }
      });
    expect(untrustedClickResult).toEqual({
      defaultPrevented: false,
      openCalls: 0,
    });

    // Real trusted click opens the preferred-source flow popup.
    const [popup] = await Promise.all([
      page.context().waitForEvent('page'),
      containers.first().locator('publisher-md-outlined-button').click(),
    ]);
    await expect(popup).toHaveURL(GOOGLE_DOMAIN_URL);
    await popup.waitForLoadState('domcontentloaded');
    await popup.close();

    expect(requestedUrls).toHaveLength(1);
    expect(requestedUrls[0].pathname).toContain('/addpreferredsource');
    expect(requestedUrls[0].searchParams.get('hl')).toBe('en-US');
    expect(requestedUrls[0].searchParams.get('source')).toContain(
      '/demos/public/publisher-button.html'
    );
    expect(pageErrors).toEqual([]);
  });

  test('supports manual init, legacy attribute alias, dark theme, and i18n', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const testUrl = 'http://localhost:8000/__test__/publisher-manual.html';
    await page.route(testUrl, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
          <html>
            <head><meta charset="utf-8"></head>
            <body>
              <div id="legacy" google-add-preferred-source-btn data-theme="dark" data-lang="fr"></div>
              <div id="explicit" google-favorites-btn data-label="source"></div>
              <script preferred-sources-control="manual" src="/dist/publisher.js"></script>
            </body>
          </html>`,
      });
    });
    const requestedUrls = await stubPreferredSourcePopup(page);

    await page.goto(testUrl);

    const legacy = page.locator('#legacy');
    const explicit = page.locator('#explicit');

    // Manual mode must not auto-initialize buttons on load.
    await expect(legacy).not.toHaveAttribute('data-initialized', 'true');
    await expect(explicit).not.toHaveAttribute('data-initialized', 'true');

    // Initialize via global PREFERRED_SOURCE.push() with a default label.
    await page.evaluate(() => {
      const win = window as unknown as {
        PREFERRED_SOURCE: {
          push: (
            cb: (api: {init: (opts: {label: string}) => void}) => void
          ) => void;
        };
      };
      win.PREFERRED_SOURCE.push((api) => {
        api.init({label: 'creator'});
      });
    });

    await expect(legacy).toHaveAttribute('data-initialized', 'true');
    await expect(explicit).toHaveAttribute('data-initialized', 'true');

    // Legacy alias inherits init({label: 'creator'}) + data-lang="fr" + dark theme.
    const legacyBtn = legacy.locator('publisher-md-outlined-button');
    await expect(legacyBtn.locator('.publisher-btn-text')).toHaveText(
      'Ajouter le créateur aux favoris'
    );
    const darkBg = await legacyBtn.evaluate((el) =>
      getComputedStyle(el).getPropertyValue(
        '--md-outlined-button-container-color'
      )
    );
    expect(darkBg.trim()).toBe('#202124');

    // Explicit data-label="source" overrides init({label: 'creator'}).
    await expect(
      explicit.locator('publisher-md-outlined-button .publisher-btn-text')
    ).toHaveText('Add source to favorites');

    const [popup] = await Promise.all([
      page.context().waitForEvent('page'),
      legacyBtn.click(),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    await popup.close();

    expect(requestedUrls).toHaveLength(1);
    expect(requestedUrls[0].searchParams.get('hl')).toBe('fr');
    expect(requestedUrls[0].searchParams.get('source')).toBe(testUrl);
    expect(pageErrors).toEqual([]);
  });

  test('loads publisher.mjs ESM bundle without auto-start and supports init + API flow', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const testUrl = 'http://localhost:8000/__test__/publisher-esm.html';
    await page.route(testUrl, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
          <html>
            <head><meta charset="utf-8"></head>
            <body>
              <div id="esm-btn" google-favorites-btn></div>
              <script type="module">
                import {preferredSource} from '/dist/publisher.mjs';
                window.__esmPreferredSource = preferredSource;
              </script>
            </body>
          </html>`,
      });
    });
    const requestedUrls = await stubPreferredSourcePopup(page);

    await page.goto(testUrl);
    await page.waitForFunction(() =>
      Boolean(
        (window as unknown as {__esmPreferredSource?: unknown})
          .__esmPreferredSource
      )
    );

    const container = page.locator('#esm-btn');
    // ESM build uses publisher-esm-main.ts, so it does not auto-start or set window.PREFERRED_SOURCE.
    await expect(container).not.toHaveAttribute('data-initialized', 'true');
    const hasGlobal = await page.evaluate(
      () =>
        'PREFERRED_SOURCE' in window &&
        (window as unknown as {PREFERRED_SOURCE?: unknown}).PREFERRED_SOURCE !==
          undefined
    );
    expect(hasGlobal).toBe(false);

    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __esmPreferredSource: {
            init: (opts: {theme: string; lang: string}) => void;
          };
        }
      ).__esmPreferredSource;
      api.init({theme: 'dark', lang: 'es'});
    });

    await expect(container).toHaveAttribute('data-initialized', 'true');
    const esmBtn = container.locator('publisher-md-outlined-button');
    await expect(esmBtn).toBeVisible();
    await expect(esmBtn.locator('.publisher-btn-text')).toHaveText(
      'Añadir a favoritos'
    );
    const esmDarkBg = await esmBtn.evaluate((el) =>
      getComputedStyle(el).getPropertyValue(
        '--md-outlined-button-container-color'
      )
    );
    expect(esmDarkBg.trim()).toBe('#202124');

    // Button click passes configured Spanish locale.
    const [clickPopup] = await Promise.all([
      page.context().waitForEvent('page'),
      esmBtn.click(),
    ]);
    await clickPopup.waitForLoadState('domcontentloaded');
    await clickPopup.close();

    // Programmatic addPreferredSource() API also opens the consent flow.
    const [apiPopup] = await Promise.all([
      page.context().waitForEvent('page'),
      page.evaluate(() => {
        const api = (
          window as unknown as {
            __esmPreferredSource: {addPreferredSource: () => void};
          }
        ).__esmPreferredSource;
        api.addPreferredSource();
      }),
    ]);
    await apiPopup.waitForLoadState('domcontentloaded');
    await apiPopup.close();

    expect(requestedUrls).toHaveLength(2);
    expect(requestedUrls[0].searchParams.get('hl')).toBe('es');
    expect(requestedUrls[1].searchParams.get('hl')).toBe('es');
    expect(pageErrors).toEqual([]);
  });
});
