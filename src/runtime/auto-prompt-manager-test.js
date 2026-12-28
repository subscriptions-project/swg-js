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

import * as audienceActionFlow from './audience-action-flow';
import {AnalyticsEvent, EventOriginator} from '../proto/api_messages';
import {AutoPromptConfig} from '../model/auto-prompt-config';
import {AutoPromptManager} from './auto-prompt-manager';
import {AutoPromptType, ContentType} from '../api/basic-subscriptions';
import {ClientConfig, UiPredicates} from '../model/client-config';
import {ClientConfigManager} from './client-config-manager';
import {ClientEventManager} from './client-event-manager';
import {ConfiguredRuntime} from './runtime';
import {Entitlements} from '../api/entitlements';
import {EntitlementsManager} from './entitlements-manager';
import {GlobalDoc} from '../model/doc';
import {MiniPromptApi} from './mini-prompt-api';
import {MockDeps} from '../../test/mock-deps';
import {PageConfig} from '../model/page-config';
import {Storage} from './storage';
import {StorageKeys} from '../utils/constants';
import {XhrFetcher} from './fetcher';
import {getTimestamps} from '../utils/cta-utils';

vi.mock('./audience-action-flow', {spy: true});

const CURRENT_TIME = 1615416442; // GMT: Wednesday, March 10, 2021 10:47:22 PM
const TWO_WEEKS_IN_MILLIS = 2 * 604800000;
const SECOND_IN_MS = Math.pow(10, 3);
const SECOND_IN_NANO = Math.pow(10, 9);
const CONTRIBUTION_INTERVENTION = {
  type: 'TYPE_CONTRIBUTION',
  configurationId: 'contribution_config_id',
};
const SURVEY_INTERVENTION = {
  type: 'TYPE_REWARDED_SURVEY',
  configurationId: 'survey_config_id',
};
const SURVEY_B_INTERVENTION = {
  type: 'TYPE_REWARDED_SURVEY',
  configurationId: 'survey_b_config_id',
};
const NEWSLETTER_INTERVENTION = {
  type: 'TYPE_NEWSLETTER_SIGNUP',
  configurationId: 'newsletter_config_id',
};
const REGWALL_INTERVENTION = {
  type: 'TYPE_REGISTRATION_WALL',
  configurationId: 'regwall_config_id',
};
const SUBSCRIPTION_INTERVENTION = {
  type: 'TYPE_SUBSCRIPTION',
  configurationId: 'subscription_config_id',
};

