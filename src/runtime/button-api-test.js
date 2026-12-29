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

import {AnalyticsEvent} from '../proto/api_messages';
import {ButtonApi} from './button-api';
import {ConfiguredRuntime} from './runtime';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {Theme} from './smart-button-api';
import {resolveDoc} from '../model/doc';

function expectOpenIframe(openIframeSpy, args) {
  expect(openIframeSpy).toHaveBeenCalledTimes(1);
  expect(openIframeSpy).toHaveBeenCalledWith(
    expect.toSatisfy((arg) => arg.tagName === 'IFRAME'),
    'https://news.google.com/swg/ui/v1/smartboxiframe?_=_',
    args
  );
}

describes.realWin('ButtonApi', (env) => {
  let win;
  let doc;
  let runtime;
  let pageConfig;
  let port;
  let buttonApi;
  let handler;
  let events;

  beforeEach(() => {
    win = env.win;
    doc = env.win.document;
    pageConfig = new PageConfig('pub1:label1', false);
    runtime = new ConfiguredRuntime(win, pageConfig);
    vi.spyOn(ButtonApi.prototype, 'logSwgEvent_').mockImplementation(
      (eventType, isFromUserAction, params) => {
        events.push({eventType, isFromUserAction, params});
      }
    );
    buttonApi = new ButtonApi(resolveDoc(doc), Promise.resolve(runtime));
    port = new MockActivityPort();
    handler = vi.fn();
    events = [];
  });

  describe('init', () => {
    it('should inject stylesheet', () => {
      buttonApi.init();
      const links = doc.querySelectorAll('link[href="/assets/swg-button.css"]');
      expect(links).toHaveLength(1);
      const link = links[0];
      expect(link.getAttribute('rel')).toBe('stylesheet');
      expect(link.getAttribute('type')).toBe('text/css');
      expect(link.getAttribute('href')).toBe('/assets/swg-button.css');
    });

    it('should inject stylesheet only once', () => {
      new ButtonApi(resolveDoc(doc), Promise.resolve(runtime)).init();
      buttonApi.init();
      const links = doc.querySelectorAll('link[href="/assets/swg-button.css"]');
      expect(links).toHaveLength(1);
    });

    it('bails gracefully if document is headless', () => {
      const headlessDoc = {...resolveDoc(doc), getHead: () => null};
      const buttonApi = new ButtonApi(headlessDoc, Promise.resolve(runtime));

      buttonApi.init();
      const links = doc.querySelectorAll('link[href="/assets/swg-button.css"]');

      expect(links).toHaveLength(0);
    });
  });

  describe('Create and Attach', () => {
    let button;
    let isDarkMode;
    let expectedTitle;

    beforeEach(() => {
      isDarkMode = false;
      expectedTitle = 'Subscribe with Google';
    });

    afterEach(async () => {
      if (isDarkMode) {
        expect(button.classList.contains('swg-button-light')).toBe(false);
        expect(button.classList.contains('swg-button-dark')).toBe(true);
      } else {
        expect(button.classList.contains('swg-button-light')).toBe(true);
        expect(button.classList.contains('swg-button-dark')).toBe(false);
      }

      expect(button.getAttribute('role')).toBe('button');
      expect(button.getAttribute('title')).toBe(expectedTitle);
      expect(handler).not.toHaveBeenCalled();
      await button.click();
      expect(handler).toHaveBeenCalledTimes(1);

      expect(events.length).toBe(2);
      expect(events[0]).toEqual({
        eventType: AnalyticsEvent.IMPRESSION_SWG_BUTTON,
        isFromUserAction: undefined,
        params: undefined,
      });

      expect(events[1]).toEqual({
        eventType: AnalyticsEvent.ACTION_SWG_BUTTON_CLICK,
        isFromUserAction: true,
        params: undefined,
      });
    });

    it('should create button w/o options', () => {
      button = buttonApi.create(handler);
      expect(button.nodeType).toBe(1);
      expect(button.tagName).toBe('BUTTON');
      expect(button.ownerDocument).toBe(doc);
    });

    it('should attach button w/o options', () => {
      button = doc.createElement('button');
      button.className = 'button1';
      buttonApi.attach(button, handler);
    });

    it('should attach to span elements', () => {
      button = doc.createElement('span');
      button.className = 'button1';
      buttonApi.attach(button, handler);
    });

    it('should create button with empty options', () => {
      button = buttonApi.create({}, handler);
    });

    it('should attach button with empty options', () => {
      button = doc.createElement('button');
      button.className = 'button1';
      buttonApi.attach(button, {}, handler);
    });

    it('should create button as light', () => {
      button = buttonApi.create({theme: Theme.LIGHT}, handler);
    });

    it('should attach button as light', () => {
      button = doc.createElement('button');
      button.className = 'button1';
      buttonApi.attach(button, {theme: Theme.LIGHT}, handler);
    });

    it('should create button with options', () => {
      isDarkMode = true;
      button = buttonApi.create({theme: 'dark'}, handler);
    });

    it('should attach button with options', () => {
      button = doc.createElement('button');
      button.className = 'button1';
      buttonApi.attach(button, {theme: Theme.DARK}, handler);
      isDarkMode = true;
      expect(button.classList.contains('button1')).toBe(true);
    });

    it('should create button with lang', () => {
      button = buttonApi.create({lang: 'es'}, handler);
      expect(button.lang).toBe('es');
      expectedTitle = 'Suscríbete con Google';
    });

    it('should attach button with lang', () => {
      button = doc.createElement('button');
      buttonApi.attach(button, {lang: 'es'}, handler);
      expect(button.lang).toBe('es');
      expectedTitle = 'Suscríbete con Google';
    });

    it('should pick an existing lang', () => {
      button = doc.createElement('button');
      button.setAttribute('lang', 'fr');
      buttonApi.attach(button, {}, handler);
      expect(button.lang).toBe('fr');
      expectedTitle = "S'abonner avec Google";
    });
  });

  describe('SmartButton', () => {
    let button;
    let args;
    let openIframeSpy;

    beforeEach(() => {
      button = doc.createElement('button');
      button.className = 'swg-smart-button';
      expect(button.nodeType).toBe(1);
      args = runtime
        .activities()
        .addDefaultArguments({theme: 'light', lang: 'en'});
      openIframeSpy = vi
        .spyOn(runtime.activities(), 'openIframe')
        .mockResolvedValue(port);
    });

    /**
     * Verifies clicks on button element (not via web-activities)
     * and the resulting events.
     */
    async function verifyBasicClicksAndEvents(expectedArgs = args) {
      expect(handler).not.toHaveBeenCalled();
      await button.click();
      expect(handler).toHaveBeenCalledTimes(1);
      expectOpenIframe(openIframeSpy, expectedArgs);
      expect(events.length).toBe(1);
      expect(events[0]).toEqual({
        eventType: AnalyticsEvent.ACTION_SWG_BUTTON_CLICK,
        isFromUserAction: true,
        params: undefined,
      });
    }

    it('work with no options', async () => {
      buttonApi.attachSmartButton(runtime, button, {}, handler);

      await verifyBasicClicksAndEvents();
    });

    it('work without options parameter', async () => {
      buttonApi.attachSmartButton(runtime, button, handler);

      await verifyBasicClicksAndEvents();
    });

    it('work with options and lang', async () => {
      const myArgs = {
        theme: 'dark',
        lang: 'fr',
        messageTextColor: '#411',
      };
      buttonApi.attachSmartButton(runtime, button, myArgs, handler);

      await verifyBasicClicksAndEvents(Object.assign(args, myArgs));
    });

    it('work set with default theme when invalid value', async () => {
      buttonApi.attachSmartButton(runtime, button, {theme: 'INVALID'}, handler);

      await verifyBasicClicksAndEvents();
    });

    it('handles click events from web-activities', async () => {
      openIframeSpy.mockResolvedValue({
        // Mock click message.
        on: (_, callback) => callback({getIsClicked: () => true}),
      });

      expect(handler).not.toHaveBeenCalled();
      await buttonApi.attachSmartButton(runtime, button, handler);
      expect(handler).toHaveBeenCalledTimes(1);
      expectOpenIframe(openIframeSpy, args);
    });
  });

  describe('attachButtonsWithAttribute', () => {
    let isDarkMode;
    let expectedSubscriptionTitle;
    let expectedContributionTitle;
    let subscriptionButton;
    let contributionButton;
    let decoyButtonWithNoAttributes;
    let decoyButtonWithIncorrectAttributeValue;
    let subscriptionHandler;
    let contributionHandler;

    beforeEach(() => {
      isDarkMode = false;
      expectedSubscriptionTitle = 'Subscribe with Google';
      expectedContributionTitle = 'Contribute with Google';

      // Set up and insert a subscription button.
      subscriptionButton = doc.createElement('button');
      subscriptionButton.setAttribute('swg-standard-button', 'subscription');
      expect(subscriptionButton.nodeType).toBe(1);
      doc.body.appendChild(subscriptionButton);

      // Set up and insert a contribution button.
      contributionButton = doc.createElement('button');
      contributionButton.setAttribute('swg-standard-button', 'contribution');
      expect(contributionButton.nodeType).toBe(1);
      doc.body.appendChild(contributionButton);

      // Set up and insert a random, non-SwG button.
      decoyButtonWithNoAttributes = doc.createElement('button');
      doc.body.appendChild(decoyButtonWithNoAttributes);

      // Set up and insert a button with an invalid attribute value.
      decoyButtonWithIncorrectAttributeValue = doc.createElement('button');
      decoyButtonWithIncorrectAttributeValue.setAttribute(
        'swg-standard-button',
        'invalid'
      );
      doc.body.appendChild(decoyButtonWithIncorrectAttributeValue);

      subscriptionHandler = vi.fn();
      contributionHandler = vi.fn();
    });

    afterEach(async () => {
      // Check theme.
      if (isDarkMode) {
        expect(
          subscriptionButton.classList.contains('swg-button-v2-light')
        ).toBe(false);
        expect(
          subscriptionButton.classList.contains('swg-button-v2-dark')
        ).toBe(true);
        expect(
          contributionButton.classList.contains('swg-button-v2-light')
        ).toBe(false);
        expect(
          contributionButton.classList.contains('swg-button-v2-dark')
        ).toBe(true);
      } else {
        expect(
          subscriptionButton.classList.contains('swg-button-v2-light')
        ).toBe(true);
        expect(
          subscriptionButton.classList.contains('swg-button-v2-dark')
        ).toBe(false);
        expect(
          contributionButton.classList.contains('swg-button-v2-light')
        ).toBe(true);
        expect(
          contributionButton.classList.contains('swg-button-v2-dark')
        ).toBe(false);
      }
      expect(
        decoyButtonWithNoAttributes.classList.contains('swg-button-v2-light')
      ).toBe(false);
      expect(
        decoyButtonWithNoAttributes.classList.contains('swg-button-v2-dark')
      ).toBe(false);
      expect(
        decoyButtonWithIncorrectAttributeValue.classList.contains(
          'swg-button-v2-light'
        )
      ).toBe(false);
      expect(
        decoyButtonWithIncorrectAttributeValue.classList.contains(
          'swg-button-v2-dark'
        )
      ).toBe(false);

      // Check textContent.
      expect(subscriptionButton.textContent).toBe(expectedSubscriptionTitle);
      expect(contributionButton.textContent).toBe(expectedContributionTitle);
      expect(decoyButtonWithNoAttributes.textContent).toHaveLength(0);
      expect(decoyButtonWithIncorrectAttributeValue.textContent).toHaveLength(
        0
      );

      // Check click handling.
      expect(subscriptionHandler).not.toHaveBeenCalled();
      expect(contributionHandler).not.toHaveBeenCalled();
      await subscriptionButton.click();
      expect(subscriptionHandler).toHaveBeenCalledTimes(1);
      expect(contributionHandler).not.toHaveBeenCalled();
      await contributionButton.click();
      expect(subscriptionHandler).toHaveBeenCalledTimes(1);
      expect(contributionHandler).toHaveBeenCalledTimes(1);
      await decoyButtonWithNoAttributes.click();
      expect(subscriptionHandler).toHaveBeenCalledTimes(1);
      expect(contributionHandler).toHaveBeenCalledTimes(1);
      await decoyButtonWithIncorrectAttributeValue.click();
      expect(subscriptionHandler).toHaveBeenCalledTimes(1);
      expect(contributionHandler).toHaveBeenCalledTimes(1);
      expect(events.length).toBe(4);

      // Expect a subscription button impression.
      expect(events[0]).toEqual({
        eventType: AnalyticsEvent.IMPRESSION_SHOW_OFFERS_SWG_BUTTON,
        isFromUserAction: undefined,
        params: undefined,
      });

      // Expect a contribution button impression.
      expect(events[1]).toEqual({
        eventType: AnalyticsEvent.IMPRESSION_SHOW_CONTRIBUTIONS_SWG_BUTTON,
        isFromUserAction: undefined,
        params: undefined,
      });

      // Expect one event from the subscription button click.
      expect(events[2]).toEqual({
        eventType: AnalyticsEvent.ACTION_SWG_BUTTON_SHOW_OFFERS_CLICK,
        isFromUserAction: true,
        params: undefined,
      });

      // Expect one event from the contribution button click.
      expect(events[3]).toEqual({
        eventType: AnalyticsEvent.ACTION_SWG_BUTTON_SHOW_CONTRIBUTIONS_CLICK,
        isFromUserAction: true,
        params: undefined,
      });
    });

    it('should attach all buttons with the specified attribute', () => {
      buttonApi.attachButtonsWithAttribute(
        'swg-standard-button',
        ['subscription', 'contribution', 'invalid'],
        {enable: true},
        {
          'subscription': subscriptionHandler,
          'contribution': contributionHandler,
        }
      );
    });

    it('should attach all buttons with the specified attribute in dark mode', () => {
      isDarkMode = true;
      buttonApi.attachButtonsWithAttribute(
        'swg-standard-button',
        ['subscription', 'contribution'],
        {theme: Theme.DARK, enable: true},
        {
          'subscription': subscriptionHandler,
          'contribution': contributionHandler,
        }
      );
    });

    it('should attach all buttons with the specified attribute in the specified language', () => {
      expectedSubscriptionTitle = "S'abonner avec Google";
      expectedContributionTitle = 'Contribuer avec Google';
      buttonApi.attachButtonsWithAttribute(
        'swg-standard-button',
        ['subscription', 'contribution'],
        {lang: 'fr', enable: true},
        {
          'subscription': subscriptionHandler,
          'contribution': contributionHandler,
        }
      );
    });
  });

  describe('disabled buttons and event logging', () => {
    it('sets disabled attribute when enable is false on subscribe and contribute buttons', () => {
      const subBtn = doc.createElement('button');
      const contribBtn = doc.createElement('button');
      const noCallbackBtn = doc.createElement('button');

      buttonApi.attachSubscribeButton(subBtn, {enable: false}, handler);
      buttonApi.attachContributeButton(contribBtn, {enable: false}, handler);
      buttonApi.attachSubscribeButton(noCallbackBtn, {enable: true});
      noCallbackBtn.click();

      expect(subBtn.getAttribute('disabled')).toBe('disabled');
      expect(contribBtn.getAttribute('disabled')).toBe('disabled');
    });

    it('logs events via configured runtime eventManager', async () => {
      vi.mocked(ButtonApi.prototype.logSwgEvent_).mockRestore();
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});

      await buttonApi.logSwgEvent_(AnalyticsEvent.IMPRESSION_SWG_BUTTON, false);

      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.IMPRESSION_SWG_BUTTON,
        false
      );
    });
  });
});
