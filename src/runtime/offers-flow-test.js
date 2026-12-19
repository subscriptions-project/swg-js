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

import {AbbrvOfferFlow, OffersFlow, SubscribeOptionFlow} from './offers-flow';
import {ActivityResult} from 'web-activities/activity-ports';
import {
  AlreadySubscribedResponse,
  EntitlementsResponse,
  SkuSelectedResponse,
  SubscribeResponse,
  ViewSubscriptionsResponse,
} from '../proto/api_messages';
import {AnalyticsEvent} from '../proto/api_messages';
import {ClientConfig} from '../model/client-config';
import {ClientEventManager} from './client-event-manager';
import {ConfiguredRuntime} from './runtime';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {PayStartFlow} from './pay-flow';
import {ProductType} from '../api/subscriptions';
import {acceptPortResultData} from './../utils/activity-utils';

const SHOW_OFFERS_ARGS = {
  skus: ['*'],
  source: 'SwG',
};

describes.realWin('OffersFlow', (env) => {
  let win;
  let offersFlow;
  let runtime;
  let pageConfig;
  let port;
  let messageCallback;
  let messageMap;

  beforeEach(() => {
    win = env.win;
    messageMap = {};
    pageConfig = new PageConfig('pub1:label1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    const eventManager = new ClientEventManager(Promise.resolve());
    vi.spyOn(runtime, 'eventManager').mockImplementation(() => eventManager);
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve({data: {}});
    vi.spyOn(port, 'on').mockImplementation((ctor, callback) => {
      const messageType = new ctor();
      const messageLabel = messageType.label();
      messageMap[messageLabel] = callback;
    });
  });

  it('should have valid OffersFlow constructed', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('includes useNewOfferCard param if flag is set in hash', async () => {
    win.location.hash = 'swg.newoffercard=1';
    offersFlow = new OffersFlow(runtime, {'isClosable': false});

    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_&useNewOfferCard=1',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('should have valid OffersFlow constructed, routed to the new offers iframe', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('constructs valid OffersFlow with forced language', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({useUpdatedOfferFlows: true})
    );
    vi.spyOn(clientConfigManager, 'shouldForceLangInIframes').mockReturnValue(
      true
    );
    vi.spyOn(clientConfigManager, 'getLanguage').mockReturnValue('fr-CA');
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&hl=fr-CA',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('includes purchaseUnavailableRegion param if true', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates: {purchaseUnavailableRegion: true},
      })
    );
    offersFlow = new OffersFlow(runtime, {
      'isClosable': false,
    });
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&purchaseUnavailableRegion=true',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('includes configurationId param if passed in args', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));
    offersFlow = new OffersFlow(runtime, {
      'isClosable': false,
      'configurationId': 'test_config_id',
    });
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&configurationId=test_config_id',
      Object.assign(
        runtime.activities().addDefaultArguments({
          showNative: false,
          productType: ProductType.SUBSCRIPTION,
          list: 'default',
          skus: null,
          isClosable: false,
        }),
        {configurationId: 'test_config_id'}
      )
    );
  });

  it('includes origin param if experiment enabled', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));
    const entitlementsManager = {
      getExperimentConfigFlags: vi
        .fn()
        .mockResolvedValue(['multi_instance_monetary_cta_experiment']),
    };
    vi.spyOn(runtime, 'entitlementsManager').mockReturnValue(
      entitlementsManager
    );

    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/subscriptionoffersiframe?_=_&publicationId=pub1&origin=about%3Asrcdoc',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('start should show offers', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
      })
    );
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
  });

  it('opens dialog without dialog config when useUpdatedOfferFlows=false', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: false,
      })
    );
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await offersFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(expect.anything(), false, {});
  });

  it('opens dialog with desktop config when useUpdatedOfferFlows=true', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
      })
    );
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await offersFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        desktopConfig: {isCenterPositioned: true, supportsWideScreen: true},
      })
    );
  });

  it('opens dialog with scrolling disabled when useUpdatedOfferFlows=true', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
      })
    );
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await offersFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        shouldDisableBodyScrolling: true,
      })
    );
  });

  it('opens dialog with scrolling enabled when useUpdatedOfferFlows=true and allowScroll=true', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
      })
    );
    vi.spyOn(clientConfigManager, 'shouldAllowScroll').mockReturnValue(true);
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await offersFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        desktopConfig: {isCenterPositioned: true, supportsWideScreen: true},
        shouldDisableBodyScrolling: false,
      })
    );
  });

  it('passes isClosable to openView when false for new offer flows', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
      })
    );
    offersFlow = new OffersFlow(runtime, {'isClosable': false});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await offersFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        closeOnBackgroundClick: false,
      })
    );
  });

  it('passes isClosable to openView when true for new offer flows', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
      })
    );
    offersFlow = new OffersFlow(runtime, {'isClosable': true});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await offersFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        closeOnBackgroundClick: true,
      })
    );
  });

  it('should trigger on cancel', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    port.acceptResult = () =>
      Promise.reject(new DOMException('cancel', 'AbortError'));
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'showOffers',
      SHOW_OFFERS_ARGS
    );
    expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalledWith('showOffers');
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('should have valid OffersFlow constructed with a list', async () => {
    offersFlow = new OffersFlow(runtime, {list: 'other'});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'other',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('should have valid OffersFlow constructed with skus', async () => {
    offersFlow = new OffersFlow(runtime, {skus: ['sku1', 'sku2']});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: ['sku1', 'sku2'],
        isClosable: false,
      })
    );
  });

  it('should have valid OffersFlow constructed with skus and oldSku', async () => {
    offersFlow = new OffersFlow(runtime, {
      skus: ['sku1', 'sku2'],
      oldSku: 'old_sku',
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: ['sku1', 'sku2'],
        oldSku: 'old_sku',
        isClosable: false,
      })
    );
  });

  it('should throw error if calling OffersFlow with oldSku but no skus', () => {
    const fn = () =>
      new OffersFlow(runtime, {
        oldSku: 'old_sku',
      });
    expect(fn).toThrow('Need a sku list if old sku is provided!');
  });

  it('should remove oldSku if skus contains it', async () => {
    offersFlow = new OffersFlow(runtime, {
      skus: ['sku1', 'sku2', 'sku3'],
      oldSku: 'sku1',
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: ['sku2', 'sku3'],
        oldSku: 'sku1',
        isClosable: false,
      })
    );
  });

  it('should auto-redirect to payments if only one update option given', async () => {
    const payStub = vi
      .spyOn(PayStartFlow.prototype, 'start')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    offersFlow = new OffersFlow(runtime, {
      skus: ['sku1', 'sku2'],
      oldSku: 'sku1',
    });
    expect(payStub).toHaveBeenCalledTimes(1);
    await offersFlow.start();
    expect(openIframeSpy).not.toHaveBeenCalled();
  });

  it('should not auto-redirect to payments if single sku has no oldSku', async () => {
    const payStub = vi
      .spyOn(PayStartFlow.prototype, 'start')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    offersFlow = new OffersFlow(runtime, {
      skus: ['sku1'],
    });
    expect(payStub).not.toHaveBeenCalled();
    await offersFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
  });

  it('should request native offers', async () => {
    runtime.callbacks().setOnSubscribeRequest(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    offersFlow = new OffersFlow(runtime);

    await offersFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: true,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: null,
        isClosable: false,
      })
    );
  });

  it('should activate pay, login and native offers', async () => {
    const payStub = vi
      .spyOn(PayStartFlow.prototype, 'start')
      .mockImplementation(() => {});
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const nativeStub = vi
      .spyOn(runtime.callbacks(), 'triggerSubscribeRequest')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await offersFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);

    // Unrelated message.
    expect(payStub).not.toHaveBeenCalled();
    expect(loginStub).not.toHaveBeenCalled();
    expect(nativeStub).not.toHaveBeenCalled();
    const skuSelected = new SkuSelectedResponse();
    skuSelected.setSku('sku1');

    // Pay message.
    let messageCallback = messageMap[skuSelected.label()];
    messageCallback(skuSelected);
    expect(payStub).toHaveBeenCalledTimes(1);
    expect(loginStub).not.toHaveBeenCalled();
    expect(nativeStub).not.toHaveBeenCalled();

    // Login message.
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    response.setLinkRequested(false);
    messageCallback = messageMap[response.label()];
    messageCallback(response);
    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: false,
    });
    expect(payStub).toHaveBeenCalledTimes(1); // Didn't change.
    expect(nativeStub).not.toHaveBeenCalled();

    // Native message.
    const viewSubscriptionsResponse = new ViewSubscriptionsResponse();
    viewSubscriptionsResponse.setNative(true);
    messageCallback = messageMap[viewSubscriptionsResponse.label()];
    messageCallback(viewSubscriptionsResponse);
    expect(nativeStub).toHaveBeenCalledTimes(1);
    expect(nativeStub).toHaveBeenCalledWith();
    expect(loginStub).toHaveBeenCalledTimes(1); // Didn't change.
    expect(payStub).toHaveBeenCalledTimes(1); // Didn't change.
  });

  it('should activate login with linking and EntitlementsResponse', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await offersFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    response.setLinkRequested(true);
    messageCallback = messageMap[response.label()];
    messageCallback(response);
    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: true,
    });

    const entitlementsResponse = new EntitlementsResponse();
    entitlementsResponse.setJwt('abc');
    entitlementsResponse.setSwgUserToken('123');
    messageCallback = messageMap[response.label()];
    messageCallback(response);
  });

  it('should send an empty EntitlementsResponse to show "no subscription found" toast on Activity iFrame view', async () => {
    offersFlow = new OffersFlow(runtime, {skus: ['sku1', 'sku2']});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    // OffersFlow needs to start first in order to have a valid ActivityIframeView
    await offersFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/offersiframe?_=_',
      runtime.activities().addDefaultArguments({
        showNative: false,
        productType: ProductType.SUBSCRIPTION,
        list: 'default',
        skus: ['sku1', 'sku2'],
        isClosable: false,
      })
    );

    const activityIframeView = await offersFlow.activityIframeViewPromise_;
    const executeSpy = vi
      .spyOn(activityIframeView, 'execute')
      .mockImplementation(() => {});

    await offersFlow.showNoEntitlementFoundToast();

    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(executeSpy).toHaveBeenCalledWith(new EntitlementsResponse());
  });

  it('ignores AlreadySubscribedResponse when subscriberOrMember is false', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);

    await offersFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(false);
    messageMap[response.label()](response);

    expect(loginStub).not.toHaveBeenCalled();
  });

  it('does not throw if showNoEntitlementFoundToast is called before start', () => {
    expect(() => offersFlow.showNoEntitlementFoundToast()).not.toThrow();
  });
});

