/**
 * Copyright 2020 The Subscribe with Google Authors. All Rights Reserved.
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
import * as runtime from './runtime';
import {
  ActivityResult,
  ActivityResultCode,
} from 'web-activities/activity-ports';
import {AnalyticsEvent, EventOriginator} from '../proto/api_messages';
import {AudienceActionIframeFlow} from './audience-action-flow';
import {AudienceActivityEventListener} from './audience-activity-listener';
import {AutoPromptType} from '../api/basic-subscriptions';
import {
  BasicRuntime,
  ConfiguredBasicRuntime,
  getBasicRuntime,
  installBasicRuntime,
} from './basic-runtime';
import {ClientConfigManager} from './client-config-manager';
import {ClientTheme} from '../api/subscriptions';
import {ContributionsFlow} from './contributions-flow';
import {Entitlements} from '../api/entitlements';
import {EntitlementsManager} from './entitlements-manager';
import {GisInteropManagerStates} from './gis/gis-interop-manager';
import {GlobalDoc} from '../model/doc';
import {InterventionType} from '../api/intervention-type';
import {MeterClientTypes} from '../api/metering';
import {MeterToastApi} from './meter-toast-api';
import {MiniPromptApi} from './mini-prompt-api';
import {MockActivityPort} from '../../test/mock-activity-port';
import {OffersFlow} from './offers-flow';
import {PageConfig} from '../model/page-config';
import {PageConfigResolver} from '../model/page-config-resolver';
import {StorageKeys} from '../utils/constants';
import {Toast} from '../ui/toast';
import {UiPredicates} from '../model/client-config';
import {XhrFetcher} from './fetcher';
import {acceptPortResultData} from './../utils/activity-utils';
import {analyticsEventToGoogleAnalyticsEvent} from './event-type-mapping';
import {createElement} from '../utils/dom';
import {tick} from '../../test/tick';

vi.mock('./runtime', {spy: true});

const DEFAULT_INIT_PARAMS = {
  type: 'NewsArticle',
  isAccessibleForFree: true,
  isPartOfType: ['Product'],
  isPartOfProductId: 'herald-foo-times.com:basic',
};

describes.realWin('installBasicRuntime', (env) => {
  let win;

  beforeEach(() => {
    win = env.win;
  });

  function dep(callback) {
    (win.SWG_BASIC = win.SWG_BASIC || []).push(callback);
  }

  it('should chain and execute dependencies in order', async () => {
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
    installBasicRuntime(win);
    dep(() => {
      progress += '3';
    });
    dep(() => {
      progress += '4';
    });

    // Wait for ready signal.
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

  it('should reuse the same runtime on multiple runs', () => {
    installBasicRuntime(win);
    const runtime1 = getBasicRuntime();
    installBasicRuntime(win);
    expect(getBasicRuntime()).toBe(runtime1);
    expect(win.SWG_BASIC.getDiagnostics()).toEqual({isGisReady: false});
  });

  it('handles recursive calls after installation', async () => {
    installBasicRuntime(win);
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
    installBasicRuntime(win);

    await tick(2);
    expect(progress).toBe('123');
  });
});

describes.realWin('BasicRuntime', (env) => {
  let win;
  let doc;
  let basicRuntime;
  let configuredRuntimeSpy;

  beforeEach(() => {
    win = env.win;
    doc = new GlobalDoc(win);
    vi.spyOn(XhrFetcher.prototype, 'fetchCredentialedJson').mockResolvedValue(
      {}
    );
    vi.spyOn(
      EntitlementsManager.prototype,
      'getEntitlements'
    ).mockResolvedValue(new Entitlements());
    configuredRuntimeSpy = vi.mocked(runtime.ConfiguredRuntime);
    basicRuntime = new BasicRuntime(win);
  });

  describe('initialization', () => {
    let pageConfig;
    let pageConfigPromise;
    let resolveStub;

    beforeEach(() => {
      pageConfig = new PageConfig('pub1', true);
      pageConfigPromise = Promise.resolve(pageConfig);
      resolveStub = vi
        .spyOn(PageConfigResolver.prototype, 'resolveConfig')
        .mockImplementation(() => pageConfigPromise);
    });

    it('should initialize and generate markup as specified', async () => {
      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
      });

      await basicRuntime.configured_(true);

      // init should have written the LD+JSON markup.
      const elements = doc
        .getRootNode()
        .querySelectorAll('script[type="application/ld+json"]');
      expect(elements).toHaveLength(1);

      // PageConfigResolver should have been created and attempted to resolve
      // the PageConfig.
      expect(resolveStub).toHaveBeenCalledTimes(1);

      // Default metering handler in entitlements-manager should be enabled
      // for BasicRuntime.
      expect(
        configuredRuntimeSpy.mock.calls[0][2].enableDefaultMeteringHandler
      ).toBe(true);
    });

    it('should not register default login callback in init if custom callback was already set', async () => {
      const customLoginCallback = vi.fn();
      basicRuntime.setOnLoginRequest(customLoginCallback);
      const setOnLoginRequestSpy = vi.spyOn(basicRuntime, 'setOnLoginRequest');

      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
      });

      await basicRuntime.configured_(true);
      expect(setOnLoginRequestSpy).not.toHaveBeenCalled();
    });

    it('should try to check the page config resolver after initial configuration', async () => {
      const checkStub = vi
        .spyOn(PageConfigResolver.prototype, 'check')
        .mockImplementation(() => {});
      // Simulate the resolver still resolving the page config.
      pageConfigPromise = new Promise(() => {});
      basicRuntime.configured_(true);
      basicRuntime.configured_(true);
      expect(resolveStub).toHaveBeenCalledTimes(1);
      expect(checkStub).toHaveBeenCalledTimes(1);
    });

    it('should fail when config lookup fails', async () => {
      pageConfigPromise = Promise.reject('config broken');

      await expect(basicRuntime.configured_(true)).rejects.toThrow(
        /config broken/
      );
    });

    it('should initialize and save client options', async () => {
      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        clientOptions: {
          disableButton: false,
          forceLangInIframes: true,
          lang: 'fr',
          theme: ClientTheme.DARK,
        },
      });
      expect(basicRuntime.clientOptions_).toEqual({
        disableButton: false,
        forceLangInIframes: true,
        lang: 'fr',
        theme: ClientTheme.DARK,
      });
    });

    it('should not force lang if html attribute and clientOptions not set', async () => {
      win.document.documentElement.lang = '';

      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        clientOptions: {
          disableButton: false,
          theme: ClientTheme.DARK,
        },
      });

      expect(basicRuntime.clientOptions_).toEqual({
        disableButton: false,
        forceLangInIframes: false,
        lang: '',
        theme: ClientTheme.DARK,
      });
    });

    it('should force lang if html attribute set', async () => {
      win.document.documentElement.lang = 'pt-br';

      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        clientOptions: {
          disableButton: false,
          theme: ClientTheme.DARK,
        },
      });

      expect(basicRuntime.clientOptions_).toEqual({
        disableButton: false,
        forceLangInIframes: true,
        lang: 'pt-br',
        theme: ClientTheme.DARK,
      });
    });

    it('should force lang if clientOptions set', async () => {
      win.document.documentElement.lang = '';

      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        clientOptions: {
          lang: 'pt-br',
          disableButton: false,
          theme: ClientTheme.DARK,
        },
      });

      expect(basicRuntime.clientOptions_).toEqual({
        disableButton: false,
        forceLangInIframes: true,
        lang: 'pt-br',
        theme: ClientTheme.DARK,
      });
    });

    it('preferr clientOptions over lang if both are set ', async () => {
      win.document.documentElement.lang = 'pt-br';

      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        clientOptions: {
          lang: 'fr',
          disableButton: false,
          theme: ClientTheme.DARK,
        },
      });

      expect(basicRuntime.clientOptions_).toEqual({
        disableButton: false,
        forceLangInIframes: true,
        lang: 'fr',
        theme: ClientTheme.DARK,
      });
    });

    it('should allow caller to disable default metering handler', async () => {
      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        disableDefaultMeteringHandler: true,
      });

      await basicRuntime.configured_(true);

      expect(
        configuredRuntimeSpy.mock.calls[0][2].enableDefaultMeteringHandler
      ).toBe(false);
    });

    it('should set publisherProvidedId after initialization', async () => {
      basicRuntime.init({
        isPartOfType: ['Product'],
        isPartOfProductId: 'herald-foo-times.com:basic',
        publisherProvidedId: 'publisherProvidedId',
      });

      await basicRuntime.configured_(true);

      expect(basicRuntime.config_.publisherProvidedId).toBe(
        'publisherProvidedId'
      );
    });

    [
      {
        isAccessibleForFree: true,
        isPartOfProductId: 'publication:openaccess',
        isAccessibleFromProductId: true,
      },
      {
        isAccessibleForFree: true,
        isPartOfProductId: 'publication:notopen',
        isAccessibleFromProductId: true,
      },
      {
        isAccessibleForFree: false,
        isPartOfProductId: 'publication:openaccess',
        isAccessibleFromProductId: false,
      },
      {
        isAccessibleForFree: false,
        isPartOfProductId: 'publication:notopen',
        isAccessibleFromProductId: false,
      },
      {
        isAccessibleForFree: undefined,
        isPartOfProductId: 'publication:openaccess',
        isAccessibleFromProductId: true,
      },
      {
        isAccessibleForFree: undefined,
        isPartOfProductId: 'publication:notopen',
        isAccessibleFromProductId: false,
      },
    ].forEach(
      ({isAccessibleForFree, isPartOfProductId, isAccessibleFromProductId}) => {
        it(`writes page config with isAccessibleForFree=${isAccessibleFromProductId} when isAccessibleForFree=${isAccessibleForFree} and isPartOfProductId=${isPartOfProductId}`, async () => {
          const writePageConfigStub = vi
            .spyOn(basicRuntime, 'writePageConfig_')
            .mockImplementation(() => {});

          basicRuntime.init({
            type: 'NewsArticle',
            isAccessibleForFree,
            isPartOfType: ['Product'],
            isPartOfProductId,
          });

          expect(writePageConfigStub).toHaveBeenCalledWith({
            type: 'NewsArticle',
            isAccessibleForFree: isAccessibleFromProductId,
            isPartOfType: ['Product'],
            isPartOfProductId,
          });
        });
      }
    );

    [
      {
        isAccessibleForFree: true,
        isPartOfProductId: 'publication:openaccess',
        isClosable: true,
        contentType: 'OPEN',
      },
      {
        isAccessibleForFree: true,
        isPartOfProductId: 'publication:notopen',
        isClosable: true,
        contentType: 'OPEN',
      },
      {
        isAccessibleForFree: false,
        isPartOfProductId: 'publication:openaccess',
        isClosable: false,
        contentType: 'CLOSED',
      },
      {
        isAccessibleForFree: false,
        isPartOfProductId: 'publication:notopen',
        isClosable: false,
        contentType: 'CLOSED',
      },
      {
        isAccessibleForFree: undefined,
        isPartOfProductId: 'publication:openaccess',
        isClosable: true,
        contentType: 'OPEN',
      },
      {
        isAccessibleForFree: undefined,
        isPartOfProductId: 'publication:notopen',
        isClosable: undefined,
        contentType: 'CLOSED',
      },
    ].forEach(
      ({isAccessibleForFree, isPartOfProductId, isClosable, contentType}) => {
        it(`shows autoPrompt with isClosable=${isClosable} when isAccessibleForFree=${isAccessibleForFree} and isPartOfProductId=${isPartOfProductId}`, async () => {
          const setupAndShowAutoPromptStub = vi
            .spyOn(basicRuntime, 'setupAndShowAutoPrompt')
            .mockImplementation(() => {});

          basicRuntime.init({
            type: 'NewsArticle',
            isAccessibleForFree,
            isPartOfType: ['Product'],
            isPartOfProductId,
            autoPromptType: 'none',
          });

          expect(setupAndShowAutoPromptStub).toHaveBeenCalledWith({
            autoPromptType: 'none',
            alwaysShow: false,
            isClosable,
            contentType,
          });
        });
      }
    );

    it('should set gisInterop config flag', async () => {
      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        gisInterop: true,
      });

      await basicRuntime.configured_(true);

      expect(configuredRuntimeSpy.mock.calls[0][3].gisInterop).toBe(true);
    });

    it('should create GisInteropManager when gisInterop is true', async () => {
      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        gisInterop: true,
      });

      const configuredRuntime = await basicRuntime.configured_(true);

      expect(configuredRuntime.gisInteropManager()).toBeTruthy();
    });

    it('should NOT create GisInteropManager when gisInterop is false', async () => {
      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
        gisInterop: false,
      });

      const configuredRuntime = await basicRuntime.configured_(true);
      expect(configuredRuntime.gisInteropManager()).toBeFalsy();
    });

    it('should return getDiagnostics().isGisReady false initially', () => {
      expect(basicRuntime.getDiagnostics().isGisReady).toBe(false);
    });

    it('should delegate getDiagnostics to configuredInstance after configuration', async () => {
      basicRuntime.init({
        ...DEFAULT_INIT_PARAMS,
      });
      await basicRuntime.configured_(true);
      expect(basicRuntime.getDiagnostics().isGisReady).toBe(false);
    });
  });

  describe('configured', () => {
    let pageConfig;
    let configuredBasicRuntime;
    let getArticleStub;

    beforeEach(() => {
      pageConfig = new PageConfig('pub1');
      configuredBasicRuntime = new ConfiguredBasicRuntime(doc, pageConfig);

      vi.spyOn(basicRuntime, 'configured_').mockImplementation(() =>
        Promise.resolve(configuredBasicRuntime)
      );

      getArticleStub = vi
        .spyOn(configuredBasicRuntime.entitlementsManager(), 'getArticle')
        .mockResolvedValue({clientConfig: {}});
    });

    it('should create a SwG classic ConfiguredRuntime', async () => {
      expect(configuredBasicRuntime.configuredClassicRuntime()).toBeTruthy();
    });

    it('should delegate "setOnEntitlementsResponse" to ConfiguredBasicRuntime', async () => {
      const callback = () => {};
      const setOnEntitlementsResponseSpy = vi
        .spyOn(configuredBasicRuntime, 'setOnEntitlementsResponse')
        .mockImplementation(() => {});

      await basicRuntime.setOnEntitlementsResponse(callback);

      expect(setOnEntitlementsResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnEntitlementsResponseSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnEntitlementsResponse" to the shared ConfiguredRuntime', async () => {
      const callback = () => {};
      const setOnEntitlementsResponseSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'setOnEntitlementsResponse'
        )
        .mockImplementation(() => {});

      await basicRuntime.setOnEntitlementsResponse(callback);

      expect(setOnEntitlementsResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnEntitlementsResponseSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnPaymentResponse" to ConfiguredBasicRuntime', async () => {
      const callback = () => {};
      const setOnPaymentResponseSpy = vi
        .spyOn(configuredBasicRuntime, 'setOnPaymentResponse')
        .mockImplementation(() => {});

      await basicRuntime.setOnPaymentResponse(callback);

      expect(setOnPaymentResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnPaymentResponseSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "setOnPaymentResponse" to ConfiguredRuntime', async () => {
      const callback = () => {};
      const setOnPaymentResponseSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'setOnPaymentResponse'
        )
        .mockImplementation(() => {});

      await basicRuntime.setOnPaymentResponse(callback);

      expect(setOnPaymentResponseSpy).toHaveBeenCalledTimes(1);
      expect(setOnPaymentResponseSpy).toHaveBeenCalledWith(callback);
    });

    it('should delegate "processGisCredential" to ConfiguredBasicRuntime', async () => {
      const response = {credential: 'token'};
      const params = {gisClientId: 'client-id'};
      const mockResult = {fromRrm: true};
      const processGisCredentialSpy = vi
        .spyOn(configuredBasicRuntime, 'processGisCredential')
        .mockResolvedValue(mockResult);

      const result = await basicRuntime.processGisCredential(response, params);

      expect(processGisCredentialSpy).toHaveBeenCalledTimes(1);
      expect(processGisCredentialSpy).toHaveBeenCalledWith(response, params);
      expect(result).toEqual(mockResult);
    });

    it('should delegate "setOnLoginRequest" to ConfiguredBasicRuntime without callback', async () => {
      const setOnLoginRequestSpy = vi
        .spyOn(configuredBasicRuntime, 'setOnLoginRequest')
        .mockImplementation(() => {});

      await basicRuntime.setOnLoginRequest();

      expect(setOnLoginRequestSpy).toHaveBeenCalledTimes(1);
      expect(setOnLoginRequestSpy).toHaveBeenCalledWith(undefined);
    });

    it('should delegate "setOnLoginRequest" to ConfiguredBasicRuntime with callback', async () => {
      const callback = () => {};
      const setOnLoginRequestSpy = vi
        .spyOn(configuredBasicRuntime, 'setOnLoginRequest')
        .mockImplementation(() => {});

      await basicRuntime.setOnLoginRequest(callback);

      expect(setOnLoginRequestSpy).toHaveBeenCalledTimes(1);
      expect(setOnLoginRequestSpy).toHaveBeenCalledWith(callback);
    });

    it('should not overwrite custom login request callback with default', async () => {
      vi.spyOn(
        configuredBasicRuntime,
        'setupDefaultLoginRequestCallback_'
      ).mockImplementation(() => {});

      const callback = () => {};
      const setOnLoginRequestSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'setOnLoginRequest'
        )
        .mockImplementation(() => {});

      await basicRuntime.setOnLoginRequest(callback);

      // This should be ignored because a custom callback has already been set.
      await basicRuntime.setOnLoginRequest();

      expect(setOnLoginRequestSpy).toHaveBeenCalledTimes(1);
      expect(setOnLoginRequestSpy).toHaveBeenCalledWith(callback);
    });

    it('should overwrite default login request callback with custom callback', async () => {
      vi.spyOn(
        configuredBasicRuntime,
        'setupDefaultLoginRequestCallback_'
      ).mockImplementation(() => {});

      // First, simulate init() which registers the default callback
      await basicRuntime.setOnLoginRequest();

      const callback = () => {};
      const setOnLoginRequestSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'setOnLoginRequest'
        )
        .mockImplementation(() => {});

      // Second, register custom callback which should overwrite the default
      await basicRuntime.setOnLoginRequest(callback);

      expect(setOnLoginRequestSpy).toHaveBeenCalledTimes(1);
      expect(setOnLoginRequestSpy).toHaveBeenCalledWith(callback);
    });

    it('should trigger login request using default behavior', async () => {
      configuredBasicRuntime.setOnLoginRequest();

      const openStub = vi
        .spyOn(configuredBasicRuntime.activities(), 'open')
        .mockImplementation(() => {});
      await configuredBasicRuntime
        .callbacks()
        .triggerLoginRequest({linkRequested: true});

      expect(openStub).toHaveBeenCalledTimes(1);
      expect(openStub).toHaveBeenCalledWith(
        'CHECK_ENTITLEMENTS',
        'https://news.google.com/swg/ui/v1/checkentitlements?_=_&publicationId=pub1',
        '_blank',
        {publicationId: 'pub1', _client: 'SwG 0.0.0'},
        {'width': 600, 'height': 600}
      );
    });

    it('should trigger login request using custom callback', async () => {
      const callback = vi.fn();
      configuredBasicRuntime.setOnLoginRequest(callback);

      await configuredBasicRuntime
        .callbacks()
        .triggerLoginRequest({linkRequested: true});

      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith({linkRequested: true});
    });

    it('should delegate "processEntitlements"', async () => {
      const onResultSpy = vi
        .spyOn(configuredBasicRuntime.activities(), 'onResult')
        .mockImplementation(() => {});
      await basicRuntime.processEntitlements();
      expect(onResultSpy).toHaveBeenCalledTimes(1);
      expect(onResultSpy).toHaveBeenCalledWith(
        'CHECK_ENTITLEMENTS',
        expect.any(Function)
      );
      const handler = onResultSpy.mock.calls[0][1];
      expect(handler).toBeTruthy();

      const port = new MockActivityPort();
      port.onResizeRequest = () => {};
      port.whenReady = () => Promise.resolve();
      const result = new ActivityResult(
        ActivityResultCode.OK,
        {'jwt': 'abc', 'usertoken': 'xyz'},
        'MODE',
        'https://news.google.com',
        true,
        true
      );
      port.acceptResult = () => Promise.resolve(result);
      vi.spyOn(Toast.prototype, 'open').mockImplementation(() => {});

      await handler(port);

      const data = await acceptPortResultData(
        port,
        'https://news.google.com',
        true,
        false
      );
      expect(data['jwt']).toBe('abc');
      expect(data['usertoken']).toBe('xyz');
    });

    it('should delegate "setupAndShowAutoPrompt"', async () => {
      const options = {alwaysShow: true, isAccessibleForFree: true};
      const setupAndShowAutoPromptSpy = vi
        .spyOn(configuredBasicRuntime, 'setupAndShowAutoPrompt')
        .mockImplementation(() => {});

      await basicRuntime.setupAndShowAutoPrompt(options);

      expect(setupAndShowAutoPromptSpy).toHaveBeenCalledTimes(1);
      expect(setupAndShowAutoPromptSpy).toHaveBeenCalledWith(options);
    });

    it('should delegate "dismissSwgUI"', async () => {
      const dismissSpy = vi
        .spyOn(configuredBasicRuntime, 'dismissSwgUI')
        .mockImplementation(() => {});

      await basicRuntime.dismissSwgUI();

      expect(dismissSpy).toHaveBeenCalledTimes(1);
    });

    it('should call attach on all buttons with the correct attribute if buttons should be enable', async () => {
      // Set up buttons on the doc.
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      const contributionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'contribution',
      });
      doc.getBody().appendChild(subscriptionButton);
      doc.getBody().appendChild(contributionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(true);
      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});
      const showContributionOptionsSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'showContributionOptions'
        )
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await subscriptionButton.click();
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: true,
      });

      await contributionButton.click();
      expect(showContributionOptionsSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledWith({
        isClosable: true,
      });
    });

    it('should extract configurationId from funnel for subscription on closed content funnel', async () => {
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(true);
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      doc.getBody().appendChild(subscriptionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(true);

      getArticleStub.mockResolvedValue({
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'sub_config_id',
                type: InterventionType.TYPE_SUBSCRIPTION,
              },
            ],
          },
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });

      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await subscriptionButton.click();
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: true,
        configurationId: 'sub_config_id',
      });
    });

    it('should extract configurationId from funnel for contribution on open content funnel', async () => {
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(false);
      const contributionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'contribution',
      });
      doc.getBody().appendChild(contributionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(true);

      getArticleStub.mockResolvedValue({
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'contrib_config_id',
                type: InterventionType.TYPE_CONTRIBUTION,
              },
            ],
          },
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });

      const showContributionOptionsSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'showContributionOptions'
        )
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await contributionButton.click();
      expect(showContributionOptionsSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledWith({
        isClosable: true,
        configurationId: 'contrib_config_id',
      });
    });

    it('should extract configurationId from audienceActions for subscription on open content funnel', async () => {
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(false);
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      doc.getBody().appendChild(subscriptionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(true);

      getArticleStub.mockResolvedValue({
        audienceActions: {
          actions: [
            {
              type: InterventionType.TYPE_SUBSCRIPTION,
              configurationId: 'sub_audience_id',
            },
          ],
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });

      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await subscriptionButton.click();
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: true,
        configurationId: 'sub_audience_id',
      });
    });

    it('should extract configurationId from audienceActions not in interventions for subscription on open content funnel', async () => {
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(false);
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      doc.getBody().appendChild(subscriptionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(true);

      getArticleStub.mockResolvedValue({
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'sub_config_id_1',
                type: InterventionType.TYPE_SUBSCRIPTION,
              },
            ],
          },
        },
        audienceActions: {
          actions: [
            {
              type: InterventionType.TYPE_SUBSCRIPTION,
              configurationId: 'sub_config_id_1',
            },
            {
              type: InterventionType.TYPE_SUBSCRIPTION,
              configurationId: 'sub_config_id_2',
            },
          ],
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });

      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await subscriptionButton.click();
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: true,
        configurationId: 'sub_config_id_2',
      });
    });

    it('should extract configurationId from audienceActions for subscription on open content funnel when only one action exists even if in interventions', async () => {
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(false);
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      doc.getBody().appendChild(subscriptionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(true);

      getArticleStub.mockResolvedValue({
        actionOrchestration: {
          interventionFunnel: {
            interventions: [
              {
                configId: 'sub_config_id_1',
                type: InterventionType.TYPE_SUBSCRIPTION,
              },
            ],
          },
        },
        audienceActions: {
          actions: [
            {
              type: InterventionType.TYPE_SUBSCRIPTION,
              configurationId: 'sub_config_id_1',
            },
          ],
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });

      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await subscriptionButton.click();
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: true,
        configurationId: 'sub_config_id_1',
      });
    });

    it('should extract configurationId from audienceActions when multiple actions exist and no interventions funnel', async () => {
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(false);
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      doc.getBody().appendChild(subscriptionButton);

      vi.spyOn(
        configuredBasicRuntime.clientConfigManager(),
        'shouldEnableButton'
      ).mockResolvedValue(true);

      getArticleStub.mockResolvedValue({
        audienceActions: {
          actions: [
            {
              type: InterventionType.TYPE_SUBSCRIPTION,
              configurationId: 'sub_config_id_1',
            },
            {
              type: InterventionType.TYPE_SUBSCRIPTION,
              configurationId: 'sub_config_id_2',
            },
          ],
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });

      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      await subscriptionButton.click();

      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: true,
        configurationId: 'sub_config_id_1',
      });
    });

    it('should not call attach on all buttons if buttons should be disabled', async () => {
      // Set up buttons on the doc.
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      const contributionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'contribution',
      });
      doc.getBody().appendChild(subscriptionButton);
      doc.getBody().appendChild(contributionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(false);
      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});
      const showContributionOptionsSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'showContributionOptions'
        )
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await subscriptionButton.click();
      expect(showOffersSpy).not.toHaveBeenCalled();

      await contributionButton.click();
      expect(showContributionOptionsSpy).not.toHaveBeenCalled();
    });

    it('should set up buttons with non-closable iframes if content is paygated', async () => {
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(true);

      // Set up buttons on the doc.
      const subscriptionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'subscription',
      });
      const contributionButton = createElement(doc.getRootNode(), 'button', {
        'swg-standard-button': 'contribution',
      });
      doc.getBody().appendChild(subscriptionButton);
      doc.getBody().appendChild(contributionButton);

      const shouldEnableButtonSpy = vi
        .spyOn(
          configuredBasicRuntime.clientConfigManager(),
          'shouldEnableButton'
        )
        .mockResolvedValue(true);
      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation(() => {});
      const showContributionOptionsSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime(),
          'showContributionOptions'
        )
        .mockImplementation(() => {});

      await basicRuntime.setupButtons();
      expect(shouldEnableButtonSpy).toHaveBeenCalledTimes(1);

      await subscriptionButton.click();
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: true,
      });

      await contributionButton.click();
      expect(showContributionOptionsSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledWith({
        isClosable: true,
      });
    });

    it('should delegate "processEntitlements"', async () => {
      const processEntitlementsSpy = vi
        .spyOn(configuredBasicRuntime, 'processEntitlements')
        .mockImplementation(() => {});

      await basicRuntime.processEntitlements();

      expect(processEntitlementsSpy).toHaveBeenCalledTimes(1);
    });

    it('should delegate "setupInlineCta"', async () => {
      const setupInlineCtaSpy = vi
        .spyOn(configuredBasicRuntime, 'setupInlineCta')
        .mockImplementation(() => {});

      await basicRuntime.setupInlineCta();

      expect(setupInlineCtaSpy).toHaveBeenCalledTimes(1);
    });
  });
});

describes.realWin('BasicConfiguredRuntime', (env) => {
  let win;
  let pageConfig;

  beforeEach(() => {
    win = Object.assign({}, env.win, {
      ga: () => {},
      setTimeout: (callback) => callback(),
      addEventListener: () => {},
    });
    vi.spyOn(XhrFetcher.prototype, 'fetchCredentialedJson').mockResolvedValue(
      {}
    );
    pageConfig = new PageConfig('pub1:label1', true);
  });

  describe('configured', () => {
    let configuredBasicRuntime;
    let entitlementsStub;

    beforeEach(() => {
      entitlementsStub = vi
        .spyOn(EntitlementsManager.prototype, 'getEntitlements')
        .mockResolvedValue(new Entitlements());
      configuredBasicRuntime = new ConfiguredBasicRuntime(win, pageConfig);
      vi.spyOn(MiniPromptApi.prototype, 'init').mockImplementation(() => {});
    });

    it('should store creationTimestamp', () => {
      expect(configuredBasicRuntime.creationTimestamp()).toBe(0);
      expect(() => configuredBasicRuntime.init()).not.toThrow();
    });

    it('should store and doc and win', () => {
      expect(configuredBasicRuntime.win()).toBe(win);
      expect(configuredBasicRuntime.doc().getWin()).toBe(win);
    });

    it('should return getDiagnostics().isGisReady true when gisInteropManager is not WAITING_FOR_PING', () => {
      const mockManager = {
        getState: vi
          .fn()
          .mockReturnValue(
            GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED
          ),
      };
      vi.spyOn(configuredBasicRuntime, 'gisInteropManager').mockReturnValue(
        mockManager
      );
      expect(configuredBasicRuntime.getDiagnostics().isGisReady).toBe(true);
    });

    it('should return getDiagnostics().isGisReady false when gisInteropManager is WAITING_FOR_PING', () => {
      const mockManager = {
        getState: vi
          .fn()
          .mockReturnValue(GisInteropManagerStates.WAITING_FOR_PING),
      };
      vi.spyOn(configuredBasicRuntime, 'gisInteropManager').mockReturnValue(
        mockManager
      );
      expect(configuredBasicRuntime.getDiagnostics().isGisReady).toBe(false);
    });

    it('should return getDiagnostics().isGisReady false when gisInteropManager is undefined', () => {
      vi.spyOn(configuredBasicRuntime, 'gisInteropManager').mockReturnValue(
        undefined
      );
      expect(configuredBasicRuntime.getDiagnostics().isGisReady).toBe(false);
    });

    it('should return {fromRrm: false} from processGisCredential if no credential is provided', async () => {
      const result = await configuredBasicRuntime.processGisCredential(
        {},
        {gisClientId: 'client-id'}
      );
      expect(result).toEqual({fromRrm: false});
    });

    it('should call processGisCredentialInternal if credential is provided', async () => {
      vi.spyOn(XhrFetcher.prototype, 'sendPost').mockResolvedValue({});
      const result = await configuredBasicRuntime.processGisCredential(
        {credential: 'token'},
        {gisClientId: 'client-id'}
      );
      expect(result).toEqual({fromRrm: false});
    });

    it('should delegate config to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'config')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.config();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate pageConfig to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'pageConfig')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.pageConfig();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate activities to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'activities')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.activities();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate payClient to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'payClient')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.payClient();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate dialogManager to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_,
          'dialogManager'
        )
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.dialogManager();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate entitlementsManager to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_,
          'entitlementsManager'
        )
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.entitlementsManager();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate clientConfigManager to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_,
          'clientConfigManager'
        )
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.clientConfigManager();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate callbacks to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'callbacks')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.callbacks();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate storage to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'storage')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.storage();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate analytics to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'analytics')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.analytics();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should delegate jserror to ConfiguredRuntime', () => {
      const spy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'jserror')
        .mockClear()
        .mockImplementation(() => {});
      configuredBasicRuntime.jserror();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should configure blocking subscription miniprompts to show offers', async () => {
      const getArticleSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.entitlementsManager_,
          'getArticle'
        )
        .mockResolvedValue({
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'config_id',
                  type: 'TYPE_SUBSCRIPTION',
                  closability: 'BLOCKING',
                },
              ],
            },
          },
          audienceActions: {
            actions: [
              {type: 'TYPE_SUBSCRIPTION', configurationId: 'config_id'},
            ],
            engineId: '123',
          },
        });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const getClientConfigSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.clientConfigManager_,
          'getClientConfig'
        )
        .mockResolvedValue({uiPredicates});
      const miniPromptCreateSpy = vi
        .spyOn(
          configuredBasicRuntime.autoPromptManager_.miniPromptAPI_,
          'create'
        )
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupAndShowAutoPrompt({
        autoPromptType: AutoPromptType.SUBSCRIPTION,
      });

      expect(getArticleSpy).toHaveBeenCalled();
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).toHaveBeenCalledTimes(1);
    });

    it('should configure blocking subscription auto prompts to show offers when the desktop viewport is large', async () => {
      const getInnerWidthSpy = vi
        .spyOn(configuredBasicRuntime.autoPromptManager_, 'getInnerWidth_')
        .mockReturnValue(500);
      const getArticleSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.entitlementsManager_,
          'getArticle'
        )
        .mockResolvedValue({
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'config_id',
                  type: 'TYPE_SUBSCRIPTION',
                  closability: 'BLOCKING',
                },
              ],
            },
          },
          audienceActions: {
            actions: [
              {type: 'TYPE_SUBSCRIPTION', configurationId: 'config_id'},
            ],
            engineId: '123',
          },
        });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const getClientConfigSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.clientConfigManager_,
          'getClientConfig'
        )
        .mockResolvedValue({uiPredicates});
      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'showOffers')
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupAndShowAutoPrompt({
        autoPromptType: AutoPromptType.SUBSCRIPTION,
      });

      expect(getInnerWidthSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalled();
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: false,
        shouldAnimateFade: true,
      });
    });

    it('should configure blocking subscription auto prompts to show offers', async () => {
      const getArticleSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.entitlementsManager_,
          'getArticle'
        )
        .mockResolvedValue({
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'config_id',
                  type: 'TYPE_SUBSCRIPTION',
                  closability: 'BLOCKING',
                },
              ],
            },
          },
          audienceActions: {
            actions: [
              {type: 'TYPE_SUBSCRIPTION', configurationId: 'config_id'},
            ],
            engineId: '123',
          },
        });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const getClientConfigSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.clientConfigManager_,
          'getClientConfig'
        )
        .mockResolvedValue({uiPredicates});
      const showOffersSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'showOffers')
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupAndShowAutoPrompt({
        autoPromptType: AutoPromptType.SUBSCRIPTION_LARGE,
      });

      expect(getArticleSpy).toHaveBeenCalled();
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledTimes(1);
      expect(showOffersSpy).toHaveBeenCalledWith({
        isClosable: false,
        shouldAnimateFade: true,
      });
    });

    it('should configure blocking contribution miniprompts to show contribution options', async () => {
      const getArticleSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.entitlementsManager_,
          'getArticle'
        )
        .mockResolvedValue({
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'config_id',
                  type: 'TYPE_CONTRIBUTION',
                  closability: 'BLOCKING',
                },
              ],
            },
          },
          audienceActions: {
            actions: [
              {type: 'TYPE_CONTRIBUTION', configurationId: 'config_id'},
            ],
            engineId: '123',
          },
        });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const getClientConfigSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.clientConfigManager_,
          'getClientConfig'
        )
        .mockResolvedValue({uiPredicates});
      const miniPromptCreateSpy = vi
        .spyOn(
          configuredBasicRuntime.autoPromptManager_.miniPromptAPI_,
          'create'
        )
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupAndShowAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getArticleSpy).toHaveBeenCalled();
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(miniPromptCreateSpy).toHaveBeenCalledTimes(1);
    });

    it('should configure contribution auto prompts to show contribution options when the desktop viewport is large', async () => {
      const getInnerWidthSpy = vi
        .spyOn(configuredBasicRuntime.autoPromptManager_, 'getInnerWidth_')
        .mockReturnValue(500);
      const getArticleSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.entitlementsManager_,
          'getArticle'
        )
        .mockResolvedValue({
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'config_id',
                  type: 'TYPE_CONTRIBUTION',
                  closability: 'DISMISSIBLE',
                },
              ],
            },
          },
          audienceActions: {
            actions: [
              {type: 'TYPE_CONTRIBUTION', configurationId: 'config_id'},
            ],
            engineId: '123',
          },
        });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const getClientConfigSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.clientConfigManager_,
          'getClientConfig'
        )
        .mockResolvedValue({uiPredicates});
      const showContributionOptionsSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_,
          'showContributionOptions'
        )
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupAndShowAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION,
      });

      expect(getInnerWidthSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalled();
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledWith({
        isClosable: true,
        shouldAnimateFade: true,
      });
    });

    it('should configure contribution auto prompts to show contribution options', async () => {
      const getArticleSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.entitlementsManager_,
          'getArticle'
        )
        .mockResolvedValue({
          actionOrchestration: {
            interventionFunnel: {
              interventions: [
                {
                  configId: 'config_id',
                  type: 'TYPE_CONTRIBUTION',
                  closability: 'DISMISSIBLE',
                },
              ],
            },
          },
          audienceActions: {
            actions: [
              {type: 'TYPE_CONTRIBUTION', configurationId: 'config_id'},
            ],
            engineId: '123',
          },
        });
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const getClientConfigSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.clientConfigManager_,
          'getClientConfig'
        )
        .mockResolvedValue({uiPredicates});
      const showContributionOptionsSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_,
          'showContributionOptions'
        )
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupAndShowAutoPrompt({
        autoPromptType: AutoPromptType.CONTRIBUTION_LARGE,
      });

      expect(getArticleSpy).toHaveBeenCalled();
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledTimes(1);
      expect(showContributionOptionsSpy).toHaveBeenCalledWith({
        isClosable: true,
        shouldAnimateFade: true,
      });
    });

    it('should dimiss SwG UI', () => {
      const completeAllSpy = vi
        .spyOn(configuredBasicRuntime.dialogManager(), 'completeAll')
        .mockImplementation(() => {});
      configuredBasicRuntime.dismissSwgUI();
      expect(completeAllSpy).toHaveBeenCalledTimes(1);
    });

    it('should set clientOptions in ClientConfigManager', () => {
      configuredBasicRuntime = new ConfiguredBasicRuntime(
        win,
        pageConfig,
        undefined,
        undefined,
        {theme: ClientTheme.DARK, lang: 'fr'}
      );
      expect(configuredBasicRuntime.clientConfigManager().getLanguage()).toBe(
        'fr'
      );
      expect(configuredBasicRuntime.clientConfigManager().getTheme()).toBe(
        ClientTheme.DARK
      );
    });

    it('should pass ClientOptions to button setup', async () => {
      const clientOptions = {theme: ClientTheme.DARK, lang: 'fr'};
      configuredBasicRuntime = new ConfiguredBasicRuntime(
        win,
        pageConfig,
        /* integr */ undefined,
        /* config */ undefined,
        clientOptions
      );
      vi.spyOn(
        configuredBasicRuntime.clientConfigManager(),
        'shouldEnableButton'
      ).mockResolvedValue(true);
      vi.spyOn(
        configuredBasicRuntime.entitlementsManager(),
        'getArticle'
      ).mockResolvedValue({});
      const attachButtonsSpy = vi
        .spyOn(configuredBasicRuntime.buttonApi_, 'attachButtonsWithAttribute')
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupButtons();

      expect(attachButtonsSpy).toHaveBeenCalledTimes(1);
      expect(attachButtonsSpy).toHaveBeenCalledWith(
        /* attribute */ expect.anything(),
        /* attributeValues */ expect.anything(),
        expect.objectContaining(clientOptions),
        /* attributeValueToCallback */ expect.anything()
      );
    });

    it('should set up Google Analytics event listener and listen to events on startup', async () => {
      expect(
        configuredBasicRuntime.configuredClassicRuntime()
          .googleAnalyticsEventListener_.constructor.name
      ).toBe('GoogleAnalyticsEventListener');
      const gaSpy = vi.spyOn(win, 'ga').mockImplementation(() => {});
      configuredBasicRuntime.eventManager().logEvent({
        eventType: AnalyticsEvent.IMPRESSION_OFFERS,
        eventOriginator: EventOriginator.SWG_CLIENT,
      });
      await configuredBasicRuntime.eventManager().lastAction;
      expect(gaSpy).toHaveBeenCalledTimes(1);
      expect(gaSpy).toHaveBeenCalledWith(
        'send',
        'event',
        analyticsEventToGoogleAnalyticsEvent(AnalyticsEvent.IMPRESSION_OFFERS)
      );
    });

    it('should handle an EntitlementsResponse with jwt and usertoken', async () => {
      const port = new MockActivityPort();
      port.acceptResult = () => {
        const result = new ActivityResult();
        result.data = {'jwt': 'abc', 'usertoken': 'xyz'};
        result.origin = 'https://news.google.com';
        result.originVerified = true;
        result.secureChannel = true;
        return Promise.resolve(result);
      };

      const closeDialogSpy = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime_, 'closeDialog')
        .mockImplementation(() => {});
      const pushNextEntitlementsSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_.entitlementsManager_,
          'pushNextEntitlements'
        )
        .mockImplementation(() => {});
      const storageSetSpy = vi
        .spyOn(configuredBasicRuntime.storage(), 'set')
        .mockImplementation(() => {});

      let toast;
      const toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(function () {
          toast = this;
        });
      await configuredBasicRuntime.entitlementsResponseHandler(port);

      expect(closeDialogSpy).toHaveBeenCalledTimes(1);
      expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(pushNextEntitlementsSpy).toHaveBeenCalledWith('abc');
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith('USER_TOKEN', 'xyz', true);
      expect(toastOpenStub).toHaveBeenCalled();
      expect(toast).not.toBeNull();
      expect(toast.src_).toContain('flavor=basic');
    });

    it('should handle an empty EntitlementsResponse from subscription offers flow', async () => {
      const port = new MockActivityPort();
      port.acceptResult = () => {
        const result = new ActivityResult();
        result.data = {}; // no data
        result.origin = 'https://news.google.com';
        result.originVerified = true;
        result.secureChannel = true;
        return Promise.resolve(result);
      };

      const offersFlow = new OffersFlow(configuredBasicRuntime, {
        skus: ['sku1', 'sku2'],
      });
      const getLastOffersFlowSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_,
          'getLastOffersFlow'
        )
        .mockReturnValue(offersFlow);
      const showNoEntitlementFoundToastSpy = vi
        .spyOn(offersFlow, 'showNoEntitlementFoundToast')
        .mockImplementation(() => {});

      await configuredBasicRuntime.entitlementsResponseHandler(port);

      expect(getLastOffersFlowSpy).toHaveBeenCalledTimes(1);
      expect(getLastOffersFlowSpy).toHaveBeenCalledWith();
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledTimes(1);
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledWith();
    });

    it('should handle an empty EntitlementsResponse from contributions flow', async () => {
      const port = new MockActivityPort();
      port.acceptResult = () => {
        const result = new ActivityResult();
        result.data = {}; // no data
        result.origin = 'https://news.google.com';
        result.originVerified = true;
        result.secureChannel = true;
        return Promise.resolve(result);
      };

      const contributionsFlow = new ContributionsFlow(configuredBasicRuntime, {
        skus: ['sku1', 'sku2'],
      });
      const getLastContributionsFlowSpy = vi
        .spyOn(
          configuredBasicRuntime.configuredClassicRuntime_,
          'getLastContributionsFlow'
        )
        .mockReturnValue(contributionsFlow);
      const showNoEntitlementFoundToastSpy = vi
        .spyOn(contributionsFlow, 'showNoEntitlementFoundToast')
        .mockImplementation(() => {});

      await configuredBasicRuntime.entitlementsResponseHandler(port);

      expect(getLastContributionsFlowSpy).toHaveBeenCalledTimes(1);
      expect(getLastContributionsFlowSpy).toHaveBeenCalledWith();
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledTimes(1);
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledWith();
    });

    it('should handle an empty EntitlementsResponse from audience action flow', async () => {
      const port = new MockActivityPort();
      port.acceptResult = () => {
        const result = new ActivityResult();
        result.data = {}; // no data
        result.origin = 'https://news.google.com';
        result.originVerified = true;
        result.secureChannel = true;
        return Promise.resolve(result);
      };

      const audienceActionFlow = new AudienceActionIframeFlow(
        configuredBasicRuntime,
        {
          action: 'TYPE_REGISTRATION_WALL',
          configurationId: 'configId',
          fallback: undefined,
          autoPromptType: AutoPromptType.CONTRIBUTION,
          calledManually: false,
        }
      );
      const getLastAudienceActionFlowSpy = vi
        .spyOn(
          configuredBasicRuntime.autoPromptManager_,
          'getLastAudienceActionFlow'
        )
        .mockReturnValue(audienceActionFlow);
      const showNoEntitlementFoundToastSpy = vi
        .spyOn(audienceActionFlow, 'showNoEntitlementFoundToast')
        .mockImplementation(() => {});

      await configuredBasicRuntime.entitlementsResponseHandler(port);

      expect(getLastAudienceActionFlowSpy).toHaveBeenCalledTimes(1);
      expect(getLastAudienceActionFlowSpy).toHaveBeenCalledWith();
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledTimes(1);
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledWith();
    });

    it('should handle an empty EntitlementsResponse from meter flow', async () => {
      const port = new MockActivityPort();
      port.acceptResult = () => {
        const result = new ActivityResult();
        result.data = {}; // no data
        result.origin = 'https://news.google.com';
        result.originVerified = true;
        result.secureChannel = true;
        return Promise.resolve(result);
      };

      const meterToastApi = new MeterToastApi(configuredBasicRuntime, {
        meterClientType: MeterClientTypes.METERED_BY_GOOGLE.valueOf(),
        meterClientUserAttribute: 'standard_registered_user',
      });
      const getLastMeterToastSpy = vi
        .spyOn(
          configuredBasicRuntime.entitlementsManager(),
          'getLastMeterToast'
        )
        .mockReturnValue(meterToastApi);
      const showNoEntitlementFoundToastSpy = vi
        .spyOn(meterToastApi, 'showNoEntitlementFoundToast')
        .mockImplementation(() => {});

      await configuredBasicRuntime.entitlementsResponseHandler(port);

      expect(getLastMeterToastSpy).toHaveBeenCalledTimes(1);
      expect(getLastMeterToastSpy).toHaveBeenCalledWith();
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledTimes(1);
      expect(showNoEntitlementFoundToastSpy).toHaveBeenCalledWith();
    });

    it('should handle an empty EntitlementsResponse with no active flow', async () => {
      const port = new MockActivityPort();
      port.acceptResult = () => {
        const result = new ActivityResult();
        result.data = {}; // no data
        result.origin = 'https://news.google.com';
        result.originVerified = true;
        result.secureChannel = true;
        return Promise.resolve(result);
      };

      let toast;
      const toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(function () {
          toast = this;
        });

      await configuredBasicRuntime.entitlementsResponseHandler(port);

      expect(toastOpenStub).toHaveBeenCalled();
      expect(toast).not.toBeNull();
      expect(toast.src_).toContain('flavor=custom');
      expect(toast.src_).toContain(
        `customText=${encodeURIComponent('No membership found')}`
      );
    });

    it('should handle EntitlementsResponse with jwt and no usertoken', async () => {
      const port = new MockActivityPort();
      port.acceptResult = () => {
        const result = new ActivityResult();
        result.data = {jwt: 'jwt-without-usertoken'};
        result.origin = 'https://news.google.com';
        result.originVerified = true;
        result.secureChannel = true;
        return Promise.resolve(result);
      };
      const storageSetSpy = vi.spyOn(configuredBasicRuntime.storage(), 'set');
      const pushNextSpy = vi
        .spyOn(
          configuredBasicRuntime.entitlementsManager(),
          'pushNextEntitlements'
        )
        .mockImplementation(() => {});
      vi.spyOn(Toast.prototype, 'open').mockImplementation(() => {});

      await configuredBasicRuntime.entitlementsResponseHandler(port);

      expect(pushNextSpy).toHaveBeenCalledWith('jwt-without-usertoken');
      expect(storageSetSpy).not.toHaveBeenCalledWith(
        StorageKeys.USER_TOKEN,
        expect.anything(),
        true
      );
    });

    it('passes getEntitlements to fetchClientConfig', async () => {
      const entitlements = new Entitlements(
        'foo.service',
        'RaW',
        [],
        null,
        null
      );
      entitlementsStub.mockResolvedValue(entitlements);
      const clientConfigManagerStub = vi
        .spyOn(ClientConfigManager.prototype, 'fetchClientConfig')
        .mockImplementation(() => {});

      configuredBasicRuntime = new ConfiguredBasicRuntime(win, pageConfig);

      expect(clientConfigManagerStub).toHaveBeenCalled();
      expect(await clientConfigManagerStub.mock.calls[0][0]).toEqual(
        entitlements
      );
    });

    it('handles rejected getEntitlements without unhandled rejections', async () => {
      entitlementsStub.mockRejectedValue(new Error('entitlements failed'));

      // Locked page: start() caches responsePromise_, so the second
      // getEntitlements() promise passed to fetchClientConfig is ignored.
      const lockedRuntime = new ConfiguredBasicRuntime(win, pageConfig);
      await expect(
        lockedRuntime.clientConfigManager().getClientConfig()
      ).rejects.toThrow('entitlements failed');

      // Unlocked page: fetchClientConfig still waits on the original rejecting
      // entitlements promise rather than treating it as resolved.
      const unlockedRuntime = new ConfiguredBasicRuntime(
        win,
        new PageConfig('pub1:label1', false)
      );
      await expect(
        unlockedRuntime.clientConfigManager().getClientConfig()
      ).rejects.toThrow('entitlements failed');
    });

    it('should set up Audience Activity event listener and listen to events on startup', async () => {
      const startSpy = vi
        .spyOn(AudienceActivityEventListener.prototype, 'start')
        .mockImplementation(() => {});

      configuredBasicRuntime = new ConfiguredBasicRuntime(win, pageConfig);

      expect(startSpy).toHaveBeenCalledTimes(1);
    });

    it('should enable METERED_BY_GOOGLE on the entitlements manager if the page is locked', () => {
      const entitlementsStub = vi
        .spyOn(EntitlementsManager.prototype, 'enableMeteredByGoogle')
        .mockImplementation(() => {});
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(true);

      configuredBasicRuntime = new ConfiguredBasicRuntime(win, pageConfig);

      expect(entitlementsStub).toHaveBeenCalledTimes(1);
    });

    it('should not enable METERED_BY_GOOGLE on the entitlements manager if the page is unlocked', () => {
      const entitlementsStub = vi
        .spyOn(EntitlementsManager.prototype, 'enableMeteredByGoogle')
        .mockImplementation(() => {});
      vi.spyOn(pageConfig, 'isLocked').mockReturnValue(false);

      configuredBasicRuntime = new ConfiguredBasicRuntime(win, pageConfig);

      expect(entitlementsStub).not.toHaveBeenCalled();
    });

    it('should set onOffersFlowRequest to handle clicks on the Metering Toast "Subscribe" button', async () => {
      expect(configuredBasicRuntime.configuredClassicRuntime()).toBeTruthy();
      expect(
        configuredBasicRuntime
          .configuredClassicRuntime()
          .callbacks()
          .hasOffersFlowRequestCallback()
      ).toBe(true);
    });

    it('should dismiss the active dialog and call showOffers when offers flow request is triggered', async () => {
      let offersOptions = null;
      const showOffersStub = vi
        .spyOn(configuredBasicRuntime.configuredClassicRuntime(), 'showOffers')
        .mockImplementation((options) => {
          offersOptions = options;
        });
      const completeAllStub = vi
        .spyOn(configuredBasicRuntime.dialogManager(), 'completeAll')
        .mockImplementation(() => {});
      await configuredBasicRuntime.callbacks().triggerOffersFlowRequest();
      expect(showOffersStub).toHaveBeenCalledTimes(1);
      expect(completeAllStub).toHaveBeenCalledTimes(1);
      expect(offersOptions.isClosable).toBe(true);
    });

    it('should configure inline CTA', async () => {
      const attachInlineCtasSpy = vi
        .spyOn(
          configuredBasicRuntime.inlineCtaApi_,
          'attachInlineCtasWithAttribute'
        )
        .mockImplementation(() => {});

      await configuredBasicRuntime.setupInlineCta();

      expect(attachInlineCtasSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('GisInteropManager integration', () => {
    beforeEach(() => {
      win.addEventListener = vi.fn();
      vi.spyOn(
        EntitlementsManager.prototype,
        'getEntitlements'
      ).mockResolvedValue(new Entitlements());
    });

    it('should instantiate GisInteropManager by default', () => {
      new ConfiguredBasicRuntime(win, pageConfig);

      expect(win.addEventListener).toHaveBeenCalledWith(
        'message',
        expect.any(Function)
      );
    });

    it('should instantiate GisInteropManager when enabled', () => {
      new ConfiguredBasicRuntime(win, pageConfig, /* integr */ undefined, {
        gisInterop: true,
      });

      expect(win.addEventListener).toHaveBeenCalledWith(
        'message',
        expect.any(Function)
      );
    });

    it('should NOT instantiate GisInteropManager when disabled', () => {
      new ConfiguredBasicRuntime(win, pageConfig, /* integr */ undefined, {
        gisInterop: false,
      });

      expect(win.addEventListener).not.toHaveBeenCalledWith(
        'message',
        expect.any(Function)
      );
    });
  });
});
