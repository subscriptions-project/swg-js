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

import * as entitlementsManager from './entitlements-manager';
import {AbbrvOfferFlow, OffersFlow, SubscribeOptionFlow} from './offers-flow';
import {ActivityPorts} from '../components/activities';
import {
  ActivityResult,
  ActivityResultCode,
} from 'web-activities/activity-ports';
import {AnalyticsEvent, EventOriginator} from '../proto/api_messages';
import {
  AnalyticsMode,
  ProductType,
  ReplaceSkuProrationMode,
  ShowcaseEvent,
} from '../api/subscriptions';
import {AnalyticsService} from './analytics-service';
import {ArticleExperimentFlags} from './experiment-flags';
import {ClientConfigManager} from './client-config-manager';
import {ClientEventManager} from './client-event-manager';
import {
  ConfiguredRuntime,
  Runtime,
  getRuntime,
  installRuntime,
} from './runtime';
import {ContributionsFlow} from './contributions-flow';
import {DeferredAccountFlow} from './deferred-account-flow';
import {DialogManager} from '../components/dialog-manager';
import {Entitlement, Entitlements} from '../api/entitlements';
import {Event} from '../api/logger-api';
import {GisInteropManager} from './gis/gis-interop-manager';
import {GlobalDoc} from '../model/doc';
import {JsError} from './jserror';
import {
  LinkCompleteFlow,
  LinkSaveFlow,
  LinkbackFlow,
} from './link-accounts-flow';
import {Logger} from './logger';
import {LoginNotificationApi} from './login-notification-api';
import {LoginPromptApi} from './login-prompt-api';
import {PageConfig} from '../model/page-config';
import {PageConfigResolver} from '../model/page-config-resolver';
import {PayClient} from './pay-client';
import {PayStartFlow} from './pay-flow';
import {SubscribeResponse} from '../api/subscribe-response';
import {SubscriptionLinkingFlow} from './subscription-linking-flow';
import {WaitForSubscriptionLookupApi} from './wait-for-subscription-lookup-api';
import {XhrFetcher} from './fetcher';
import {analyticsEventToGoogleAnalyticsEvent} from './event-type-mapping';
import {createElement} from '../utils/dom';
import {isExperimentOn, setExperimentsStringForTesting} from './experiments';
import {parseUrl} from '../utils/url';
import {tick} from '../../test/tick';

vi.mock('./entitlements-manager', {spy: true});

describes.realWin('installRuntime', (env) => {
  let win;

  beforeEach(() => {
    // Mock console.warn method.
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});

    win = env.win;
  });

  function dep(callback) {
    (win.SWG = win.SWG || []).push(callback);
  }

  it('chains and executes dependencies in order', async () => {
    // Before runtime is installed.
    let progress = '';
    dep(() => {
      progress += '1';
    });
    dep(() => {
      progress += '2';
    });
    expect(progress).toBe('');

    // Install runtime and schedule few more dependencies.
    installRuntime(win);
    dep(() => {
      progress += '3';
    });
    dep(() => {
      progress += '4';
    });
    await tick();
    expect(progress).toBe('1234');

    // Few more.
    dep(() => {
      progress += '5';
    });
    dep(() => {
      progress += '6';
    });
    await tick();
    expect(progress).toBe('123456');
  });

  it('reuses the same runtime on multiple runs', () => {
    installRuntime(win);
    const runtime1 = getRuntime();
    installRuntime(win);
    expect(getRuntime()).toBe(runtime1);
  });

  it('catches rejected startSubscriptionsFlowIfNeeded on install', async () => {
    vi.spyOn(
      Runtime.prototype,
      'startSubscriptionsFlowIfNeeded'
    ).mockReturnValue(Promise.reject(new Error('no config')));
    installRuntime(win);
    await tick();
  });

  it('handles recursive calls after installation', async () => {
    installRuntime(win);

    let progress = '';
    dep(() => {
      progress += '1';
      dep(() => {
        progress += '2';
        dep(() => {
          progress += '3';
        });
      });
    });

    await tick(2);
    expect(progress).toBe('123');
  });

  it('handles recursive calls before installation', async () => {
    let progress = '';
    dep(() => {
      progress += '1';
      dep(() => {
        progress += '2';
        dep(() => {
          progress += '3';
        });
      });
    });

    installRuntime(win);

    await tick(2);
    expect(progress).toBe('123');
  });

  it('RuntimeReadyEvent logged from callWhenRuntimeIsReady', async () => {
    // Sending RuntimeReadyEvent is blocked until runtime has been configured.
    const config = new PageConfig('pub1', true);
    const configPromise = Promise.resolve(config);
    const resolveStub = vi
      .spyOn(PageConfigResolver.prototype, 'resolveConfig')
      .mockImplementation(() => configPromise);
    let progress = '';
    dep(() => {
      progress += '1';
    });

    installRuntime(win);

    await tick();
    expect(resolveStub).toHaveBeenCalledTimes(1);
    expect(progress).toBe('1');
  });

  it('exposes deprecated no-op getPropensityModule on public runtime', async () => {
    installRuntime(win);
    let subscriptions;
    dep((api) => {
      subscriptions = api;
    });
    await tick();

    const propensity = await subscriptions.getPropensityModule();
    expect(self.console.warn).toHaveBeenCalledWith(
      '[swg.js:getPropensityModule]: This method has been deprecated and is a no-op.'
    );
    expect(() => propensity.sendSubscriptionState('unknown')).not.toThrow();
    expect(() =>
      propensity.sendEvent({name: 'ad_shown', active: false})
    ).not.toThrow();
    await expect(propensity.getPropensity()).resolves.toEqual({
      header: {ok: false},
      body: {error: 'Deprecated'},
    });
  });
});

