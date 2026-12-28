/**
 * Copyright 2018 The Subscribe with Google Authors. All Rights Reserved.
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

import * as I18N_STRINGS from '../../i18n/strings';
import {AnalyticsEvent} from '../../proto/api_messages';
import {
  GOOGLE_3P_SIGN_IN_BUTTON_ID,
  GOOGLE_SIGN_IN_IFRAME_ID,
  REGWALL_CONTAINER_ID,
  REGWALL_DIALOG_ID,
  REGWALL_TITLE_ID,
  SIGN_IN_WITH_GOOGLE_BUTTON_ID,
} from './html-templates';
import {GaaMeteringRegwall} from './';
import {JwtHelper} from '../../utils/jwt';
import {
  POST_MESSAGE_COMMAND_3P_BUTTON_CLICK,
  POST_MESSAGE_COMMAND_ERROR,
  POST_MESSAGE_COMMAND_GSI_BUTTON_CLICK,
  POST_MESSAGE_COMMAND_INTRODUCTION,
  POST_MESSAGE_COMMAND_SIWG_BUTTON_CLICK,
  POST_MESSAGE_COMMAND_USER,
  POST_MESSAGE_STAMP,
} from './constants';
import {QueryStringUtils} from './utils';
import {ShowcaseEvent as ShowcaseEventDef} from '../../api/subscriptions';
import {tick} from '../../../test/tick';

const PUBLISHER_NAME = 'The Scenic';
const PRODUCT_ID = 'scenic-2017.appspot.com:news';
const GSI_IFRAME_URL = 'https://localhost/gsi-iframe';
const SIWG_IFRAME_URL = 'https://localhost/gis-iframe';
const GOOGLE_3P_AUTH_URL = 'https://fabulous-3p-authserver.glitch.me/auth';
const CASL_URL = 'https://example-casl.com';
const GOOGLE_API_CLIENT_ID = 'test123.apps.googleusercontent.com';

/** Article metadata in ld+json form. */
const ARTICLE_LD_JSON_METADATA = `
{
  "@context": "http://schema.org",
  "@type": "NewsArticle",
  "headline": "16 Top Spots for Hiking",
  "image": "https://scenic-2017.appspot.com/icons/icon-2x.png",
  "datePublished": "2025-02-05T08:00:00+08:00",
  "dateModified": "2025-02-05T09:20:00+08:00",
  "author": {
    "@type": "Person",
    "name": "John Doe"
  },
  "publisher": {
      "name": "${PUBLISHER_NAME}",
      "@type": "Organization",
      "@id": "scenic-2017.appspot.com",
      "logo": {
        "@type": "ImageObject",
        "url": "https://scenic-2017.appspot.com/icons/icon-2x.png"
      }
  },
  "description": "A most wonderful article",
  "isAccessibleForFree": "False",
  "isPartOf": {
    "@type": ["CreativeWork", "Product"],
    "name" : "Scenic News",
    "productID": "${PRODUCT_ID}"
  }
}`;

/** Article metadata in microdata form. */
const ARTICLE_MICRODATA_METADATA = `
<div itemscope itemtype="http://schema.org/NewsArticle">
  <span itemscope itemprop="publisher" itemtype="https://schema.org/Organization" aria-hidden="true">
    <meta itemprop="name" content="${PUBLISHER_NAME}"/>
  </span>
  <meta itemprop="isAccessibleForFree" content="False"/>
  <div itemprop="isPartOf" itemscope itemtype="http://schema.org/CreativeWork http://schema.org/Product">
    <meta itemprop="productID" content="${PRODUCT_ID}"/>
  </div>
</div>`;

const SIGN_IN_WITH_GOOGLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FjY291bnRzLmdvb2dsZS5jb20iLCJuYmYiOjE2MTgwMzM5ODg3NCwiYXVkIjoiMzE0MTU5MjY1LXBpLmFwcHMuZ29vZ2xldXNlcmNvbnRlbnQuY29tIiwic3ViIjoiMzE0MTU5MjY1MzU4OTc5MzIzOCIsImhkIjoiZ21haWwuY29tIiwiZW1haWwiOiJlbGlzYS5nLmJlY2tldHRAZ21haWwuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsImF6cCI6IjMxNDE1OTI2NS1waS5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbSIsIm5hbWUiOiJFbGlzYSBCZWNrZXR0IiwicGljdHVyZSI6Imh0dHBzOi8vbGgzLmdvb2dsZXVzZXJjb250ZW50LmNvbS9hLS9lMjcxODI4MTgyODQ1OTA0NTIzNTM2MHVsZXIiLCJnaXZlbl9uYW1lIjoiRWxpc2EiLCJmYW1pbHlfbmFtZSI6IkJlY2tldHQiLCJpYXQiOjE1OTY0NzQwMDAsImV4cCI6MTU5NjQ3NzYwMCwianRpIjoiYWJjMTYxODAzMzk4ODc0ZGVmIn0.B2WPwt9X22Ql6EOLSolL3lkNkxPm-YLgzGyutnW7FRs';

