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

import {
  AnalyticsEvent,
  CtaMode,
  EventParams,
  SkuSelectedResponse,
  ViewSubscriptionsResponse,
} from '../proto/api_messages';
import {AnalyticsService} from '../runtime/analytics-service';
import {ClientConfig} from '../model/client-config';
import {ClientConfigManager} from '../runtime/client-config-manager';
import {ClientEventManager} from '../runtime/client-event-manager';
import {GlobalDoc} from '../model/doc';
import {MockDeps} from '../../test/mock-deps';
import {PageConfig} from '../model/page-config';
import {PayStartFlow} from '../runtime/pay-flow';
import {ProductType} from '../api/subscriptions';
import {Toast} from '../ui/toast';
import {XhrFetcher} from '../runtime/fetcher';
import {
  getContributionsUrl,
  getSubscriptionUrl,
  getTimestamps,
  getVisitFrequency,
  isActionEligible,
  showAlreadyOptedInToast,
  startContributionPayFlow,
  startNativeFlow,
  startSubscriptionPayFlow,
} from './cta-utils';

describes.realWin('CTA utils', (env) => {
  let deps;
  let win;
  let doc;
  let toast;
  let toastOpenStub;
  const productId = 'pub1:label1';
  const pubId = 'pub1';

  beforeEach(() => {
    deps = new MockDeps();
    win = Object.assign({}, env.win, {});
    vi.spyOn(deps, 'win').mockReturnValue(win);
    doc = new GlobalDoc(win);
    vi.spyOn(deps, 'doc').mockReturnValue(doc);
    vi.spyOn(deps, 'clientConfigManager').mockReturnValue({
      getLanguage: () => 'en',
    });
  });

  describe('showAlreadyOptedInToast', () => {
    it('shows basic toast for regwall', () => {
      toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(function () {
          toast = this;
        });

      showAlreadyOptedInToast('TYPE_REGISTRATION_WALL', 'en', deps);

      expect(toastOpenStub).toHaveBeenCalled();
      expect(toast).not.toBeNull();
      expect(toast.src_).toContain('flavor=basic');
    });

    it('shows custom toast for newsletter', () => {
      toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(function () {
          toast = this;
        });

      showAlreadyOptedInToast('TYPE_NEWSLETTER_SIGNUP', 'en', deps);

      expect(toastOpenStub).toHaveBeenCalled();
      expect(toast).not.toBeNull();
      expect(toast.src_).toContain('flavor=custom');
      expect(decodeURI(toast.src_)).toContain('You have signed up before.');
    });

    it('show no toast if other types', () => {
      const toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(() => {});

      showAlreadyOptedInToast('TYPE_REWARDED_SURVEY', 'en', deps);

      expect(toastOpenStub).not.toHaveBeenCalled();
    });
  });

  describe('getContributionsUrl', () => {
    let fetcher;
    let pageConfig;
    let clientConfigManager;
    beforeEach(() => {
      fetcher = new XhrFetcher(win);
      pageConfig = new PageConfig(productId);
      clientConfigManager = new ClientConfigManager(deps, pubId, fetcher);
    });

    it('returns old url', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: false});

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionsiframe?_=_'
      );
    });

    it('returns new url', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1'
      );
    });

    it('returns url with language setting', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});
      vi.spyOn(
        clientConfigManager,
        'shouldForceLangInIframes'
      ).mockResolvedValue(true);
      vi.spyOn(clientConfigManager, 'getLanguage').mockReturnValue('fr-CA');

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&hl=fr-CA'
      );
    });

    it('returns url with inline cta mode', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        /* configurationId */ '',
        /* isInlineCta */ true
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&ctaMode=CTA_MODE_INLINE'
      );
    });

    it('returns url with inline cta mode and language setting', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});
      vi.spyOn(
        clientConfigManager,
        'shouldForceLangInIframes'
      ).mockResolvedValue(true);
      vi.spyOn(clientConfigManager, 'getLanguage').mockReturnValue('fr-CA');

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        /* configurationId */ '',
        /* isInlineCta */ true
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&hl=fr-CA&ctaMode=CTA_MODE_INLINE'
      );
    });

    it('returns url with purchaseUnavailableRegion', () => {
      const clientConfig = new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates: {purchaseUnavailableRegion: true},
      });

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&purchaseUnavailableRegion=true'
      );
    });

    it('returns url with configurationId', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        'test_config_id'
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&configurationId=test_config_id'
      );
    });

    it('returns url with origin', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getContributionsUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        /* configurationId */ '',
        /* isInlineCta */ false,
        'https://example.com'
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&origin=https%3A%2F%2Fexample.com'
      );
    });
  });

  describe('startContributionPayFlow', () => {
    let analyticsService;

    beforeEach(() => {
      const eventManager = new ClientEventManager(Promise.resolve());
      vi.spyOn(deps, 'eventManager').mockReturnValue(eventManager);
      const pageConfig = new PageConfig(productId, true);
      vi.spyOn(deps, 'pageConfig').mockReturnValue(pageConfig);
      analyticsService = new AnalyticsService(deps);
      vi.spyOn(deps, 'analytics').mockReturnValue(analyticsService);
    });

    it('calls PayStartFlow with right params', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      skuSelected.setOneTime(true);
      const removeLabelsSpy = vi
        .spyOn(analyticsService, 'removeLabels')
        .mockImplementation(() => {});

      startContributionPayFlow(deps, skuSelected, /* isInlineCta */ false);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(payStub.mock.contexts[0].subscriptionRequest_.oneTime).toBe(true);
      expect(payStub.mock.contexts[0].isInlineCta_).toBe(false);
      expect(removeLabelsSpy).toHaveBeenCalledTimes(1);
      expect(removeLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('calls PayStartFlow with right params for inline CTA', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      skuSelected.setOneTime(true);
      const addLabelsSpy = vi
        .spyOn(analyticsService, 'addLabels')
        .mockImplementation(() => {});

      startContributionPayFlow(deps, skuSelected, /* isInlineCta */ true);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(payStub.mock.contexts[0].subscriptionRequest_.oneTime).toBe(true);
      expect(payStub.mock.contexts[0].isInlineCta_).toBe(true);
      expect(addLabelsSpy).toHaveBeenCalledTimes(1);
      expect(addLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('calls PayStartFlow with right configId params', async () => {
      const configId = 'test_config_id';
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      skuSelected.setOneTime(true);
      const addLabelsSpy = vi
        .spyOn(analyticsService, 'addLabels')
        .mockImplementation(() => {});

      startContributionPayFlow(
        deps,
        skuSelected,
        /* isInlineCta */ true,
        configId
      );

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(payStub.mock.contexts[0].subscriptionRequest_.oneTime).toBe(true);
      expect(payStub.mock.contexts[0].isInlineCta_).toBe(true);
      expect(payStub.mock.contexts[0].configId_).toBe(configId);
      expect(addLabelsSpy).toHaveBeenCalledTimes(1);
      expect(addLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('does not set oneTime param for contribution if SkuSelectedResponse has oneTime as false', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      skuSelected.setOneTime(false);
      const removeLabelsSpy = vi
        .spyOn(analyticsService, 'removeLabels')
        .mockImplementation(() => {});

      startContributionPayFlow(deps, skuSelected, /* isInlineCta */ false);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(
        payStub.mock.contexts[0].subscriptionRequest_.oneTime
      ).toBeUndefined();
      expect(removeLabelsSpy).toHaveBeenCalledTimes(1);
      expect(removeLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('does not set oneTime param for contribution if SkuSelectedResponse has oneTime as undefined', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      const removeLabelsSpy = vi
        .spyOn(analyticsService, 'removeLabels')
        .mockImplementation(() => {});

      startContributionPayFlow(deps, skuSelected, /* isInlineCta */ false);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(
        payStub.mock.contexts[0].subscriptionRequest_.oneTime
      ).toBeUndefined();
      expect(removeLabelsSpy).toHaveBeenCalledTimes(1);
      expect(removeLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });
  });

  describe('startSubscriptionPayFlow', () => {
    let analyticsService;
    let eventManager;

    beforeEach(() => {
      eventManager = new ClientEventManager(Promise.resolve());
      vi.spyOn(deps, 'eventManager').mockReturnValue(eventManager);
      const pageConfig = new PageConfig(productId, true);
      vi.spyOn(deps, 'pageConfig').mockReturnValue(pageConfig);
      analyticsService = new AnalyticsService(deps);
      vi.spyOn(deps, 'analytics').mockReturnValue(analyticsService);
    });

    it('calls PayStartFlow with right params', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      skuSelected.setOldSku('sku2');
      const setSkuSpy = vi
        .spyOn(analyticsService, 'setSku')
        .mockImplementation(() => {});
      const removeLabelsSpy = vi
        .spyOn(analyticsService, 'removeLabels')
        .mockImplementation(() => {});

      startSubscriptionPayFlow(deps, skuSelected);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(payStub.mock.contexts[0].subscriptionRequest_.oldSku).toBe('sku2');
      expect(payStub.mock.contexts[0].isInlineCta_).toBe(false);
      expect(setSkuSpy).toHaveBeenCalledTimes(1);
      expect(setSkuSpy).toHaveBeenCalledWith('sku2');
      expect(removeLabelsSpy).toHaveBeenCalledTimes(1);
      expect(removeLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('logs offer selection event', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockImplementation(() => {});

      startSubscriptionPayFlow(deps, skuSelected);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_OFFER_SELECTED,
        true,
        new EventParams([
          undefined,
          undefined,
          undefined,
          undefined,
          'sku1',
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          CtaMode.CTA_MODE_POPUP,
        ])
      );
    });

    it('calls PayStartFlow with right params for inline CTA', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      const addLabelsSpy = vi
        .spyOn(analyticsService, 'addLabels')
        .mockImplementation(() => {});

      startSubscriptionPayFlow(deps, skuSelected, /* isInlineCta */ true);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(payStub.mock.contexts[0].isInlineCta_).toBe(true);
      expect(addLabelsSpy).toHaveBeenCalledTimes(1);
      expect(addLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('calls PayStartFlow with right configId params', async () => {
      const configId = 'test_config_id';
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      const addLabelsSpy = vi
        .spyOn(analyticsService, 'addLabels')
        .mockImplementation(() => {});

      startSubscriptionPayFlow(
        deps,
        skuSelected,
        /* isInlineCta */ true,
        configId
      );

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(payStub.mock.contexts[0].isInlineCta_).toBe(true);
      expect(payStub.mock.contexts[0].configId_).toBe(configId);
      expect(addLabelsSpy).toHaveBeenCalledTimes(1);
      expect(addLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('calls PayStartFlow with right params for one-time offer', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      skuSelected.setOneTime(true);
      const removeLabelsSpy = vi
        .spyOn(analyticsService, 'removeLabels')
        .mockImplementation(() => {});

      startSubscriptionPayFlow(deps, skuSelected);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(payStub.mock.contexts[0].subscriptionRequest_.oneTime).toBe(true);
      expect(payStub.mock.contexts[0].productType_).toBe(
        ProductType.SUBSCRIPTION
      );
      expect(payStub.mock.contexts[0].isInlineCta_).toBe(false);
      expect(removeLabelsSpy).toHaveBeenCalledTimes(1);
      expect(removeLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('does not set oneTime param for subscription if SkuSelectedResponse has oneTime as false', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      skuSelected.setOneTime(false);
      const removeLabelsSpy = vi
        .spyOn(analyticsService, 'removeLabels')
        .mockImplementation(() => {});

      startSubscriptionPayFlow(deps, skuSelected);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(
        payStub.mock.contexts[0].subscriptionRequest_.oneTime
      ).toBeUndefined();
      expect(removeLabelsSpy).toHaveBeenCalledTimes(1);
      expect(removeLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });

    it('does not set oneTime param for subscription if SkuSelectedResponse has oneTime as undefined', async () => {
      const payStub = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});
      const skuSelected = new SkuSelectedResponse();
      skuSelected.setSku('sku1');
      const removeLabelsSpy = vi
        .spyOn(analyticsService, 'removeLabels')
        .mockImplementation(() => {});

      startSubscriptionPayFlow(deps, skuSelected);

      expect(payStub).toHaveBeenCalledTimes(1);
      expect(payStub.mock.contexts[0].subscriptionRequest_.skuId).toBe('sku1');
      expect(
        payStub.mock.contexts[0].subscriptionRequest_.oneTime
      ).toBeUndefined();
      expect(removeLabelsSpy).toHaveBeenCalledTimes(1);
      expect(removeLabelsSpy).toHaveBeenCalledWith(['CTA_MODE_INLINE']);
    });
  });

  describe('getSubscriptionUrl', () => {
    let fetcher;
    let pageConfig;
    let clientConfigManager;
    const query = 'swg.newoffercard=1';
    beforeEach(() => {
      fetcher = new XhrFetcher(win);
      pageConfig = new PageConfig(productId);
      clientConfigManager = new ClientConfigManager(deps, pubId, fetcher);
    });

    it('returns old url', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: false});

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/offersiframe?_=_&useNewOfferCard=1'
      );
    });

    it('returns new url', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1'
      );
    });

    it('returns url with language setting', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});
      vi.spyOn(
        clientConfigManager,
        'shouldForceLangInIframes'
      ).mockResolvedValue(true);
      vi.spyOn(clientConfigManager, 'getLanguage').mockReturnValue('fr-CA');

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&hl=fr-CA'
      );
    });

    it('returns url with purchaseUnavailableRegion', () => {
      const clientConfig = new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates: {purchaseUnavailableRegion: true},
      });

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&purchaseUnavailableRegion=true'
      );
    });

    it('returns url with inline cta mode', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query,
        /* configurationId */ '',
        /* isInlineCta */ true
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&ctaMode=CTA_MODE_INLINE'
      );
    });

    it('returns url with inline cta mode and language setting', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});
      vi.spyOn(
        clientConfigManager,
        'shouldForceLangInIframes'
      ).mockResolvedValue(true);
      vi.spyOn(clientConfigManager, 'getLanguage').mockReturnValue('fr-CA');

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query,
        /* configurationId */ '',
        /* isInlineCta */ true
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&hl=fr-CA&ctaMode=CTA_MODE_INLINE'
      );
    });

    it('returns url with configurationId', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query,
        'test_config_id'
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&configurationId=test_config_id'
      );
    });

    it('returns url with origin', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: true});

      const result = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        pageConfig,
        query,
        /* configurationId */ '',
        /* isInlineCta */ false,
        'https://example.com'
      );

      expect(result).toBe(
        'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&origin=https%3A%2F%2Fexample.com'
      );
    });
  });

  describe('isActionEligible', () => {
    let eventManagerStub;

    beforeEach(() => {
      eventManagerStub = {
        logSwgEvent: vi.fn(),
      };
      vi.spyOn(deps, 'eventManager').mockReturnValue(eventManagerStub);
    });

    it('Survey is eligible when gTag logging is eligible', () => {
      win.gtag = () => {};
      delete win.ga;
      delete win.dataLayer;

      const isEligible = isActionEligible(
        {type: 'TYPE_REWARDED_SURVEY'},
        deps,
        {}
      );

      expect(isEligible).toBe(true);
    });

    it('Survey is eligible when GA logging is eligible', () => {
      win.ga = () => {};
      delete win.gtag;
      delete win.dataLayer;

      const isEligible = isActionEligible(
        {type: 'TYPE_REWARDED_SURVEY'},
        deps,
        {}
      );

      expect(isEligible).toBe(true);
    });

    it('Survey is eligible when GTM logging is eligible', () => {
      win.dataLayer = [];
      delete win.ga;
      delete win.gtag;

      const isEligible = isActionEligible(
        {type: 'TYPE_REWARDED_SURVEY'},
        deps,
        {}
      );

      expect(isEligible).toBe(true);
    });

    it('Survey is not eligible when no Analytics logging is eligible', () => {
      delete win.gtag;
      delete win.ga;
      delete win.dataLayer;

      const isEligible = isActionEligible(
        {type: 'TYPE_REWARDED_SURVEY'},
        deps,
        {}
      );

      expect(isEligible).toBe(false);
    });

    it('Survey is not eligible when there are previous completions', () => {
      const isEligible = isActionEligible(
        {type: 'TYPE_REWARDED_SURVEY'},
        deps,
        {
          'TYPE_REWARDED_SURVEY': {
            'impressions': [],
            'dismissals': [],
            'completions': [123456789],
          },
        }
      );

      expect(isEligible).toBe(false);
    });

    it('Rewarded ad is not eligible when googletag is not available', () => {
      win.googletag = undefined;

      const isEligible = isActionEligible({type: 'TYPE_REWARDED_AD'}, deps, {});

      expect(isEligible).toBe(false);
      expect(eventManagerStub.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_REWARDED_AD_GPT_FILTERED
      );
    });

    it('Rewarded ad is not eligible when fake googletag api is available', () => {
      win.googletag = {
        apiReady: true,
        getVersion: () => '',
      };

      const isEligible = isActionEligible({type: 'TYPE_REWARDED_AD'}, deps, {});

      expect(isEligible).toBe(false);
      expect(eventManagerStub.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_REWARDED_AD_GPT_FILTERED
      );
    });

    it('Rewarded ad is eligible when googletag available', () => {
      win.googletag = {
        apiReady: true,
        getVersion: () => 'foo',
      };

      const isEligible = isActionEligible({type: 'TYPE_REWARDED_AD'}, deps, {});

      expect(isEligible).toBe(true);
      expect(eventManagerStub.logSwgEvent).not.toHaveBeenCalled();
    });

    it('Rewarded ad with adsense is not eligible when adsbygoogle is not available', () => {
      win.adsbygoogle = undefined;

      const isEligible = isActionEligible(
        {
          type: 'TYPE_REWARDED_AD',
          preference: 'PREFERENCE_ADSENSE_REWARDED_AD',
        },
        deps,
        {}
      );

      expect(isEligible).toBe(false);
      expect(eventManagerStub.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_REWARDED_AD_ADSENSE_FILTERED
      );
    });

    it('Rewarded ad with adsense is eligible when adsbygoogle is available', () => {
      win.adsbygoogle = {loaded: true};

      const isEligible = isActionEligible(
        {
          type: 'TYPE_REWARDED_AD',
          preference: 'PREFERENCE_ADSENSE_REWARDED_AD',
        },
        deps,
        {}
      );

      expect(isEligible).toBe(true);
      expect(eventManagerStub.logSwgEvent).not.toHaveBeenCalled();
    });
  });

  describe('getTimestamps', () => {
    let storageMock;
    let eventManagerStub;

    beforeEach(() => {
      storageMock = {
        get: vi.fn(),
      };
      vi.spyOn(deps, 'storage').mockReturnValue(storageMock);

      eventManagerStub = {
        logSwgEvent: vi.fn(),
      };
      vi.spyOn(deps, 'eventManager').mockReturnValue(eventManagerStub);
    });

    [
      '12345',
      'this is a string',
      '[]',
      JSON.stringify({
        'TYPE_CONTRIBUTION': {},
      }),
      JSON.stringify({
        'TYPE_CONTRIBUTION': {
          impressions: [55555, 99999],
        },
      }),
      JSON.stringify({
        'TYPE_CONTRIBUTION': {
          impressions: [55555, 99999],
          dismissals: [0, 'not a timestamps'],
          completions: [],
        },
      }),
      JSON.stringify({
        'TYPE_CONTRIBUTION': {
          impressions: [55555, 99999],
          dismissals: [0],
          completions: [],
          extraField: [],
        },
      }),
      JSON.stringify({
        'TYPE_CONTRIBUTION': {
          impressions: [55555, 99999],
          dismissals: [0],
          completions: [],
        },
        'TYPE WITH EMPTY TIMESTAMPS': {},
      }),
    ].forEach((timestamps, index) => {
      it(`should return empty object for invalid timestamps - case ${index}`, async () => {
        storageMock.get.mockResolvedValue(timestamps);

        const result = await getTimestamps(deps);

        expect(result).toEqual({});
        expect(eventManagerStub.logSwgEvent).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_LOCAL_STORAGE_TIMESTAMPS_PARSING_ERROR
        );
      });
    });

    it('should return valid object for valid timestamps', async () => {
      const now = Date.now();
      const validTimestamps = {
        'TYPE_CONTRIBUTION': {
          impressions: [now],
          dismissals: [now],
          completions: [now],
        },
      };
      storageMock.get.mockResolvedValue(JSON.stringify(validTimestamps));

      const result = await getTimestamps(deps);

      expect(result).toEqual(validTimestamps);
      expect(eventManagerStub.logSwgEvent).not.toHaveBeenCalled();
    });
  });

  describe('getVisitFrequency', () => {
    const now = 1000000000000; // Arbitrary fixed time
    const ONE_DAY = 24 * 60 * 60 * 1000;

    it('should return VISIT_FREQUENCY_NEW for 0 past visits (1 total)', () => {
      // Given the reader has no past visits
      // When the visit frequency is calculated
      const result = getVisitFrequency({}, now);

      // Then it returns VISIT_FREQUENCY_NEW
      expect(result).toBe('VISIT_FREQUENCY_NEW');
    });

    it('should return VISIT_FREQUENCY_CASUAL for 1 past visit (2 total)', () => {
      // Given the reader has 1 past visit within the week
      const visitHistory = {
        'reader_visit': {
          impressions: [now - ONE_DAY],
          dismissals: [],
          completions: [],
        },
      };

      // When the visit frequency is calculated
      const result = getVisitFrequency(visitHistory, now);

      // Then it returns VISIT_FREQUENCY_CASUAL
      expect(result).toBe('VISIT_FREQUENCY_CASUAL');
    });

    it('should return VISIT_FREQUENCY_CASUAL for 2 past visits (3 total)', () => {
      // Given the reader has 2 past visits within the week
      const visitHistory = {
        'reader_visit': {
          impressions: [now - ONE_DAY, now - 2 * ONE_DAY],
          dismissals: [],
          completions: [],
        },
      };

      // When the visit frequency is calculated
      const result = getVisitFrequency(visitHistory, now);

      // Then it returns VISIT_FREQUENCY_CASUAL
      expect(result).toBe('VISIT_FREQUENCY_CASUAL');
    });

    it('should return VISIT_FREQUENCY_FREQUENT for 3 past visits (4 total)', () => {
      // Given the reader has 3 past visits within the week
      const visitHistory = {
        'reader_visit': {
          impressions: [now - ONE_DAY, now - 2 * ONE_DAY, now - 3 * ONE_DAY],
          dismissals: [],
          completions: [],
        },
      };

      // When the visit frequency is calculated
      const result = getVisitFrequency(visitHistory, now);

      // Then it returns VISIT_FREQUENCY_FREQUENT
      expect(result).toBe('VISIT_FREQUENCY_FREQUENT');
    });

    it('should return VISIT_FREQUENCY_FREQUENT for 6 past visits (7 total)', () => {
      // Given the reader has 6 past visits within the week
      const visitHistory = {
        'reader_visit': {
          impressions: [
            now - ONE_DAY,
            now - 2 * ONE_DAY,
            now - 3 * ONE_DAY,
            now - 4 * ONE_DAY,
            now - 5 * ONE_DAY,
            now - 6 * ONE_DAY,
          ],
          dismissals: [],
          completions: [],
        },
      };

      // When the visit frequency is calculated
      const result = getVisitFrequency(visitHistory, now);

      // Then it returns VISIT_FREQUENCY_FREQUENT
      expect(result).toBe('VISIT_FREQUENCY_FREQUENT');
    });

    it('should ignore visits older than 1 week', () => {
      // Given a reader has 1 visit within the past week and 2 visits older than 1 week
      const visitHistory = {
        'reader_visit': {
          impressions: [
            now - ONE_DAY, // 1 fresh
            now - 8 * ONE_DAY, // old, should be ignored
            now - 9 * ONE_DAY, // old, should be ignored
          ],
          dismissals: [],
          completions: [],
        },
      };

      // When the visit frequency is calculated
      const result = getVisitFrequency(visitHistory, now);

      // Then it returns VISIT_FREQUENCY_CASUAL (accounting for 1 past fresh visit + 1 current visit)
      expect(result).toBe('VISIT_FREQUENCY_CASUAL');
    });
  });

  describe('startNativeFlow', () => {
    it('triggers subscribe request when response is native', () => {
      const triggerSubscribeRequest = vi.fn();
      vi.spyOn(deps, 'callbacks').mockReturnValue({triggerSubscribeRequest});
      const response = new ViewSubscriptionsResponse();
      response.setNative(true);

      startNativeFlow(deps, response);

      expect(triggerSubscribeRequest).toHaveBeenCalledTimes(1);
    });

    it('does not trigger subscribe request when response is not native', () => {
      const triggerSubscribeRequest = vi.fn();
      vi.spyOn(deps, 'callbacks').mockReturnValue({triggerSubscribeRequest});
      const response = new ViewSubscriptionsResponse();
      response.setNative(false);

      startNativeFlow(deps, response);

      expect(triggerSubscribeRequest).not.toHaveBeenCalled();
    });
  });

  describe('getTimestamps empty storage', () => {
    it('returns empty object when no timestamps are stored', async () => {
      vi.spyOn(deps, 'storage').mockReturnValue({
        get: vi.fn().mockResolvedValue(null),
      });

      expect(await getTimestamps(deps)).toEqual({});
    });
  });

  describe('standalone branch edge cases', () => {
    it('skips pay flows when SkuSelectedResponse has no sku', () => {
      const startSpy = vi
        .spyOn(PayStartFlow.prototype, 'start')
        .mockImplementation(() => {});

      startContributionPayFlow(deps, new SkuSelectedResponse());
      startSubscriptionPayFlow(deps, new SkuSelectedResponse());

      expect(startSpy).not.toHaveBeenCalled();
    });

    it('omits useNewOfferCard param on legacy offers URL when query param is absent', () => {
      const clientConfig = new ClientConfig({useUpdatedOfferFlows: false});
      const clientConfigManager = new ClientConfigManager(
        deps,
        pubId,
        new XhrFetcher(win)
      );
      const url = getSubscriptionUrl(
        clientConfig,
        clientConfigManager,
        new PageConfig(productId),
        ''
      );
      expect(url).toContain('/offersiframe');
      expect(url).not.toContain('useNewOfferCard');
    });

    it('returns true from isActionEligible for non-survey/non-ad action types', () => {
      expect(isActionEligible({type: 'TYPE_NEWSLETTER_SIGNUP'}, deps, {})).toBe(
        true
      );
    });
  });
});