describes.realWin('Runtime', (env) => {
  let win;
  let runtime;
  let loggedEvents = [];

  beforeEach(() => {
    win = env.win;
    runtime = new Runtime(win);
    loggedEvents = [];
    vi.spyOn(ClientEventManager.prototype, 'logEvent').mockImplementation(
      (event) => loggedEvents.push(event)
    );
  });

  describe('startSubscriptionsFlowIfNeeded', () => {
    let startStub;

    beforeEach(() => {
      startStub = vi.spyOn(runtime, 'start').mockImplementation(() => {});
    });

    it('should default to auto and start', () => {
      runtime.startSubscriptionsFlowIfNeeded();
      expect(startStub).toHaveBeenCalledTimes(1);
    });

    it('should not start when manual', () => {
      const doc = win.document;
      doc.head.appendChild(
        createElement(doc, 'meta', {
          name: 'subscriptions-control',
          content: 'manual',
        })
      );
      runtime.startSubscriptionsFlowIfNeeded();
      expect(startStub).not.toHaveBeenCalled();
    });

    it('should start when auto', () => {
      const doc = win.document;
      doc.head.appendChild(
        createElement(doc, 'meta', {
          name: 'subscriptions-control',
          content: 'auto',
        })
      );
      runtime.startSubscriptionsFlowIfNeeded();
      expect(startStub).toHaveBeenCalledTimes(1);
    });
  });

  describe('initialization', () => {
    let config;
    let configPromise;
    let resolveStub;

    beforeEach(() => {
      config = new PageConfig('pub1', true);
      configPromise = Promise.resolve(config);
      resolveStub = vi
        .spyOn(PageConfigResolver.prototype, 'resolveConfig')
        .mockImplementation(() => configPromise);
    });

    it('should initialize correctly with config lookup', async () => {
      const p = runtime.configured_(true);
      expect(resolveStub).toHaveBeenCalledTimes(1);

      const cr = await p;
      expect(resolveStub).toHaveBeenCalledTimes(1);
      expect(cr.pageConfig()).toBe(config);
    });

    it('should initialize correctly with direct config, unlocked', async () => {
      runtime.init('pub2');

      const cr = await runtime.configured_(true);
      expect(resolveStub).not.toHaveBeenCalled();
      expect(cr.pageConfig()).not.toBe(config);
      expect(cr.pageConfig().getPublicationId()).toBe('pub2');
      expect(cr.pageConfig().isLocked()).toBe(false);
    });

    it('should allow `configured_(false)` calls to resolve', async () => {
      runtime.init('pub3');

      // This should resolve.
      await runtime.configured_(false);
    });

    it('should not force initialization without commit', () => {
      runtime.configured_(false);
      expect(resolveStub).not.toHaveBeenCalled();
    });

    it('should initialize only once', () => {
      runtime.configured_(true);
      runtime.configured_(true);
      expect(resolveStub).toHaveBeenCalledTimes(1);
      expect(() => {
        runtime.init('pub2');
      }).toThrow(/already configured/);
    });

    it('should log init error to server', async () => {
      const configuredRuntime = await runtime.configured_(true);
      const errorSpy = vi
        .spyOn(configuredRuntime.jserror(), 'error')
        .mockImplementation(() => {});
      expect(() => {
        runtime.init('pub2');
      }).toThrow(/already configured/);
      await runtime.configured_(false);
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it('should fail when config lookup fails', async () => {
      configPromise = Promise.reject('config broken');

      await expect(runtime.configured_(true)).rejects.toMatch(/config broken/);
    });

    it('should propagate construction config', async () => {
      vi.spyOn(ConfiguredRuntime.prototype, 'configure').mockImplementation(
        () => {}
      );
      runtime.configure({windowOpenMode: 'redirect'});
      runtime.init('pub2');

      const cr = await runtime.configured_(true);
      expect(cr.config().windowOpenMode).toBe('redirect');
    });

    it('should return a working logger', async () => {
      const logger = await runtime.getLogger();
      logger.sendEvent({
        name: Event.IMPRESSION_PAYWALL,
        active: null,
        data: null,
      });
      expect(loggedEvents.length).toBe(2);
      const payEvent =
        loggedEvents[0].eventType === AnalyticsEvent.IMPRESSION_PAYWALL
          ? loggedEvents[0]
          : loggedEvents[1];
      const startEvent =
        loggedEvents[0].eventType === AnalyticsEvent.IMPRESSION_PAGE_LOAD
          ? loggedEvents[0]
          : loggedEvents[1];
      expect(payEvent).toEqual({
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.PUBLISHER_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });
      expect(startEvent).toEqual({
        eventType: AnalyticsEvent.IMPRESSION_PAGE_LOAD,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: false,
        additionalParameters: null,
        configurationId: null,
      });
      expect(logger).toBeInstanceOf(Logger);
    });

    it('sets up analytics', async () => {
      runtime.init('pub2');
      const configuredRuntime = await runtime.configured_(true);
      const analytics = configuredRuntime.analytics();
      expect(analytics.readyForLogging_).toBe(true);
    });

    it('should return GisInteropManager by default', async () => {
      runtime.init('pub2');
      const configuredRuntime = await runtime.configured_(true);
      expect(configuredRuntime.gisInteropManager()).toBeInstanceOf(
        GisInteropManager
      );
    });

    it('sets paySwgVersion from config', async () => {
      runtime.configure({paySwgVersion: '123'});
      runtime.init('pub2');
      const configuredRuntime = await runtime.configured_(true);
      const clientConfig = await configuredRuntime
        .clientConfigManager()
        .getClientConfig();
      expect(clientConfig.paySwgVersion).toBe('123');
    });

    it('should set ClientOptions based on root element language', async () => {
      win.document.documentElement.lang = 'pt-br';

      runtime.init('pub2');
      const configuredRuntime = await runtime.configured_(true);
      const lang = await configuredRuntime.clientConfigManager().getLanguage();

      expect(lang).toBe('pt-br');
    });
  });

  describe('configured', () => {
    let config;
    let configureStub;
    let configuredRuntime;

    beforeEach(() => {
      config = new PageConfig('pub1');
      configuredRuntime = new ConfiguredRuntime(new GlobalDoc(win), config);
      configureStub = vi
        .spyOn(runtime, 'configured_')
        .mockImplementation(() => Promise.resolve(configuredRuntime));
    });

    it('should delegate "configure"', async () => {
      const configureSpy = vi
        .spyOn(configuredRuntime, 'configure')
        .mockResolvedValue(11);

      const v = await runtime.configure();
      expect(v).toBe(11); // Ensure that the result is propagated back.
      expect(configureSpy).toHaveBeenCalledTimes(1);
    });

    it('should delegate "start"', async () => {
      const startSpy = vi
        .spyOn(configuredRuntime, 'start')
        .mockImplementation(() => {});

      await runtime.start();
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(startSpy).toHaveBeenCalledTimes(1);
    });

    it('should delegate "getEntitlements"', async () => {
      const ents = {};
      const getEntitlementsSpy = vi
        .spyOn(configuredRuntime, 'getEntitlements')
        .mockResolvedValue(ents);

      const value = await runtime.getEntitlements();
      expect(value).toBe(ents);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    });

    it('should delegate "getEntitlements" with params', async () => {
      const ents = {};
      const params = {publisherProvidedId: 'ppid'};
      const getEntitlementsSpy = vi
        .spyOn(configuredRuntime, 'getEntitlements')
        .mockResolvedValue(ents);

      const value = await runtime.getEntitlements(params);
      expect(value).toBe(ents);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledWith(params);
    });

    it('should delegate "reset"', async () => {
      const resetSpy = vi
        .spyOn(configuredRuntime, 'reset')
        .mockImplementation(() => {});

      await runtime.reset();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(resetSpy).toHaveBeenCalledTimes(1);
    });

    it('should delegate "clear"', async () => {
      const clearSpy = vi
        .spyOn(configuredRuntime, 'clear')
        .mockImplementation(() => {});

      await runtime.clear();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });

    it('should delegate "getOffers"', async () => {
      const getOffersSpy = vi
        .spyOn(configuredRuntime, 'getOffers')
        .mockImplementation(() => {});

      await runtime.getOffers();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(getOffersSpy).toHaveBeenCalledTimes(1);
      expect(getOffersSpy).toHaveBeenCalledWith(undefined);
    });

    it('should delegate "getOffers" with options', async () => {
      const opts = {productId: 'abc'};
      const getOffersSpy = vi
        .spyOn(configuredRuntime, 'getOffers')
        .mockImplementation(() => {});

      await runtime.getOffers(opts);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(getOffersSpy).toHaveBeenCalledTimes(1);
      expect(getOffersSpy).toHaveBeenCalledWith(opts);
    });

    it('should delegate "showOffers"', async () => {
      const showOffersSpy = vi
        .spyOn(configuredRuntime, 'showOffers')
        .mockImplementation(() => {});

      await runtime.showOffers();
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith(undefined);
    });

    it('should delegate "showOffers" with options', async () => {
      const options = {list: 'other'};
      const showOffersSpy = vi
        .spyOn(configuredRuntime, 'showOffers')
        .mockImplementation(() => {});

      await runtime.showOffers(options);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith(options);
    });

    it('should delegate "showUpdateOffers"', async () => {
      const showUpdateOffersSpy = vi
        .spyOn(configuredRuntime, 'showUpdateOffers')
        .mockImplementation(() => {});

      await runtime.showUpdateOffers();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showUpdateOffersSpy).toHaveBeenCalledTimes(1);
      expect(showUpdateOffersSpy).toHaveBeenCalledWith(undefined);
    });

    it('should delegate "showUpdateOffers" with options', async () => {
      const options = {list: 'other'};
      const showUpdateOffersSpy = vi
        .spyOn(configuredRuntime, 'showUpdateOffers')
        .mockImplementation(() => {});

      await runtime.showUpdateOffers(options);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showUpdateOffersSpy).toHaveBeenCalledTimes(1);
      expect(showUpdateOffersSpy).toHaveBeenCalledWith(options);
    });

    it('should delegate "showSubscribeOption"', async () => {
      const showSubscribeOptionSpy = vi
        .spyOn(configuredRuntime, 'showSubscribeOption')
        .mockImplementation(() => {});

      await runtime.showSubscribeOption();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showSubscribeOptionSpy).toHaveBeenCalledTimes(1);
      expect(showSubscribeOptionSpy).toHaveBeenCalledWith(undefined);
    });

    it('should delegate "showSubscribeOption" with options', async () => {
      const options = {list: 'other'};
      const showSubscribeOptionSpy = vi
        .spyOn(configuredRuntime, 'showSubscribeOption')
        .mockImplementation(() => {});

      await runtime.showSubscribeOption(options);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showSubscribeOptionSpy).toHaveBeenCalledTimes(1);
      expect(showSubscribeOptionSpy).toHaveBeenCalledWith(options);
    });

    it('should delegate "showAbbrvOffer"', async () => {
      const showAbbrvOfferSpy = vi
        .spyOn(configuredRuntime, 'showAbbrvOffer')
        .mockImplementation(() => {});

      await runtime.showAbbrvOffer();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showAbbrvOfferSpy).toHaveBeenCalledTimes(1);
      expect(showAbbrvOfferSpy).toHaveBeenCalledWith(undefined);
    });

    it('should delegate "showAbbrvOffer" with options', async () => {
      const options = {list: 'other'};
      const showAbbrvOfferSpy = vi
        .spyOn(configuredRuntime, 'showAbbrvOffer')
        .mockImplementation(() => {});

      await runtime.showAbbrvOffer(options);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showAbbrvOfferSpy).toHaveBeenCalledTimes(1);
      expect(showAbbrvOfferSpy).toHaveBeenCalledWith(options);
    });

    it('should delegate "showContributionOptions"', async () => {
      const showContributionOptionsSpy = vi
        .spyOn(configuredRuntime, 'showContributionOptions')
        .mockImplementation(() => {});

      await runtime.showContributionOptions();
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showContributionOptionsSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledWith(undefined);
    });

    it('should delegate "subscribe"', async () => {
      const subscribeSpy = vi
        .spyOn(configuredRuntime, 'subscribe')
        .mockImplementation(() => {});

      await runtime.subscribe('sku1');
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(subscribeSpy).toHaveBeenCalledTimes(1);
      expect(subscribeSpy).toHaveBeenCalledWith('sku1');
    });

    it('should delegate "conferTimeBoundPass"', async () => {
      const conferTimeBoundPassSpy = vi
        .spyOn(configuredRuntime, 'conferTimeBoundPass')
        .mockImplementation(() => {});

      await runtime.conferTimeBoundPass('sku1');
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(conferTimeBoundPassSpy).toHaveBeenCalledTimes(1);
      expect(conferTimeBoundPassSpy).toHaveBeenCalledWith('sku1');
    });

    it('should delegate "updateSubscription"', async () => {
      const updateSubscriptionSpy = vi
        .spyOn(configuredRuntime, 'updateSubscription')
        .mockImplementation(() => {});

      await runtime.updateSubscription({skuId: 'sku1', oldSku: 'sku2'});
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(updateSubscriptionSpy).toHaveBeenCalledTimes(1);
      expect(updateSubscriptionSpy).toHaveBeenCalledWith({
        skuId: 'sku1',
        oldSku: 'sku2',
      });
    });

    it('should delegate "setOnContributionResponse"', async () => {
      const callback = vi.fn();
      const setOnContributionResponseSpy = vi
        .spyOn(configuredRuntime, 'setOnContributionResponse')
        .mockImplementation(() => {});

      await runtime.setOnContributionResponse(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnContributionResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnContributionResponseSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnPaymentResponse"', async () => {
      const request = {};
      const setOnPaymentResponseSpy = vi
        .spyOn(configuredRuntime, 'setOnPaymentResponse')
        .mockImplementation(() => {});

      await runtime.setOnPaymentResponse(request);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnPaymentResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnPaymentResponseSpy).toHaveBeenCalledWith(request);
    });

    it('should delegate "contribute"', async () => {
      const request = {};
      const contributeSpy = vi
        .spyOn(configuredRuntime, 'contribute')
        .mockImplementation(() => {});

      await runtime.contribute(request);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(contributeSpy).toHaveBeenCalledTimes(1);
      expect(contributeSpy).toHaveBeenCalledWith(request);
    });

    it('should delegate "linkAccount"', async () => {
      const params = {};
      const linkAccountSpy = vi
        .spyOn(configuredRuntime, 'linkAccount')
        .mockImplementation(() => {});

      await runtime.linkAccount(params);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(linkAccountSpy).toHaveBeenCalledTimes(1);
      expect(linkAccountSpy).toHaveBeenCalledWith(params);
    });

    it('should delegate "showLoginNotification"', async () => {
      const showLoginNotificationSpy = vi
        .spyOn(configuredRuntime, 'showLoginNotification')
        .mockImplementation(() => {});

      await runtime.showLoginNotification();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(showLoginNotificationSpy).toHaveBeenCalledTimes(1);
      expect(showLoginNotificationSpy).toHaveBeenCalledWith();
    });

    it('should delegate "attachSmartButton"', async () => {
      const args = [{}, {}, () => {}];
      const attachSmartButtonSpy = vi
        .spyOn(configuredRuntime, 'attachSmartButton')
        .mockImplementation(() => {});

      await runtime.attachSmartButton(...args);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(attachSmartButtonSpy).toHaveBeenCalledTimes(1);
      expect(attachSmartButtonSpy).toHaveBeenCalledWith(...args);
    });

    it('should delegate "getEventManager"', async () => {
      const getEventManagerSpy = vi
        .spyOn(configuredRuntime, 'getEventManager')
        .mockImplementation(() => {});

      await runtime.getEventManager();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(getEventManagerSpy).toHaveBeenCalledTimes(1);
      expect(getEventManagerSpy).toHaveBeenCalledWith();
    });

    it('should delegate "completeDeferredAccountCreation"', async () => {
      const request = {entitlements: 'ents'};
      const response = {};
      const completeDeferredAccountCreationSpy = vi
        .spyOn(configuredRuntime, 'completeDeferredAccountCreation')
        .mockResolvedValue(response);

      const result = await runtime.completeDeferredAccountCreation(request);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(completeDeferredAccountCreationSpy).toHaveBeenCalledTimes(1);
      expect(completeDeferredAccountCreationSpy).toHaveBeenCalledWith(request);
      expect(result).toBe(response);
    });

    it('should delegate "setOnEntitlementsResponse"', async () => {
      const callback = () => {};
      const setOnEntitlementsResponseSpy = vi
        .spyOn(configuredRuntime, 'setOnEntitlementsResponse')
        .mockImplementation(() => {});

      await runtime.setOnEntitlementsResponse(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnEntitlementsResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnEntitlementsResponseSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnNativeSubscribeRequest"', async () => {
      const callback = () => {};
      const setOnNativeSubscribeRequestSpy = vi
        .spyOn(configuredRuntime, 'setOnNativeSubscribeRequest')
        .mockImplementation(() => {});

      await runtime.setOnNativeSubscribeRequest(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnNativeSubscribeRequestSpy).toHaveBeenCalledTimes(1);
      expect(setOnNativeSubscribeRequestSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnSubscribeResponse"', async () => {
      const callback = () => {};
      const setOnSubscribeResponseSpy = vi
        .spyOn(configuredRuntime, 'setOnSubscribeResponse')
        .mockImplementation(() => {});

      await runtime.setOnSubscribeResponse(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnSubscribeResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnSubscribeResponseSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnLoginRequest"', async () => {
      const callback = () => {};
      const setOnLoginRequestSpy = vi
        .spyOn(configuredRuntime, 'setOnLoginRequest')
        .mockImplementation(() => {});

      await runtime.setOnLoginRequest(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnLoginRequestSpy).toHaveBeenCalledTimes(1);
      expect(setOnLoginRequestSpy).toHaveBeenCalledWith(callback);
    });

    it('should trigger "triggerLoginRequest"', async () => {
      const request = {linkRequested: false};
      const triggerLoginRequestSpy = vi
        .spyOn(configuredRuntime, 'triggerLoginRequest')
        .mockImplementation(() => {});

      await runtime.triggerLoginRequest(request);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(triggerLoginRequestSpy).toHaveBeenCalledTimes(1);
      expect(triggerLoginRequestSpy).toHaveBeenCalledWith(request);
    });

    it('should delegate "setOnLinkComplete"', async () => {
      const callback = () => {};
      const setOnLinkCompleteSpy = vi
        .spyOn(configuredRuntime, 'setOnLinkComplete')
        .mockImplementation(() => {});

      await runtime.setOnLinkComplete(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnLinkCompleteSpy).toHaveBeenCalledTimes(1);
      expect(setOnLinkCompleteSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnFlowStarted"', async () => {
      const callback = () => {};
      const setOnFlowStartedSpy = vi
        .spyOn(configuredRuntime, 'setOnFlowStarted')
        .mockImplementation(() => {});

      await runtime.setOnFlowStarted(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(setOnFlowStartedSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnFlowCanceled"', async () => {
      const callback = () => {};
      const setOnFlowCanceledSpy = vi
        .spyOn(configuredRuntime, 'setOnFlowCanceled')
        .mockImplementation(() => {});

      await runtime.setOnFlowCanceled(callback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(false);
      expect(setOnFlowCanceledSpy).toHaveBeenCalledTimes(1);
      expect(setOnFlowCanceledSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "saveSubscription" with token', async () => {
      const requestCallback = () => ({token: 'test'});
      const saveSubscriptionSpy = vi
        .spyOn(configuredRuntime, 'saveSubscription')
        .mockResolvedValue(true);

      const value = await runtime.saveSubscription(requestCallback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(saveSubscriptionSpy).toHaveBeenCalledTimes(1);
      expect(saveSubscriptionSpy).toHaveBeenCalledWith(requestCallback);
      expect(value).toBe(true);
    });

    it('should delegate "saveSubscription" with authCode', async () => {
      const requestPromise = new Promise((resolve) => {
        resolve({authCode: 'testCode'});
      });
      const requestCallback = () => requestPromise;
      const saveSubscriptionSpy = vi
        .spyOn(configuredRuntime, 'saveSubscription')
        .mockResolvedValue(true);

      const value = await runtime.saveSubscription(requestCallback);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(saveSubscriptionSpy).toHaveBeenCalledTimes(1);
      expect(saveSubscriptionSpy).toHaveBeenCalledWith(requestCallback);
      expect(value).toBe(true);
    });

    it('should delegate "showLoginPrompt" and call the "start" method', async () => {
      const showLoginPromptSpy = vi
        .spyOn(configuredRuntime, 'showLoginPrompt')
        .mockResolvedValue(undefined);

      await runtime.showLoginPrompt();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(showLoginPromptSpy).toHaveBeenCalledTimes(1);
    });

    it('should directly call "createButton"', async () => {
      const options = {};
      const callback = () => {};
      const button = win.document.createElement('button');
      const stub = vi
        .spyOn(runtime.buttonApi_, 'create')
        .mockImplementation(() => button);
      const result = runtime.createButton(options, callback);
      expect(result).toBe(button);
      expect(stub).toHaveBeenCalledTimes(1);
      expect(stub).toHaveBeenCalledWith(options, callback);
    });

    it('should delegate "waitForSubscriptionLookup"', async () => {
      const waitForSubscriptionLookupSpy = vi
        .spyOn(configuredRuntime, 'waitForSubscriptionLookup')
        .mockResolvedValue(undefined);

      await runtime.waitForSubscriptionLookup();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(waitForSubscriptionLookupSpy).toHaveBeenCalledTimes(1);
    });

    it('delegates linkSubscription', async () => {
      const mockResult = {success: true};
      const linkSubscriptionSpy = vi
        .spyOn(configuredRuntime, 'linkSubscription')
        .mockResolvedValue(mockResult);

      const result = await runtime.linkSubscription({});

      expect(result).toEqual(mockResult);
      expect(linkSubscriptionSpy).toHaveBeenCalledTimes(1);
    });

    it('delegates linkSubscriptions', async () => {
      const mockResult = {success: true};
      const linkSubscriptionsSpy = vi
        .spyOn(configuredRuntime, 'linkSubscriptions')
        .mockResolvedValue(mockResult);

      const result = await runtime.linkSubscriptions({});

      expect(result).toEqual(mockResult);
      expect(linkSubscriptionsSpy).toHaveBeenCalledTimes(1);
    });

    it('delegates processGisCredential', async () => {
      const mockResponse = {credential: 'token'};
      const mockParams = {gisClientId: 'client-id'};
      const mockResult = {fromRrm: true};
      const processGisCredentialSpy = vi
        .spyOn(configuredRuntime, 'processGisCredential')
        .mockResolvedValue(mockResult);

      const result = await runtime.processGisCredential(
        mockResponse,
        mockParams
      );

      expect(result).toEqual(mockResult);
      expect(processGisCredentialSpy).toHaveBeenCalledTimes(1);
      expect(processGisCredentialSpy).toHaveBeenCalledWith(
        mockResponse,
        mockParams
      );
    });

    it('delegates getAvailableInterventions', async () => {
      const mockResult = [];
      const getAvailableInterventionsSpy = vi
        .spyOn(configuredRuntime, 'getAvailableInterventions')
        .mockResolvedValue(mockResult);

      const result = await runtime.getAvailableInterventions();

      expect(result).toEqual(mockResult);
      expect(getAvailableInterventionsSpy).toHaveBeenCalledTimes(1);
    });

    it('should directly call "attachButton"', () => {
      const options = {};
      const callback = () => {};
      const button = win.document.createElement('button');
      const stub = vi
        .spyOn(runtime.buttonApi_, 'attach')
        .mockImplementation(() => {});
      runtime.attachButton(button, options, callback);
      expect(stub).toHaveBeenCalledTimes(1);
      expect(stub).toHaveBeenCalledWith(button, options, callback);
    });

    it('should set dialog experiment', async () => {
      const experimentFlags = [
        ArticleExperimentFlags.BACKGROUND_CLICK_BEHAVIOR_EXPERIMENT,
      ];
      const article = {
        entitlements: {},
        clientConfig: {},
        experimentConfig: {experimentFlags},
      };
      vi.spyOn(
        XhrFetcher.prototype,
        'fetchCredentialedJson'
      ).mockImplementation(() => Promise.resolve(article));
      runtime = new ConfiguredRuntime(new GlobalDoc(win), config);

      await runtime.getEntitlements();

      expect(runtime.dialogManager_.enableBackgroundClickExperiment_).toBe(
        true
      );
    });

    it('should use default fetcher', async () => {
      const article = {entitlements: {}, clientConfig: {}};
      const xhrFetchStub = vi
        .spyOn(XhrFetcher.prototype, 'fetchCredentialedJson')
        .mockImplementation(() => Promise.resolve(article));
      runtime = new ConfiguredRuntime(new GlobalDoc(win), config);
      expect(() => runtime.init()).not.toThrow();
      await runtime.getEntitlements();
      expect(xhrFetchStub).toHaveBeenCalledTimes(1);
    });

    it('should override fetcher', async () => {
      const article = {entitlements: {}, clientConfig: {}};
      const otherFetcher = new XhrFetcher(env.win);
      const fetchStub = vi
        .spyOn(otherFetcher, 'fetchCredentialedJson')
        .mockImplementation(() => Promise.resolve(article));
      const xhrFetchStub = vi
        .spyOn(XhrFetcher.prototype, 'fetchCredentialedJson')
        .mockImplementation(() => {});
      runtime = new ConfiguredRuntime(new GlobalDoc(win), config, {
        fetcher: otherFetcher,
      });

      await runtime.getEntitlements();
      expect(fetchStub).toHaveBeenCalledTimes(1);
      expect(xhrFetchStub).not.toHaveBeenCalled();
    });

    it('should return deprecated no-op propensity module', async () => {
      const warnSpy = vi
        .spyOn(self.console, 'warn')
        .mockImplementation(() => {});

      const propensity = await runtime.getPropensityModule();
      expect(configureStub).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        '[swg.js:getPropensityModule]: This method has been deprecated and is a no-op.'
      );
      expect(() => propensity.sendSubscriptionState('unknown')).not.toThrow();
      expect(() =>
        propensity.sendEvent({name: 'ad_shown', active: false})
      ).not.toThrow();
      await expect(propensity.getPropensity()).resolves.toEqual({
        header: {ok: false},
        body: {error: 'Deprecated'},
      });
    });

    it('should return free access module', async () => {
      const freeAccessApi = await runtime.getFreeAccess();
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(freeAccessApi).not.toBe(null);
    });

    it('should delegate "setShowcaseEntitlement"', async () => {
      const entitlement = {
        entitlement: ShowcaseEvent.EVENT_SHOWCASE_UNLOCKED_BY_SUBSCRIPTION,
        isUserRegistered: true,
        subscriptionTimestamp: 1602763094,
      };
      const setShowcaseEntitlementSpy = vi
        .spyOn(configuredRuntime, 'setShowcaseEntitlement')
        .mockImplementation(() => {});

      await runtime.setShowcaseEntitlement(entitlement);
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(setShowcaseEntitlementSpy).toHaveBeenCalledTimes(1);
      expect(setShowcaseEntitlementSpy).toHaveBeenCalledWith(entitlement);
    });

    it('should delegate "consumeShowcaseEntitlementJwt"', async () => {
      const showcaseEntitlementJwt = 'jw7';
      const callbackSpy = vi.fn();
      const consumeShowcaseEntitlementJwtSpy = vi
        .spyOn(configuredRuntime, 'consumeShowcaseEntitlementJwt')
        .mockImplementation(() => {});

      await runtime.consumeShowcaseEntitlementJwt(
        showcaseEntitlementJwt,
        callbackSpy
      );
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(consumeShowcaseEntitlementJwtSpy).toHaveBeenCalledTimes(1);
      expect(consumeShowcaseEntitlementJwtSpy).toHaveBeenCalledWith(
        showcaseEntitlementJwt,
        callbackSpy
      );
    });

    it('should not call showBestAudienceAction', () => {
      expect(() => runtime.showBestAudienceAction()).not.toThrow();
    });

    it('should delegate "setPublisherProvidedId"', async () => {
      const setPublisherProvidedIdSpy = vi
        .spyOn(configuredRuntime, 'setPublisherProvidedId')
        .mockImplementation(() => {});

      await runtime.setPublisherProvidedId('publisherProvidedId');
      expect(configureStub).toHaveBeenCalledTimes(1);
      expect(configureStub).toHaveBeenCalledWith(true);
      expect(setPublisherProvidedIdSpy).toHaveBeenCalledTimes(1);
      expect(setPublisherProvidedIdSpy).toHaveBeenCalledWith(
        'publisherProvidedId'
      );
    });
  });
});

describes.realWin('ConfiguredRuntime', (env) => {
  let win;
  let config;
  let runtime;

  beforeEach(() => {
    win = env.win;
    config = new PageConfig('pub1:label1', true);
    vi.spyOn(XhrFetcher.prototype, 'fetchCredentialedJson').mockResolvedValue(
      {}
    );
  });

  afterEach(() => {
    setExperimentsStringForTesting('');
  });

  it('should allow experiments to be set in config', () => {
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          experiments: ['a'],
        })
    ).not.toThrow();
  });

  it('should allow skipAccountCreationScreen to be set in config', () => {
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          skipAccountCreationScreen: true,
        })
    ).not.toThrow();
  });

  it('should throw if skipAccountCreationScreen set but not boolean', () => {
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          skipAccountCreationScreen: 1,
        })
    ).toThrow();
  });

  it('should ignore deprecated enablePropensity in config and warn', () => {
    const warnSpy = vi.spyOn(self.console, 'warn').mockImplementation(() => {});
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          enablePropensity: true,
        })
    ).not.toThrow();
    expect(warnSpy).toHaveBeenCalledWith(
      '[swg.js:configure]: "enablePropensity" has been deprecated and is ignored.'
    );
  });

  it('should allow enableSwgAnalytics to be set in config', () => {
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          enableSwgAnalytics: true,
        })
    ).not.toThrow();
  });

  it('should throw if enableSwgAnalytics set but not boolean', () => {
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          enableSwgAnalytics: 1,
        })
    ).toThrow();
  });

  it('should allow gisInterop to be set in config', () => {
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          gisInterop: true,
        })
    ).not.toThrow();
  });

  it('should throw if gisInterop set but not boolean', () => {
    expect(
      () =>
        new ConfiguredRuntime(win, config, null, {
          gisInterop: 'true',
        })
    ).toThrow();
  });

  it('should instantiate GisInteropManager when enabled', () => {
    vi.spyOn(win, 'addEventListener');
    new ConfiguredRuntime(win, config, null, {
      gisInterop: true,
    });

    expect(win.addEventListener).toHaveBeenCalledWith(
      'message',
      expect.any(Function)
    );
  });

  it('should instantiate GisInteropManager by default', () => {
    vi.spyOn(win, 'addEventListener');
    new ConfiguredRuntime(win, config);

    expect(win.addEventListener).toHaveBeenCalledWith(
      'message',
      expect.any(Function)
    );
  });

  it('should NOT instantiate GisInteropManager when disabled', () => {
    vi.spyOn(win, 'addEventListener');
    new ConfiguredRuntime(win, config, null, {
      gisInterop: false,
    });

    expect(win.addEventListener).not.toHaveBeenCalledWith(
      'message',
      expect.any(Function)
    );
  });

  it('should NOT call yield on GisInteropManager when isBasic is true', () => {
    const yieldSpy = vi.spyOn(GisInteropManager.prototype, 'yield');
    new ConfiguredRuntime(
      win,
      config,
      {isBasic: true},
      {
        gisInterop: true,
      }
    );

    expect(yieldSpy).not.toHaveBeenCalled();
  });

  it('should pass enableDefaultMeteringHandler into EntitlementsManager during constuction and default to false', () => {
    const entitlementsManagerSpy = vi.mocked(
      entitlementsManager.EntitlementsManager
    );
    entitlementsManagerSpy.mockClear();
    runtime = new ConfiguredRuntime(win, config);

    expect(entitlementsManagerSpy.mock.calls[0][4]).toBe(false);

    runtime = new ConfiguredRuntime(win, config, {
      enableDefaultMeteringHandler: true,
    });

    expect(entitlementsManagerSpy.mock.calls[1][4]).toBe(true);
  });

  it('should default isPublisher to false and set to true when passed in integr', () => {
    runtime = new ConfiguredRuntime(win, config);
    expect(runtime.isPublisher()).toBe(false);

    runtime = new ConfiguredRuntime(win, config, {
      isPublisher: true,
    });
    expect(runtime.isPublisher()).toBe(true);
  });

  describe('while configuring', () => {
    let resolveConfig;
    let rejectConfig;
    let eventManager;
    let configPromise;

    const event = {
      eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
      eventOriginator: EventOriginator.SWG_CLIENT,
      isFromUserAction: true,
      additionalParameters: null,
    };

    beforeEach(() => {
      win = Object.assign({}, env.win, {
        ga: () => {},
        addEventListener: () => {},
      });
      configPromise = new Promise((resolve, reject) => {
        resolveConfig = resolve;
        rejectConfig = reject;
      });
      runtime = new ConfiguredRuntime(win, config, {configPromise});
      eventManager = runtime.eventManager();
    });

    it('holds events until config resolved', async () => {
      eventManager.logEvent(event);

      //register after declaring the event, then resolve the promise
      //ensure you got the event even though you sent it before registering
      let eventCount = 0;
      eventManager.registerEventListener(() => eventCount++);
      resolveConfig();

      await configPromise;
      await tick(1);

      expect(eventCount).toBe(2);
    });

    it('should not log when config rejected', async () => {
      let eventCount = 0;

      eventManager.registerEventListener(() => eventCount++);
      eventManager.logEvent(event);
      expect(eventCount).toBe(0);
      rejectConfig();

      await expect(configPromise).rejects.toBeUndefined();

      expect(eventCount).toBe(0);
    });

    it('should not set up Google Analytics event listener when not enabled', async () => {
      expect(runtime.googleAnalyticsEventListener_).toBeUndefined();
      const gaSpy = vi.spyOn(win, 'ga').mockImplementation(() => {});
      runtime.eventManager().logEvent({
        eventType: AnalyticsEvent.IMPRESSION_OFFERS,
        eventOriginator: EventOriginator.SWG_CLIENT,
      });
      resolveConfig();
      await configPromise;
      await runtime.eventManager().lastAction_;
      expect(gaSpy).not.toHaveBeenCalled();
    });

    it('should set up Google Analytics event listener and listen to events on startup when told to', async () => {
      runtime = new ConfiguredRuntime(win, config, {
        configPromise,
        enableGoogleAnalytics: true,
      });
      expect(runtime.googleAnalyticsEventListener_.constructor.name).toBe(
        'GoogleAnalyticsEventListener'
      );
      const gaSpy = vi.spyOn(win, 'ga').mockImplementation(() => {});
      resolveConfig();
      await configPromise;
      runtime.eventManager().logEvent({
        eventType: AnalyticsEvent.IMPRESSION_OFFERS,
        eventOriginator: EventOriginator.SWG_CLIENT,
      });
      await runtime.eventManager().lastAction_;
      expect(gaSpy).toHaveBeenCalledTimes(1);
      expect(gaSpy).toHaveBeenCalledWith(
        'send',
        'event',
        analyticsEventToGoogleAnalyticsEvent(AnalyticsEvent.IMPRESSION_OFFERS)
      );
    });
  });

  describe('configured', () => {
    let runtime;
    let activityResultCallbacks;
    let redirectErrorHandler;

    beforeEach(() => {
      activityResultCallbacks = {};
      redirectErrorHandler = null;
      vi.spyOn(ActivityPorts.prototype, 'onResult').mockImplementation(
        (requestId, callback) => {
          if (!activityResultCallbacks[requestId]) {
            activityResultCallbacks[requestId] = callback;
          }
        }
      );
      vi.spyOn(ActivityPorts.prototype, 'onRedirectError').mockImplementation(
        (handler) => {
          redirectErrorHandler = handler;
        }
      );
      runtime = new ConfiguredRuntime(win, config);
    });

    afterEach(() => {
      setExperimentsStringForTesting('');
    });

    async function returnActivity(requestId, code, dataOrError, origin) {
      const activityResult = new ActivityResult(
        code,
        dataOrError,
        'POPUP',
        origin || 'https://example.com',
        false,
        false
      );
      const activityResultPromise = Promise.resolve(activityResult);
      const promise = activityResultCallbacks[requestId]({
        acceptResult() {
          return activityResultPromise;
        },
      });
      await activityResultPromise;
      // Skip microtask.
      return promise;
    }

    describe('callbacks', () => {
      it('should trigger entitlements callback', async () => {
        const promise = new Promise((resolve) => {
          runtime.setOnEntitlementsResponse(resolve);
        });
        runtime
          .callbacks()
          .triggerEntitlementsResponse(
            Promise.resolve(new Entitlements('', 'RaW', [], null, () => {}))
          );

        const result = await promise;
        expect(result.raw).toBe('RaW');
      });

      it('should trigger native subscribe request', async () => {
        const promise = new Promise((resolve) => {
          runtime.setOnNativeSubscribeRequest(resolve);
        });
        runtime.callbacks().triggerSubscribeRequest();
        await promise;
      });

      it('should trigger subscribe response', async () => {
        const promise = new Promise((resolve) => {
          runtime.setOnSubscribeResponse(resolve);
        });
        runtime
          .callbacks()
          .triggerPaymentResponse(
            Promise.resolve(new SubscribeResponse('RaW'))
          );

        const result = await promise;
        expect(result.raw).toBe('RaW');
      });

      it('should trigger login request', async () => {
        const promise = new Promise((resolve) => {
          runtime.setOnLoginRequest(resolve);
        });
        runtime.callbacks().triggerLoginRequest({linkRequested: true});

        const result = await promise;
        expect(result.linkRequested).toBe(true);
      });

      it('should trigger link complete', async () => {
        const promise = new Promise((resolve) => {
          runtime.setOnLinkComplete(resolve);
        });
        runtime.callbacks().triggerLinkComplete();
        await promise;
      });

      it('should trigger flow started callback', async () => {
        const promise = new Promise((resolve) => {
          runtime.setOnFlowStarted(resolve);
        });
        runtime.callbacks().triggerFlowStarted('flow1', {a: 1});

        const result = await promise;
        expect(result).toEqual({flow: 'flow1', data: {a: 1}});
      });

      it('should trigger flow canceled callback', async () => {
        const promise = new Promise((resolve) => {
          runtime.setOnFlowCanceled(resolve);
        });
        runtime.callbacks().triggerFlowCanceled('flow1', {b: 2});

        const result = await promise;
        expect(result).toEqual({flow: 'flow1', data: {b: 2}});
      });
    });

    describe('config', () => {
      it('should disallow unknown properties', () => {
        expect(() => {
          runtime.configure({unknown: 1});
        }).toThrow(/Unknown config property/);
      });

      it('should configure windowOpenMode', () => {
        expect(runtime.config().windowOpenMode).toBe('auto');
        runtime.configure({windowOpenMode: 'redirect'});
        expect(runtime.config().windowOpenMode).toBe('redirect');
        runtime.configure({windowOpenMode: 'auto'});
        expect(runtime.config().windowOpenMode).toBe('auto');
      });

      it('should configure analytics mode to track impressions', () => {
        expect(runtime.config().analyticsMode).toBe(AnalyticsMode.DEFAULT);
        runtime.configure({analyticsMode: AnalyticsMode.IMPRESSIONS});
        expect(runtime.config().analyticsMode).toBe(AnalyticsMode.IMPRESSIONS);
        runtime.configure({analyticsMode: AnalyticsMode.DEFAULT});
        expect(runtime.config().analyticsMode).toBe(AnalyticsMode.DEFAULT);
      });

      it('throws on unknown analytics modes', () => {
        const mistake = () => runtime.configure({analyticsMode: -1});
        expect(mistake).toThrow('Unknown analytics mode');
      });

      it('should disallow unknown windowOpenMode values', () => {
        expect(() => {
          runtime.configure({windowOpenMode: 'unknown'});
        }).toThrow(/Unknown windowOpenMode/);
        // Value is unchanged.
        expect(runtime.config().windowOpenMode).toBe('auto');
      });

      it('should set experiments', () => {
        const arr = ['exp1', 'exp2'];
        const addLabelsSpy = vi
          .spyOn(runtime.analytics(), 'addLabels')
          .mockImplementation(() => {});
        runtime.configure({experiments: arr});
        expect(isExperimentOn(win, 'exp1')).toBe(true);
        expect(isExperimentOn(win, 'exp2')).toBe(true);
        expect(isExperimentOn(win, 'exp3')).toBe(false);
        expect(addLabelsSpy).toHaveBeenCalledTimes(1);
        expect(addLabelsSpy).toHaveBeenCalledWith(arr);
      });

      it('should set experiments after initialization', () => {
        const arr = ['exp1', 'exp2'];
        expect(isExperimentOn(win, 'exp1')).toBe(false);
        expect(isExperimentOn(win, 'exp2')).toBe(false);
        expect(isExperimentOn(win, 'exp3')).toBe(false);

        const addLabelsSpy = vi
          .spyOn(runtime.analytics(), 'addLabels')
          .mockImplementation(() => {});
        runtime.configure({experiments: arr});
        expect(isExperimentOn(win, 'exp1')).toBe(true);
        expect(isExperimentOn(win, 'exp2')).toBe(true);
        expect(isExperimentOn(win, 'exp3')).toBe(false);
        expect(addLabelsSpy).toHaveBeenCalledTimes(1);
        expect(addLabelsSpy).toHaveBeenCalledWith(arr);
      });

      it('throws when the publisherProvidedId value is not a string', () => {
        expect(() => {
          runtime.configure({publisherProvidedId: 1});
        }).toThrow(/publisherProvidedId must be a string, value: 1/);
        expect(() => {
          runtime.configure({publisherProvidedId: ''});
        }).toThrow(/publisherProvidedId must be a string, value: /);
      });

      it('throws on unknown enableSwgAnalytics value', () => {
        const mistake = () => runtime.configure({enableSwgAnalytics: 'true'});
        expect(mistake).toThrow(
          'enableSwgAnalytics must be a boolean, type: string'
        );
      });

      it('ignores deprecated enablePropensity and warns', () => {
        const warnSpy = vi
          .spyOn(self.console, 'warn')
          .mockImplementation(() => {});
        expect(() => runtime.configure({enablePropensity: true})).not.toThrow();
        expect(() =>
          runtime.configure({enablePropensity: false})
        ).not.toThrow();
        expect(() =>
          runtime.configure({enablePropensity: 'true'})
        ).not.toThrow();
        expect(warnSpy).toHaveBeenCalledTimes(3);
        expect(warnSpy).toHaveBeenCalledWith(
          '[swg.js:configure]: "enablePropensity" has been deprecated and is ignored.'
        );
      });

      it('throws on unknown skipAccountCreationScreen value', () => {
        const mistake = () =>
          runtime.configure({skipAccountCreationScreen: 'true'});
        expect(mistake).toThrow(
          'skipAccountCreationScreen must be a boolean, type: string'
        );
      });

      it('throws on unknown paySwgVersion value', () => {
        const mistake = () => runtime.configure({paySwgVersion: 123});
        expect(mistake).toThrow('paySwgVersion must be a string, type: number');
      });
    });

    it('should prefetch loading indicator', () => {
      const el = win.document.head.querySelector(
        'link[rel="preconnect prefetch"][href*="/loader.svg"]'
      );
      expect(el).toBeTruthy();
      expect(el.getAttribute('href')).toBe('/assets/loader.svg');
    });

    it('should preconnect to google domains', () => {
      const gstatic = win.document.head.querySelector(
        'link[rel="preconnect"][href*="gstatic"]'
      );
      const goog = win.document.head.querySelector(
        'link[rel="preconnect"][href*="google.com"]'
      );
      expect(gstatic).toBeTruthy();
      expect(goog).toBeTruthy();
      expect(gstatic.getAttribute('href')).toBe('https://www.gstatic.com/');
      expect(goog.getAttribute('href')).toBe('https://www.google.com/');
    });

    it('should NOT inject button stylesheet', () => {
      const el = win.document.head.querySelector(
        'link[href*="swg-button.css"]'
      );
      expect(el).toBeFalsy();
    });

    it('should initialize deps', () => {
      expect(runtime.win()).toBe(win);
      expect(runtime.doc().getWin()).toBe(win);
      expect(runtime.doc().getRootNode()).toBe(win.document);
      expect(runtime.pageConfig()).toBe(config);
      expect(runtime.activities()).toBeInstanceOf(ActivityPorts);
      expect(runtime.dialogManager()).toBeInstanceOf(DialogManager);
      expect(runtime.dialogManager().doc).toBe(runtime.doc());
      expect(runtime.entitlementsManager().blockNextNotification_).toBe(false);
      expect(runtime.analytics()).toBeInstanceOf(AnalyticsService);
      expect(runtime.jserror()).toBeInstanceOf(JsError);
      expect(runtime.payClient()).toBeInstanceOf(PayClient);
      expect(runtime.clientConfigManager()).toBeInstanceOf(ClientConfigManager);
    });

    it('should report the redirect failure', () => {
      const error = new Error('intentional');
      const addLabelsSpy = vi
        .spyOn(runtime.analytics(), 'addLabels')
        .mockImplementation(() => {});
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});
      const errorSpy = vi
        .spyOn(runtime.jserror(), 'error')
        .mockImplementation(() => {});
      redirectErrorHandler(error);
      expect(addLabelsSpy).toHaveBeenCalledTimes(1);
      expect(addLabelsSpy).toHaveBeenCalledWith(['redirect']);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_PAYMENT_FAILED,
        false
      );
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith('Redirect error', error);
    });

    it('should reset entitlements', () => {
      const completeAllSpy = vi
        .spyOn(runtime.dialogManager_, 'completeAll')
        .mockImplementation(() => {});
      const resetSpy = vi
        .spyOn(runtime.entitlementsManager_, 'reset')
        .mockImplementation(() => {});
      runtime.reset();
      expect(completeAllSpy).toHaveBeenCalledTimes(1);
      expect(resetSpy).toHaveBeenCalledTimes(1);
    });

    it('should clear entitlements', () => {
      const completeAllSpy = vi
        .spyOn(runtime.dialogManager_, 'completeAll')
        .mockImplementation(() => {});
      const clearSpy = vi
        .spyOn(runtime.entitlementsManager_, 'clear')
        .mockImplementation(() => {});
      runtime.clear();
      expect(completeAllSpy).toHaveBeenCalledTimes(1);
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });

    it('should close all dialogs', () => {
      const completeAllSpy = vi
        .spyOn(runtime.dialogManager_, 'completeAll')
        .mockImplementation(() => {});
      runtime.closeDialog();
      expect(completeAllSpy).toHaveBeenCalledTimes(1);
    });

    describe('start', () => {
      it('does not start entitlements flow without product', async () => {
        vi.spyOn(config, 'getProductId').mockImplementation(() => null);
        const getEntitlementsSpy = vi
          .spyOn(runtime.entitlementsManager_, 'getEntitlements')
          .mockImplementation(() => {});
        const triggerStub = vi
          .spyOn(runtime.callbacks(), 'triggerEntitlementsResponse')
          .mockImplementation(() => {});

        await runtime.start();
        expect(getEntitlementsSpy).not.toHaveBeenCalled();
        expect(triggerStub).not.toHaveBeenCalled();
      });

      it('does not start entitlements flow for unlocked', async () => {
        vi.spyOn(config, 'isLocked').mockImplementation(() => false);
        const getEntitlementsSpy = vi
          .spyOn(runtime.entitlementsManager_, 'getEntitlements')
          .mockImplementation(() => {});
        const triggerStub = vi
          .spyOn(runtime.callbacks(), 'triggerEntitlementsResponse')
          .mockImplementation(() => {});

        await runtime.start();
        expect(getEntitlementsSpy).not.toHaveBeenCalled();
        expect(triggerStub).not.toHaveBeenCalled();
      });

      it('(optionally) sends publisher provided ID', async () => {
        const getEntitlementsSpy = vi
          .spyOn(runtime.entitlementsManager_, 'getEntitlements')
          .mockResolvedValue({clone: () => null});

        await runtime.setPublisherProvidedId('publisherProvidedId');
        await runtime.getEntitlements({publisherProvidedId: true});
        expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
        expect(getEntitlementsSpy).toHaveBeenCalledWith({
          publisherProvidedId: 'publisherProvidedId',
        });
      });

      describe('getEntitlements', () => {
        it('starts entitlements flow and fetches client config', async () => {
          const entitlements = new Entitlements(
            'service',
            'raw',
            [],
            'product1',
            () => {}
          );

          const getEntitlementsSpy = vi
            .spyOn(runtime.entitlementsManager_, 'getEntitlements')
            .mockResolvedValue(entitlements);

          let readyPromise;
          const fetchClientConfigSpy = vi
            .spyOn(runtime.clientConfigManager(), 'fetchClientConfig')
            .mockImplementation((promise) => {
              readyPromise = promise;
            });

          await runtime.getEntitlements();
          expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
          expect(getEntitlementsSpy).toHaveBeenCalledWith(undefined);
          expect(fetchClientConfigSpy).toHaveBeenCalledTimes(1);
          expect(await readyPromise).toBe(entitlements);
        });
      });
    });

    describe('Entitlements Success', () => {
      let setSkuSpy;

      beforeEach(() => {
        setSkuSpy = vi
          .spyOn(runtime.analytics(), 'setSku')
          .mockImplementation(() => {});
      });

      async function startWithEntitlements(entitlements) {
        const getEntitlementsSpy = vi
          .spyOn(runtime.entitlementsManager_, 'getEntitlements')
          .mockResolvedValue(
            new Entitlements(
              'service',
              'raw',
              entitlements,
              'product1',
              () => {}
            )
          );
        await runtime.start();
        expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
        expect(getEntitlementsSpy).toHaveBeenCalledWith(undefined);
      }

      it('works for 1 entitlement', async () => {
        await startWithEntitlements([
          new Entitlement('google', ['product1'], '{"productId":"token1"}'),
        ]);
        expect(setSkuSpy).toHaveBeenCalledTimes(1);
        expect(setSkuSpy).toHaveBeenCalledWith('token1');
      });

      it('works for multiple entitlement', async () => {
        await startWithEntitlements([
          new Entitlement('google', ['product1'], '{"productId":"token1"}'),
          new Entitlement('google', ['product2'], '{"productId":"token2"}'),
          new Entitlement('google', ['product3'], '{"productId":"token3"}'),
        ]);
        expect(setSkuSpy).toHaveBeenCalledTimes(1);
        expect(setSkuSpy).toHaveBeenCalledWith('token1,token2,token3');
      });

      it('works for no entitlements', async () => {
        await startWithEntitlements([]);
        expect(setSkuSpy).not.toHaveBeenCalled();
      });

      it('kind of works for non-JSON entitlement', async () => {
        await startWithEntitlements([
          new Entitlement('', ['product1'], 'token1'),
        ]);
        expect(setSkuSpy).toHaveBeenCalledTimes(1);
        expect(setSkuSpy).toHaveBeenCalledWith('unknown subscriptionToken');
      });

      it('missing product ID in SwG entitlement', async () => {
        await startWithEntitlements([
          new Entitlement('google', ['product1'], 'token1'),
        ]);
        expect(setSkuSpy).toHaveBeenCalledTimes(1);
        expect(setSkuSpy).toHaveBeenCalledWith('unknown subscriptionToken');
      });
    });

    it('should start entitlements flow with failure', async () => {
      const error = new Error('broken');
      const getEntitlementsSpy = vi
        .spyOn(runtime.entitlementsManager_, 'getEntitlements')
        .mockRejectedValue(error);
      await runtime.start();
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledWith(undefined);
    });

    it('should call offers API w/o productId', () => {
      const p = Promise.resolve();
      const getOffersSpy = vi
        .spyOn(runtime.offersApi_, 'getOffers')
        .mockReturnValue(p);
      expect(runtime.getOffers()).toBe(p);
      expect(runtime.getOffers({})).toBe(p);
      expect(getOffersSpy).toHaveBeenCalledTimes(2);
      expect(getOffersSpy).toHaveBeenNthCalledWith(1, undefined);
      expect(getOffersSpy).toHaveBeenNthCalledWith(2, undefined);
    });

    it('should call offers API with productId', () => {
      const p = Promise.resolve();
      const getOffersSpy = vi
        .spyOn(runtime.offersApi_, 'getOffers')
        .mockReturnValue(p);
      expect(runtime.getOffers({productId: 'p1'})).toBe(p);
      expect(getOffersSpy).toHaveBeenCalledTimes(1);
      expect(getOffersSpy).toHaveBeenCalledWith('p1');
    });

    it('should start "completeDeferredAccountCreation"', async () => {
      const ents = {};
      const request = {entitlements: ents};
      const resp = {};
      let flow;
      const startStub = vi
        .spyOn(DeferredAccountFlow.prototype, 'start')
        .mockImplementation(function () {
          flow = this;
          return Promise.resolve(resp);
        });

      const result = await runtime.completeDeferredAccountCreation(request);
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(startStub).toHaveBeenCalledWith();
      expect(result).toBe(resp);
      expect(flow.options_.entitlements).toBe(ents);
    });

    it('should start "completeDeferredAccountCreation" with missing param', async () => {
      const ents = null;
      const resp = {};
      let flow;
      const startStub = vi
        .spyOn(DeferredAccountFlow.prototype, 'start')
        .mockImplementation(function () {
          flow = this;
          return Promise.resolve(resp);
        });

      const result = await runtime.completeDeferredAccountCreation();
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(startStub).toHaveBeenCalledWith();
      expect(result).toBe(resp);
      expect(flow.options_.entitlements).toBe(ents);
    });

    it('should call "showOffers"', async () => {
      let offersFlow;
      vi.spyOn(OffersFlow.prototype, 'start').mockImplementation(function () {
        offersFlow = this;
        return new Promise(() => {});
      });
      runtime.showOffers();

      await runtime.documentParsed_;
      const activityIframeView = await offersFlow.activityIframeViewPromise_;
      expect(activityIframeView.args_['list']).toBe('default');
    });

    it('should call "showOffers" with options', async () => {
      let offersFlow;
      vi.spyOn(OffersFlow.prototype, 'start').mockImplementation(function () {
        offersFlow = this;
        return new Promise(() => {});
      });
      runtime.showOffers({list: 'other'});

      await runtime.documentParsed_;
      const activityIframeView = await offersFlow.activityIframeViewPromise_;
      expect(activityIframeView.args_['list']).toBe('other');
    });

    it('should throw an error if showOffers is used with an oldSku', async () => {
      await expect(
        runtime.showOffers({skuId: 'newSku', oldSku: 'oldSku'})
      ).rejects.toThrow(
        'The showOffers() method cannot be used to update \
a subscription. Use the showUpdateOffers() method instead.'
      );
    });

    it('should call "showUpdateOffers"', async () => {
      await expect(runtime.showUpdateOffers()).rejects.toThrow(
        'The showUpdateOffers() method cannot be used for \
new subscribers. Use the showOffers() method instead.'
      );
    });

    it('should call "showUpdateOffers" with options', async () => {
      let offersFlow;
      vi.spyOn(OffersFlow.prototype, 'start').mockImplementation(function () {
        offersFlow = this;
        return new Promise(() => {});
      });
      runtime.showUpdateOffers({oldSku: 'other', skus: ['sku1', 'sku2']});

      await runtime.documentParsed_;
      const activityIframeView = await offersFlow.activityIframeViewPromise_;
      expect(activityIframeView.args_['list']).toBe('default');
    });

    it('should throw an error if showUpdateOffers is used without an oldSku', async () => {
      await expect(runtime.showUpdateOffers({skuId: 'newSku'})).rejects.toThrow(
        'The showUpdateOffers() method cannot be used for \
new subscribers. Use the showOffers() method instead.'
      );
    });

    it('should call "showAbbrvOffer"', async () => {
      let offersFlow;
      vi.spyOn(AbbrvOfferFlow.prototype, 'start').mockImplementation(
        function () {
          offersFlow = this;
          return new Promise(() => {});
        }
      );
      runtime.showAbbrvOffer();

      await runtime.documentParsed_;
      expect(offersFlow.options_).toEqual({});
    });

    it('should call "showAbbrvOffer" with options', async () => {
      let offersFlow;
      vi.spyOn(AbbrvOfferFlow.prototype, 'start').mockImplementation(
        function () {
          offersFlow = this;
          return new Promise(() => {});
        }
      );
      runtime.showAbbrvOffer({list: 'other'});

      await runtime.documentParsed_;
      expect(offersFlow.options_).toEqual({list: 'other'});
    });

    it('should call "showSubscribeOption"', async () => {
      let offersFlow;
      vi.spyOn(SubscribeOptionFlow.prototype, 'start').mockImplementation(
        function () {
          offersFlow = this;
          return new Promise(() => {});
        }
      );
      runtime.showSubscribeOption();

      await runtime.documentParsed_;
      expect(offersFlow.options_).toBeUndefined();
    });

    it('should call "showSubscribeOption" with options', async () => {
      let offersFlow;
      vi.spyOn(SubscribeOptionFlow.prototype, 'start').mockImplementation(
        function () {
          offersFlow = this;
          return new Promise(() => {});
        }
      );
      runtime.showSubscribeOption({list: 'other'});

      await runtime.documentParsed_;
      expect(offersFlow.options_).toEqual({list: 'other'});
    });

    it('should call "showContributionOptions" with options', async () => {
      let contributionFlow;
      vi.spyOn(ContributionsFlow.prototype, 'start').mockImplementation(
        function () {
          contributionFlow = this;
          return new Promise(() => {});
        }
      );
      runtime.showContributionOptions({list: 'other', skus: ['sku1', 'sku2']});

      await runtime.documentParsed_;
      expect(contributionFlow.options_).toEqual({
        list: 'other',
        skus: ['sku1', 'sku2'],
      });
    });

    it('should start LinkbackFlow', async () => {
      const startStub = vi
        .spyOn(LinkbackFlow.prototype, 'start')
        .mockImplementation(() => Promise.resolve());

      await runtime.linkAccount();
      expect(startStub).toHaveBeenCalledTimes(1);
    });

    it('should start LinkbackFlow with ampReaderId', async () => {
      const startStub = vi
        .spyOn(LinkbackFlow.prototype, 'start')
        .mockImplementation((params) => {
          expect(params.ampReaderId).toBe('ari1');
          return Promise.resolve();
        });

      await runtime.linkAccount({ampReaderId: 'ari1'});
      expect(startStub).toHaveBeenCalledTimes(1);
    });

    it('should configure and start LinkCompleteFlow for swg-link', async () => {
      expect(activityResultCallbacks['swg-link']).toBeTruthy();
      const startStub = vi
        .spyOn(LinkCompleteFlow.prototype, 'start')
        .mockImplementation(() => Promise.resolve());
      await returnActivity(
        'swg-link',
        ActivityResultCode.OK,
        {},
        'https://news.google.com'
      );
      expect(startStub).toHaveBeenCalledTimes(1);
    });

    it('should start PayStartFlow for subscription', async () => {
      let flowInstance;
      const startStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(function () {
          flowInstance = this;
          return Promise.resolve();
        });

      await runtime.subscribe('sku1');
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(flowInstance.subscriptionRequest_.skuId).toBe('sku1');
      expect(flowInstance.productType_).toBe(ProductType.SUBSCRIPTION);
    });

    it('should start PayStartFlow for time bound pass', async () => {
      let flowInstance;
      const startStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(function () {
          flowInstance = this;
          return Promise.resolve();
        });

      await runtime.conferTimeBoundPass('sku1');
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(flowInstance.subscriptionRequest_.skuId).toBe('sku1');
      expect(flowInstance.productType_).toBe(ProductType.TIME_BOUND_PASS);
    });

    it('throws if subscribe() is used to replace a subscription', async () => {
      await expect(
        runtime.subscribe({skuId: 'newSku', oldSku: 'oldSku'})
      ).rejects.toThrow(
        'The subscribe() method can only take a \
sku as its parameter; for subscription updates please use the \
updateSubscription() method'
      );
    });

    it('throws if updateSubscription is used to initiate a new subscription', async () => {
      await expect(
        runtime.updateSubscription({skuId: 'newSku'})
      ).rejects.toThrow(
        'The updateSubscription() method should \
be used for subscription updates; for new subscriptions please use the \
subscribe() method'
      );
    });

    it(
      'should start PayStartFlow for replaceSubscription ' +
        '(no proration mode)',
      async () => {
        let flowInstance;
        const startStub = vi
          .spyOn(PayStartFlow.prototype, 'start')
          .mockImplementation(function () {
            flowInstance = this;
            return Promise.resolve();
          });

        await runtime.updateSubscription({skuId: 'newSku', oldSku: 'oldSku'});
        expect(startStub).toHaveBeenCalledTimes(1);
        expect(flowInstance.subscriptionRequest_.skuId).toBe('newSku');
        expect(flowInstance.subscriptionRequest_.oldSku).toBe('oldSku');
        expect(
          flowInstance.subscriptionRequest_.ReplaceSkuProrationMode
        ).toBeUndefined();
      }
    );

    it('should start PayStartFlow for replaceSubscription', async () => {
      let flowInstance;
      const startStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(function () {
          flowInstance = this;
          return Promise.resolve();
        });

      await runtime.updateSubscription({
        skuId: 'newSku',
        oldSku: 'oldSku',
        replaceSkuProrationMode:
          ReplaceSkuProrationMode.IMMEDIATE_WITH_TIME_PRORATION,
      });
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(flowInstance.subscriptionRequest_.skuId).toBe('newSku');
      expect(flowInstance.subscriptionRequest_.oldSku).toBe('oldSku');
      expect(flowInstance.subscriptionRequest_.replaceSkuProrationMode).toBe(
        ReplaceSkuProrationMode.IMMEDIATE_WITH_TIME_PRORATION
      );
    });

    it('should register PayClient response callback', async () => {
      expect(runtime.payClient().responseCallback_).not.toBeNull();
    });

    it('should start PayStartFlow for contribution', async () => {
      let flowInstance;
      const startStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(function () {
          flowInstance = this;
          return Promise.resolve();
        });

      await runtime.contribute('sku1');
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(flowInstance.subscriptionRequest_.skuId).toBe('sku1');
      expect(flowInstance.productType_).toBe(ProductType.UI_CONTRIBUTION);
    });

    it('should start PayStartFlow for contribution with object param', async () => {
      let flowInstance;
      const startStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(function () {
          flowInstance = this;
          return Promise.resolve();
        });

      await runtime.contribute({skuId: 'sku1'});
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(flowInstance.subscriptionRequest_.skuId).toBe('sku1');
      expect(flowInstance.productType_).toBe(ProductType.UI_CONTRIBUTION);
    });

    describe('saveSubscription', () => {
      it('starts LinkSaveFlow with callback for token', async () => {
        let linkSaveFlow;
        const newPromise = new Promise(() => {});
        vi.spyOn(LinkSaveFlow.prototype, 'start').mockImplementation(
          function () {
            linkSaveFlow = this;
            return newPromise;
          }
        );
        const requestPromise = new Promise((resolve) => {
          resolve({token: 'test'});
        });
        runtime.saveSubscription(() => requestPromise);

        await runtime.documentParsed_;
        expect(linkSaveFlow.callback_()).toBe(requestPromise);

        const request = await linkSaveFlow.callback_();
        expect(request).toEqual({token: 'test'});
      });

      it('starts LinkSaveFlow with callback for authcode', async () => {
        let linkSaveFlow;
        const newPromise = new Promise(() => {});
        vi.spyOn(LinkSaveFlow.prototype, 'start').mockImplementation(
          function () {
            linkSaveFlow = this;
            return newPromise;
          }
        );
        runtime.saveSubscription(() => ({authCode: 'testCode'}));

        await runtime.documentParsed_;
        expect(linkSaveFlow.callback_()).toEqual({authCode: 'testCode'});
      });

      it('returns promise with result of LinkSaveFlow start()', async () => {
        vi.spyOn(LinkSaveFlow.prototype, 'start').mockResolvedValue(true);
        const requestPromise = new Promise((resolve) => {
          resolve({token: 'test'});
        });
        const result = await runtime.saveSubscription(() => requestPromise);
        expect(result).toBe(true);
      });
    });

    it('should start LoginPromptApi', async () => {
      const startStub = vi
        .spyOn(LoginPromptApi.prototype, 'start')
        .mockImplementation(() => Promise.resolve());

      await runtime.showLoginPrompt();
      expect(startStub).toHaveBeenCalledTimes(1);
    });

    it('should start LoginNotificationApi', async () => {
      const startStub = vi
        .spyOn(LoginNotificationApi.prototype, 'start')
        .mockImplementation(() => Promise.resolve());

      await runtime.showLoginNotification();
      expect(startStub).toHaveBeenCalledTimes(1);
    });

    it('should directly call "createButton"', async () => {
      const options = {};
      const callback = () => {};
      const button = win.document.createElement('button');
      const stub = vi
        .spyOn(runtime.buttonApi_, 'create')
        .mockImplementation(() => button);
      const result = runtime.createButton(options, callback);
      expect(result).toBe(button);
      expect(stub).toHaveBeenCalledTimes(1);
      expect(stub).toHaveBeenCalledWith(options, callback);
    });

    it('should start WaitForSubscriptionLookupApi', async () => {
      const accountResult = 'account result';
      const accountPromise = Promise.resolve(accountResult);
      const startSpy = vi.spyOn(
        WaitForSubscriptionLookupApi.prototype,
        'start'
      );

      const result = await runtime.waitForSubscriptionLookup(accountPromise);
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(result).toBe(accountResult);
    });

    it('should directly call "attachButton"', () => {
      const options = {};
      const callback = () => {};
      const button = win.document.createElement('button');
      const stub = vi
        .spyOn(runtime.buttonApi_, 'attach')
        .mockImplementation(() => {});
      runtime.attachButton(button, options, callback);
      expect(stub).toHaveBeenCalledTimes(1);
      expect(stub).toHaveBeenCalledWith(button, options, callback);
    });

    it('should return events manager', () => {
      expect(runtime.eventManager() instanceof ClientEventManager).toBe(true);
    });

    it('should return events manager promise', async () => {
      const eventManager = await runtime.getEventManager();
      expect(eventManager instanceof ClientEventManager).toBe(true);
    });

    it('should let event manager send events without a promise', () => {
      const event = {
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: true,
        additionalParameters: null,
      };

      let count = 0;
      vi.spyOn(ClientEventManager.prototype, 'logEvent').mockImplementation(
        () => count++
      );
      runtime.eventManager().logEvent(event);
      expect(count).toBe(1);
    });

    it('should return deprecated no-op propensity module', async () => {
      const warnSpy = vi
        .spyOn(self.console, 'warn')
        .mockImplementation(() => {});

      const propensity = await runtime.getPropensityModule();
      expect(warnSpy).toHaveBeenCalledWith(
        '[swg.js:getPropensityModule]: This method has been deprecated and is a no-op.'
      );
      expect(() => propensity.sendSubscriptionState('unknown')).not.toThrow();
      expect(() =>
        propensity.sendEvent({name: 'ad_shown', active: false})
      ).not.toThrow();
      await expect(propensity.getPropensity()).resolves.toEqual({
        header: {ok: false},
        body: {error: 'Deprecated'},
      });
    });

    it('should create a working logger', async () => {
      let receivedEvent = null;
      vi.spyOn(ClientEventManager.prototype, 'logEvent').mockImplementation(
        (event) => (receivedEvent = event)
      );

      const logger = await runtime.getLogger();
      logger.sendEvent({
        name: Event.IMPRESSION_PAYWALL,
        active: null,
        data: null,
      });

      expect(receivedEvent).toEqual({
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.PUBLISHER_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });
      expect(logger).toBeInstanceOf(Logger);
    });

    it('should log to EventManager on createButton click.', async () => {
      const logSwgEventSpy = vi
        .spyOn(ClientEventManager.prototype, 'logSwgEvent')
        .mockImplementation(() => {});

      const button = runtime.createButton();
      await button.click();
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_SWG_BUTTON_CLICK,
        true
      );
      expect(
        logSwgEventSpy.mock.calls.filter(
          ([eventType, isFromUserAction]) =>
            eventType === AnalyticsEvent.ACTION_SWG_BUTTON_CLICK &&
            isFromUserAction === true
        )
      ).toHaveLength(1);
    });

    it('should return the last OffersFlow', async () => {
      // Show subscription offers first in order to get an OffersFlow
      runtime.showOffers();

      expect(runtime.getLastOffersFlow()).toBe(runtime.lastOffersFlow_);
    });

    it('should return the last OffersFlow', async () => {
      // Show contribution offers first in order to get a ContributionsFlow
      runtime.showContributionOptions();

      expect(runtime.getLastContributionsFlow()).toBe(
        runtime.lastContributionsFlow_
      );
    });

    it('attaches smart button', async () => {
      const stub = vi
        .spyOn(runtime.buttonApi_, 'attachSmartButton')
        .mockImplementation(() => {});

      const args = [1, 2, 3];
      runtime.attachSmartButton(...args);
      expect(stub).toHaveBeenCalledWith(runtime, ...args);
    });

    it('sets response for contribution', async () => {
      const stub = vi
        .spyOn(runtime.callbacks_, 'setOnContributionResponse')
        .mockImplementation(() => {});

      const callback = vi.fn();
      runtime.setOnContributionResponse(callback);
      expect(stub).toHaveBeenCalledWith(callback);
    });

    it('sets response for payment', async () => {
      const stub = vi
        .spyOn(runtime.callbacks_, 'setOnPaymentResponse')
        .mockImplementation(() => {});

      const callback = vi.fn();
      runtime.setOnPaymentResponse(callback);
      expect(stub).toHaveBeenCalledWith(callback);
    });

    it('triggers login request', async () => {
      const stub = vi
        .spyOn(runtime.callbacks_, 'triggerLoginRequest')
        .mockImplementation(() => {});

      const request = {};
      runtime.triggerLoginRequest(request);
      expect(stub).toHaveBeenCalledWith(request);
    });

    it('should set the publisherProvidedId', async () => {
      runtime.setPublisherProvidedId('publisherProvidedId');

      expect(runtime.publisherProvidedId_).toBe('publisherProvidedId');
    });

    describe('setShowcaseEntitlement', () => {
      const SECURE_PUB_URL = 'https://www.publisher.com';
      const UNSECURE_PUB_URL = 'http://www.publisher.com';
      const GAA_QUERY_STRING = '?gaa_at=gaa&gaa_n=n&gaa_sig=sig&gaa_ts=99999';
      const GAA_NA_QUERY_STRING = '?gaa_at=na&gaa_n=n&gaa_sig=sig&gaa_ts=99999';
      let logEventStub;
      let win;

      beforeEach(() => {
        // Detects when events are logged.
        logEventStub = vi
          .spyOn(ClientEventManager.prototype, 'logEvent')
          .mockImplementation(() => {});

        // Returns custom window objects.
        win = {
          location: parseUrl(SECURE_PUB_URL + GAA_QUERY_STRING),
        };
        vi.spyOn(runtime, 'win').mockImplementation(() => win);

        // Allows GAA query param checks to pass.
        vi.useFakeTimers();
        vi.setSystemTime(0);
      });

      it('should log unlock by meter events', () => {
        runtime.setShowcaseEntitlement({
          entitlement: ShowcaseEvent.EVENT_SHOWCASE_UNLOCKED_BY_METER,
          isUserRegistered: true,
          subscriptionTimestamp: null,
        });

        expect(logEventStub).toHaveBeenCalledTimes(2);
      });

      it('should log unlock by subscription events', () => {
        runtime.setShowcaseEntitlement({
          entitlement: ShowcaseEvent.EVENT_SHOWCASE_UNLOCKED_BY_SUBSCRIPTION,
          isUserRegistered: true,
          subscriptionTimestamp: 1602763094,
        });

        expect(logEventStub).toHaveBeenCalledTimes(1);
      });

      it('should require entitlement', () => {
        runtime.setShowcaseEntitlement({
          entitlement: undefined,
          isUserRegistered: true,
          subscriptionTimestamp: null,
        });

        expect(logEventStub).not.toHaveBeenCalled();
      });

      it('should require GAA params', () => {
        // This location has no GAA params.
        win.location = parseUrl(SECURE_PUB_URL);

        runtime.setShowcaseEntitlement({
          entitlement: ShowcaseEvent.EVENT_SHOWCASE_UNLOCKED_BY_METER,
          isUserRegistered: true,
          subscriptionTimestamp: null,
        });

        expect(logEventStub).not.toHaveBeenCalled();
      });

      it('allows URLs with `gaa_at=na`', () => {
        // This URL has `gaa_at=na`.
        // This means Showcase entitlements are disabled for this URL.
        // The publisher might still want to track outcomes though,
        // which helps them measure the relative effectiveness of
        // Showcase in creating positive outcomes.
        win.location = parseUrl(SECURE_PUB_URL + GAA_NA_QUERY_STRING);

        runtime.setShowcaseEntitlement({
          entitlement: ShowcaseEvent.EVENT_SHOWCASE_UNLOCKED_FREE_PAGE,
          isUserRegistered: true,
          subscriptionTimestamp: null,
        });

        expect(logEventStub).toHaveBeenCalledTimes(1);
      });

      it('should require https page', () => {
        // This page is http.
        win.location = parseUrl(UNSECURE_PUB_URL + GAA_QUERY_STRING);

        runtime.setShowcaseEntitlement({
          entitlement: ShowcaseEvent.EVENT_SHOWCASE_UNLOCKED_BY_METER,
          isUserRegistered: true,
          subscriptionTimestamp: null,
        });

        expect(logEventStub).not.toHaveBeenCalled();
      });
    });

    describe('consumeShowcaseEntitlementJwt', () => {
      it('consumes entitlement and calls callback', () => {
        const SHOWCASE_ENTITLEMENT_JWT = 'jw7';

        const consumeStub = vi
          .spyOn(Entitlements.prototype, 'consume')
          .mockImplementation((callback) => callback() && Promise.resolve());
        const callbackSpy = vi.fn();

        runtime.consumeShowcaseEntitlementJwt(
          SHOWCASE_ENTITLEMENT_JWT,
          callbackSpy
        );
        expect(consumeStub).toHaveBeenCalledTimes(1);
        expect(callbackSpy).toHaveBeenCalledTimes(1);
      });
    });

    describe('showBestAudienceAction', () => {
      it('not implemented', () => {
        expect(() => runtime.showBestAudienceAction()).not.toThrow();
      });
    });

    describe('linkSubscription', () => {
      it('starts SubscriptionLinkingFlow', async () => {
        const request = {publisherPovidedId: 'foo'};
        const mockResult = {success: true};
        const start = vi
          .spyOn(SubscriptionLinkingFlow.prototype, 'start')
          .mockReturnValue(mockResult);

        const result = await runtime.linkSubscription(request);

        expect(start).toHaveBeenCalledTimes(1);
        expect(start).toHaveBeenCalledWith(request);
        expect(result).toEqual(mockResult);
      });
    });

    describe('linkSubscriptions', () => {
      it('starts SubscriptionLinkingFlow', async () => {
        const request = {
          linkTo: [{publicationId: 'pub1', publisherPovidedId: 'foo'}],
        };
        const mockResult = {
          anySuccess: true,
          anyFailure: false,
          links: [
            {success: true, publicationId: 'pub1', publisherPovidedId: 'foo'},
          ],
        };
        const start = vi
          .spyOn(SubscriptionLinkingFlow.prototype, 'startMultipleLinks')
          .mockReturnValue(mockResult);

        const result = await runtime.linkSubscriptions(request);

        expect(start).toHaveBeenCalledTimes(1);
        expect(start).toHaveBeenCalledWith(request);
        expect(result).toEqual(mockResult);
      });
    });

    describe('getAvailableInterventions', () => {
      it('starts getAvailableInterventions', async () => {
        const getEntitlementsSpy = vi
          .spyOn(runtime.entitlementsManager_, 'getEntitlements')
          .mockResolvedValue({clone: () => null});
        const mockResult = [];
        const getAvailableInterventionsSpy = vi
          .spyOn(runtime.entitlementsManager_, 'getAvailableInterventions')
          .mockResolvedValue(mockResult);

        const result = await runtime.getAvailableInterventions();

        expect(result).toEqual(mockResult);
        expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
        expect(getAvailableInterventionsSpy).toHaveBeenCalledTimes(1);
        expect(getAvailableInterventionsSpy).toHaveBeenCalledWith();
      });
    });

    describe('processGisCredential', () => {
      it('returns {fromRrm: false} if no credential is provided', async () => {
        const result = await runtime.processGisCredential(
          {},
          {gisClientId: 'client-id'}
        );
        expect(result).toEqual({fromRrm: false});
      });

      it('calls processGisCredentialInternal if credential is provided', async () => {
        vi.spyOn(XhrFetcher.prototype, 'sendPost').mockResolvedValue({});
        const response = {credential: 'token'};
        const params = {gisClientId: 'client-id'};

        const result = await runtime.processGisCredential(response, params);
        expect(result).toEqual({fromRrm: false});
      });
    });
  });
});