describes.realWin('AutoPromptManager', (env) => {
  let autoPromptManager;
  let win;
  let deps;
  let doc;
  let pageConfig;
  let fetcher;
  let eventManager;
  let eventManagerCallback;
  let entitlementsManager;
  let logEventSpy;
  let getEntitlementsSpy;
  let getArticleSpy;
  let clientConfigManager;
  let getClientConfigSpy;
  let getAutoPromptConfigSpy;
  let storageGetSpy;
  let storageSetSpy;
  let miniPromptCreateSpy;
  let actionFlowSpy;
  let startSpy;
  let runtime;
  let contributionPromptFnSpy;
  let subscriptionPromptFnSpy;
  const productId = 'pub1:label1';
  const pubId = 'pub1';

  beforeEach(() => {
    deps = new MockDeps();

    vi.useFakeTimers();
    vi.setSystemTime(CURRENT_TIME);
    win = Object.assign(env.win, {
      gtag: () => {},
      ga: () => {},
      dataLayer: {push: () => {}},
    });
    win.setTimeout = (callback) => callback();
    vi.spyOn(deps, 'win').mockReturnValue(win);

    doc = new GlobalDoc(win);
    vi.spyOn(deps, 'doc').mockReturnValue(doc);

    pageConfig = new PageConfig(productId);
    vi.spyOn(deps, 'pageConfig').mockReturnValue(pageConfig);

    eventManager = new ClientEventManager(new Promise(() => {}));
    vi.spyOn(deps, 'eventManager').mockReturnValue(eventManager);
    vi.spyOn(eventManager, 'registerEventListener').mockImplementation(
      (callback) => (eventManagerCallback = callback)
    );
    logEventSpy = vi.spyOn(eventManager, 'logEvent');

    const storage = new Storage(win, pageConfig);
    storageGetSpy = vi.spyOn(storage, 'get').mockResolvedValue(null);
    storageSetSpy = vi.spyOn(storage, 'set').mockResolvedValue(null);
    vi.spyOn(deps, 'storage').mockReturnValue(storage);

    fetcher = new XhrFetcher(win);
    entitlementsManager = new EntitlementsManager(
      win,
      pageConfig,
      fetcher,
      deps
    );
    getEntitlementsSpy = vi.spyOn(entitlementsManager, 'getEntitlements');
    getArticleSpy = vi.spyOn(entitlementsManager, 'getArticle');
    vi.spyOn(deps, 'entitlementsManager').mockReturnValue(entitlementsManager);

    clientConfigManager = new ClientConfigManager(deps, pubId, fetcher);
    getClientConfigSpy = vi.spyOn(clientConfigManager, 'getClientConfig');
    getAutoPromptConfigSpy = vi.spyOn(
      clientConfigManager,
      'getAutoPromptConfig'
    );
    vi.spyOn(deps, 'clientConfigManager').mockReturnValue(clientConfigManager);

    runtime = new ConfiguredRuntime(win, pageConfig);
    contributionPromptFnSpy = vi.spyOn(runtime, 'showContributionOptions');
    subscriptionPromptFnSpy = vi.spyOn(runtime, 'showOffers');

    vi.spyOn(MiniPromptApi.prototype, 'init').mockImplementation(() => {});
    autoPromptManager = new AutoPromptManager(deps, runtime);

    miniPromptCreateSpy = vi
      .spyOn(autoPromptManager.miniPromptAPI_, 'create')
      .mockImplementation(() => {});

    actionFlowSpy = vi.mocked(audienceActionFlow.AudienceActionIframeFlow);

    const gisInteropManager = {
      yield: vi.fn(),
      getState: vi.fn(),
      isConnectionExpected: () => true,
    };
    vi.spyOn(deps, 'gisInteropManager').mockReturnValue(gisInteropManager);

    startSpy = vi
      .spyOn(audienceActionFlow.AudienceActionIframeFlow.prototype, 'start')
      .mockImplementation(() => {});
  });

  it('should be listening for events from the events manager', () => {
    expect(eventManagerCallback).not.toBeNull();
  });

  describe('LocalStorage timestamps via Client Event handler', () => {
    it('should ignore undefined events', async () => {
      autoPromptManager.isClosable_ = true;

      await eventManagerCallback({
        eventType: undefined,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
    });

    it('should not store event timestamps for a non frequency capping event', async () => {
      autoPromptManager.isClosable_ = true;

      await eventManagerCallback({
        eventType: AnalyticsEvent.ACTION_TWG_CREATOR_BENEFIT_CLICK,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
    });

    it('should ignore irrelevant events', async () => {
      autoPromptManager.isClosable_ = true;

      await eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_AD,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
    });

    it(`should properly prune and fill all local storage Timestamps`, async () => {
      autoPromptManager.isClosable_ = true;

      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {impressions: [CURRENT_TIME]},
        'TYPE_NEWSLETTER_SIGNUP': {
          impressions: [CURRENT_TIME - TWO_WEEKS_IN_MILLIS - 1],
          dismissals: [CURRENT_TIME - TWO_WEEKS_IN_MILLIS - 1],
        },
        // Unsupported case where action is in local storage with no timestamps
        'TYPE_REWARDED_SURVEY': {},
        'TYPE_REWARDED_AD': {
          impressions: [
            CURRENT_TIME - TWO_WEEKS_IN_MILLIS - 1,
            CURRENT_TIME - TWO_WEEKS_IN_MILLIS,
          ],
          completions: [CURRENT_TIME],
        },
      });
      const timestamps = await getTimestamps(autoPromptManager.deps_);
      expect(JSON.stringify(timestamps)).toBe(
        JSON.stringify({
          'TYPE_CONTRIBUTION': {
            impressions: [CURRENT_TIME],
            dismissals: [],
            completions: [],
          },
          'TYPE_NEWSLETTER_SIGNUP': {
            impressions: [],
            dismissals: [],
            completions: [],
          },
          'TYPE_REWARDED_SURVEY': {
            impressions: [],
            dismissals: [],
            completions: [],
          },
          'TYPE_REWARDED_AD': {
            impressions: [CURRENT_TIME - TWO_WEEKS_IN_MILLIS],
            dismissals: [],
            completions: [CURRENT_TIME],
          },
        })
      );
      expectFrequencyCappingTimestamps();
    });

    [
      {
        eventType: AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_NEWSLETTER_OPT_IN,
        action: 'TYPE_NEWSLETTER_SIGNUP',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_BYOP_NEWSLETTER_OPT_IN,
        action: 'TYPE_NEWSLETTER_SIGNUP',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_REGWALL_OPT_IN,
        action: 'TYPE_REGISTRATION_WALL',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_SURVEY,
        action: 'TYPE_REWARDED_SURVEY',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_REWARDED_AD,
        action: 'TYPE_REWARDED_AD',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_BYO_CTA,
        action: 'TYPE_BYO_CTA',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_OFFERS,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for eventType=${eventType}, should set impression timestamps for action=${action}`, async () => {
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {impressions: [CURRENT_TIME]},
        });
      });
    });

    it(`should set impression timestamps to existing localstorage`, async () => {
      autoPromptManager.isClosable_ = true;
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_SURVEY,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {impressions: [CURRENT_TIME]},
      });
    });

    it(`should add impression event to existing localstorage with impression timestamps`, async () => {
      autoPromptManager.isClosable_ = true;
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {impressions: [CURRENT_TIME]},
      });

      await eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_SURVEY,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          impressions: [CURRENT_TIME, CURRENT_TIME],
        },
      });
    });

    it(`should set impression timestamps for existing local storage timestamp but no impressions`, async () => {
      autoPromptManager.isClosable_ = true;
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {dismissals: [CURRENT_TIME]},
      });

      await eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_SURVEY,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          dismissals: [CURRENT_TIME],
          impressions: [CURRENT_TIME],
        },
      });
    });

    it(`should set all event timestamps for a given CTA on storing impressions`, async () => {
      autoPromptManager.isClosable_ = true;
      storageGetSpy.mockResolvedValue('');

      await autoPromptManager.storeImpression('TYPE_REWARDED_SURVEY');

      expect(storageGetSpy).toHaveBeenCalledTimes(1);
      expect(storageGetSpy).toHaveBeenCalledWith(
        StorageKeys.TIMESTAMPS,
        /* useLocalStorage */ true
      );
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.TIMESTAMPS,
        JSON.stringify({
          'TYPE_REWARDED_SURVEY': {
            impressions: [CURRENT_TIME],
            dismissals: [],
            completions: [],
          },
        }),
        /* useLocalStorage */ true
      );
    });

    it('should store reader visit impression when storeReaderVisit is called and not logged in session', async () => {
      // Given the reader has not visited the page in the current session and has no prior visit history
      storageGetSpy.mockImplementation((key, useLocalStorage) => {
        if (
          key === StorageKeys.READER_VISIT_LOGGED &&
          useLocalStorage === false
        ) {
          return Promise.resolve(null);
        }
        if (key === StorageKeys.TIMESTAMPS && useLocalStorage === true) {
          return Promise.resolve('');
        }
        return Promise.resolve(null);
      });

      // When storeReaderVisit is called
      await autoPromptManager.storeReaderVisit();

      // Then the current timestamp is saved to local storage, and the session flag is set
      expect(storageGetSpy).toHaveBeenCalledTimes(2);
      expect(storageGetSpy).toHaveBeenNthCalledWith(
        1,
        StorageKeys.READER_VISIT_LOGGED,
        /* useLocalStorage */ false
      );
      expect(storageGetSpy).toHaveBeenNthCalledWith(
        2,
        StorageKeys.TIMESTAMPS,
        /* useLocalStorage */ true
      );
      expect(storageSetSpy).toHaveBeenCalledTimes(2);
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        1,
        StorageKeys.TIMESTAMPS,
        JSON.stringify({
          'reader_visit': {
            impressions: [CURRENT_TIME],
            dismissals: [],
            completions: [],
          },
        }),
        /* useLocalStorage */ true
      );
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        2,
        StorageKeys.READER_VISIT_LOGGED,
        '1',
        /* useLocalStorage */ false
      );
    });

    it('should not store reader visit if already logged in session', async () => {
      // Given the reader has already visited the page in the current session
      storageGetSpy.mockResolvedValue('1');

      // When storeReaderVisit is called
      await autoPromptManager.storeReaderVisit();

      // Then no new visit is stored in local storage
      expect(storageGetSpy).toHaveBeenCalledTimes(1);
      expect(storageGetSpy).toHaveBeenCalledWith(
        StorageKeys.READER_VISIT_LOGGED,
        /* useLocalStorage */ false
      );
      expect(storageGetSpy).not.toHaveBeenCalledWith(
        StorageKeys.TIMESTAMPS,
        true
      );
      expect(storageSetSpy).not.toHaveBeenCalled();
    });

    it('should store reader visit impression when EVENT_NO_ENTITLEMENTS event is logged', async () => {
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['reader_visit']: {impressions: [CURRENT_TIME]},
      });
    });

    it('should store reader visit impression when EVENT_HAS_METERING_ENTITLEMENTS event is logged', async () => {
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.EVENT_HAS_METERING_ENTITLEMENTS,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['reader_visit']: {impressions: [CURRENT_TIME]},
      });
    });

    it('should only store one reader visit impression per page load when multiple reader visit events are logged', async () => {
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });
      // Second event on same manager instance should not trigger a storage set
      await eventManagerCallback({
        eventType: AnalyticsEvent.EVENT_HAS_METERING_ENTITLEMENTS,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['reader_visit']: {impressions: [CURRENT_TIME]},
      });
    });

    it(`should set configId keyed impression timestamps when not in dev mode`, async () => {
      autoPromptManager.isInDevMode_ = false;
      autoPromptManager.configId_ = 'config_id';
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['TYPE_CONTRIBUTION']: {impressions: [CURRENT_TIME]},
        ['config_id']: {impressions: [CURRENT_TIME]},
      });
    });

    it(`should not set configId keyed impression timestamps when in dev mode`, async () => {
      autoPromptManager.isInDevMode_ = true;
      autoPromptManager.configId_ = 'config_id';
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['TYPE_CONTRIBUTION']: {impressions: [CURRENT_TIME]},
      });
    });

    [
      {
        eventType: AnalyticsEvent.ACTION_CONTRIBUTION_OFFERS_CLOSED,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.ACTION_NEWSLETTER_OPT_IN_CLOSE,
        action: 'TYPE_NEWSLETTER_SIGNUP',
      },
      {
        eventType: AnalyticsEvent.ACTION_BYOP_NEWSLETTER_OPT_IN_CLOSE,
        action: 'TYPE_NEWSLETTER_SIGNUP',
      },
      {
        eventType: AnalyticsEvent.ACTION_REGWALL_OPT_IN_CLOSE,
        action: 'TYPE_REGISTRATION_WALL',
      },
      {
        eventType: AnalyticsEvent.ACTION_SURVEY_CLOSED,
        action: 'TYPE_REWARDED_SURVEY',
      },
      {
        eventType: AnalyticsEvent.ACTION_REWARDED_AD_CLOSE,
        action: 'TYPE_REWARDED_AD',
      },
      {
        eventType: AnalyticsEvent.ACTION_BYO_CTA_CLOSE,
        action: 'TYPE_BYO_CTA',
      },
      {
        eventType: AnalyticsEvent.ACTION_SUBSCRIPTION_OFFERS_CLOSED,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for eventType=${eventType}, should set dismissals via local storage for action=${action}`, async () => {
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {dismissals: [CURRENT_TIME]},
        });
      });
    });

    it(`should add dismissals to existing local storage timestamps`, async () => {
      autoPromptManager.isClosable_ = true;
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {dismissals: [CURRENT_TIME]},
      });

      await eventManagerCallback({
        eventType: AnalyticsEvent.ACTION_SURVEY_CLOSED,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          dismissals: [CURRENT_TIME, CURRENT_TIME],
        },
      });
    });

    it(`should add dismissals to existing local storage timestamp but no dismissals`, async () => {
      autoPromptManager.isClosable_ = true;
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {impressions: [CURRENT_TIME]},
      });

      await eventManagerCallback({
        eventType: AnalyticsEvent.ACTION_SURVEY_CLOSED,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          impressions: [CURRENT_TIME],
          dismissals: [CURRENT_TIME],
        },
      });
    });

    it(`should set all event timestamps for a given CTA on storing dismissals`, async () => {
      autoPromptManager.isClosable_ = true;
      storageGetSpy.mockResolvedValue('');

      await autoPromptManager.storeDismissal('TYPE_REWARDED_SURVEY');

      expect(storageGetSpy).toHaveBeenCalledTimes(1);
      expect(storageGetSpy).toHaveBeenCalledWith(
        StorageKeys.TIMESTAMPS,
        /* useLocalStorage */ true
      );
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.TIMESTAMPS,
        JSON.stringify({
          'TYPE_REWARDED_SURVEY': {
            impressions: [],
            dismissals: [CURRENT_TIME],
            completions: [],
          },
        }),
        /* useLocalStorage */ true
      );
    });

    it(`should set configId keyed dismissal timestamps when not in dev mode`, async () => {
      autoPromptManager.isInDevMode_ = false;
      autoPromptManager.configId_ = 'config_id';
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.ACTION_CONTRIBUTION_OFFERS_CLOSED,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['TYPE_CONTRIBUTION']: {dismissals: [CURRENT_TIME]},
        ['config_id']: {dismissals: [CURRENT_TIME]},
      });
    });

    it(`should not set configId keyed dismissal timestamps when in dev mode`, async () => {
      autoPromptManager.isInDevMode_ = true;
      autoPromptManager.configId_ = 'config_id';
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.ACTION_CONTRIBUTION_OFFERS_CLOSED,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['TYPE_CONTRIBUTION']: {dismissals: [CURRENT_TIME]},
      });
    });

    // Completion Events
    [
      {
        eventType: AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.ACTION_NEWSLETTER_OPT_IN_BUTTON_CLICK,
        action: 'TYPE_NEWSLETTER_SIGNUP',
      },
      {
        eventType: AnalyticsEvent.ACTION_BYOP_NEWSLETTER_OPT_IN_SUBMIT,
        action: 'TYPE_NEWSLETTER_SIGNUP',
      },
      {
        eventType: AnalyticsEvent.ACTION_REGWALL_OPT_IN_BUTTON_CLICK,
        action: 'TYPE_REGISTRATION_WALL',
      },
      {
        eventType: AnalyticsEvent.ACTION_SURVEY_SUBMIT_CLICK,
        action: 'TYPE_REWARDED_SURVEY',
      },
      {
        eventType: AnalyticsEvent.ACTION_REWARDED_AD_VIEW,
        action: 'TYPE_REWARDED_AD',
      },
      {
        eventType: AnalyticsEvent.ACTION_BYO_CTA_BUTTON_CLICK,
        action: 'TYPE_BYO_CTA',
      },
      {
        eventType: AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for eventType=${eventType}, should set completions via local storage for action=${action}`, async () => {
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {completions: [CURRENT_TIME]},
        });
      });
    });

    it(`should add completions to existing local storage timestamps`, async () => {
      autoPromptManager.isClosable_ = true;
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {completions: [CURRENT_TIME]},
      });

      await eventManagerCallback({
        eventType: AnalyticsEvent.ACTION_SURVEY_SUBMIT_CLICK,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          completions: [CURRENT_TIME, CURRENT_TIME],
        },
      });
    });

    it(`should add completions to existing local storage timestamps but no completions`, async () => {
      autoPromptManager.isClosable_ = true;
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {impressions: [CURRENT_TIME]},
      });

      await eventManagerCallback({
        eventType: AnalyticsEvent.ACTION_SURVEY_SUBMIT_CLICK,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          impressions: [CURRENT_TIME],
          completions: [CURRENT_TIME],
        },
      });
    });

    it(`should set configId keyed completion timestamps when not in dev mode`, async () => {
      autoPromptManager.isInDevMode_ = false;
      autoPromptManager.configId_ = 'config_id';
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['TYPE_CONTRIBUTION']: {completions: [CURRENT_TIME]},
        ['config_id']: {completions: [CURRENT_TIME]},
      });
    });

    it(`should not set configId keyed completion timestamps when in dev mode`, async () => {
      autoPromptManager.isInDevMode_ = true;
      autoPromptManager.configId_ = 'config_id';
      stubFrequencyCappingTimestamps({});

      await eventManagerCallback({
        eventType: AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      expectFrequencyCappingTimestamps({
        ['TYPE_CONTRIBUTION']: {completions: [CURRENT_TIME]},
      });
    });

    [
      {
        eventType: AnalyticsEvent.EVENT_PAYMENT_FAILED,
        autoPromptType: AutoPromptType.CONTRIBUTION,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.EVENT_PAYMENT_FAILED,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.EVENT_PAYMENT_FAILED,
        autoPromptType: AutoPromptType.SUBSCRIPTION,
        action: 'TYPE_SUBSCRIPTION',
      },
      {
        eventType: AnalyticsEvent.EVENT_PAYMENT_FAILED,
        autoPromptType: AutoPromptType.SUBSCRIPTION_LARGE,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, autoPromptType, action}) => {
      it(`for generic eventType=${eventType}, should set completions via local storage for autoPromptType=${autoPromptType}`, async () => {
        autoPromptManager.configId_ = 'config_id';
        autoPromptManager.isClosable_ = true;
        autoPromptManager.autoPromptType_ = autoPromptType;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {completions: [CURRENT_TIME]},
          'config_id': {completions: [CURRENT_TIME]},
        });
      });
    });

    it(`should set all event timestamps for a given CTA on storing completions`, async () => {
      autoPromptManager.isClosable_ = true;
      storageGetSpy.mockResolvedValue('');

      await autoPromptManager.storeCompletion('TYPE_REWARDED_SURVEY');

      expect(storageGetSpy).toHaveBeenCalledTimes(1);
      expect(storageGetSpy).toHaveBeenCalledWith(
        StorageKeys.TIMESTAMPS,
        /* useLocalStorage */ true
      );
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.TIMESTAMPS,
        JSON.stringify({
          'TYPE_REWARDED_SURVEY': {
            impressions: [],
            dismissals: [],
            completions: [CURRENT_TIME],
          },
        }),
        /* useLocalStorage */ true
      );
    });

    [
      {eventType: AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS},
      {eventType: AnalyticsEvent.IMPRESSION_NEWSLETTER_OPT_IN},
      {eventType: AnalyticsEvent.IMPRESSION_BYOP_NEWSLETTER_OPT_IN},
      {eventType: AnalyticsEvent.IMPRESSION_REGWALL_OPT_IN},
      {eventType: AnalyticsEvent.IMPRESSION_SURVEY},
      {eventType: AnalyticsEvent.IMPRESSION_REWARDED_AD},
      {eventType: AnalyticsEvent.IMPRESSION_OFFERS},
      {eventType: AnalyticsEvent.ACTION_CONTRIBUTION_OFFERS_CLOSED},
      {eventType: AnalyticsEvent.ACTION_NEWSLETTER_OPT_IN_CLOSE},
      {eventType: AnalyticsEvent.ACTION_BYOP_NEWSLETTER_OPT_IN_CLOSE},
      {eventType: AnalyticsEvent.ACTION_REGWALL_OPT_IN_CLOSE},
      {eventType: AnalyticsEvent.ACTION_SURVEY_CLOSED},
      {eventType: AnalyticsEvent.ACTION_REWARDED_AD_CLOSE},
      {eventType: AnalyticsEvent.ACTION_SUBSCRIPTION_OFFERS_CLOSED},
      {eventType: AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE},
      {eventType: AnalyticsEvent.ACTION_NEWSLETTER_OPT_IN_BUTTON_CLICK},
      {eventType: AnalyticsEvent.ACTION_BYOP_NEWSLETTER_OPT_IN_SUBMIT},
      {eventType: AnalyticsEvent.ACTION_REGWALL_OPT_IN_BUTTON_CLICK},
      {eventType: AnalyticsEvent.ACTION_SURVEY_SUBMIT_CLICK},
      {eventType: AnalyticsEvent.ACTION_REWARDED_AD_VIEW},
      {eventType: AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE},
    ].forEach(({eventType}) => {
      it(`should not store any timestamps for event ${eventType} for Closed contentType`, async () => {
        autoPromptManager.contentType_ = ContentType.CLOSED;
        autoPromptManager.isClosable_ = true;

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expect(storageGetSpy).not.toHaveBeenCalled();
        expect(storageSetSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('getLargeMonetizationPromptFn_', () => {
    it('should use default shouldAnimateFade = true for subscription', () => {
      autoPromptManager.autoPromptType_ = AutoPromptType.SUBSCRIPTION_LARGE;
      const promptFn = autoPromptManager['getLargeMonetizationPromptFn_']();
      promptFn();
      expect(subscriptionPromptFnSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          shouldAnimateFade: true,
        })
      );
    });

    it('should use default shouldAnimateFade = true for contribution', () => {
      autoPromptManager.autoPromptType_ = AutoPromptType.CONTRIBUTION_LARGE;
      const promptFn = autoPromptManager['getLargeMonetizationPromptFn_']();
      promptFn();
      expect(contributionPromptFnSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          shouldAnimateFade: true,
        })
      );
    });
  });

  describe('Miniprompt', () => {
    it('should set isInDevMode_ to true if alwaysShow is enabled', async () => {
      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
        alwaysShow: true,
      });

      expect(autoPromptManager.isInDevMode_).toBe(true);
    });

    it('should display the mini prompt, but not fetch entitlements and client config if alwaysShow is enabled', async () => {
      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
        alwaysShow: true,
      });

      expect(getEntitlementsSpy).not.toHaveBeenCalled();
      expect(getAutoPromptConfigSpy).not.toHaveBeenCalled();
      expect(miniPromptCreateSpy).toHaveBeenCalledTimes(1);
    });

    it('should display the large prompt, but not fetch entitlements and client config if alwaysShow is enabled', async () => {
      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        alwaysShow: true,
      });

      expect(getEntitlementsSpy).not.toHaveBeenCalled();
      expect(getAutoPromptConfigSpy).not.toHaveBeenCalled();
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
    });

    it('should not display a CTA if the autoprompttype is unknown and alwaysShow is enabled', async () => {
      await autoPromptManager.showAutoPrompt({
        autoPromptType: 'UNKNOWN',
        alwaysShow: true,
      });

      expect(getEntitlementsSpy).not.toHaveBeenCalled();
      expect(getAutoPromptConfigSpy).not.toHaveBeenCalled();
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
    });

    it('should not display a CTA if autoprompttype is NONE', async () => {
      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.NONE,
      });

      expect(getEntitlementsSpy).not.toHaveBeenCalled();
      expect(getArticleSpy).not.toHaveBeenCalled();
      expect(getClientConfigSpy).not.toHaveBeenCalled();
      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
      expect(actionFlowSpy).not.toHaveBeenCalled();
      expect(autoPromptManager.getLastAudienceActionFlow()).toBe(null);
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
      expect(deps.gisInteropManager().yield).toHaveBeenCalled();
    });

    it('should not display any CTA if canDisplayAutoPrompt is false', async () => {
      const entitlements = new Entitlements();
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ false);
      const clientConfig = new ClientConfig({uiPredicates});
      getClientConfigSpy.mockReturnValue(clientConfig);

      await autoPromptManager.showAutoPrompt({});

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
      expect(deps.gisInteropManager().yield).toHaveBeenCalled();
    });

    it('should not display the mini contribution CTA if the article is null', async () => {
      const entitlements = new Entitlements();
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue(null);
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({uiPredicates});
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
    });

    it('should not display the mini contribution CTA if the article returns no actions', async () => {
      const entitlements = new Entitlements();
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({});
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({uiPredicates});
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
    });

    it('should not display the mini contribution CTA if the article returns no actionOrchestration', async () => {
      const entitlements = new Entitlements();
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({uiPredicates});
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
    });

    it('should display the subscription mini CTA if the user has no entitlements', async () => {
      const entitlements = new Entitlements();
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'subscription_config_id',
                type: 'TYPE_SUBSCRIPTION',
                closability: 'BLOCKING',
              },
            ],
          },
        },
        audienceActions: {
          actions: [SUBSCRIPTION_INTERVENTION],
          engineId: '123',
        },
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({uiPredicates});
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.SUBSCRIPTION,
      });

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).toHaveBeenCalledTimes(1);
      expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
    });

    it('should not display any CTA if the user has a valid entitlement', async () => {
      const entitlements = new Entitlements();
      vi.spyOn(entitlements, 'enablesThis').mockReturnValue(true);
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({uiPredicates});
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
    });

    it('skip entitlement check when preview enabled', async () => {
      const entitlements = new Entitlements();
      vi.spyOn(entitlements, 'enablesThis').mockReturnValue(true);
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
        previewEnabled: true,
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ false);
      const clientConfig = new ClientConfig({uiPredicates});
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).toHaveBeenCalledTimes(1);
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
    });

    [
      {
        autoPromptType: AutoPromptType.CONTRIBUTION,
      },
      {
        autoPromptType: AutoPromptType.SUBSCRIPTION,
      },
    ].forEach(({autoPromptType}) => {
      it(`should not display any monetization CTA if the article returns no actions for autoPromptType: ${autoPromptType}`, async () => {
        const entitlements = new Entitlements();
        vi.spyOn(entitlements, 'enablesThis').mockReturnValue(false);
        getEntitlementsSpy.mockResolvedValue(entitlements);
        getArticleSpy.mockResolvedValue({
          audienceActions: {
            actions: [], // No action is eligible
            engineId: '123',
          },
        });

        const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
        const clientConfig = new ClientConfig({
          useUpdatedOfferFlows: true,
          uiPredicates,
        });
        getClientConfigSpy.mockResolvedValue(clientConfig);

        await autoPromptManager.showAutoPrompt({
          autoPromptType,
        });

        expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
        expect(getArticleSpy).toHaveBeenCalledTimes(1);
        expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
        expect(miniPromptCreateSpy).not.toHaveBeenCalled();
        expect(startSpy).not.toHaveBeenCalled();
        expect(actionFlowSpy).not.toHaveBeenCalled();
        expect(contributionPromptFnSpy).not.toHaveBeenCalled();
        expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
      });
    });

    it('should display the contribution mini CTA if the user has no entitlements and UI predicate is true', async () => {
      const entitlements = new Entitlements();
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
      });

      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).toHaveBeenCalledTimes(1);
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
    });

    [
      {
        miniPromptEventType:
          AnalyticsEvent.IMPRESSION_SWG_CONTRIBUTION_MINI_PROMPT,
        largePromptEventType: AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
        dismissableEventType: AnalyticsEvent.ACTION_CONTRIBUTION_OFFERS_CLOSED,
        autoPromptType: 'TYPE_CONTRIBUTION',
      },
      {
        miniPromptEventType:
          AnalyticsEvent.IMPRESSION_SWG_SUBSCRIPTION_MINI_PROMPT,
        largePromptEventType: AnalyticsEvent.IMPRESSION_OFFERS,
        dismissableEventType: AnalyticsEvent.ACTION_SUBSCRIPTION_OFFERS_CLOSED,
        autoPromptType: 'TYPE_SUBSCRIPTION',
      },
    ].forEach((params) => {
      const {
        miniPromptEventType,
        largePromptEventType,
        dismissableEventType,
        autoPromptType,
      } = params;
      it(`should not store an impression for ${autoPromptType} if a previous miniprompt impression has been stored`, async () => {
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps(
          {},
          {[autoPromptType]: {impressions: [CURRENT_TIME]}}
        );

        await eventManagerCallback({
          eventType: miniPromptEventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });
        await eventManagerCallback({
          eventType: largePromptEventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });
        await eventManagerCallback({
          eventType: dismissableEventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expect(storageGetSpy).toHaveBeenCalledTimes(2);
        expect(storageGetSpy).toHaveBeenNthCalledWith(
          1,
          StorageKeys.TIMESTAMPS,
          true
        );
        expect(storageGetSpy).toHaveBeenNthCalledWith(
          2,
          StorageKeys.TIMESTAMPS,
          true
        );
        expect(storageSetSpy).toHaveBeenCalledTimes(2);
        expect(storageSetSpy).toHaveBeenNthCalledWith(
          1,
          StorageKeys.TIMESTAMPS,
          serializeTimestamps({
            [autoPromptType]: {impressions: [CURRENT_TIME]},
          }),
          true
        );
        expect(storageSetSpy).toHaveBeenNthCalledWith(
          2,
          StorageKeys.TIMESTAMPS,
          serializeTimestamps({
            [autoPromptType]: {
              impressions: [CURRENT_TIME],
              dismissals: [CURRENT_TIME],
            },
          }),
          true
        );
      });
    });

    [
      {
        eventType: AnalyticsEvent.IMPRESSION_SWG_CONTRIBUTION_MINI_PROMPT,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_SWG_SUBSCRIPTION_MINI_PROMPT,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for miniprompt eventType=${eventType}, should set impression timestamps for action=${action}`, async () => {
        autoPromptManager.configId_ = 'config_id';
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {impressions: [CURRENT_TIME]},
          'config_id': {impressions: [CURRENT_TIME]},
        });
      });
    });

    [
      {
        eventType: AnalyticsEvent.ACTION_SWG_CONTRIBUTION_MINI_PROMPT_CLOSE,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLOSE,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for miniprompt eventType=${eventType}, should set dismissal timestamps for action=${action}`, async () => {
        autoPromptManager.configId_ = 'config_id';
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {dismissals: [CURRENT_TIME]},
          'config_id': {dismissals: [CURRENT_TIME]},
        });
      });
    });

    [
      {eventType: AnalyticsEvent.IMPRESSION_SWG_CONTRIBUTION_MINI_PROMPT},
      {eventType: AnalyticsEvent.IMPRESSION_SWG_SUBSCRIPTION_MINI_PROMPT},
      {
        eventType: AnalyticsEvent.ACTION_SWG_CONTRIBUTION_MINI_PROMPT_CLOSE,
      },
      {
        eventType: AnalyticsEvent.ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLOSE,
      },
    ].forEach(({eventType}) => {
      it(`should not store timestamps for event ${eventType} for Closed contentType`, async () => {
        autoPromptManager.contentType_ = ContentType.CLOSED;
        autoPromptManager.isClosable_ = true;

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expect(storageGetSpy).not.toHaveBeenCalled();
        expect(storageSetSpy).not.toHaveBeenCalled();
      });
    });

    it('should log events when a large CTA overrides the miniprompt', async () => {
      win./*OK*/ innerWidth = 500;
      const expectedEvent = {
        eventType: AnalyticsEvent.EVENT_DISABLE_MINIPROMPT_DESKTOP,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: false,
        additionalParameters: {
          publicationid: pubId,
          promptType: AutoPromptType.CONTRIBUTION,
        },
        timestamp: expect.any(Number),
      };

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
        alwaysShow: true,
      });

      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(expectedEvent);
    });

    it('should replace the contribution miniprompt with a large CTA if viewport is wider than 480px', async () => {
      win./*OK*/ innerWidth = 500;

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
        alwaysShow: true,
      });

      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should replace the subscription miniprompt with a large CTA if viewport is wider than 480px', async () => {
      win./*OK*/ innerWidth = 500;

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.SUBSCRIPTION,
        alwaysShow: true,
      });

      expect(miniPromptCreateSpy).not.toHaveBeenCalled();
      expect(subscriptionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should not replace the miniprompt with a large CTA when the viewport is narrower than 480px', async () => {
      win./*OK*/ innerWidth = 450;
      const expectedEvent = {
        eventType: AnalyticsEvent.EVENT_DISABLE_MINIPROMPT_DESKTOP,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: false,
        additionalParameters: {
          publicationid: pubId,
          promptType: AutoPromptType.CONTRIBUTION,
        },
      };

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
        alwaysShow: true,
      });

      expect(miniPromptCreateSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).not.toHaveBeenCalledWith(
        expect.objectContaining(expectedEvent)
      );
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
    });

    it('leaves non-miniprompt types unchanged on wide desktop viewports', async () => {
      win./*OK*/ innerWidth = 500;

      await autoPromptManager.showAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        alwaysShow: true,
      });

      expect(logEventSpy).not.toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: AnalyticsEvent.EVENT_DISABLE_MINIPROMPT_DESKTOP,
        })
      );
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('ignores unknown events passed directly to storeEvent', async () => {
      await autoPromptManager.storeEvent(AnalyticsEvent.UNKNOWN);

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
    });
  });

  describe('Call to Action (CTA) Button', () => {
    [
      {
        eventType: AnalyticsEvent.ACTION_SWG_BUTTON_SHOW_OFFERS_CLICK,
      },
      {
        eventType: AnalyticsEvent.ACTION_SWG_BUTTON_SHOW_CONTRIBUTIONS_CLICK,
      },
    ].forEach(({eventType}) => {
      it(`should set promptIsFromCtaButton on cta button action: ${eventType}`, async () => {
        autoPromptManager.frequencyCappingLocalStorageEnabled_ = true;
        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });
        expect(autoPromptManager.promptIsFromCtaButton_).toBe(true);
      });
    });

    [
      {
        eventType: AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.IMPRESSION_OFFERS,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for autoprompt eventType=${eventType} and promptIsFromCta_ = true, should not set impressions for action=${action}`, async () => {
        autoPromptManager.promptIsFromCtaButton_ = true;
        autoPromptManager.isClosable_ = true;

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expect(storageGetSpy).not.toHaveBeenCalled();
        expect(storageSetSpy).not.toHaveBeenCalled();
      });
    });

    [
      {
        eventType: AnalyticsEvent.ACTION_CONTRIBUTION_OFFERS_CLOSED,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.ACTION_SUBSCRIPTION_OFFERS_CLOSED,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for autoprompt eventType=${eventType} and promptIsFromCta_ = true, should set dismissals for action=${action}`, async () => {
        autoPromptManager.promptIsFromCtaButton_ = true;
        autoPromptManager.configId_ = 'config_id';
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {dismissals: [CURRENT_TIME]},
          'config_id': {dismissals: [CURRENT_TIME]},
        });
      });
    });

    [
      {
        eventType: AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE,
        action: 'TYPE_CONTRIBUTION',
      },
      {
        eventType: AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
        action: 'TYPE_SUBSCRIPTION',
      },
    ].forEach(({eventType, action}) => {
      it(`for autoprompt eventType=${eventType} and promptIsFromCta_ = true, should set completion for action=${action}`, async () => {
        autoPromptManager.promptIsFromCtaButton_ = true;
        autoPromptManager.configId_ = 'config_id';
        autoPromptManager.isClosable_ = true;
        stubFrequencyCappingTimestamps({});

        await eventManagerCallback({
          eventType,
          eventOriginator: EventOriginator.UNKNOWN_CLIENT,
          isFromUserAction: null,
          additionalParameters: null,
        });

        expectFrequencyCappingTimestamps({
          [action]: {completions: [CURRENT_TIME]},
          'config_id': {completions: [CURRENT_TIME]},
        });
      });
    });
  });

  describe('Flexible CTA Architecture', () => {
    let autoPromptConfig;
    const globalFrequencyCapDurationSeconds = 100;
    const anyPromptFrequencyCapDurationSeconds = 600;
    const funnelGlobalFrequencyCapDurationSeconds = 120;
    const contributionFrequencyCapDurationSeconds = 10800;
    const surveyFrequencyCapDurationSeconds = 7200;
    const newsletterFrequencyCapDurationSeconds = 3600;
    const promptFrequencyCap = {
      duration: {
        seconds: 300,
      },
    };

    beforeEach(() => {
      autoPromptConfig = new AutoPromptConfig({
        globalFrequencyCapDurationSeconds,
        anyPromptFrequencyCapDurationSeconds,
        displayDelaySeconds: 0,
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        autoPromptConfig,
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);
      const entitlements = new Entitlements();
      vi.spyOn(entitlements, 'enablesThis').mockReturnValue(false);
      getEntitlementsSpy.mockResolvedValue(entitlements);
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            CONTRIBUTION_INTERVENTION,
            SURVEY_INTERVENTION,
            NEWSLETTER_INTERVENTION,
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            globalFrequencyCap: {
              duration: {
                seconds: funnelGlobalFrequencyCapDurationSeconds,
              },
            },
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                promptFrequencyCap: {
                  duration: {
                    seconds: contributionFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                promptFrequencyCap: {
                  duration: {
                    seconds: surveyFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'newsletter_config_id',
                type: 'TYPE_NEWSLETTER_SIGNUP',
                promptFrequencyCap: {
                  duration: {
                    seconds: newsletterFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
    });

    afterEach(() => {
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
    });

    it('should not show CTA if canDisplayAutoPrompt is false', async () => {
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ false);
      const clientConfig = new ClientConfig({
        autoPromptConfig,
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('for open content, should not show CTA if actionOrchestration is absent', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SUBSCRIPTION_INTERVENTION],
          engineId: '123',
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('for closed content, should not show CTA if actionOrchestration is absent and subscription is not eligible', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.CLOSED});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('for closed content, should show the subscription CTA if actionOrchestration is absent and subscription is eligible', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SUBSCRIPTION_INTERVENTION],
          engineId: '123',
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.CLOSED});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(subscriptionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should not show any CTA if there are no audience actions', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                promptFrequencyCap,
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if there are no interventions in actionOrchestration', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [],
          },
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if only survey is configured and survey is not eligible due to analytics setup', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                promptFrequencyCap,
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          impressions: [CURRENT_TIME],
          completions: [CURRENT_TIME],
        },
        'survey_config_id': {
          impressions: [CURRENT_TIME],
          completions: [CURRENT_TIME],
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(actionFlowSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if only repeatable BYOCTA is configured and BYOCTA is not eligible due to exceeding maximum repeatability', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            {
              type: 'TYPE_BYO_CTA',
              configurationId: 'byocta_config_id',
              numberOfCompletions: 3,
            },
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'byocta_config_id',
                type: 'TYPE_BYO_CTA',
                promptFrequencyCap,
                closability: 'DISMISSIBLE',
                repeatability: {
                  type: 'FINITE',
                  count: 3,
                },
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(actionFlowSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if no intervention orchestrations are eligible', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION, SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                promptFrequencyCap,
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          impressions: [CURRENT_TIME],
          completions: [CURRENT_TIME],
        },
        'survey_config_id': {
          impressions: [CURRENT_TIME],
          completions: [CURRENT_TIME],
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(actionFlowSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if preview enabled but no audience actions', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [],
          engineId: '123',
        },
        previewEnabled: true,
      });

      await autoPromptManager.showAutoPrompt({});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    it('skip canDisplayAutoPrompt and frequency capping check when preview enabled', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        previewEnabled: true,
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ false);
      const clientConfig = new ClientConfig({
        autoPromptConfig,
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);

      await autoPromptManager.showAutoPrompt({});

      expect(storageGetSpy).not.toHaveBeenCalled();
      expect(storageSetSpy).not.toHaveBeenCalled();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: true,
        onAlternateAction: undefined,
      });
    });

    it('should show an infinitely repeatable intervention, despite past completions', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            {
              type: 'TYPE_BYO_CTA',
              configurationId: 'byocta_config_id',
              numberOfCompletions: 10,
            },
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'byocta_config_id',
                type: 'TYPE_BYO_CTA',
                promptFrequencyCap,
                closability: 'DISMISSIBLE',
                repeatability: {
                  type: 'INFINITE',
                },
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_BYO_CTA',
        configurationId: 'byocta_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: undefined,
      });
    });

    it('should not show a repeatable intervention due to past completion within the global frequency cap', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            {
              type: 'TYPE_BYO_CTA',
              configurationId: 'byocta_config_id',
              numberOfCompletions: 10,
            },
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            globalFrequencyCap: {
              duration: {
                seconds: 500,
              },
            },
            interventions: [
              {
                configId: 'byocta_config_id',
                type: 'TYPE_BYO_CTA',
                duration: {
                  seconds: 100,
                },
                closability: 'DISMISSIBLE',
                repeatability: {
                  type: 'INFINITE',
                },
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps({
        'TYPE_BYO_CTA': {
          completions: [CURRENT_TIME - 200],
        },
        'byocta_config_id': {
          completions: [CURRENT_TIME - 200],
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(startSpy).not.toHaveBeenCalled();
      expect(actionFlowSpy).not.toHaveBeenCalled();
    });

    it('preview should show a dismissble CTA when ContentType OPEN', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        previewEnabled: true,
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: true,
        onAlternateAction: undefined,
      });
    });

    it('preview should show a blocking CTA when ContentType CLOSED', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        previewEnabled: true,
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.CLOSED});

      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: false,
        calledManually: false,
        shouldRenderPreview: true,
        onAlternateAction: undefined,
      });
    });

    it('should show the first CTA for contentType CLOSED, despite past dismissals', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [REGWALL_INTERVENTION, SUBSCRIPTION_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            globalFrequencyCap: {
              duration: {
                seconds: 60,
              },
            },
            interventions: [
              {
                configId: 'regwall_config_id',
                type: 'TYPE_REGISTRATION_WALL',
                closability: 'BLOCKING',
              },
              {
                configId: 'newsletter_config_id',
                type: 'TYPE_SUBSCRIPTION',
                closability: 'BLOCKING',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.CLOSED});

      expectFrequencyCappingTimestamps();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REGISTRATION_WALL',
        configurationId: 'regwall_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.SUBSCRIPTION_LARGE,
        isClosable: false,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the first CTA and log an error if the FrequencyCapConfig is invalid', async () => {
      autoPromptConfig = new AutoPromptConfig({});
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        autoPromptConfig,
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_FREQUENCY_CAP_CONFIG_NOT_FOUND_ERROR,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it('should show the first CTA if there are no stored impressions', async () => {
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should show the first CTA if the frequency cap is not met', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should show the first CTA if the first CTA was abandoned', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              (funnelGlobalFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              (funnelGlobalFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should show the first CTA and log an error if the timestamps parsed from localstorage is invalid', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          notImpressions: [
            CURRENT_TIME -
              10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          notImpressions: [
            CURRENT_TIME -
              10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [(CURRENT_TIME - 1) * SECOND_IN_MS],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType:
            AnalyticsEvent.EVENT_LOCAL_STORAGE_TIMESTAMPS_PARSING_ERROR,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it('should show the first CTA if frequency cap has passed', async () => {
      const contributionTimestamps =
        CURRENT_TIME -
        (contributionFrequencyCapDurationSeconds + 1) * SECOND_IN_MS;
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [contributionTimestamps],
          dismissals: [contributionTimestamps],
        },
        'contribution_config_id': {
          impressions: [contributionTimestamps],
          completions: [contributionTimestamps],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should show the second CTA if the frequency cap for contributions is met', async () => {
      const contributionTimestamps =
        CURRENT_TIME -
        (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [contributionTimestamps],
          dismissals: [contributionTimestamps],
        },
        'contribution_config_id': {
          impressions: [contributionTimestamps],
          dismissals: [contributionTimestamps],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the second CTA if the frequency cap for contributions is met via completions', async () => {
      // Note, a contribution completion completes the funnel, but should be
      // treated the same as dismissals in terms of prompt frequency.
      const contributionTimestamps =
        CURRENT_TIME -
        (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [contributionTimestamps],
          completions: [contributionTimestamps],
        },
        'contribution_config_id': {
          impressions: [contributionTimestamps],
          completions: [contributionTimestamps],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the second CTA if the global frequency cap is undefined and prompt frequency cap for contributions is met', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            CONTRIBUTION_INTERVENTION,
            SURVEY_INTERVENTION,
            NEWSLETTER_INTERVENTION,
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                promptFrequencyCap: {
                  duration: {
                    seconds: contributionFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                promptFrequencyCap: {
                  duration: {
                    seconds: surveyFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'newsletter_config_id',
                type: 'TYPE_NEWSLETTER_SIGNUP',
                promptFrequencyCap: {
                  duration: {
                    seconds: newsletterFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });

      const contributionTimestamps =
        CURRENT_TIME -
        (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [contributionTimestamps],
          dismissals: [contributionTimestamps],
        },
        'contribution_config_id': {
          impressions: [contributionTimestamps],
          dismissals: [contributionTimestamps],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the second CTA if the prompt frequency cap for contributions is met, despite recent impressions for the second prompt', async () => {
      const contributionTimestamps =
        CURRENT_TIME -
        (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [contributionTimestamps],
          dismissals: [contributionTimestamps],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [CURRENT_TIME - 1],
        },
        'contribution_config_id': {
          impressions: [contributionTimestamps],
          dismissals: [contributionTimestamps],
        },
        'survey_config_id': {
          impressions: [CURRENT_TIME - 1],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the second CTA if the frequency cap for contributions is undefined and the default anyPromptFrequencyCap is met', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            CONTRIBUTION_INTERVENTION,
            SURVEY_INTERVENTION,
            NEWSLETTER_INTERVENTION,
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                promptFrequencyCap: {
                  duration: {
                    seconds: surveyFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'newsletter_config_id',
                type: 'TYPE_NEWSLETTER_SIGNUP',
                promptFrequencyCap: {
                  duration: {
                    seconds: newsletterFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME - 2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CONFIG_NOT_FOUND,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the second CTA if the second prompt frequency has passed', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the third CTA if the frequency cap for contributions is met and survey analytics is not configured', async () => {
      setWinWithAnalytics({setupGtag: false, setupGa: false, setupGtm: false});
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_NEWSLETTER_SIGNUP',
        configurationId: 'newsletter_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the third CTA if the frequency caps for contributions and surveys are met', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_NEWSLETTER_SIGNUP',
        configurationId: 'newsletter_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the third CTA if the frequency caps for contributions and surveys are undefined and the default anyPromptFrequencyCap is met', async () => {
      autoPromptConfig = new AutoPromptConfig({
        globalFrequencyCapDurationSeconds,
        anyPromptFrequencyCapDurationSeconds,
      });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        autoPromptConfig,
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_NEWSLETTER_SIGNUP',
        configurationId: 'newsletter_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should show the third CTA if the third prompt frequency has passed', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'TYPE_NEWSLETTER_SIGNUP': {
          impressions: [
            CURRENT_TIME -
              (newsletterFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (newsletterFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'newsletter_config_id': {
          impressions: [
            CURRENT_TIME -
              (newsletterFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (newsletterFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_NEWSLETTER_SIGNUP',
        configurationId: 'newsletter_config_id',
        preference: undefined,
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: expect.any(Function),
      });
    });

    it('should not show any CTA if the global frequency cap is met', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_REWARDED_AD': {
          impressions: [CURRENT_TIME],
          completions: [CURRENT_TIME],
        },
        'rewarded_ad_config_id': {
          impressions: [CURRENT_TIME],
          completions: [CURRENT_TIME],
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_GLOBAL_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
      expect(actionFlowSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if the global frequency cap is met via nanos', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            CONTRIBUTION_INTERVENTION,
            SURVEY_INTERVENTION,
            NEWSLETTER_INTERVENTION,
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            globalFrequencyCap: {
              duration: {
                nanos: funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_NANO,
              },
            },
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                promptFrequencyCap: {
                  duration: {
                    seconds: contributionFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                promptFrequencyCap: {
                  duration: {
                    seconds: surveyFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'newsletter_config_id',
                type: 'TYPE_NEWSLETTER_SIGNUP',
                promptFrequencyCap: {
                  duration: {
                    seconds: newsletterFrequencyCapDurationSeconds,
                  },
                },
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              0.5 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              0.5 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_GLOBAL_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
      expect(actionFlowSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if the frequency cap is met for all CTAs (but global cap is not)', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'TYPE_NEWSLETTER_SIGNUP': {
          impressions: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'newsletter_config_id': {
          impressions: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
      expect(actionFlowSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if the frequency cap is met for all CTAs via completions (but global cap is not)', async () => {
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'TYPE_NEWSLETTER_SIGNUP': {
          impressions: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [
            CURRENT_TIME -
              0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [
            CURRENT_TIME -
              0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
        'newsletter_config_id': {
          impressions: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
          completions: [
            CURRENT_TIME -
              0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
      expect(actionFlowSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if the frequency cap is undefined for all CTAs and the default anyPromptFrequencyCap is met (but global cap is not)', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [
            CONTRIBUTION_INTERVENTION,
            SURVEY_INTERVENTION,
            NEWSLETTER_INTERVENTION,
          ],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            globalFrequencyCap: {
              duration: {
                seconds: funnelGlobalFrequencyCapDurationSeconds,
              },
            },
            interventions: [
              {
                configId: 'contribution_config_id',
                type: 'TYPE_CONTRIBUTION',
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                closability: 'DISMISSIBLE',
              },
              {
                configId: 'newsletter_config_id',
                type: 'TYPE_NEWSLETTER_SIGNUP',
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps({
        'TYPE_CONTRIBUTION': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'TYPE_REWARDED_SURVEY': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'TYPE_NEWSLETTER_SIGNUP': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'contribution_config_id': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'survey_config_id': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
        'newsletter_config_id': {
          impressions: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
          dismissals: [
            CURRENT_TIME -
              (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
          ],
        },
      });

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
      expect(actionFlowSpy).not.toHaveBeenCalled();
    });

    it('should show a dismissible CTA for CLOSED contentType', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({contentType: ContentType.CLOSED});

      expectFrequencyCappingTimestamps();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: undefined,
      });
    });

    it('should show a subscription intervention', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SUBSCRIPTION_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'subscription_config_id',
                type: 'TYPE_SUBSCRIPTION',
                closability: 'BLOCKING',
              },
            ],
          },
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.CLOSED});

      expect(subscriptionPromptFnSpy).toHaveBeenCalledTimes(1);
    });

    it('should show a dismissible CTA with Closability DISMISSIBLE', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: undefined,
      });
    });

    it('should show a blocking CTA with Closability BLOCKING', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                closability: 'BLOCKING',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({});

      expectFrequencyCappingTimestamps();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: false,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: undefined,
      });
    });

    it('should show a dismissible CTA with unset Closability on OPEN contentType', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
              },
            ],
          },
        },
      });
      stubFrequencyCappingTimestamps();

      await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

      expectFrequencyCappingTimestamps();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: true,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: undefined,
      });
    });

    it('should show a blocking CTA with unset Closability on CLOSED contentType', async () => {
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
              },
            ],
          },
        },
      });

      await autoPromptManager.showAutoPrompt({contentType: ContentType.CLOSED});

      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: false,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: undefined,
      });
    });

    it('should show the CTA after the specified delay for dismissible contentType', async () => {
      autoPromptConfig = new AutoPromptConfig({displayDelaySeconds: 99});
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        autoPromptConfig,
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                closability: 'DISMISSIBLE',
              },
            ],
          },
        },
      });
      const setTimeoutSpy = vi
        .spyOn(win, 'setTimeout')
        .mockImplementation(() => {});

      await autoPromptManager.showAutoPrompt({});

      expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
      expect(setTimeoutSpy).toHaveBeenCalledWith(expect.anything(), 99000);
    });

    it('should show the CTA with no delay for blocking CTA', async () => {
      autoPromptConfig = new AutoPromptConfig({displayDelaySeconds: 99});
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        autoPromptConfig,
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy.mockResolvedValue(clientConfig);
      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SURVEY_INTERVENTION],
          engineId: '123',
        },
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'survey_config_id',
                type: 'TYPE_REWARDED_SURVEY',
                closability: 'BLOCKING',
              },
            ],
          },
        },
      });
      const setTimeoutSpy = vi.spyOn(win, 'setTimeout');

      await autoPromptManager.showAutoPrompt({});

      expect(setTimeoutSpy).not.toHaveBeenCalled();
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        action: 'TYPE_REWARDED_SURVEY',
        configurationId: 'survey_config_id',
        preference: undefined,
        autoPromptType: undefined,
        isClosable: false,
        calledManually: false,
        shouldRenderPreview: false,
        onAlternateAction: undefined,
      });
    });

    it(`should set isInDevMode_ to false`, async () => {
      await autoPromptManager.showAutoPrompt({});

      expect(autoPromptManager.isInDevMode_).toBe(false);
    });

    describe('when reader cannot purchase', () => {
      const createArticle = (intervention, closability) => ({
        audienceActions: {actions: [intervention], engineId: '123'},
        actionOrchestration: {
          interventionFunnel: {
            globalFrequencyCap: {
              duration: {seconds: funnelGlobalFrequencyCapDurationSeconds},
            },
            interventions: [
              {
                configId: intervention.configurationId,
                type: intervention.type,
                promptFrequencyCap: {
                  duration: {seconds: contributionFrequencyCapDurationSeconds},
                },
                closability,
              },
            ],
          },
        },
      });

      beforeEach(() => {
        getClientConfigSpy.mockResolvedValue(
          new ClientConfig({
            autoPromptConfig,
            uiPredicates: new UiPredicates(
              /* canDisplayAutoPrompt */ true,
              /* canDisplayButton */ false,
              /* purchaseUnavailableRegion */ true
            ),
            useUpdatedOfferFlows: true,
          })
        );
      });

      it('filters out if monetary, open content, dismissible', async () => {
        getArticleSpy.mockResolvedValue(
          createArticle(SUBSCRIPTION_INTERVENTION, 'DISMISSIBLE')
        );

        await autoPromptManager.showAutoPrompt({
          contentType: ContentType.OPEN,
        });

        expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
      });

      it('filters out if monetary, open content, non-dismissible', async () => {
        getArticleSpy.mockResolvedValue(
          createArticle(SUBSCRIPTION_INTERVENTION, 'BLOCKING')
        );

        await autoPromptManager.showAutoPrompt({
          contentType: ContentType.OPEN,
        });

        expect(subscriptionPromptFnSpy).not.toHaveBeenCalled();
      });

      it('filters out if monetary, closed content, dismissible', async () => {
        getArticleSpy.mockResolvedValue(
          createArticle(CONTRIBUTION_INTERVENTION, 'DISMISSIBLE')
        );

        await autoPromptManager.showAutoPrompt({
          contentType: ContentType.CLOSED,
        });

        expect(contributionPromptFnSpy).not.toHaveBeenCalled();
      });

      it('shows if closed content and non-dismissible', async () => {
        getArticleSpy.mockResolvedValue(
          createArticle(CONTRIBUTION_INTERVENTION, 'UNSPECIFIED')
        );

        await autoPromptManager.showAutoPrompt({
          contentType: ContentType.CLOSED,
        });

        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
      });

      it('shows if open content, non-dismissible, experiment enabled', async () => {
        const article = {
          ...createArticle(CONTRIBUTION_INTERVENTION, 'BLOCKING'),
          experimentConfig: {experimentFlags: ['bcontrib_experiment']},
        };
        getArticleSpy.mockResolvedValue(article);
        stubFrequencyCappingTimestamps();

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
      });

      it('passes configurationId if multi-instance monetary CTA experiment enabled', async () => {
        const article = {
          ...createArticle(CONTRIBUTION_INTERVENTION, 'BLOCKING'),
          experimentConfig: {
            experimentFlags: [
              'bcontrib_experiment',
              'multi_instance_monetary_cta_experiment',
            ],
          },
        };
        getArticleSpy.mockResolvedValue(article);
        stubFrequencyCappingTimestamps();

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
        expect(contributionPromptFnSpy.mock.calls[0][0].configurationId).toBe(
          'contribution_config_id'
        );
      });
    });

    describe('with frequency capping writes ONLY by configId', () => {
      beforeEach(() => {
        getArticleSpy.mockResolvedValue({
          audienceActions: {
            actions: [
              CONTRIBUTION_INTERVENTION,
              SURVEY_INTERVENTION,
              SURVEY_B_INTERVENTION,
              NEWSLETTER_INTERVENTION,
            ],
            engineId: '123',
          },
          actionOrchestration: {
            interventionFunnel: {
              globalFrequencyCap: {
                duration: {
                  seconds: funnelGlobalFrequencyCapDurationSeconds,
                },
              },
              interventions: [
                {
                  configId: 'contribution_config_id',
                  type: 'TYPE_CONTRIBUTION',
                  promptFrequencyCap: {
                    duration: {
                      seconds: contributionFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_b_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'newsletter_config_id',
                  type: 'TYPE_NEWSLETTER_SIGNUP',
                  promptFrequencyCap: {
                    duration: {
                      seconds: newsletterFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
              ],
            },
          },
        });
      });

      it('should not show a repeatable intervention due to past completion within the global frequency cap', async () => {
        getArticleSpy.mockResolvedValue({
          audienceActions: {
            actions: [
              {
                type: 'TYPE_BYO_CTA',
                configurationId: 'byocta_config_id',
                numberOfCompletions: 10,
              },
            ],
            engineId: '123',
          },
          actionOrchestration: {
            interventionFunnel: {
              globalFrequencyCap: {
                duration: {
                  seconds: 500,
                },
              },
              interventions: [
                {
                  configId: 'byocta_config_id',
                  type: 'TYPE_BYO_CTA',
                  duration: {
                    seconds: 100,
                  },
                  closability: 'DISMISSIBLE',
                  repeatability: {
                    type: 'INFINITE',
                  },
                },
              ],
            },
          },
        });
        stubFrequencyCappingTimestamps({
          'byocta_config_id': {
            completions: [CURRENT_TIME - 200],
          },
        });

        await autoPromptManager.showAutoPrompt({});

        expectFrequencyCappingTimestamps();
        expect(startSpy).not.toHaveBeenCalled();
        expect(actionFlowSpy).not.toHaveBeenCalled();
      });

      it('should show the first CTA and log an error if the timestamps parsed from localstorage is invalid', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            notImpressions: [
              CURRENT_TIME -
                10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType:
              AnalyticsEvent.EVENT_LOCAL_STORAGE_TIMESTAMPS_PARSING_ERROR,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
      });

      it('should show the first CTA if the frequency cap is not met', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            completions: [
              CURRENT_TIME -
                10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
      });

      it('should show the first CTA if the first CTA was abandoned', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                (funnelGlobalFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
      });

      it('should show the first CTA and log an error if the timestamps parsed from localstorage is invalid', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            notImpressions: [
              CURRENT_TIME -
                10 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            completions: [(CURRENT_TIME - 1) * SECOND_IN_MS],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType:
              AnalyticsEvent.EVENT_LOCAL_STORAGE_TIMESTAMPS_PARSING_ERROR,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
      });

      it('should show the first CTA if frequency cap has passed', async () => {
        const contributionTimestamps =
          CURRENT_TIME -
          (contributionFrequencyCapDurationSeconds + 1) * SECOND_IN_MS;
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [contributionTimestamps],
            completions: [contributionTimestamps],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(contributionPromptFnSpy).toHaveBeenCalledTimes(1);
      });

      it('should show the second CTA if the frequency cap for contributions is met', async () => {
        const contributionTimestamps =
          CURRENT_TIME -
          (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [contributionTimestamps],
            dismissals: [contributionTimestamps],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the second CTA if the frequency cap for contributions is met via completions', async () => {
        // Note, a contribution completion completes the funnel, but should be
        // treated the same as dismissals in terms of prompt frequency.
        const contributionTimestamps =
          CURRENT_TIME -
          (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [contributionTimestamps],
            completions: [contributionTimestamps],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the second CTA if the global frequency cap is undefined and prompt frequency cap for contributions is met', async () => {
        getArticleSpy.mockResolvedValue({
          audienceActions: {
            actions: [
              CONTRIBUTION_INTERVENTION,
              SURVEY_INTERVENTION,
              SURVEY_B_INTERVENTION,
              NEWSLETTER_INTERVENTION,
            ],
            engineId: '123',
          },
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'contribution_config_id',
                  type: 'TYPE_CONTRIBUTION',
                  promptFrequencyCap: {
                    duration: {
                      seconds: contributionFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_b_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'newsletter_config_id',
                  type: 'TYPE_NEWSLETTER_SIGNUP',
                  promptFrequencyCap: {
                    duration: {
                      seconds: newsletterFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
              ],
            },
          },
        });

        const contributionTimestamps =
          CURRENT_TIME -
          (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [contributionTimestamps],
            dismissals: [contributionTimestamps],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the second CTA if the prompt frequency cap for contributions is met, despite recent impressions for the second prompt', async () => {
        const contributionTimestamps =
          CURRENT_TIME -
          (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS;
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [contributionTimestamps],
            dismissals: [contributionTimestamps],
          },
          'survey_config_id': {
            impressions: [CURRENT_TIME - 1],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the second CTA if the frequency cap for contributions is undefined and the default anyPromptFrequencyCap is met', async () => {
        getArticleSpy.mockResolvedValue({
          audienceActions: {
            actions: [
              CONTRIBUTION_INTERVENTION,
              SURVEY_INTERVENTION,
              SURVEY_B_INTERVENTION,
              NEWSLETTER_INTERVENTION,
            ],
            engineId: '123',
          },
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'contribution_config_id',
                  type: 'TYPE_CONTRIBUTION',
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_b_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'newsletter_config_id',
                  type: 'TYPE_NEWSLETTER_SIGNUP',
                  promptFrequencyCap: {
                    duration: {
                      seconds: newsletterFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
              ],
            },
          },
        });
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                2 * globalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CONFIG_NOT_FOUND,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the second CTA if the second prompt frequency has passed', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
          'survey_config_id': {
            impressions: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the newsletter CTA if the frequency cap for contributions is met and survey analytics is not configured', async () => {
        setWinWithAnalytics({
          setupGtag: false,
          setupGa: false,
          setupGtm: false,
        });
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                2 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_NEWSLETTER_SIGNUP',
          configurationId: 'newsletter_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the third CTA if the frequency caps for contribution and first survey are met', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
          'survey_config_id': {
            impressions: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_b_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the third CTA if the frequency caps for contributions and surveys are undefined and the default anyPromptFrequencyCap is met', async () => {
        autoPromptConfig = new AutoPromptConfig({
          globalFrequencyCapDurationSeconds,
          anyPromptFrequencyCapDurationSeconds,
        });
        const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
        const clientConfig = new ClientConfig({
          autoPromptConfig,
          uiPredicates,
          useUpdatedOfferFlows: true,
        });
        getClientConfigSpy.mockResolvedValue(clientConfig);
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
          'survey_config_id': {
            impressions: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_b_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should show the third CTA if the third prompt frequency has passed', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (contributionFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
          'survey_config_id': {
            impressions: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
          'survey_b_config_id': {
            impressions: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (surveyFrequencyCapDurationSeconds + 1) * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
          action: 'TYPE_REWARDED_SURVEY',
          configurationId: 'survey_b_config_id',
          preference: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
          isClosable: true,
          calledManually: false,
          shouldRenderPreview: false,
          onAlternateAction: expect.any(Function),
        });
      });

      it('should not show any CTA if the global frequency cap is met', async () => {
        stubFrequencyCappingTimestamps({
          'rewarded_ad_config_id': {
            impressions: [CURRENT_TIME],
            completions: [CURRENT_TIME],
          },
        });

        await autoPromptManager.showAutoPrompt({contentType: ContentType.OPEN});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_GLOBAL_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(contributionPromptFnSpy).not.toHaveBeenCalled();
        expect(startSpy).not.toHaveBeenCalled();
        expect(actionFlowSpy).not.toHaveBeenCalled();
      });

      it('should not show any CTA if the global frequency cap is met via nanos', async () => {
        getArticleSpy.mockResolvedValue({
          audienceActions: {
            actions: [
              CONTRIBUTION_INTERVENTION,
              SURVEY_INTERVENTION,
              SURVEY_B_INTERVENTION,
              NEWSLETTER_INTERVENTION,
            ],
            engineId: '123',
          },
          actionOrchestration: {
            interventionFunnel: {
              globalFrequencyCap: {
                duration: {
                  nanos:
                    funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_NANO,
                },
              },
              interventions: [
                {
                  configId: 'contribution_config_id',
                  type: 'TYPE_CONTRIBUTION',
                  promptFrequencyCap: {
                    duration: {
                      seconds: contributionFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_b_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  promptFrequencyCap: {
                    duration: {
                      seconds: surveyFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'newsletter_config_id',
                  type: 'TYPE_NEWSLETTER_SIGNUP',
                  promptFrequencyCap: {
                    duration: {
                      seconds: newsletterFrequencyCapDurationSeconds,
                    },
                  },
                  closability: 'DISMISSIBLE',
                },
              ],
            },
          },
        });
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                0.5 * funnelGlobalFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_GLOBAL_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(contributionPromptFnSpy).not.toHaveBeenCalled();
        expect(startSpy).not.toHaveBeenCalled();
        expect(actionFlowSpy).not.toHaveBeenCalled();
      });

      it('should not show any CTA if the frequency cap is met for all CTAs (but global cap is not)', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
          'survey_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
          'survey_b_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
          'newsletter_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(contributionPromptFnSpy).not.toHaveBeenCalled();
        expect(startSpy).not.toHaveBeenCalled();
        expect(actionFlowSpy).not.toHaveBeenCalled();
      });

      it('should not show any CTA if the frequency cap is met for all CTAs via completions (but global cap is not)', async () => {
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            completions: [
              CURRENT_TIME -
                0.5 * contributionFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
          'survey_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            completions: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
          'survey_b_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            completions: [
              CURRENT_TIME -
                0.5 * surveyFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
          'newsletter_config_id': {
            impressions: [
              CURRENT_TIME -
                0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
            completions: [
              CURRENT_TIME -
                0.5 * newsletterFrequencyCapDurationSeconds * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(contributionPromptFnSpy).not.toHaveBeenCalled();
        expect(startSpy).not.toHaveBeenCalled();
        expect(actionFlowSpy).not.toHaveBeenCalled();
      });

      it('should not show any CTA if the frequency cap is undefined for all CTAs and the default anyPromptFrequencyCap is met (but global cap is not)', async () => {
        getArticleSpy.mockResolvedValue({
          audienceActions: {
            actions: [
              CONTRIBUTION_INTERVENTION,
              SURVEY_INTERVENTION,
              SURVEY_B_INTERVENTION,
              NEWSLETTER_INTERVENTION,
            ],
            engineId: '123',
          },
          actionOrchestration: {
            interventionFunnel: {
              globalFrequencyCap: {
                duration: {
                  seconds: funnelGlobalFrequencyCapDurationSeconds,
                },
              },
              interventions: [
                {
                  configId: 'contribution_config_id',
                  type: 'TYPE_CONTRIBUTION',
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'survey_b_config_id',
                  type: 'TYPE_REWARDED_SURVEY',
                  closability: 'DISMISSIBLE',
                },
                {
                  configId: 'newsletter_config_id',
                  type: 'TYPE_NEWSLETTER_SIGNUP',
                  closability: 'DISMISSIBLE',
                },
              ],
            },
          },
        });
        stubFrequencyCappingTimestamps({
          'contribution_config_id': {
            impressions: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
          'survey_config_id': {
            impressions: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
          'survey_b_config_id': {
            impressions: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
          'newsletter_config_id': {
            impressions: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
            dismissals: [
              CURRENT_TIME -
                (anyPromptFrequencyCapDurationSeconds - 1) * SECOND_IN_MS,
            ],
          },
        });

        await autoPromptManager.showAutoPrompt({});

        expectFrequencyCappingTimestamps();
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_PROMPT_FREQUENCY_CAP_MET,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            additionalParameters: null,
            timestamp: expect.any(Number),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(contributionPromptFnSpy).not.toHaveBeenCalled();
        expect(startSpy).not.toHaveBeenCalled();
        expect(actionFlowSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('Helper Functions', () => {
    it('Orchestration is not eligible when action is not eligible', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {configId: 'not_eligible_id'},
        new Set(),
        new Map()
      );

      expect(isEligible).toBe(false);
    });

    it('Repeatable Orchestration with unspecified repeatability is not eligible with completion', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {
          configId: 'action_id',
          type: 'TYPE_REWARDED_AD',
          repeatability: {type: 'UNSPECIFIED'},
        },
        new Set(['action_id']),
        new Map([['action_id', 1]])
      );

      expect(isEligible).toBe(false);
    });

    it('Repeatable Orchestration with finite repeatability is not eligible with completions above the limit', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {
          configId: 'action_id',
          type: 'TYPE_REWARDED_AD',
          repeatability: {type: 'FINITE', count: 5},
        },
        new Set(['action_id']),
        new Map([['action_id', 5]])
      );

      expect(isEligible).toBe(false);
    });

    it('Repeatable Orchestration with finite repeatability is eligible with completions below the limit', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {
          configId: 'action_id',
          type: 'TYPE_REWARDED_AD',
          repeatability: {type: 'FINITE', count: 5},
        },
        new Set(['action_id']),
        new Map([['action_id', 2]])
      );

      expect(isEligible).toBe(true);
    });

    it('Orchestration with finite eligibility defaults to 1 eligible completion', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {
          configId: 'action_id',
          type: 'TYPE_REWARDED_AD',
          repeatability: {type: 'FINITE'},
        },
        new Set(['action_id']),
        new Map([['action_id', 1]])
      );

      expect(isEligible).toBe(false);
    });

    it('Repeatable Orchestration with infinite repeatability is eligible with completions', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {
          configId: 'action_id',
          type: 'TYPE_REWARDED_AD',
          repeatability: {type: 'INFINITE'},
        },
        new Set(['action_id']),
        new Map([['action_id', 1]])
      );

      expect(isEligible).toBe(true);
    });

    it('Orchestration with unspecified repeatability is not eligible with completions', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {
          configId: 'action_id',
          type: 'TYPE_REWARDED_AD',
        },
        new Set(['action_id']),
        new Map([['action_id', 1]])
      );

      expect(isEligible).toBe(false);
    });

    it('checkOrchestrationEligibility_ should log an error if completion count is missing for a repeatable action', async () => {
      const isEligible = autoPromptManager.checkOrchestrationEligibility_(
        {
          configId: 'action_id',
          type: 'TYPE_REWARDED_AD',
          repeatability: {type: 'FINITE', count: 1},
        },
        new Set(['action_id']),
        new Map()
      );

      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType:
            AnalyticsEvent.EVENT_COMPLETION_COUNT_FOR_REPEATABLE_ACTION_MISSING_ERROR,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          timestamp: expect.any(Number),
          configurationId: null,
        },
        undefined,
        undefined
      );

      expect(isEligible).toBe(true);
    });
  });

  function setWinWithAnalytics({
    setupGtag = true,
    setupGa = true,
    setupGtm = true,
  }) {
    const winWithAnalytics = Object.assign({}, win);
    if (!setupGtag) {
      delete winWithAnalytics.gtag;
    }
    if (!setupGa) {
      delete winWithAnalytics.ga;
    }
    if (!setupGtm) {
      delete winWithAnalytics.dataLayer;
    }
    autoPromptManager.deps_.win.mockRestore();
    vi.spyOn(autoPromptManager.deps_, 'win').mockReturnValue(winWithAnalytics);
  }

  function serializeTimestamps(timestamps) {
    return JSON.stringify(
      Object.entries(timestamps).reduce((acc, [key, values]) => {
        return {
          ...acc,
          [key]: {
            impressions: [],
            dismissals: [],
            completions: [],
            ...values,
          },
        };
      }, {})
    );
  }

  function stubFrequencyCappingTimestamps(...storedTimestampsList) {
    const queue = (
      storedTimestampsList.length > 0 ? storedTimestampsList : [{}]
    ).map((timestamps) =>
      timestamps ? serializeTimestamps(timestamps) : timestamps
    );
    storageGetSpy.mockImplementation((key, useLocalStorage) => {
      if (key === StorageKeys.TIMESTAMPS && useLocalStorage === true) {
        return Promise.resolve(queue.length > 1 ? queue.shift() : queue[0]);
      }
      return Promise.resolve(null);
    });
  }

  function expectFrequencyCappingTimestamps(expectedSet = undefined) {
    const timestampGetCalls = storageGetSpy.mock.calls.filter(
      (args) =>
        args.length === 2 &&
        args[0] === StorageKeys.TIMESTAMPS &&
        args[1] === true
    );
    expect(timestampGetCalls).toHaveLength(1);
    expect(
      storageGetSpy.mock.calls.every(
        (args) =>
          args.length === 2 &&
          ((args[0] === StorageKeys.TIMESTAMPS && args[1] === true) ||
            (args[0] === StorageKeys.READER_VISIT_LOGGED && args[1] === false))
      )
    ).toBe(true);

    const timestampSetCalls = storageSetSpy.mock.calls.filter(
      (args) =>
        args.length === 3 &&
        args[0] === StorageKeys.TIMESTAMPS &&
        args[2] === true
    );
    expect(
      storageSetSpy.mock.calls.every(
        (args) =>
          args.length === 3 &&
          ((args[0] === StorageKeys.TIMESTAMPS && args[2] === true) ||
            (args[0] === StorageKeys.READER_VISIT_LOGGED &&
              args[1] === '1' &&
              args[2] === false))
      )
    ).toBe(true);

    if (expectedSet !== undefined) {
      expect(timestampSetCalls).toEqual([
        [StorageKeys.TIMESTAMPS, serializeTimestamps(expectedSet), true],
      ]);
    } else {
      expect(timestampSetCalls).toHaveLength(0);
    }
  }
});