describes.realWin('SubscribeOptionFlow', (env) => {
  let win;
  let subscribeOptionFlow;
  let runtime;
  let eventManager;
  let pageConfig;
  let port;
  let messageMap;
  let messageCallback;

  beforeEach(() => {
    messageMap = {};
    win = env.win;
    pageConfig = new PageConfig('pub1:label1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    eventManager = new ClientEventManager(Promise.resolve());
    vi.spyOn(runtime, 'eventManager').mockImplementation(() => eventManager);
    subscribeOptionFlow = new SubscribeOptionFlow(runtime);
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve({data: {}});
    vi.spyOn(port, 'on').mockImplementation((ctor, callback) => {
      const messageType = new ctor();
      const messageLabel = messageType.label();
      messageMap[messageLabel] = callback;
    });
  });

  it('should have valid SubscribeOptionFlow constructed', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await subscribeOptionFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith('showSubscribeOption');
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/optionsiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        list: 'default',
        skus: null,
        isClosable: true,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS
    );
  });

  it('should start OffersFlow after result is accepted', async () => {
    port.acceptResult = () => Promise.resolve({data: {subscribe: true}});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const offersFlowStartStub = vi
      .spyOn(OffersFlow.prototype, 'start')
      .mockImplementation(() => {});
    expect(offersFlowStartStub).not.toHaveBeenCalled();
    await subscribeOptionFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(offersFlowStartStub).toHaveBeenCalled();
  });

  it('should report cancel', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    port.acceptResult = () =>
      Promise.reject(new DOMException('cancel', 'AbortError'));
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await subscribeOptionFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith('showSubscribeOption');
    expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalledWith('showSubscribeOption');
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/optionsiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        list: 'default',
        skus: null,
        isClosable: true,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS
    );
  });

  it('should propagate list args', async () => {
    subscribeOptionFlow = new SubscribeOptionFlow(runtime, {
      list: 'other',
      skus: ['sku1'],
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await subscribeOptionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/optionsiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        list: 'other',
        skus: ['sku1'],
        isClosable: true,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS
    );
  });

  it('should trigger offers flow when accepted', async () => {
    const offersStartStub = vi
      .spyOn(OffersFlow.prototype, 'start')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    expect(offersStartStub).not.toHaveBeenCalled();
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await subscribeOptionFlow.start();
    expect(offersStartStub).not.toHaveBeenCalled();
    // Subscribe message.
    const response = new SubscribeResponse();
    response.setSubscribe(true);
    messageCallback = messageMap[response.label()];
    messageCallback(response);
    expect(offersStartStub).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_VIEW_OFFERS,
      true
    );
  });

  it('should trigger offers flow with options', async () => {
    const options = {list: 'other'};
    const optionFlow = new SubscribeOptionFlow(runtime, options);
    let offersFlow;
    vi.spyOn(OffersFlow.prototype, 'start').mockImplementation(function () {
      offersFlow = this;
      return Promise.resolve();
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await optionFlow.start();
    const response = new SubscribeResponse();
    response.setSubscribe(true);
    messageCallback = messageMap[response.label()];
    messageCallback(response);
    const activityIframeView = await offersFlow.activityIframeViewPromise_;
    expect(activityIframeView.args_['list']).toBe('other');
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_VIEW_OFFERS,
      true
    );
  });

  it('does not start OffersFlow when subscribe is false', async () => {
    const offersStartStub = vi
      .spyOn(OffersFlow.prototype, 'start')
      .mockImplementation(() => {});
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);

    await subscribeOptionFlow.start();
    const response = new SubscribeResponse();
    response.setSubscribe(false);
    messageMap[response.label()](response);

    expect(offersStartStub).not.toHaveBeenCalled();
  });

  it('preserves explicit isClosable option when starting OffersFlow', async () => {
    const optionFlow = new SubscribeOptionFlow(runtime, {
      list: 'other',
      isClosable: false,
    });
    let offersFlow;
    vi.spyOn(OffersFlow.prototype, 'start').mockImplementation(function () {
      offersFlow = this;
      return Promise.resolve();
    });
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);

    await optionFlow.start();
    const response = new SubscribeResponse();
    response.setSubscribe(true);
    messageMap[response.label()](response);

    expect(offersFlow.isClosable_).toBe(false);
  });
});

