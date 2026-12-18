/**
 * Copyright 2025 The Subscribe with Google Authors. All Rights Reserved.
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

import * as CtaUtils from '../utils/cta-utils';
import * as Utils from '../utils/survey-utils';
import {ActivityIframeView} from '../ui/activity-iframe-view';
import {ActivityPorts} from '../components/activities';
import {Callbacks} from './callbacks';
import {ClientConfig, UiPredicates} from '../model/client-config';
import {ClientConfigManager} from './client-config-manager';
import {ClientEventManager} from './client-event-manager';
import {
  CompleteAudienceActionResponse,
  SkuSelectedResponse,
  SurveyDataTransferRequest,
  ViewSubscriptionsResponse,
} from '../proto/api_messages';
import {Entitlements} from '../api/entitlements';
import {EntitlementsManager} from './entitlements-manager';
import {GlobalDoc} from '../model/doc';
import {InlineCtaApi} from './inline-cta-api';
import {MockActivityPort} from '../../test/mock-activity-port';
import {MockDeps} from '../../test/mock-deps';
import {PageConfig} from '../model/page-config';
import {Storage} from './storage';
import {StorageKeys} from '../utils/constants';
import {SubscriptionFlows} from '../api/subscriptions';
import {Toast} from '../ui/toast';
import {XhrFetcher} from './fetcher';
import {createElement} from '../utils/dom';

vi.mock('../utils/cta-utils', {spy: true});
vi.mock('../utils/survey-utils', {spy: true});

const CONTRIBUTION_INTERVENTION = {
  type: 'TYPE_CONTRIBUTION',
  configurationId: 'contribution_config_id',
};
const SUBSCRIPTION_INTERVENTION = {
  type: 'TYPE_SUBSCRIPTION',
  configurationId: 'subscription_config_id',
};
const SURVEY_INTERVENTION = {
  type: 'TYPE_REWARDED_SURVEY',
  configurationId: 'survey_config_id',
};
const NEWSLETTER_INTERVENTION = {
  type: 'TYPE_NEWSLETTER_SIGNUP',
  configurationId: 'newsletter_config_id',
};
const REWARDED_AD_INTERVENTION = {
  type: 'TYPE_REWARDED_AD',
  configurationId: 'rewarded_ad_config_id',
};
const CURRENT_TIME = 1615416442000;
const EXPECTED_TIME_STRING = '1615416442000';

describes.realWin('InlineCtaApi', (env) => {
  let inlineCtaApi;
  let win;
  let deps;
  let doc;
  let pageConfig;
  let fetcher;
  let eventManager;
  let eventManagerCallback;
  let entitlementsManager;
  let clientConfigManager;
  let callbacks;
  let activityPort;
  let storage;
  let getArticleSpy;
  let entitlements;
  let getEntitlementsSpy;
  let newsletterSnippet;
  let port;
  let onResizeRequestCallback;
  let messageMap;
  const productId = 'pub1:label1';
  const pubId = 'pub1';

  beforeEach(() => {
    deps = new MockDeps();
    messageMap = {};
    win = Object.assign({}, env.win, {
      gtag: () => {},
      ga: () => {},
      dataLayer: {push: () => {}},
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    win.setTimeout = (callback) => callback();
    newsletterSnippet = createElement(win.document, 'div', {
      'rrm-inline-cta': 'newsletter_config_id',
    });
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

    callbacks = new Callbacks();
    vi.spyOn(deps, 'callbacks').mockReturnValue(callbacks);

    fetcher = new XhrFetcher(win);
    entitlementsManager = new EntitlementsManager(
      win,
      pageConfig,
      fetcher,
      deps
    );
    vi.spyOn(deps, 'entitlementsManager').mockReturnValue(entitlementsManager);

    clientConfigManager = new ClientConfigManager(deps, pubId, fetcher);
    vi.spyOn(deps, 'clientConfigManager').mockReturnValue(clientConfigManager);

    activityPort = new ActivityPorts(deps);
    vi.spyOn(deps, 'activities').mockReturnValue(activityPort);

    vi.spyOn(ActivityIframeView.prototype, 'on').mockImplementation(
      (ctor, cb) => {
        const messageType = new ctor();
        const label = messageType.label();
        messageMap[label] = cb;
      }
    );

    storage = new Storage(win, pageConfig);
    storage.set = () => Promise.resolve(null);
    vi.spyOn(deps, 'storage').mockReturnValue(storage);

    inlineCtaApi = new InlineCtaApi(deps);

    port = new MockActivityPort();
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    vi.spyOn(port, 'onResizeRequest').mockImplementation((callback) => {
      onResizeRequestCallback = callback;
      return true;
    });
    vi.useFakeTimers();
    vi.setSystemTime(CURRENT_TIME);
  });

  it('should be listening for events from the events manager', () => {
    expect(eventManagerCallback).not.toBeNull();
  });

  it('should not render CTA if no inline elements', async () => {
    await inlineCtaApi.attachInlineCtasWithAttribute({});

    const iframe = win.document.querySelector('iframe');
    expect(iframe).toBe(null);
  });

  describe('Helper Functions', () => {
    it('getUrl returns correct url', () => {
      const urlPrefix = '/url_prefix';
      const resultUrl =
        'https://news.google.com/swg/ui/v1/url_prefix?_=_&origin=about%3Asrcdoc&configurationId=survey_config_id&isClosable=true&calledManually=false&previewEnabled=false&publicationId=pub1&ctaMode=CTA_MODE_INLINE&gisMode=GIS_MODE_DISABLED';

      const url = inlineCtaApi.getUrl_(
        urlPrefix,
        SURVEY_INTERVENTION.configurationId
      );

      expect(url).toBe(resultUrl);
    });

    it('clearInlineCta remove inline CTA from page', () => {
      const inlineCta = createElement(win.document, 'iframe');
      newsletterSnippet.appendChild(inlineCta);

      inlineCtaApi.clearInlineCta_(newsletterSnippet);

      expect(newsletterSnippet.firstChild).toBeNull();

      // Calling again when empty should be a safe no-op.
      expect(() =>
        inlineCtaApi.clearInlineCta_(newsletterSnippet)
      ).not.toThrow();
    });
  });

  describe('Non-mon CTA Rendering', () => {
    let getClientConfigSpy;
    let openIframeSpy;

    beforeEach(() => {
      win.document.body.appendChild(newsletterSnippet);
      entitlements = new Entitlements();
      getEntitlementsSpy = vi.spyOn(entitlementsManager, 'getEntitlements');
      getArticleSpy = vi.spyOn(entitlementsManager, 'getArticle');
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy = vi
        .spyOn(clientConfigManager, 'getClientConfig')
        .mockReturnValue(clientConfig);
      openIframeSpy = vi
        .spyOn(activityPort, 'openIframe')
        .mockResolvedValue(port);
    });

    it('should not show any CTA if there are no audience actions', async () => {
      setEntitlements();
      setArticleResponse();

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const iframe = win.document.querySelector('iframe');
      expect(iframe).toBe(null);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if actions not match inline config', async () => {
      setEntitlements();
      setArticleResponse([CONTRIBUTION_INTERVENTION, SURVEY_INTERVENTION]);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const iframe = win.document.querySelector('iframe');
      expect(iframe).toBe(null);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if no inline configId', async () => {
      win.document.body.removeChild(newsletterSnippet);
      const emptySnippet = createElement(win.document, 'div', {
        'rrm-inline-cta': '',
      });
      win.document.body.append(emptySnippet);
      setEntitlements();
      setArticleResponse([
        CONTRIBUTION_INTERVENTION,
        SURVEY_INTERVENTION,
        NEWSLETTER_INTERVENTION,
      ]);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const iframe = win.document.querySelector('iframe');
      expect(iframe).toBe(null);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if there are entitlements', async () => {
      setEntitlements(true);
      setArticleResponse([NEWSLETTER_INTERVENTION]);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const iframe = win.document.querySelector('iframe');
      expect(iframe).toBe(null);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).not.toHaveBeenCalled();
    });

    it('should not show any CTA if action type is not supported', async () => {
      win.document.body.removeChild(newsletterSnippet);
      const rewardedAdSnippet = createElement(win.document, 'div', {
        'rrm-inline-cta': REWARDED_AD_INTERVENTION.configurationId,
      });
      win.document.body.append(rewardedAdSnippet);
      setEntitlements();
      setArticleResponse([
        REWARDED_AD_INTERVENTION,
        SURVEY_INTERVENTION,
        NEWSLETTER_INTERVENTION,
      ]);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const iframe = win.document.querySelector('iframe');
      expect(iframe).toBe(null);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).not.toHaveBeenCalled();
    });

    it('should not render CTA if action is not eligible', async () => {
      const surveySnippet = createElement(win.document, 'div', {
        'rrm-inline-cta': SURVEY_INTERVENTION.configurationId,
      });
      win.document.body.append(surveySnippet);
      setEntitlements();
      setArticleResponse([SURVEY_INTERVENTION]);
      const mockTimestamps = {
        'TYPE_REWARDED_SURVEY': {
          impressions: [],
          dismissals: [],
          completions: [],
        },
      };
      const getTimestampsStub = vi
        .mocked(CtaUtils.getTimestamps)
        .mockResolvedValueOnce(mockTimestamps);
      const isActionEligibleStub = vi
        .mocked(CtaUtils.isActionEligible)
        .mockReturnValueOnce(false);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      expect(getTimestampsStub).toHaveBeenCalledTimes(1);
      expect(isActionEligibleStub).toHaveBeenCalledWith(
        SURVEY_INTERVENTION,
        deps,
        mockTimestamps
      );
      const iframe = win.document.querySelector('iframe');
      expect(iframe).toBe(null);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).not.toHaveBeenCalled();
    });

    it('should render CTA if action is active', async () => {
      setEntitlements();
      setArticleResponse([
        CONTRIBUTION_INTERVENTION,
        SURVEY_INTERVENTION,
        NEWSLETTER_INTERVENTION,
      ]);

      await inlineCtaApi.attachInlineCtasWithAttribute({});
      const iframe = win.document.querySelector('iframe');

      expect(iframe.nodeType).toBe(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
    });

    it('should render CTA if config id is wrapped in quotation mark', async () => {
      win.document.body.removeChild(newsletterSnippet);
      const quotatedSnippet = createElement(win.document, 'div', {
        'rrm-inline-cta': '“newsletter_config_id"',
      });
      win.document.body.append(quotatedSnippet);
      setEntitlements();
      setArticleResponse([NEWSLETTER_INTERVENTION]);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const iframe = win.document.querySelector('iframe');
      expect(iframe.nodeType).toBe(1);
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
    });

    it('adjust CTA height on resize callback', async () => {
      setEntitlements();
      setArticleResponse([
        CONTRIBUTION_INTERVENTION,
        SURVEY_INTERVENTION,
        NEWSLETTER_INTERVENTION,
      ]);

      await inlineCtaApi.attachInlineCtasWithAttribute({});
      const iframe = win.document.querySelector('iframe');

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(port.onResizeRequest).toHaveBeenCalledTimes(1);
      onResizeRequestCallback(100);
      expect(iframe.style.height).toBe('100px');
    });

    it('opens iframe with language setting', async () => {
      setEntitlements();
      setArticleResponse([SURVEY_INTERVENTION, NEWSLETTER_INTERVENTION]);
      const shouldForceLangInIframesSpy = vi
        .spyOn(clientConfigManager, 'shouldForceLangInIframes')
        .mockReturnValue(true);
      const getLanguageSpy = vi
        .spyOn(clientConfigManager, 'getLanguage')
        .mockReturnValue('pt-BR');
      const element = expect.toSatisfy((arg) => arg.tagName == 'IFRAME');
      const resultUrl =
        'https://news.google.com/swg/ui/v1/newsletteriframe?_=_&origin=about%3Asrcdoc&configurationId=newsletter_config_id&isClosable=true&calledManually=false&previewEnabled=false&publicationId=pub1&ctaMode=CTA_MODE_INLINE&gisMode=GIS_MODE_DISABLED&hl=pt-BR';
      const resultArgs = {
        supportsEventManager: true,
        productType: 'UI_CONTRIBUTION',
        _client: 'SwG 0.0.0',
      };

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(shouldForceLangInIframesSpy).toHaveBeenCalledTimes(1);
      expect(getLanguageSpy).toHaveBeenCalledTimes(2);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        element,
        resultUrl,
        resultArgs
      );
    });

    it('opens registration wall iframe with GIS_MODE_OVERLAY and cleans up on completion', async () => {
      win.document.body.removeChild(newsletterSnippet);
      const regwallIntervention = {
        type: 'TYPE_REGISTRATION_WALL',
        configurationId: 'regwall_config_id',
      };
      const regwallSnippet = createElement(win.document, 'div', {
        'rrm-inline-cta': regwallIntervention.configurationId,
      });
      win.document.body.appendChild(regwallSnippet);
      setEntitlements();
      setArticleResponse([regwallIntervention]);

      const gisInteropManagerMock = {
        getState: () => 'WAITING_FOR_PING',
        isGisAllowed: () => true,
        setCompleteLoginCallback: vi.fn(),
        redirectOk: vi.fn(),
      };
      vi.spyOn(deps, 'gisInteropManager').mockReturnValue(
        gisInteropManagerMock
      );
      vi.spyOn(deps, 'config').mockReturnValue({gisInterop: true});

      const element = expect.toSatisfy((arg) => arg.tagName == 'IFRAME');
      const resultUrl =
        'https://news.google.com/swg/ui/v1/regwalliframe?_=_&origin=about%3Asrcdoc&configurationId=regwall_config_id&isClosable=true&calledManually=false&previewEnabled=false&publicationId=pub1&ctaMode=CTA_MODE_INLINE&gisMode=GIS_MODE_OVERLAY';
      const resultArgs = {
        supportsEventManager: true,
        productType: 'UI_CONTRIBUTION',
        _client: 'SwG 0.0.0',
      };

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        element,
        resultUrl,
        resultArgs
      );
      expect(
        gisInteropManagerMock.setCompleteLoginCallback
      ).toHaveBeenCalledWith(expect.any(Function));

      const clearSpy = vi
        .spyOn(entitlementsManager, 'clear')
        .mockResolvedValue(null);
      getEntitlementsSpy.mockResolvedValue(null);
      const completeAudienceActionResponse = getCompleteAudienceActionResponse(
        /*alreadyCompleted*/ false
      );
      messageMap[completeAudienceActionResponse.label()](
        completeAudienceActionResponse
      );

      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(2);
      expect(
        gisInteropManagerMock.setCompleteLoginCallback
      ).toHaveBeenCalledWith(null);
      expect(gisInteropManagerMock.redirectOk).toHaveBeenCalledTimes(1);
    });

    it('handles CompleteAudienceActionResponse without user token', async () => {
      setEntitlements();
      setArticleResponse([NEWSLETTER_INTERVENTION]);
      const storageSetSpy = vi.spyOn(storage, 'set');
      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const clearSpy = vi
        .spyOn(entitlementsManager, 'clear')
        .mockResolvedValue(null);
      getEntitlementsSpy.mockResolvedValue(null);
      const response = new CompleteAudienceActionResponse();
      response.setActionCompleted(true);
      response.setAlreadyCompleted(false);
      messageMap[response.label()](response);

      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).not.toHaveBeenCalledWith(
        StorageKeys.USER_TOKEN,
        expect.anything(),
        true
      );
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.READ_TIME,
        EXPECTED_TIME_STRING,
        false
      );
    });

    it('handleSurveyDataTransferRequest called on SurveyDataTransferRequest', async () => {
      const surveyDataTransferRequest = new SurveyDataTransferRequest();
      setEntitlements();
      setArticleResponse([
        CONTRIBUTION_INTERVENTION,
        SURVEY_INTERVENTION,
        NEWSLETTER_INTERVENTION,
      ]);
      await inlineCtaApi.attachInlineCtasWithAttribute({});
      const messageCallback = messageMap[surveyDataTransferRequest.label()];

      messageCallback(surveyDataTransferRequest);

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(
        vi.mocked(Utils.handleSurveyDataTransferRequest)
      ).toHaveBeenCalled();
    });
  });

  describe('Contribution', () => {
    let getClientConfigSpy;
    let openIframeSpy;
    let triggerFlowStartedSpy;
    let triggerFlowCanceledSpy;

    beforeEach(() => {
      const contributionSnippet = createElement(win.document, 'div', {
        'rrm-inline-cta': CONTRIBUTION_INTERVENTION.configurationId,
      });
      win.document.body.appendChild(contributionSnippet);
      entitlements = new Entitlements();
      getEntitlementsSpy = vi.spyOn(entitlementsManager, 'getEntitlements');
      getArticleSpy = vi.spyOn(entitlementsManager, 'getArticle');
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy = vi
        .spyOn(clientConfigManager, 'getClientConfig')
        .mockReturnValue(clientConfig);
      openIframeSpy = vi
        .spyOn(activityPort, 'openIframe')
        .mockResolvedValue(port);
      triggerFlowStartedSpy = vi
        .spyOn(callbacks, 'triggerFlowStarted')
        .mockImplementation(() => {});
      triggerFlowCanceledSpy = vi
        .spyOn(callbacks, 'triggerFlowCanceled')
        .mockImplementation(() => {});
      setEntitlements();
      setArticleResponse([CONTRIBUTION_INTERVENTION]);
    });

    it('opens iframe', async () => {
      const element = expect.toSatisfy((arg) => arg.tagName == 'IFRAME');
      const resultUrl =
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&ctaMode=CTA_MODE_INLINE';
      const resultArgs = {
        'productId': productId,
        'publicationId': pubId,
        'productType': 'UI_CONTRIBUTION',
        'list': 'default',
        'skus': null,
        'isClosable': false,
        'supportsEventManager': true,
        _client: 'SwG 0.0.0',
      };

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        element,
        resultUrl,
        resultArgs
      );
    });

    it('opens iframe with configurationId when experiment enabled', async () => {
      const element = expect.toSatisfy((arg) => arg.tagName == 'IFRAME');
      const resultUrl =
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&ctaMode=CTA_MODE_INLINE&configurationId=contribution_config_id&origin=about%3Asrcdoc';
      const resultArgs = {
        'productId': productId,
        'publicationId': pubId,
        'productType': 'UI_CONTRIBUTION',
        'list': 'default',
        'skus': null,
        'isClosable': false,
        'supportsEventManager': true,
        _client: 'SwG 0.0.0',
      };

      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [CONTRIBUTION_INTERVENTION],
          engineId: '123',
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        element,
        resultUrl,
        resultArgs
      );
    });

    it('handles flow cancellation', async () => {
      // Trigger the cancellation callback.
      let onCancelCallback;
      vi.spyOn(ActivityIframeView.prototype, 'onCancel').mockImplementation(
        (cb) => {
          onCancelCallback = cb;
        }
      );
      await inlineCtaApi.attachInlineCtasWithAttribute({});

      onCancelCallback();

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowCanceledSpy).toHaveBeenCalledWith(
        SubscriptionFlows.SHOW_CONTRIBUTION_OPTIONS
      );
    });

    it('call startPayFlowSpy on sku selection', async () => {
      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const skuSelectedResponse = new SkuSelectedResponse();
      const messageCallback = messageMap[skuSelectedResponse.label()];

      messageCallback(skuSelectedResponse);

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(vi.mocked(CtaUtils.startContributionPayFlow)).toHaveBeenCalled();
    });
  });

  describe('Subscription', () => {
    let getClientConfigSpy;
    let openIframeSpy;
    let triggerFlowStartedSpy;
    let triggerFlowCanceledSpy;

    beforeEach(() => {
      const subscriptionSnippet = createElement(win.document, 'div', {
        'rrm-inline-cta': SUBSCRIPTION_INTERVENTION.configurationId,
      });
      win.document.body.appendChild(subscriptionSnippet);
      entitlements = new Entitlements();
      getEntitlementsSpy = vi.spyOn(entitlementsManager, 'getEntitlements');
      getArticleSpy = vi.spyOn(entitlementsManager, 'getArticle');
      const uiPredicates = new UiPredicates(/* canDisplayAutoPrompt */ true);
      const clientConfig = new ClientConfig({
        uiPredicates,
        useUpdatedOfferFlows: true,
      });
      getClientConfigSpy = vi
        .spyOn(clientConfigManager, 'getClientConfig')
        .mockReturnValue(clientConfig);
      openIframeSpy = vi
        .spyOn(activityPort, 'openIframe')
        .mockResolvedValue(port);
      triggerFlowStartedSpy = vi
        .spyOn(callbacks, 'triggerFlowStarted')
        .mockImplementation(() => {});
      triggerFlowCanceledSpy = vi
        .spyOn(callbacks, 'triggerFlowCanceled')
        .mockImplementation(() => {});
      setEntitlements();
      setArticleResponse([SUBSCRIPTION_INTERVENTION]);
    });

    it('opens iframe for subscription', async () => {
      const element = expect.toSatisfy((arg) => arg.tagName == 'IFRAME');
      const resultUrl =
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&ctaMode=CTA_MODE_INLINE';
      const resultArgs = {
        'analyticsContext': [],
        'publicationId': pubId,
        'productId': productId,
        '_client': 'SwG 0.0.0',
        'supportsEventManager': true,
        showNative: false,
        productType: 'SUBSCRIPTION',
        list: 'default',
        skus: null,
        isClosable: false,
      };
      const addDefaultArgumentsSpy = vi
        .spyOn(activityPort, 'addDefaultArguments')
        .mockReturnValue(resultArgs);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(addDefaultArgumentsSpy).toHaveBeenCalledTimes(1);
      expect(addDefaultArgumentsSpy).toHaveBeenCalledWith({
        showNative: false,
        productType: 'SUBSCRIPTION',
        list: 'default',
        skus: null,
        isClosable: false,
        supportsEventManager: true,
      });
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        element,
        resultUrl,
        resultArgs
      );
    });

    it('opens iframe for subscription with configurationId when experiment enabled', async () => {
      const element = expect.toSatisfy((arg) => arg.tagName == 'IFRAME');
      const resultUrl =
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&ctaMode=CTA_MODE_INLINE&configurationId=subscription_config_id&origin=about%3Asrcdoc';
      const resultArgs = {
        'analyticsContext': [],
        'publicationId': pubId,
        'productId': productId,
        '_client': 'SwG 0.0.0',
        'supportsEventManager': true,
        showNative: false,
        productType: 'SUBSCRIPTION',
        list: 'default',
        skus: null,
        isClosable: false,
      };

      getArticleSpy.mockResolvedValue({
        audienceActions: {
          actions: [SUBSCRIPTION_INTERVENTION],
          engineId: '123',
        },
        experimentConfig: {
          experimentFlags: ['multi_instance_monetary_cta_experiment'],
        },
      });
      const addDefaultArgumentsSpy = vi
        .spyOn(activityPort, 'addDefaultArguments')
        .mockReturnValue(resultArgs);

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(addDefaultArgumentsSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        element,
        resultUrl,
        resultArgs
      );
    });

    it('handles flow cancellation', async () => {
      const addDefaultArgumentsSpy = vi
        .spyOn(activityPort, 'addDefaultArguments')
        .mockReturnValue({});

      // Trigger the cancellation callback.
      let onCancelCallback;
      vi.spyOn(ActivityIframeView.prototype, 'onCancel').mockImplementation(
        (cb) => {
          onCancelCallback = cb;
        }
      );
      await inlineCtaApi.attachInlineCtasWithAttribute({});

      onCancelCallback();

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(addDefaultArgumentsSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowCanceledSpy).toHaveBeenCalledWith(
        SubscriptionFlows.SHOW_OFFERS
      );
    });

    it('call startSubscriptionPayFlow on sku selection', async () => {
      const addDefaultArgumentsSpy = vi
        .spyOn(activityPort, 'addDefaultArguments')
        .mockReturnValue({});

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const skuSelectedResponse = new SkuSelectedResponse();
      const messageCallback = messageMap[skuSelectedResponse.label()];

      messageCallback(skuSelectedResponse);

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(addDefaultArgumentsSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(vi.mocked(CtaUtils.startSubscriptionPayFlow)).toHaveBeenCalled();
    });

    it('call startNativeFlow on ViewSubscriptionsResponse', async () => {
      const addDefaultArgumentsSpy = vi
        .spyOn(activityPort, 'addDefaultArguments')
        .mockReturnValue({});

      await inlineCtaApi.attachInlineCtasWithAttribute({});

      const viewSubscriptionsResponse = new ViewSubscriptionsResponse();
      const messageCallback = messageMap[viewSubscriptionsResponse.label()];

      messageCallback(viewSubscriptionsResponse);

      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(getArticleSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(addDefaultArgumentsSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(vi.mocked(CtaUtils.startNativeFlow)).toHaveBeenCalled();
    });
  });

  describe('Action Completion', () => {
    let clearSpy;
    let storageSetSpy;
    let openIframeSpy;

    beforeEach(() => {
      clearSpy = vi.spyOn(entitlementsManager, 'clear').mockResolvedValue(null);
      getEntitlementsSpy = vi
        .spyOn(entitlementsManager, 'getEntitlements')
        .mockResolvedValue(null);
      storageSetSpy = vi.spyOn(storage, 'set').mockResolvedValue(null);
      openIframeSpy = vi
        .spyOn(activityPort, 'openIframe')
        .mockResolvedValue(port);
    });

    it('newsletter action on completion new sign up', async () => {
      win.document.body.appendChild(newsletterSnippet);
      const toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(() => {});
      await inlineCtaApi.renderInlineCtaWithAttribute_(newsletterSnippet, [
        CONTRIBUTION_INTERVENTION,
        SURVEY_INTERVENTION,
        NEWSLETTER_INTERVENTION,
      ]);
      const completeAudienceActionResponse = getCompleteAudienceActionResponse(
        /*alreadyCompleted*/ false
      );
      const messageCallback =
        messageMap[completeAudienceActionResponse.label()];

      messageCallback(completeAudienceActionResponse);

      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledTimes(2);
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        1,
        StorageKeys.USER_TOKEN,
        'fake user token',
        true
      );
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        2,
        StorageKeys.READ_TIME,
        EXPECTED_TIME_STRING,
        false
      );
      expect(toastOpenStub).not.toHaveBeenCalled();
      const iframe = win.document.querySelector('iframe');
      expect(iframe.nodeType).toBe(1);
    });

    it('newsletter action on completion already signed up before', async () => {
      let toast;
      const toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(function () {
          toast = this;
        });
      await inlineCtaApi.renderInlineCtaWithAttribute_(newsletterSnippet, [
        CONTRIBUTION_INTERVENTION,
        SURVEY_INTERVENTION,
        NEWSLETTER_INTERVENTION,
      ]);
      const completeAudienceActionResponse = getCompleteAudienceActionResponse(
        /*alreadyCompleted*/ true
      );
      const messageCallback =
        messageMap[completeAudienceActionResponse.label()];

      messageCallback(completeAudienceActionResponse);

      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledTimes(2);
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        1,
        StorageKeys.USER_TOKEN,
        'fake user token',
        true
      );
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        2,
        StorageKeys.READ_TIME,
        EXPECTED_TIME_STRING,
        false
      );
      expect(toastOpenStub).toHaveBeenCalled();
      expect(toast).not.toBeNull();
      expect(toast.src_).toContain('flavor=custom');
      expect(decodeURI(toast.src_)).toContain('You have signed up before.');
      expect(newsletterSnippet.firsChild).toBe(undefined);
    });
  });

  function setEntitlements(enablesThis = false) {
    vi.spyOn(entitlements, 'enablesThis').mockReturnValue(enablesThis);
    getEntitlementsSpy.mockResolvedValue(entitlements);
  }

  function setArticleResponse(actions = []) {
    getArticleSpy.mockResolvedValue({
      audienceActions: {
        actions,
        engineId: '123',
      },
    });
  }

  function getCompleteAudienceActionResponse(alreadyCompleted) {
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(true);
    completeAudienceActionResponse.setAlreadyCompleted(alreadyCompleted);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    return completeAudienceActionResponse;
  }
});
