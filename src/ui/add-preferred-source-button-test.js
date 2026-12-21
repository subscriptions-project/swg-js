/**
 * Copyright 2024 The Subscribe with Google Authors. All Rights Reserved.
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

import * as I18N_STRINGS from '../i18n/strings';
import {AddPreferredSourceButton} from './add-preferred-source-button';
import {AddPreferredSourceStatus, AnalyticsEvent} from '../proto/api_messages';
import {ClientEventManager} from '../runtime/client-event-manager';
import {GOOGLE_G_LOGO_IMAGE_DATA} from '../utils/assets';
import {resolveDoc} from '../model/doc';

describes.realWin('AddPreferredSourceButton', (env) => {
  let win;
  let doc;
  let deps;
  let container;
  let eventManager;

  beforeEach(() => {
    win = env.win;
    doc = env.win.document;

    eventManager = new ClientEventManager(Promise.resolve());

    deps = {
      win: () => win,
      doc: () => resolveDoc(win),
      eventManager: () => eventManager,
    };

    container = doc.createElement('div');
    doc.body.appendChild(container);
  });

  afterEach(() => {
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  it('should attach shadow DOM, configure aria-live, and render light theme button with auto dark mode by default', () => {
    const button = new AddPreferredSourceButton(deps, container);
    const clickHandler = vi.fn();

    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    button.attach(clickHandler);

    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON,
      false,
      expect.anything()
    );

    expect(container.getAttribute('aria-live')).toBe('polite');

    const shadow = button.getShadowRoot();
    const buttonEl = shadow.querySelector('publisher-md-outlined-button');
    expect(buttonEl).not.toBeNull();
    expect(buttonEl.textContent).toContain('Add to favorites');
    expect(buttonEl.getAttribute('title')).toBe('Add to favorites');
    expect(buttonEl.getAttribute('aria-label')).toBe('Add to favorites');

    const logoEl = shadow.querySelector('.publisher-logo');
    expect(logoEl).not.toBeNull();
    expect(logoEl.getAttribute('src')).toBe(GOOGLE_G_LOGO_IMAGE_DATA);
    expect(logoEl.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(logoEl.getAttribute('alt')).toBe('');
    expect(logoEl.getAttribute('aria-hidden')).toBe('true');

    const styleEl = shadow.querySelector('style');
    expect(styleEl.textContent).toContain(
      '@media (prefers-color-scheme: dark)'
    );
  });

  it('should return null for getShadowRoot before attach, and open ShadowRoot on container after attach', () => {
    const button = new AddPreferredSourceButton(deps, container);
    expect(button.getShadowRoot()).toBeNull();
    expect(container.shadowRoot).toBeNull();

    button.attach(vi.fn());
    expect(button.getShadowRoot()).not.toBeNull();
    expect(container.shadowRoot).toBe(button.getShadowRoot());
    expect(container.shadowRoot.mode).toBe('open');
  });

  it('should fallback to global document if container has no ownerDocument', () => {
    const fakeContainer = {
      attachShadow: vi.fn().mockReturnValue(doc.createElement('div')),
      setAttribute: vi.fn(),
      ownerDocument: null,
    };
    const button = new AddPreferredSourceButton(deps, fakeContainer);
    button.attach(vi.fn());
    expect(fakeContainer.attachShadow).toHaveBeenCalledWith({mode: 'open'});
    expect(fakeContainer.setAttribute).toHaveBeenCalledWith(
      'aria-live',
      'polite'
    );
  });

  it('should render dark theme styles without media query when theme is dark', () => {
    const button = new AddPreferredSourceButton(deps, container, {
      theme: 'dark',
    });
    button.attach(vi.fn());

    const shadow = button.getShadowRoot();
    const styleEl = shadow.querySelector('style');
    expect(styleEl.textContent).toContain('#202124');
    expect(styleEl.textContent).toContain('#5f6368');
    expect(styleEl.textContent).not.toContain(
      '@media (prefers-color-scheme: dark)'
    );
  });

  it('should render explicit light theme styles without media query when theme is light', () => {
    const button = new AddPreferredSourceButton(deps, container, {
      theme: 'light',
    });
    button.attach(vi.fn());

    const shadow = button.getShadowRoot();
    const styleEl = shadow.querySelector('style');
    expect(styleEl.textContent).toContain('#ffffff');
    expect(styleEl.textContent).toContain('#c4c7c5');
    expect(styleEl.textContent).not.toContain(
      '@media (prefers-color-scheme: dark)'
    );
  });

  it('should render auto theme styles with media query when theme is auto', () => {
    const button = new AddPreferredSourceButton(deps, container, {
      theme: 'auto',
    });
    button.attach(vi.fn());

    const shadow = button.getShadowRoot();
    const styleEl = shadow.querySelector('style');
    expect(styleEl.textContent).toContain(
      '@media (prefers-color-scheme: dark)'
    );
  });

  it('should render localized text for specified language', () => {
    const button = new AddPreferredSourceButton(deps, container, {
      lang: 'es',
    });
    button.attach(vi.fn());

    const shadow = button.getShadowRoot();
    const textEl = shadow.querySelector('.publisher-btn-text');
    expect(textEl.textContent).toBe('Añadir a favoritos');
  });

  it('should ignore untrusted synthetic click events', async () => {
    const button = new AddPreferredSourceButton(deps, container);
    const clickHandler = vi.fn();

    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    button.attach(clickHandler);

    const shadow = button.getShadowRoot();
    const buttonEl = shadow.querySelector('publisher-md-outlined-button');

    // 1. Synthetic DOM event (has isTrusted === false by default in JS)
    buttonEl.dispatchEvent(new win.CustomEvent('click'));
    expect(clickHandler).not.toHaveBeenCalled();

    // 2. Direct untrusted invocation
    await button.handleClick({isTrusted: false});
    expect(clickHandler).not.toHaveBeenCalled();

    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON,
      false,
      expect.anything()
    );
    expect(logSwgEventSpy).not.toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ADD_PREFERRED_SOURCES_BUTTON_CLICK,
      true,
      expect.anything()
    );
  });

  it('should handle click event, log analytics, and execute callback', async () => {
    const button = new AddPreferredSourceButton(deps, container);
    const clickHandler = vi.fn();

    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    button.attach(clickHandler);

    await button.handleClick({isTrusted: true});

    expect(clickHandler).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON,
      false,
      expect.anything()
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_ADD_PREFERRED_SOURCES_BUTTON_CLICK,
      true,
      expect.anything()
    );
  });

  it('should embed canonical origin from link rel=canonical tag in analytics events', () => {
    const canonicalLink = doc.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    canonicalLink.setAttribute('href', 'https://publisher.com/canonical-story');
    doc.head.appendChild(canonicalLink);

    const button = new AddPreferredSourceButton(deps, container);

    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    button.attach(vi.fn());

    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON,
      false,
      expect.toSatisfy((params) => {
        return params.getCanonicalUrl() === 'https://publisher.com';
      })
    );

    doc.head.removeChild(canonicalLink);
  });

  it('should update to soft-disabled state with aria-disabled on SUCCESS and suppress clicks', async () => {
    const button = new AddPreferredSourceButton(deps, container, {
      lang: 'en',
    });
    const clickHandler = vi.fn();
    button.attach(clickHandler);

    button.updateStatus(
      AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
    );

    const shadow = button.getShadowRoot();
    const textEl = shadow.querySelector('.publisher-btn-text');
    const buttonEl = shadow.querySelector('publisher-md-outlined-button');

    expect(textEl.textContent).toBe('Added to favorites');
    expect(buttonEl.getAttribute('title')).toBe('Added to favorites');
    expect(buttonEl.getAttribute('aria-label')).toBe('Added to favorites');
    expect(buttonEl.getAttribute('aria-disabled')).toBe('true');
    expect(buttonEl.hasAttribute('soft-disabled')).toBe(true);

    // Verify clicks are suppressed when soft-disabled
    await button.handleClick({isTrusted: true});
    expect(clickHandler).not.toHaveBeenCalled();
  });

  it('should update to soft-disabled state with aria-disabled on ALREADY_ADDED and suppress clicks', async () => {
    const button = new AddPreferredSourceButton(deps, container, {
      lang: 'en',
    });
    const clickHandler = vi.fn();
    button.attach(clickHandler);

    button.updateStatus(
      AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED
    );

    const shadow = button.getShadowRoot();
    const textEl = shadow.querySelector('.publisher-btn-text');
    const buttonEl = shadow.querySelector('publisher-md-outlined-button');

    expect(textEl.textContent).toBe('Added to favorites');
    expect(buttonEl.getAttribute('title')).toBe('Added to favorites');
    expect(buttonEl.getAttribute('aria-label')).toBe('Added to favorites');
    expect(buttonEl.getAttribute('aria-disabled')).toBe('true');
    expect(buttonEl.hasAttribute('soft-disabled')).toBe(true);

    // Verify clicks are suppressed
    await button.handleClick({isTrusted: true});
    expect(clickHandler).not.toHaveBeenCalled();
  });

  it('should update to soft-disabled state with aria-disabled on INELIGIBLE and suppress clicks', async () => {
    const button = new AddPreferredSourceButton(deps, container, {
      lang: 'en',
    });
    const clickHandler = vi.fn();
    button.attach(clickHandler);

    button.updateStatus(
      AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_INELIGIBLE
    );

    const shadow = button.getShadowRoot();
    const buttonEl = shadow.querySelector('publisher-md-outlined-button');
    expect(buttonEl.getAttribute('aria-disabled')).toBe('true');
    expect(buttonEl.hasAttribute('soft-disabled')).toBe(true);

    // Verify clicks are suppressed
    await button.handleClick({isTrusted: true});
    expect(clickHandler).not.toHaveBeenCalled();
  });

  it('should apply initial status and fallback to default English if updateStatus is called before attach without options', () => {
    const button = new AddPreferredSourceButton(deps, container);
    button.updateStatus(
      AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
    );
    button.attach(vi.fn());

    const shadow = button.getShadowRoot();
    const textEl = shadow.querySelector('.publisher-btn-text');
    const buttonEl = shadow.querySelector('publisher-md-outlined-button');

    expect(textEl.textContent).toBe('Added to favorites');
    expect(buttonEl.getAttribute('title')).toBe('Added to favorites');
    expect(buttonEl.getAttribute('aria-label')).toBe('Added to favorites');
    expect(buttonEl.getAttribute('aria-disabled')).toBe('true');
    expect(buttonEl.hasAttribute('soft-disabled')).toBe(true);
  });

  it('should return early when updateStatus is called with undefined', () => {
    const button = new AddPreferredSourceButton(deps, container, {
      lang: 'en',
    });
    button.attach(vi.fn());

    button.updateStatus(undefined);

    const shadow = button.getShadowRoot();
    const textEl = shadow.querySelector('.publisher-btn-text');
    const buttonEl = shadow.querySelector('publisher-md-outlined-button');

    expect(textEl.textContent).toBe('Add to favorites');
    expect(buttonEl.getAttribute('title')).toBe('Add to favorites');
    expect(buttonEl.getAttribute('aria-label')).toBe('Add to favorites');
    expect(buttonEl.hasAttribute('aria-disabled')).toBe(false);
    expect(buttonEl.hasAttribute('soft-disabled')).toBe(false);
  });

  it('should suppress errors when eventManager throws during analytics logging', () => {
    vi.spyOn(deps.eventManager(), 'logSwgEvent').mockImplementation(() => {
      throw new Error('Analytics failure');
    });
    const button = new AddPreferredSourceButton(deps, container);
    expect(() => {
      button.attach(vi.fn());
    }).not.toThrow();
  });

  describe('Favorites rebrand', () => {
    function getTexts(button) {
      const shadow = button.getShadowRoot();
      const buttonEl = shadow.querySelector('publisher-md-outlined-button');
      return {
        text: shadow.querySelector('.publisher-btn-text').textContent,
        title: buttonEl.getAttribute('title'),
        ariaLabel: buttonEl.getAttribute('aria-label'),
      };
    }

    function expectTexts(button, expected) {
      expect(getTexts(button)).toEqual({
        text: expected,
        title: expected,
        ariaLabel: expected,
      });
    }

    function expectSoftDisabled(button, disabled) {
      const buttonEl = button
        .getShadowRoot()
        .querySelector('publisher-md-outlined-button');
      expect(buttonEl.getAttribute('aria-disabled')).toBe(
        disabled ? 'true' : null
      );
      expect(buttonEl.hasAttribute('soft-disabled')).toBe(disabled);
    }

    it('defines canonical US English Favorites strings', () => {
      expect(I18N_STRINGS.ADD_TO_FAVORITES_BUTTON.en).toBe('Add to favorites');
      expect(I18N_STRINGS.ADD_SOURCE_TO_FAVORITES_BUTTON.en).toBe(
        'Add source to favorites'
      );
      expect(I18N_STRINGS.ADD_CREATOR_TO_FAVORITES_BUTTON.en).toBe(
        'Add creator to favorites'
      );
      expect(I18N_STRINGS.ADDED_TO_FAVORITES_BUTTON.en).toBe(
        'Added to favorites'
      );
    });

    const LABEL_TEXTS = [
      [undefined, 'Add to favorites'],
      ['default', 'Add to favorites'],
      ['source', 'Add source to favorites'],
      ['creator', 'Add creator to favorites'],
    ];

    for (const [label, expected] of LABEL_TEXTS) {
      it(`renders "${expected}" on attach for label=${label}`, () => {
        const button = new AddPreferredSourceButton(deps, container, {
          lang: 'en',
          label,
        });
        button.attach(vi.fn());
        expectTexts(button, expected);
        expectSoftDisabled(button, false);
      });

      it(`keeps "${expected}" and soft-disables on INELIGIBLE for label=${label}`, () => {
        const button = new AddPreferredSourceButton(deps, container, {
          lang: 'en',
          label,
        });
        button.attach(vi.fn());
        button.updateStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_INELIGIBLE
        );
        expectTexts(button, expected);
        expectSoftDisabled(button, true);
      });

      for (const status of [
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED,
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
      ]) {
        it(`renders "Added to favorites" on status ${status} for label=${label}`, () => {
          const button = new AddPreferredSourceButton(deps, container, {
            lang: 'en',
            label,
          });
          button.attach(vi.fn());
          button.updateStatus(status);
          expectTexts(button, 'Added to favorites');
          expectSoftDisabled(button, true);
        });
      }
    }

    it('leaves the button unchanged on UNSPECIFIED status', () => {
      const button = new AddPreferredSourceButton(deps, container, {
        lang: 'en',
        label: 'source',
      });
      button.attach(vi.fn());
      button.updateStatus(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_UNSPECIFIED
      );
      expectTexts(button, 'Add source to favorites');
      expectSoftDisabled(button, false);
    });

    it('applies a pre-attach ALREADY_ADDED status with Favorites copy', () => {
      const button = new AddPreferredSourceButton(deps, container);
      button.updateStatus(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED
      );
      button.attach(vi.fn());
      expectTexts(button, 'Added to favorites');
      expectSoftDisabled(button, true);
    });

    it('renders localized Favorites copy for de, es, fr, and en-GB', () => {
      const deButton = new AddPreferredSourceButton(deps, container, {
        lang: 'de',
        label: 'default',
      });
      deButton.attach(vi.fn());
      expectTexts(deButton, I18N_STRINGS.ADD_TO_FAVORITES_BUTTON.de);

      const esContainer = doc.createElement('div');
      doc.body.appendChild(esContainer);
      const esButton = new AddPreferredSourceButton(deps, esContainer, {
        lang: 'es',
        label: 'source',
      });
      esButton.attach(vi.fn());
      expectTexts(esButton, I18N_STRINGS.ADD_SOURCE_TO_FAVORITES_BUTTON.es);
      esContainer.remove();

      const frContainer = doc.createElement('div');
      doc.body.appendChild(frContainer);
      const frButton = new AddPreferredSourceButton(deps, frContainer, {
        lang: 'fr',
        label: 'creator',
      });
      frButton.attach(vi.fn());
      expectTexts(frButton, I18N_STRINGS.ADD_CREATOR_TO_FAVORITES_BUTTON.fr);
      frContainer.remove();

      const gbContainer = doc.createElement('div');
      doc.body.appendChild(gbContainer);
      const gbButton = new AddPreferredSourceButton(deps, gbContainer, {
        lang: 'en-GB',
      });
      gbButton.attach(vi.fn());
      expectTexts(gbButton, 'Add to favourites');
      gbButton.updateStatus(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expectTexts(gbButton, 'Added to favourites');
      gbContainer.remove();
    });

    it('falls back to canonical English for unsupported languages', () => {
      for (const lang of ['xx', 'xx-YY']) {
        const langContainer = doc.createElement('div');
        doc.body.appendChild(langContainer);
        const button = new AddPreferredSourceButton(deps, langContainer, {
          lang,
          label: 'creator',
        });
        button.attach(vi.fn());
        expectTexts(button, 'Add creator to favorites');
        langContainer.remove();
      }
    });
  });
});