describes.realWin('AbbrvOfferFlow', (env) => {
  let win;
  let runtime;
  let eventManager;
  let pageConfig;
  let abbrvOfferFlow;
  let port;
  let messageMap;
  let messageCallback;

  beforeEach(() => {
    win = env.win;
    messageMap = {};
    pageConfig = new PageConfig('pub1:label1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    eventManager = new ClientEventManager(Promise.resolve());
    vi.spyOn(runtime, 'eventManager').mockImplementation(() => eventManager);
    abbrvOfferFlow = new AbbrvOfferFlow(runtime);
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.acceptResult = () => Promise.resolve({data: {}});
    port.whenReady = () => Promise.resolve();
    vi.spyOn(port, 'on').mockImplementation((ctor, callback) => {
      const messageType = new ctor();
      const messageLabel = messageType.label();
      messageMap[messageLabel] = callback;
    });
  });

  it('should have valid AbbrvOfferFlow constructed', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith('showAbbrvOffer');
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/abbrvofferiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        list: 'default',
        skus: null,
        showNative: false,
        isClosable: true,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
  });

  it('should have valid AbbrvOfferFlow constructed w/native', async () => {
    runtime.callbacks().setOnSubscribeRequest(() => {});
    abbrvOfferFlow = new AbbrvOfferFlow(runtime);
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/abbrvofferiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        list: 'default',
        skus: null,
        showNative: true,
        isClosable: true,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
  });

  it('should report cancel', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    port.acceptResult = () =>
      Promise.reject(new DOMException('cancel', 'AbortError'));
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith('showAbbrvOffer');
    expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalledWith('showAbbrvOffer');
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/abbrvofferiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        list: 'default',
        skus: null,
        showNative: false,
        isClosable: true,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
  });

  it('should propagate list args', async () => {
    abbrvOfferFlow = new AbbrvOfferFlow(runtime, {
      list: 'other',
      skus: ['sku1'],
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/abbrvofferiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        list: 'other',
        skus: ['sku1'],
        showNative: false,
        isClosable: true,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
  });

  it('should trigger login flow for a subscribed user with linking', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setLinkRequested(true);
    response.setSubscriberOrMember(true);
    messageCallback = messageMap['AlreadySubscribedResponse'];
    messageCallback(response);
    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: true,
    });
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_ALREADY_SUBSCRIBED,
      true
    );
  });

  it('should trigger login flow for subscibed user without linking', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    response.setLinkRequested(false);
    messageCallback = messageMap[response.label()];
    messageCallback(response);
    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: false,
    });
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_ALREADY_SUBSCRIBED,
      true
    );
  });

  it('should trigger offers flow when requested', async () => {
    const offersStartStub = vi
      .spyOn(OffersFlow.prototype, 'start')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    expect(offersStartStub).not.toHaveBeenCalled();
    const result = new ActivityResult(
      'OK',
      {'viewOffers': true},
      'MODE',
      'https://example.com',
      true,
      true
    );
    result.data = {'viewOffers': true};
    const resultPromise = Promise.resolve(result);
    vi.spyOn(port, 'acceptResult').mockImplementation(() => resultPromise);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();
    await resultPromise;
    expect(offersStartStub).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_VIEW_OFFERS,
      true
    );
  });

  it('should not trigger offers flow when cancelled', async () => {
    const offersStartStub = vi
      .spyOn(OffersFlow.prototype, 'start')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    expect(offersStartStub).not.toHaveBeenCalled();
    vi.spyOn(port, 'acceptResult').mockImplementation(() =>
      Promise.reject(new DOMException('cancel', 'AbortError'))
    );
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await abbrvOfferFlow.start();

    await expect(
      acceptPortResultData(port, 'https://example.com', true, true)
    ).rejects.toThrow(/cancel/);
    expect(offersStartStub).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
  });

  it('should trigger offers flow with options', async () => {
    const options = {list: 'other'};
    const optionFlow = new AbbrvOfferFlow(runtime, options);
    let offersFlow;
    vi.spyOn(OffersFlow.prototype, 'start').mockImplementation(function () {
      offersFlow = this;
      return Promise.resolve();
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const result = new ActivityResult(
      'OK',
      {'viewOffers': true},
      'MODE',
      'https://example.com',
      true,
      true
    );
    result.data = {'viewOffers': true};
    const resultPromise = Promise.resolve(result);
    vi.spyOn(port, 'acceptResult').mockImplementation(() => resultPromise);
    const logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});

    await optionFlow.start();
    await resultPromise;
    const activityIframeView = await offersFlow.activityIframeViewPromise_;
    expect(activityIframeView.args_['list']).toBe('other');
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_CLICK_TO_SHOW_OFFERS_OR_ALREADY_SUBSCRIBED
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_VIEW_OFFERS,
      true
    );
  });

  it('should trigger subscribe request and complete view', async () => {
    const options = {list: 'other'};
    const optionFlow = new AbbrvOfferFlow(runtime, options);
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const result = new ActivityResult(
      'OK',
      {'native': true},
      'MODE',
      'https://example.com',
      true,
      true
    );
    result.data = {'native': true};
    const resultPromise = Promise.resolve(result);
    vi.spyOn(port, 'acceptResult').mockImplementation(() => resultPromise);
    const triggerSubscribeRequestSpy = vi
      .spyOn(runtime.callbacks(), 'triggerSubscribeRequest')
      .mockImplementation(() => {});
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});

    await optionFlow.start();
    await resultPromise;

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(triggerSubscribeRequestSpy).toHaveBeenCalledTimes(1);
    expect(triggerSubscribeRequestSpy).toHaveBeenCalledWith();
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledWith(
      optionFlow.activityIframeView_
    );
  });

  it('ignores AlreadySubscribedResponse when subscriberOrMember is false', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);

    await abbrvOfferFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(false);
    messageMap[response.label()](response);

    expect(loginStub).not.toHaveBeenCalled();
  });

  it('preserves explicit isClosable option when viewOffers is accepted', async () => {
    const optionFlow = new AbbrvOfferFlow(runtime, {
      list: 'other',
      isClosable: false,
    });
    let offersFlow;
    vi.spyOn(OffersFlow.prototype, 'start').mockImplementation(function () {
      offersFlow = this;
      return Promise.resolve();
    });
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);
    const result = new ActivityResult(
      'OK',
      {'viewOffers': true},
      'MODE',
      'https://example.com',
      true,
      true
    );
    result.data = {'viewOffers': true};
    const resultPromise = Promise.resolve(result);
    vi.spyOn(port, 'acceptResult').mockImplementation(() => resultPromise);

    await optionFlow.start();
    await resultPromise;

    expect(offersFlow.isClosable_).toBe(false);
  });

  it('ignores acceptResult with neither viewOffers nor native flags', async () => {
    const offersStartStub = vi
      .spyOn(OffersFlow.prototype, 'start')
      .mockImplementation(() => {});
    const triggerSubscribeRequestSpy = vi
      .spyOn(runtime.callbacks(), 'triggerSubscribeRequest')
      .mockImplementation(() => {});
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);
    const result = new ActivityResult(
      'OK',
      {},
      'MODE',
      'https://example.com',
      true,
      true
    );
    result.data = {};
    const resultPromise = Promise.resolve(result);
    vi.spyOn(port, 'acceptResult').mockImplementation(() => resultPromise);

    await abbrvOfferFlow.start();
    await resultPromise;

    expect(offersStartStub).not.toHaveBeenCalled();
    expect(triggerSubscribeRequestSpy).not.toHaveBeenCalled();
  });
});