const SIGN_IN_WITH_GOOGLE_DECODED_JWT = {
  credential: {
    /* eslint-disable google-camelcase/google-camelcase */
    payload: {
      iss: 'https://accounts.google.com', // The JWT's issuer
      nbf: 161803398874,
      aud: GOOGLE_API_CLIENT_ID, // Your server's client ID
      sub: '3141592653589793238', // The unique ID of the user's Google Account
      hd: 'gmail.com', // If present, the host domain of the user's GSuite email address
      email: 'elisa.g.beckett@gmail.com', // The user's email address
      email_verified: true, // true, if Google has verified the email address
      azp: GOOGLE_API_CLIENT_ID,
      name: 'Elisa Beckett',
      // If present, a URL to user's profile picture
      picture:
        'https://lh3.googleusercontent.com/a-/e2718281828459045235360uler',
      given_name: 'Elisa',
      family_name: 'Beckett',
      iat: 1596474000, // Unix timestamp of the assertion's creation time
      exp: 1596477600, // Unix timestamp of the assertion's expiration time
      jti: 'abc161803398874def',
    },
    /* eslint-enable google-camelcase/google-camelcase */
  },
};

describes.realWin('GaaMeteringRegwall', () => {
  let logEvent;
  let microdata;
  let script;
  let signOutFake;
  let subscriptionsMock;
  let renderSpy;

  beforeEach(() => {
    // Mock clock.
    vi.useFakeTimers();

    // Mock Google Sign-In API.
    signOutFake = vi.fn().mockResolvedValue();
    let authInstance;
    self.gapi = {
      load: vi.fn((name, callback) => {
        callback();
      }),
      auth2: {
        init: vi.fn(() => {
          authInstance = {
            signOut: signOutFake,
          };
        }),
        getAuthInstance: vi.fn(() => authInstance),
      },
      signin2: {
        render: vi.fn(),
      },
    };

    // Mock Sign In with Google API.
    self.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          renderButton: vi.fn(),
        },
      },
    };

    // Mock SwG API.
    logEvent = vi.fn();
    subscriptionsMock = {
      triggerLoginRequest: vi.fn(),
      getEventManager: () => Promise.resolve({logEvent}),
    };
    self.SWG = {
      push: vi.fn((callback) => void callback(subscriptionsMock)),
    };

    // Mock query string.
    vi.spyOn(QueryStringUtils, 'getQueryString').mockImplementation(() => {});
    QueryStringUtils.getQueryString.mockReturnValue(
      '?gaa_at=gaa&gaa_n=n0nc3&gaa_sig=s1gn4tur3&gaa_ts=99999999'
    );

    // Mock window opener
    vi.spyOn(self, 'open').mockImplementation(() => {});

    // Mock console.warn & log methods.
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});
    vi.spyOn(self.console, 'log').mockImplementation(() => {});

    // Add JSON-LD with a publisher name.
    script = self.document.createElement('script');
    script.type = 'application/ld+json';
    script.text = ARTICLE_LD_JSON_METADATA;
    self.document.head.appendChild(script);

    // Add container for Microdata.
    microdata = self.document.createElement('div');
    self.document.head.appendChild(microdata);
  });

  afterEach(() => {
    // Remove JSON-LD and Microdata elements.
    const elements = [
      ...self.document.head.querySelectorAll(
        'div[itemscope], script[type="application/ld+json"]'
      ),
    ];
    for (const element of elements) {
      element.remove();
    }

    // Remove SIWG button, if it exists.
    const buttonEl = self.document.getElementById(
      SIGN_IN_WITH_GOOGLE_BUTTON_ID
    );
    if (buttonEl) {
      buttonEl.remove();
    }

    // Remove regwall.
    GaaMeteringRegwall.remove();

    // Reset language.
    self.document.documentElement.lang = '';

    // Remove the injected style from GaaMeteringRegwall.createNativeRegistrationButton.
    const styles = [...self.document.head.querySelectorAll('style')];
    for (const style of styles) {
      style.remove();
    }
  });

  /**
   * Expects a list of Analytics events.
   * @param {!Array<{
   *   analyticsEvent: !ShowcaseEventDef,
   *   isFromUserAction: boolean,
   * }>} events
   */
  function expectAnalyticsEvents(events) {
    expect(logEvent).toHaveBeenCalledTimes(events.length);
    for (let i = 0; i < events.length; i++) {
      const {analyticsEvent, isFromUserAction} = events[i];
      expect(logEvent).toHaveBeenNthCalledWith(i + 1, {
        eventType: analyticsEvent,
        eventOriginator: 1,
        isFromUserAction,
        additionalParameters: null,
      });
    }
  }

  describe('render_', () => {
    it('shows regwall with publisher name', () => {
      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      const descriptionEl = self.document.querySelector(
        '.gaa-metering-regwall--description'
      );
      expect(descriptionEl.textContent).toContain(PUBLISHER_NAME);
    });

    it('does not render CASL blurb by default', () => {
      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      const caslEl = self.document.querySelector('.gaa-metering-regwall--casl');
      expect(caslEl).toBeNull();
    });

    it('optionally renders CASL blurb', () => {
      GaaMeteringRegwall.render_({
        iframeUrl: GSI_IFRAME_URL,
        caslUrl: CASL_URL,
      });

      const caslEl = self.document.querySelector('.gaa-metering-regwall--casl');
      expect(caslEl.textContent).toContain("Review The Scenic's CASL terms");

      const caslLinkEl = caslEl.querySelector('a');
      expect(caslLinkEl.href).toContain(CASL_URL);
    });

    it('focuses on modal title after the animation completes', () => {
      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      // Mock animation ending.
      const dialogEl = self.document.getElementById(REGWALL_DIALOG_ID);
      dialogEl.dispatchEvent(new Event('animationend'));

      const titleEl = self.document.getElementById(REGWALL_TITLE_ID);
      expect(self.document.activeElement).toBe(titleEl);
    });

    it('parses publisher name from microdata', () => {
      // Remove JSON-LD.
      script.text = '{}';

      // Add Microdata.
      microdata.innerHTML = ARTICLE_MICRODATA_METADATA;

      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      const descriptionEl = self.document.querySelector(
        '.gaa-metering-regwall--description'
      );
      expect(descriptionEl.textContent).toContain(PUBLISHER_NAME);
    });

    it('throws if article metadata lacks a publisher name', () => {
      // Remove JSON-LD.
      script.text = '{}';

      const showingRegwall = () =>
        GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      expect(showingRegwall).toThrow(
        'Showcase articles must define a publisher name with either JSON-LD or Microdata.'
      );
    });

    it('renders supported i18n languages', () => {
      self.document.documentElement.lang = 'pt-br';

      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      const titleEl = self.document.querySelector(
        '.gaa-metering-regwall--title'
      );
      expect(titleEl.textContent.trim()).toBe(
        I18N_STRINGS.SHOWCASE_REGWALL_TITLE['pt-br']
      );
    });

    it('renders "en" for non-supported i18n languages', () => {
      self.document.documentElement.lang = 'non-supported';

      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      const titleEl = self.document.querySelector(
        '.gaa-metering-regwall--title'
      );
      expect(titleEl.textContent.trim()).toBe(
        I18N_STRINGS.SHOWCASE_REGWALL_TITLE['en']
      );
    });

    it('adds "lang" URL param to iframe URL', () => {
      self.document.documentElement.lang = 'pt-br';

      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});

      const iframeEl = self.document.getElementById(GOOGLE_SIGN_IN_IFRAME_ID);
      expect(iframeEl.src).toContain('?lang=pt-br');
    });

    it('handles clicks on publisher sign in link', async () => {
      // Show Regwall.
      GaaMeteringRegwall.render_({iframeUrl: GSI_IFRAME_URL});
      await tick();
      logEvent.mockClear();

      // Click publisher link to trigger a login request.
      const publisherSignInButtonEl = self.document.querySelector(
        '#swg-publisher-sign-in-button'
      );
      publisherSignInButtonEl.click();
      expect(subscriptionsMock.triggerLoginRequest).toHaveBeenCalledWith({
        linkRequested: false,
      });
      await tick();

      // Verify analytics event.
      expectAnalyticsEvents([
        {
          analyticsEvent:
            AnalyticsEvent.ACTION_SHOWCASE_REGWALL_EXISTING_ACCOUNT_CLICK,
          isFromUserAction: true,
        },
      ]);
    });
  });

  describe('show', () => {
    beforeEach(() => {
      renderSpy = vi.spyOn(GaaMeteringRegwall, 'render_');
    });

    it('passes iframeUrl to GaaMeteringRegwall.render_', () => {
      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});
      expect(renderSpy).toHaveBeenCalledWith({
        iframeUrl: GSI_IFRAME_URL,
        caslUrl: undefined,
      });
    });

    it('optionally passes caslUrl to GaaMeteringRegwall.render_', () => {
      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL, caslUrl: CASL_URL});

      expect(renderSpy).toHaveBeenCalledWith({
        iframeUrl: GSI_IFRAME_URL,
        caslUrl: CASL_URL,
      });
    });

    it('returns GAA User', async () => {
      const gaaUser = {name: 'Hello'};
      const gaaUserPromise = GaaMeteringRegwall.show({
        iframeUrl: GSI_IFRAME_URL,
      });

      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_USER,
        gaaUser,
      });

      expect(await gaaUserPromise).toEqual(gaaUser);
    });

    it('returns JWT, if it is available instead of the GAA User', async () => {
      const returnedJwt = {name: 'Hello'};
      const returnedJwtPromise = GaaMeteringRegwall.show({
        iframeUrl: GSI_IFRAME_URL,
      });

      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_USER,
        returnedJwt,
      });

      expect(await returnedJwtPromise).toEqual(returnedJwt);
    });

    it('removes Regwall from DOM', async () => {
      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_USER,
        gaaUser: {},
      });

      await GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});

      expect(self.document.getElementById(REGWALL_CONTAINER_ID)).toBeNull();
    });

    it('fails if GAA URL params are missing', async () => {
      // Remove GAA URL params.
      QueryStringUtils.getQueryString.mockRestore();

      await expect(
        GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL})
      ).rejects.toContain('URL needs fresh GAA params.');

      expect(self.console.warn).toHaveBeenCalledWith(
        '[swg-gaa.js:GaaMeteringRegwall.show]: URL needs fresh GAA params.'
      );
    });

    it('fails if GAA URL params are expired', async () => {
      // Add GAA URL params with expiration of 7 seconds.
      QueryStringUtils.getQueryString.mockReturnValue(
        '?gaa_at=gaa&gaa_n=n0nc3&gaa_sig=s1gn4tur3&gaa_ts=7'
      );

      // Move clock a little past 7 seconds.
      vi.advanceTimersByTime(7001);

      await expect(
        GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL})
      ).rejects.toContain('URL needs fresh GAA params.');

      expect(self.console.warn).toHaveBeenCalledWith(
        '[swg-gaa.js:GaaMeteringRegwall.show]: URL needs fresh GAA params.'
      );
    });

    it('handles GSI error', async () => {
      const gaaUserPromise = GaaMeteringRegwall.show({
        iframeUrl: GSI_IFRAME_URL,
      });

      // Non-matching postMessage stamp is ignored.
      postMessage({
        stamp: 'other-stamp',
        command: POST_MESSAGE_COMMAND_ERROR,
      });

      // Send intro post message.
      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_ERROR,
      });

      // Reject promise.
      await expect(gaaUserPromise).rejects.toThrow(
        'Google Sign-In could not render'
      );

      // Remove Regwall from DOM.
      expect(self.document.getElementById(REGWALL_CONTAINER_ID)).toBeNull();
    });

    it('logs Showcase impression events', async () => {
      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});
      await tick();

      // Verify analytics events.
      expectAnalyticsEvents([
        {
          analyticsEvent: AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_REGWALL,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_SHOWCASE_REGWALL,
          isFromUserAction: false,
        },
      ]);
    });
  });

  describe('showWithNativeRegistrationButton', () => {
    beforeEach(() => {
      renderSpy = vi.spyOn(GaaMeteringRegwall, 'render_');
    });

    it('calls GaaMeteringRegwall.render_ with useNativeMode: true', () => {
      GaaMeteringRegwall.showWithNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });
      expect(renderSpy).toHaveBeenCalledWith({
        iframeUrl: '',
        caslUrl: undefined,
        useNativeMode: true,
      });
    });

    it('optionally passes caslUrl to GaaMeteringRegwall.render_', () => {
      GaaMeteringRegwall.showWithNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
        caslUrl: CASL_URL,
      });
      expect(renderSpy).toHaveBeenCalledWith({
        iframeUrl: '',
        caslUrl: CASL_URL,
        useNativeMode: true,
      });
    });

    it('resolves with a gaaUser removes Regwall from DOM on click', async () => {
      const gaaUserPromise =
        GaaMeteringRegwall.showWithNativeRegistrationButton({
          googleApiClientId: GOOGLE_API_CLIENT_ID,
        });
      vi.advanceTimersByTime(100);

      // Click button.
      self.document.getElementById(SIGN_IN_WITH_GOOGLE_BUTTON_ID).click();

      // Simulate the click resolving.
      const args = self.google.accounts.id.initialize.mock.calls;
      args[0][0].callback(SIGN_IN_WITH_GOOGLE_JWT);

      const gaaUser = await gaaUserPromise;
      expect(gaaUser).toEqual(SIGN_IN_WITH_GOOGLE_JWT);
      expect(self.document.getElementById(REGWALL_CONTAINER_ID)).toBeNull();
    });

    it('resolves with a decoded jwt if rawJwt is false', async () => {
      const gaaUserPromise =
        GaaMeteringRegwall.showWithNativeRegistrationButton({
          googleApiClientId: GOOGLE_API_CLIENT_ID,
          rawJwt: false,
        });

      // Mock JWT decoding function.
      vi.spyOn(JwtHelper.prototype, 'decode').mockReturnValue(
        SIGN_IN_WITH_GOOGLE_DECODED_JWT
      );

      // Click button.
      self.document.getElementById(SIGN_IN_WITH_GOOGLE_BUTTON_ID).click();

      // Simulate the click resolving
      const args = self.google.accounts.id.initialize.mock.calls;
      args[0][0].callback(SIGN_IN_WITH_GOOGLE_JWT);

      await tick();

      expect(await gaaUserPromise).toBe(SIGN_IN_WITH_GOOGLE_DECODED_JWT);
      expect(self.document.getElementById(REGWALL_CONTAINER_ID)).toBeNull();
    });

    it('handles Sign In with Google errors', async () => {
      self.google.accounts.id.initialize = vi.fn().mockImplementation(() => {
        throw new Error('Function not loaded');
      });

      const gaaUserPromise =
        GaaMeteringRegwall.showWithNativeRegistrationButton({
          googleApiClientId: GOOGLE_API_CLIENT_ID,
        });
      vi.advanceTimersByTime(100);
      await tick(10);

      // Reject promise.
      await gaaUserPromise;
      expect(self.document.getElementById(REGWALL_CONTAINER_ID)).toBeNull();
    });

    it('logs Sign In with Google errors when in debug mode', async () => {
      location.hash = '#swg.debug=1';

      self.google.accounts.id.initialize = vi.fn().mockImplementation(() => {
        throw new Error('Function not loaded');
      });

      const gaaUserPromise =
        GaaMeteringRegwall.showWithNativeRegistrationButton({
          googleApiClientId: GOOGLE_API_CLIENT_ID,
        });
      vi.advanceTimersByTime(100);
      await tick(10);

      // Reject promise.
      await gaaUserPromise;
      expect(self.console.log).toHaveBeenCalledWith(
        '[Subscriptions]',
        'Regwall failed: Error: Function not loaded'
      );
      expect(self.document.getElementById(REGWALL_CONTAINER_ID)).toBeNull();
    });

    it('logs Showcase impression events', async () => {
      GaaMeteringRegwall.showWithNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });
      await tick();

      // Verify analytics events.
      expectAnalyticsEvents([
        {
          analyticsEvent: AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_REGWALL,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_SHOWCASE_REGWALL,
          isFromUserAction: false,
        },
      ]);
    });

    it('logs analytics events on button click', async () => {
      GaaMeteringRegwall.showWithNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });

      // Simulate a click event from SIWG.
      self.google.accounts.id.renderButton.mock.calls[0][1].click_listener();

      await tick();

      // Verify analytics events.
      expectAnalyticsEvents([
        {
          analyticsEvent: AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_REGWALL,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_SHOWCASE_REGWALL,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.ACTION_SHOWCASE_REGWALL_SIWG_CLICK,
          isFromUserAction: true,
        },
      ]);
    });

    it('handles failure to create button', async () => {
      vi.spyOn(self.document, 'getElementById').mockReturnValue(null);

      location.hash = '#swg.debug=1';

      const gaaUserPromise =
        GaaMeteringRegwall.showWithNativeRegistrationButton({
          googleApiClientId: GOOGLE_API_CLIENT_ID,
        });
      vi.advanceTimersByTime(100);
      await tick(10);

      // Reject promise.
      await gaaUserPromise;
      expect(self.console.log).toHaveBeenCalledWith(
        '[Subscriptions]',
        'Regwall failed: Error: Could not create native registration button.'
      );

      self.document.getElementById.mockRestore();
    });
  });

  describe('showWithNative3PRegistrationButton', () => {
    let createNative3PRegistrationButtonSpy;
    beforeEach(() => {
      renderSpy = vi.spyOn(GaaMeteringRegwall, 'render_');
      createNative3PRegistrationButtonSpy = vi.spyOn(
        GaaMeteringRegwall,
        'createNative3PRegistrationButton'
      );
    });

    it('creates a 3P button when authorizationUrl is provided', () => {
      GaaMeteringRegwall.showWithNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });

      expect(createNative3PRegistrationButtonSpy).toHaveBeenCalledWith({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });
    });

    it('calls GaaMeteringRegwall.render_ with useNativeMode: true', () => {
      GaaMeteringRegwall.showWithNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });
      expect(renderSpy).toHaveBeenCalledWith({
        iframeUrl: '',
        caslUrl: undefined,
        useNativeMode: true,
      });
    });

    it('optionally passes caslUrl to GaaMeteringRegwall.render_', () => {
      GaaMeteringRegwall.showWithNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
        caslUrl: CASL_URL,
      });
      expect(renderSpy).toHaveBeenCalledWith({
        iframeUrl: '',
        caslUrl: CASL_URL,
        useNativeMode: true,
      });
    });

    it('logs Showcase impression events', async () => {
      GaaMeteringRegwall.showWithNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });
      await tick();

      // Verify analytics events.
      expectAnalyticsEvents([
        {
          analyticsEvent: AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_REGWALL,
          isFromUserAction: false,
        },
        {
          analyticsEvent: AnalyticsEvent.IMPRESSION_SHOWCASE_REGWALL,
          isFromUserAction: false,
        },
      ]);
    });

    it('logs 3P button click event', async () => {
      // Show button.
      GaaMeteringRegwall.render_({useNativeMode: true});

      GaaMeteringRegwall.createNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });

      // Click button.
      self.document.getElementById(GOOGLE_3P_SIGN_IN_BUTTON_ID).click();
      vi.advanceTimersByTime(100);
      await tick(10);

      // Verify analytics event.
      expectAnalyticsEvents([
        {
          analyticsEvent:
            AnalyticsEvent.ACTION_SHOWCASE_REGWALL_3P_BUTTON_CLICK,
          isFromUserAction: true,
        },
      ]);
    });
  });

  describe('createNativeRegistrationButton', () => {
    it('fails if regwall is not present', async () => {
      expect(
        GaaMeteringRegwall.createNativeRegistrationButton({
          googleApiClientId: GOOGLE_API_CLIENT_ID,
        })
      ).toBeUndefined();
    });

    it('renders Google Sign-In button', async () => {
      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      GaaMeteringRegwall.createNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });
      vi.advanceTimersByTime(100);
      await tick(10);

      const argsInit = self.google.accounts.id.initialize.mock.calls;
      expect(typeof argsInit[0][0].callback).toBe('function');
      expect(argsInit).toEqual([
        [
          {
            /* eslint-disable google-camelcase/google-camelcase */
            client_id: GOOGLE_API_CLIENT_ID,
            callback: argsInit[0][0].callback,
            /* eslint-enable google-camelcase/google-camelcase */
          },
        ],
      ]);

      const argsRender = self.google.accounts.id.renderButton.mock.calls;
      expect(argsRender).toEqual([
        [
          self.document.getElementById(SIGN_IN_WITH_GOOGLE_BUTTON_ID),
          {
            'type': 'standard',
            'theme': 'outline',
            'text': 'continue_with',
            'logo_alignment': 'center',
            'click_listener': argsRender[0][1].click_listener,
          },
        ],
      ]);
    });

    it('renders supported i18n languages', async () => {
      self.document.documentElement.lang = 'pt-br';

      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      GaaMeteringRegwall.createNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });
      vi.advanceTimersByTime(100);
      await tick(10);

      const styleEl = self.document.querySelector('style');
      expect(styleEl.textContent).toContain(
        I18N_STRINGS.SHOWCASE_REGWALL_GOOGLE_SIGN_IN_BUTTON['pt-br']
      );
    });

    it('renders "en" for non-supported i18n languages', async () => {
      self.document.documentElement.lang = 'non-supported';

      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      GaaMeteringRegwall.createNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });
      vi.advanceTimersByTime(100);
      await tick(10);

      const styleEl = self.document.querySelector('style');
      expect(styleEl.textContent).toContain(
        I18N_STRINGS.SHOWCASE_REGWALL_GOOGLE_SIGN_IN_BUTTON['en']
      );
    });

    it('resolves with GAA user', async () => {
      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      // Show button.
      const gaaUserPromise = GaaMeteringRegwall.createNativeRegistrationButton({
        googleApiClientId: GOOGLE_API_CLIENT_ID,
      });
      vi.advanceTimersByTime(100);
      await tick(10);

      // Click button.
      self.document.getElementById(SIGN_IN_WITH_GOOGLE_BUTTON_ID).click();

      // Simulate the click resolving.
      const args = self.google.accounts.id.initialize.mock.calls;
      args[0][0].callback(SIGN_IN_WITH_GOOGLE_JWT);

      // Send JWT.
      expect(await gaaUserPromise).toEqual(SIGN_IN_WITH_GOOGLE_JWT);
    });
  });

  describe('createNative3PRegistrationButton', () => {
    it('fails if regwall is not present', async () => {
      expect(
        GaaMeteringRegwall.createNative3PRegistrationButton({
          authorizationUrl: GOOGLE_3P_AUTH_URL,
        })
      ).toBeUndefined();
    });

    it('renders third party Google Sign-In button', async () => {
      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      GaaMeteringRegwall.createNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });

      const buttonDiv = self.document.querySelector(
        '#' + GOOGLE_3P_SIGN_IN_BUTTON_ID
      );
      assert(buttonDiv);
      expect(buttonDiv.tabIndex).toBe(0);
    });

    it('renders supported i18n languages', async () => {
      self.document.documentElement.lang = 'pt-br';

      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      GaaMeteringRegwall.createNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });

      const styleEl = self.document.querySelector('style');
      expect(styleEl.textContent).toContain(
        I18N_STRINGS.SHOWCASE_REGWALL_GOOGLE_SIGN_IN_BUTTON['pt-br']
      );
    });

    it('renders English by default, if "lang" URL param is missing', async () => {
      self.document.documentElement.lang = 'non-supported';

      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      GaaMeteringRegwall.createNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });

      const styleEl = self.document.querySelector('style');
      expect(styleEl.textContent).toContain(
        I18N_STRINGS.SHOWCASE_REGWALL_GOOGLE_SIGN_IN_BUTTON['en']
      );
    });

    it('should open an authorizationUrl in the same window on click', async () => {
      // Show button.
      GaaMeteringRegwall.render_({useNativeMode: true});
      vi.advanceTimersByTime(100);
      await tick(10);

      GaaMeteringRegwall.createNative3PRegistrationButton({
        authorizationUrl: GOOGLE_3P_AUTH_URL,
      });

      // Click button.
      self.document.getElementById(GOOGLE_3P_SIGN_IN_BUTTON_ID).click();
      vi.advanceTimersByTime(100);
      await tick(10);

      expect(self.open).toHaveBeenCalledWith(GOOGLE_3P_AUTH_URL, '_parent');
    });
  });

  describe('remove', () => {
    it('removes regwall', () => {
      function findRegwallInDocument() {
        return self.document.querySelector('.gaa-metering-regwall--dialog');
      }

      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});
      expect(findRegwallInDocument()).not.toBeNull();

      GaaMeteringRegwall.remove();
      expect(findRegwallInDocument()).toBeNull();
    });
  });

  describe('signOut', () => {
    it('tells GSI to sign user out', async () => {
      const promise = GaaMeteringRegwall.signOut();
      vi.advanceTimersByTime(100);
      await promise;

      expect(signOutFake).toHaveBeenCalled();
    });
  });

  describe('getGaaUser_', () => {
    it('sends intro postMessage to iframe', async () => {
      // Mock an iframe (as a div to avoid browser security restrictions).
      const mockIframeEl = self.document.createElement('div');
      mockIframeEl.id = GOOGLE_SIGN_IN_IFRAME_ID;
      mockIframeEl.contentWindow = {
        postMessage: vi.fn(),
      };
      self.document.body.appendChild(mockIframeEl);

      // Send intro message then trigger mock iframe's onload callback.
      GaaMeteringRegwall.sendIntroMessageToGsiIframe_({
        iframeUrl: GSI_IFRAME_URL,
      });
      mockIframeEl.onload();

      expect(mockIframeEl.contentWindow.postMessage).toHaveBeenCalledWith(
        {
          command: POST_MESSAGE_COMMAND_INTRODUCTION,
          stamp: POST_MESSAGE_STAMP,
        },
        'https://localhost'
      );
    });
  });

  describe('click event logging', () => {
    it('sends GSI button click event', async () => {
      // Show Regwall.
      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});
      await tick();
      logEvent.mockClear();

      // Send button click post message.
      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_GSI_BUTTON_CLICK,
      });

      // Wait for logging.
      await new Promise((resolve) => {
        logEvent = vi.fn(resolve);
      });

      // Verify analytics event.
      expectAnalyticsEvents([
        {
          analyticsEvent: AnalyticsEvent.ACTION_SHOWCASE_REGWALL_GSI_CLICK,
          isFromUserAction: true,
        },
      ]);
    });

    it('sends SIWG button click event', async () => {
      // Show Regwall.
      GaaMeteringRegwall.show({iframeUrl: SIWG_IFRAME_URL});
      await tick();
      logEvent.mockClear();

      // Send button click post message.
      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_SIWG_BUTTON_CLICK,
      });

      // Wait for logging.
      await new Promise((resolve) => {
        logEvent = vi.fn(resolve);
      });

      // Verify analytics event.
      expectAnalyticsEvents([
        {
          analyticsEvent: AnalyticsEvent.ACTION_SHOWCASE_REGWALL_SIWG_CLICK,
          isFromUserAction: true,
        },
      ]);
    });

    it('sends 3P button click event', async () => {
      // Show Regwall.
      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});
      await tick();
      logEvent.mockClear();

      // Send button click post message.
      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_3P_BUTTON_CLICK,
      });

      // Wait for logging.
      await new Promise((resolve) => {
        logEvent = vi.fn(resolve);
      });

      // Verify analytics event.
      expectAnalyticsEvents([
        {
          analyticsEvent:
            AnalyticsEvent.ACTION_SHOWCASE_REGWALL_3P_BUTTON_CLICK,
          isFromUserAction: true,
        },
      ]);
    });

    it('only logs click once if show is called multiple times', async () => {
      logEvent = vi.fn();

      // Show Regwall.
      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});
      await tick();

      // Call show again.
      GaaMeteringRegwall.show({iframeUrl: GSI_IFRAME_URL});
      await tick();

      logEvent.mockClear();

      const messageListener = new Promise((resolve) => {
        addEventListener('message', resolve);
      });

      // Send button click post message.
      postMessage({
        stamp: POST_MESSAGE_STAMP,
        command: POST_MESSAGE_COMMAND_GSI_BUTTON_CLICK,
      });

      await messageListener;

      // Verify that only one event is sent.
      expectAnalyticsEvents([
        {
          analyticsEvent: AnalyticsEvent.ACTION_SHOWCASE_REGWALL_GSI_CLICK,
          isFromUserAction: true,
        },
      ]);
    });
  });

  describe('getPublisherNameFromPageConfig_', () => {
    it('gets the publisher name from object page config', () => {
      expect(GaaMeteringRegwall.getPublisherNameFromPageConfig_()).toBe(
        PUBLISHER_NAME
      );
    });

    it('gets the publisher name from array page config', () => {
      self.document.head.innerHTML = `
        <script type="application/ld+json">
          [${ARTICLE_LD_JSON_METADATA}]
        </script>
      `;

      expect(GaaMeteringRegwall.getPublisherNameFromPageConfig_()).toBe(
        PUBLISHER_NAME
      );
    });

    it('gets the publisher name from graph construct', () => {
      self.document.head.innerHTML = `
        <script type="application/ld+json">
          [{
            "@context": "http://schema.org",
            "@graph": [${ARTICLE_LD_JSON_METADATA}]
          }]
        </script>
      `;

      expect(GaaMeteringRegwall.getPublisherNameFromPageConfig_()).toBe(
        PUBLISHER_NAME
      );
    });

    it('ignores microdata publisher name elements with empty content', () => {
      self.document.head.innerHTML = '';
      const el = self.document.createElement('div');
      el.innerHTML =
        '<div itemscope itemtype="http://schema.org/Organization" itemprop="publisher">' +
        '<meta itemprop="name" content=""/>' +
        '</div>';
      self.document.body.appendChild(el);

      expect(
        GaaMeteringRegwall.getPublisherNameFromMicrodataPageConfig_()
      ).toBeUndefined();
      el.remove();
    });
  });
});
