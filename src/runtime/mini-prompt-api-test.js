/**
 * Copyright 2021 The Subscribe with Google Authors. All Rights Reserved.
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
import {AutoPromptType} from '../api/basic-subscriptions';
import {ClientConfigManager} from './client-config-manager';
import {ClientEventManager} from './client-event-manager';
import {ClientTheme} from '../api/subscriptions';
import {GlobalDoc} from '../model/doc';
import {MiniPromptApi} from './mini-prompt-api';
import {MockDeps} from '../../test/mock-deps';
import {XhrFetcher} from './fetcher';

describes.realWin('MiniPromptApi', (env) => {
  let miniPromptApi;
  let deps;
  let doc;
  let gd;
  let clientConfigManager;
  let events;
  let clickCallbackSpy;

  beforeEach(() => {
    deps = new MockDeps();

    doc = env.win.document;
    gd = new GlobalDoc(env.win);
    vi.spyOn(deps, 'doc').mockReturnValue(gd);

    clientConfigManager = new ClientConfigManager(
      deps,
      'pubId',
      new XhrFetcher(env.win)
    );
    vi.spyOn(deps, 'clientConfigManager').mockReturnValue(clientConfigManager);

    const clientEventManager = new ClientEventManager(Promise.resolve());
    vi.spyOn(deps, 'eventManager').mockReturnValue(clientEventManager);
    vi.spyOn(ClientEventManager.prototype, 'logSwgEvent').mockImplementation(
      (eventType, isFromUserAction) => {
        events.push({eventType, isFromUserAction});
      }
    );
    events = [];

    clickCallbackSpy = vi.fn();
    miniPromptApi = new MiniPromptApi(deps);

    vi.spyOn(self.console, 'warn').mockImplementation(() => {});
  });

  it('should insert the mini prompt css on init', () => {
    miniPromptApi.init();
    const links = doc.querySelectorAll(
      'link[href="/assets/swg-mini-prompt.css"]'
    );
    expect(links).toHaveLength(1);
    const link = links[0];
    expect(link.getAttribute('rel')).toBe('stylesheet');
    expect(link.getAttribute('type')).toBe('text/css');
    expect(link.getAttribute('href')).toBe('/assets/swg-mini-prompt.css');
  });

  it('should not insert the mini prompt css twice', () => {
    miniPromptApi.init();
    let links = doc.querySelectorAll(
      'link[href="/assets/swg-mini-prompt.css"]'
    );
    expect(links).toHaveLength(1);
    let link = links[0];
    expect(link.getAttribute('rel')).toBe('stylesheet');
    expect(link.getAttribute('type')).toBe('text/css');
    expect(link.getAttribute('href')).toBe('/assets/swg-mini-prompt.css');

    // Try to init a second time.
    miniPromptApi.init();
    links = doc.querySelectorAll('link[href="/assets/swg-mini-prompt.css"]');
    expect(links).toHaveLength(1);
    link = links[0];
    expect(link.getAttribute('rel')).toBe('stylesheet');
    expect(link.getAttribute('type')).toBe('text/css');
    expect(link.getAttribute('href')).toBe('/assets/swg-mini-prompt.css');
  });

  it('should warn when document head is not available', () => {
    vi.spyOn(gd, 'getHead').mockReturnValue(undefined);
    miniPromptApi.init();
    expect(self.console.warn).toHaveBeenCalledWith(
      'Unable to retrieve the head node of the current document, which is needed by MiniPromptApi.'
    );
  });

  describe('Create', () => {
    let isDarkMode;
    let autoPromptType;
    let expectedTitle;
    let getThemeSpy;

    beforeEach(() => {
      isDarkMode = false;
      expectedTitle = undefined;
      autoPromptType = AutoPromptType.NONE;
      getThemeSpy = null;
    });

    function setTheme() {
      getThemeSpy = vi
        .spyOn(clientConfigManager, 'getTheme')
        .mockReturnValue(isDarkMode ? ClientTheme.DARK : ClientTheme.LIGHT);
    }

    async function expectMiniPromptCreated() {
      expect(getThemeSpy).toHaveBeenCalledTimes(1);
      const theme = isDarkMode ? 'dark' : 'light';
      if (!expectedTitle) {
        if (autoPromptType === AutoPromptType.CONTRIBUTION) {
          expectedTitle = 'Contribute with Google';
        } else if (autoPromptType === AutoPromptType.SUBSCRIPTION) {
          expectedTitle = 'Subscribe with Google';
        }
      }

      // Check the mini prompt's structure and that it was inserted in the
      // document body.
      expect(gd.getBody().children.length).toBe(1);
      const miniPrompt = gd.getBody().children[0];
      expect(miniPrompt.classList.contains(`swg-mini-prompt-${theme}`)).toBe(
        true
      );
      expect(miniPrompt.getAttribute('role')).toBe('dialog');
      expect(miniPrompt.children.length).toBe(2);
      const titleContainer = miniPrompt.children[0];
      expect(
        titleContainer.classList.contains('swg-mini-prompt-title-container')
      ).toBe(true);
      expect(titleContainer.getAttribute('role')).toBe('button');
      expect(titleContainer.children.length).toBe(2);
      const icon = titleContainer.children[0];
      const text = titleContainer.children[1];
      expect(icon.classList.contains(`swg-mini-prompt-icon-${theme}`)).toBe(
        true
      );
      expect(
        text.classList.contains(`swg-mini-prompt-title-text-${theme}`)
      ).toBe(true);
      expect(text.textContent).toBe(expectedTitle);
      const closeButton = miniPrompt.children[1];
      expect(
        closeButton.classList.contains('swg-mini-prompt-close-button-container')
      ).toBe(true);
      expect(closeButton.children.length).toBe(1);
      const closeIcon = closeButton.children[0];
      expect(
        closeIcon.classList.contains(`swg-mini-prompt-close-icon-${theme}`)
      ).toBe(true);

      // Check that the impression was logged.
      expect(events.length).toBe(1);
      const expectedImpressionEvent =
        autoPromptType === AutoPromptType.CONTRIBUTION
          ? AnalyticsEvent.IMPRESSION_SWG_CONTRIBUTION_MINI_PROMPT
          : AnalyticsEvent.IMPRESSION_SWG_SUBSCRIPTION_MINI_PROMPT;
      expect(events[0]).toEqual({
        eventType: expectedImpressionEvent,
        isFromUserAction: false,
      });

      // Check the title portion of the mini prompt, check click was logged,
      // that the callback was executed, and that the prompt is hidden
      // afterwards.
      await titleContainer.click();
      expect(events.length).toBe(2);
      const expectedClickEvent =
        autoPromptType === AutoPromptType.CONTRIBUTION
          ? AnalyticsEvent.ACTION_SWG_CONTRIBUTION_MINI_PROMPT_CLICK
          : AnalyticsEvent.ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLICK;
      expect(events[1]).toEqual({
        eventType: expectedClickEvent,
        isFromUserAction: true,
      });
      expect(miniPrompt.style.visibility).toBe('hidden');
      expect(clickCallbackSpy).toHaveBeenCalledTimes(1);
    }

    function expectMiniPromptNotCreated() {
      expect(gd.getBody().children).toHaveLength(0);
    }

    it('should not create a prompt if autoPromptType is not specified', () => {
      miniPromptApi.create({});
      expectMiniPromptNotCreated();
    });

    it('should not create a prompt if the autoPromptType is not supported', () => {
      miniPromptApi.create({autoPromptType: AutoPromptType.NONE});
      expectMiniPromptNotCreated();
    });

    it('should create a contribution prompt', async () => {
      setTheme();
      autoPromptType = AutoPromptType.CONTRIBUTION;
      miniPromptApi.create({autoPromptType, clickCallback: clickCallbackSpy});
      await expectMiniPromptCreated();
    });

    it('should handle click without clickCallback', async () => {
      setTheme();
      miniPromptApi.create({autoPromptType: AutoPromptType.CONTRIBUTION});
      const miniPrompt = gd.getBody().children[0];
      const titleContainer = miniPrompt.children[0];
      await titleContainer.click();
      expect(miniPrompt.style.visibility).toBe('hidden');
      expect(events).toHaveLength(2);
    });

    it('should create a subscription prompt', async () => {
      setTheme();
      autoPromptType = AutoPromptType.SUBSCRIPTION;
      miniPromptApi.create({autoPromptType, clickCallback: clickCallbackSpy});
      await expectMiniPromptCreated();
    });

    it('should create a dark themed contribution prompt as specified in the ClientConfigManager', async () => {
      isDarkMode = true;
      setTheme();
      autoPromptType = AutoPromptType.CONTRIBUTION;
      miniPromptApi.create({autoPromptType, clickCallback: clickCallbackSpy});
      await expectMiniPromptCreated();
    });

    it('should create a dark themed subscription prompt as specified in the ClientConfigManager', async () => {
      isDarkMode = true;
      setTheme();
      autoPromptType = AutoPromptType.SUBSCRIPTION;
      miniPromptApi.create({autoPromptType, clickCallback: clickCallbackSpy});
      await expectMiniPromptCreated();
    });

    it('should create a prompt in a non-default language if specified', async () => {
      setTheme();
      const getLanguageSpy = vi
        .spyOn(clientConfigManager, 'getLanguage')
        .mockReturnValue('fr');
      autoPromptType = AutoPromptType.SUBSCRIPTION;
      miniPromptApi.create({autoPromptType, clickCallback: clickCallbackSpy});
      expectedTitle = "S'abonner avec Google";
      await expectMiniPromptCreated();
      expect(getLanguageSpy).toHaveBeenCalledTimes(1);
    });

    it('should close a contribution prompt when the close button is clicked', async () => {
      autoPromptType = AutoPromptType.CONTRIBUTION;
      miniPromptApi.create({autoPromptType, clickCallback: clickCallbackSpy});

      expect(gd.getBody().children).toHaveLength(1);
      const miniPrompt = gd.getBody().children[0];
      const closeButton = miniPrompt.children[1];
      await closeButton.click();
      expect(clickCallbackSpy).not.toHaveBeenCalled();
      expect(events.length).toBe(2); // First event is the impression.
      expect(events[1]).toEqual({
        eventType: AnalyticsEvent.ACTION_SWG_CONTRIBUTION_MINI_PROMPT_CLOSE,
        isFromUserAction: true,
      });
      expect(miniPrompt.style.visibility).toBe('hidden');
    });

    it('should close a subscription prompt when the close button is clicked', async () => {
      autoPromptType = AutoPromptType.SUBSCRIPTION;
      miniPromptApi.create({autoPromptType, clickCallback: clickCallbackSpy});

      expect(gd.getBody().children).toHaveLength(1);
      const miniPrompt = gd.getBody().children[0];
      const closeButton = miniPrompt.children[1];
      await closeButton.click();
      expect(clickCallbackSpy).not.toHaveBeenCalled();
      expect(events.length).toBe(2); // First event is the impression.
      expect(events[1]).toEqual({
        eventType: AnalyticsEvent.ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLOSE,
        isFromUserAction: true,
      });
      expect(miniPrompt.style.visibility).toBe('hidden');
    });
  });
});
