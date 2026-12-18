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

import {
  AlreadySubscribedResponse,
  EntitlementsResponse,
  SkuSelectedResponse,
} from '../proto/api_messages';
import {ClientConfig} from '../model/client-config';
import {ConfiguredRuntime} from './runtime';
import {ContributionsFlow} from './contributions-flow';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {PayStartFlow} from './pay-flow';
import {ProductType, SubscriptionFlows} from '../api/subscriptions';

describes.realWin('ContributionsFlow', (env) => {
  let win;
  let contributionsFlow;
  let runtime;
  let pageConfig;
  let port;
  let messageMap;

  beforeEach(() => {
    win = env.win;
    messageMap = {};
    pageConfig = new PageConfig('pub1:label1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    contributionsFlow = new ContributionsFlow(runtime, {'isClosable': true});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    vi.spyOn(port, 'on').mockImplementation((ctor, cb) => {
      const messageType = new ctor();
      const messageLabel = messageType.label();
      messageMap[messageLabel] = cb;
    });
  });

  it('has valid ContributionsFlow constructed with a list', async () => {
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionsiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'other',
        skus: null,
        isClosable: true,
        supportsEventManager: true,
      }
    );
  });

  it('allows non-closable dialogs', async () => {
    const isClosable = false;
    contributionsFlow = new ContributionsFlow(runtime, {
      isClosable,
      list: 'other',
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionsiframe?_=_',
      {
        isClosable,
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'other',
        skus: null,
        supportsEventManager: true,
      }
    );
  });

  it('has valid ContributionsFlow constructed with skus', async () => {
    contributionsFlow = new ContributionsFlow(runtime, {
      skus: ['sku1', 'sku2'],
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionsiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'default',
        skus: ['sku1', 'sku2'],
        isClosable: true,
        supportsEventManager: true,
      }
    );
  });

  it('sends an empty EntitlementsResponse to show "no contribution found" toast on Activity iFrame view', async () => {
    contributionsFlow = new ContributionsFlow(runtime, {
      skus: ['sku1', 'sku2'],
    });

    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    // ContributionsFlow needs to start first in order to have a valid ActivityIframeView
    await contributionsFlow.start();

    const activityIframeView =
      await contributionsFlow.activityIframeViewPromise_;
    const executeSpy = vi
      .spyOn(activityIframeView, 'execute')
      .mockImplementation(() => {});

    await contributionsFlow.showNoEntitlementFoundToast();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionsiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'default',
        skus: ['sku1', 'sku2'],
        isClosable: true,
        supportsEventManager: true,
      }
    );
    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(executeSpy).toHaveBeenCalledWith(new EntitlementsResponse());
  });

  it('handles flow cancellation', async () => {
    contributionsFlow = new ContributionsFlow(runtime, {
      skus: ['sku1', 'sku2'],
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    // Trigger the cancellation callback.
    let onCancelCallback;
    const activityIframeView =
      await contributionsFlow.activityIframeViewPromise_;
    const onCancelSpy = vi
      .spyOn(activityIframeView, 'onCancel')
      .mockImplementation((cb) => {
        onCancelCallback = cb;
      });
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    await contributionsFlow.start();

    onCancelCallback();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionsiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'default',
        skus: ['sku1', 'sku2'],
        isClosable: true,
        supportsEventManager: true,
      }
    );
    expect(onCancelSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalledWith(
      SubscriptionFlows.SHOW_CONTRIBUTION_OPTIONS
    );
  });

  it('has valid ContributionsFlow constructed, routed to the new contributions iframe', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'other',
        skus: null,
        isClosable: true,
        supportsEventManager: true,
      }
    );
  });

  it('passes configurationId to contributions iframe URL', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));
    contributionsFlow = new ContributionsFlow(runtime, {
      list: 'other',
      configurationId: 'test-config-id',
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&configurationId=test-config-id',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'other',
        skus: null,
        isClosable: true,
        supportsEventManager: true,
      }
    );
  });

  it('passes origin to contributions iframe URL when experiment enabled', async () => {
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

    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&origin=about%3Asrcdoc',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        'productType': ProductType.UI_CONTRIBUTION,
        list: 'other',
        skus: null,
        isClosable: true,
        supportsEventManager: true,
      }
    );
  });

  it('constructs valid ContributionsFlow with forced language', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({useUpdatedOfferFlows: true})
    );
    vi.spyOn(clientConfigManager, 'shouldForceLangInIframes').mockReturnValue(
      true
    );
    vi.spyOn(clientConfigManager, 'getLanguage').mockReturnValue('fr-CA');
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/contributionoffersiframe?_=_&publicationId=pub1&hl=fr-CA',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:label1',
        productType: ProductType.UI_CONTRIBUTION,
        list: 'other',
        skus: null,
        isClosable: true,
        supportsEventManager: true,
      }
    );
  });

  it('start should show contributions', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
      })
    );
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const triggerFlowStartedSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowStarted'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await contributionsFlow.start();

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
        uiPredicates: {canDisplayAutoPrompt: true},
      })
    );
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockResolvedValue();
    await contributionsFlow.start();
    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      /* dialogConfig */ {}
    );
  });

  it('opens dialog with scrolling disabled when useUpdatedOfferFlows=true', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates: {canDisplayAutoPrompt: true},
      })
    );
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockResolvedValue();
    await contributionsFlow.start();
    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({shouldDisableBodyScrolling: true})
    );
  });

  it('opens dialog with scrolling enabled when useUpdatedOfferFlows=false and allowScroll=true', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: false,
        uiPredicates: {canDisplayAutoPrompt: true},
      })
    );
    vi.spyOn(clientConfigManager, 'shouldAllowScroll').mockReturnValue(true);
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockResolvedValue();
    await contributionsFlow.start();
    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      /* dialogConfig */ {}
    );
  });

  it('opens dialog with scrolling enabled when useUpdatedOfferFlows=true and allowScroll=true', async () => {
    const clientConfigManager = runtime.clientConfigManager();
    vi.spyOn(clientConfigManager, 'getClientConfig').mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates: {canDisplayAutoPrompt: true},
      })
    );
    vi.spyOn(clientConfigManager, 'shouldAllowScroll').mockReturnValue(true);
    contributionsFlow = new ContributionsFlow(runtime, {list: 'other'});
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockResolvedValue();
    await contributionsFlow.start();
    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      /* dialogConfig */ {}
    );
  });

  it('opens dialog with closeOnBackgroundClick true when isClosable=true and useUpdatedOfferFlows=true', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates: {canDisplayAutoPrompt: true},
      })
    );
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockResolvedValue();
    await contributionsFlow.start();
    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({closeOnBackgroundClick: true})
    );
  });

  it('opens dialog with closeOnBackgroundClick false when isClosable=false and useUpdatedOfferFlows=true', async () => {
    vi.spyOn(
      runtime.clientConfigManager(),
      'getClientConfig'
    ).mockResolvedValue(
      new ClientConfig({
        useUpdatedOfferFlows: true,
        uiPredicates: {canDisplayAutoPrompt: true},
      })
    );
    contributionsFlow = new ContributionsFlow(runtime, {
      list: 'other',
      isClosable: false,
    });
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockResolvedValue();
    await contributionsFlow.start();
    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({closeOnBackgroundClick: false})
    );
  });

  it('activates pay, login', async () => {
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

    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    let callback = messageMap['SkuSelectedResponse'];
    expect(callback).not.toBeNull();
    // Unrelated message.
    expect(payStub).not.toHaveBeenCalled();
    expect(loginStub).not.toHaveBeenCalled();
    expect(nativeStub).not.toHaveBeenCalled();
    const skuSelected = new SkuSelectedResponse();
    skuSelected.setSku('sku1');
    skuSelected.setOneTime(true);
    // Pay message.
    callback(skuSelected);
    expect(payStub).toHaveBeenCalledTimes(1);
    expect(payStub.mock.contexts[0].subscriptionRequest_.oneTime).toBe(true);
    expect(loginStub).not.toHaveBeenCalled();
    expect(nativeStub).not.toHaveBeenCalled();
    // Login message.
    callback = messageMap['AlreadySubscribedResponse'];
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    response.setLinkRequested(false);
    callback(response);
    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: false,
    });
    expect(payStub).toHaveBeenCalledTimes(1); // Didn't change.
    expect(nativeStub).not.toHaveBeenCalled();
  });

  it('activates login with linking', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await contributionsFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    response.setLinkRequested(true);
    const callback = messageMap[response.label()];
    callback(response);
    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: true,
    });
  });

  it('ignores AlreadySubscribedResponse when subscriberOrMember is false', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);

    await contributionsFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(false);
    messageMap[response.label()](response);

    expect(loginStub).not.toHaveBeenCalled();
  });
});
