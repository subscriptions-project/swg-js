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
import {ConfiguredRuntime} from './runtime';
import {DeferredAccountFlow} from './deferred-account-flow';
import {Entitlement, Entitlements} from '../api/entitlements';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {PayCompleteFlow} from './pay-flow';

const EMPTY_ID_TOK =
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJJRF9UT0sifQ.SIG';

describes.realWin('DeferredAccountFlow', (env) => {
  const ack = () => {};
  let win;
  let pageConfig;
  let runtime;
  let ents;
  let port;
  let resultResolver;
  let flow;

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1:product1');
    runtime = new ConfiguredRuntime(win, pageConfig);

    ents = new Entitlements(
      'subscribe.google.com',
      'RaW',
      [
        new Entitlement('source2', ['product2', 'product3'], 'token2'),
        new Entitlement('google', ['product1', 'product2'], 'G_SUB_TOKEN'),
      ],
      'pub1:product1',
      ack
    );
    flow = new DeferredAccountFlow(runtime, {
      entitlements: ents,
    });

    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    resultResolver = null;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
  });

  it('should initialize options', () => {
    expect(flow.options_.entitlements).toBe(ents);
    expect(flow.options_.consent).toBe(true);
  });

  it('should override consent option to false', () => {
    flow = new DeferredAccountFlow(runtime, {
      entitlements: ents,
      consent: false,
    });
    expect(flow.options_.consent).toBe(false);
    expect(flow.options_.entitlements).toBe(ents);
  });

  it('should disallow no entitlement', async () => {
    flow = new DeferredAccountFlow(runtime);
    await expect(flow.start()).rejects.toThrow(/\"google\" source/);
  });

  it('should disallow empty entitlement', async () => {
    ents = new Entitlements(
      'subscribe.google.com',
      'RaW',
      [],
      'pub1:product1',
      ack
    );
    flow = new DeferredAccountFlow(runtime, {
      entitlements: ents,
    });
    await expect(flow.start()).rejects.toThrow(/\"google\" source/);
  });

  it('should require "google" entitlement', async () => {
    ents = new Entitlements(
      'subscribe.google.com',
      'RaW',
      [new Entitlement('other', ['product1', 'product2'], 'SUB_TOKEN')],
      'pub1:product1',
      ack
    );
    flow = new DeferredAccountFlow(runtime, {
      entitlements: ents,
    });
    await expect(flow.start()).rejects.toThrow(/\"google\" source/);
  });

  it('should start flow', async () => {
    const triggerFlowStartedSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowStarted'
    );
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    flow.start();
    await flow.openPromise;

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'completeDeferredAccountCreation'
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/recoveriframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:product1',
        entitlements: 'RaW',
        consent: true,
      }
    );
  });

  it('handles empty "raw" param in Entitlements', async () => {
    ents = new Entitlements(
      'subscribe.google.com',
      '',
      [
        new Entitlement('source2', ['product2', 'product3'], 'token2'),
        new Entitlement('google', ['product1', 'product2'], 'G_SUB_TOKEN'),
      ],
      'pub1:product1',
      ack
    );
    flow = new DeferredAccountFlow(runtime, {
      entitlements: ents,
    });

    const triggerFlowStartedSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowStarted'
    );
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    flow.start();
    await flow.openPromise;

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'completeDeferredAccountCreation'
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/recoveriframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        productId: 'pub1:product1',
        entitlements: null,
        consent: true,
      }
    );
  });

  it('should handle cancel', async () => {
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});
    port.acceptResult = () =>
      Promise.reject(new DOMException('cancel', 'AbortError'));
    await expect(flow.start()).rejects.toThrow(/cancel/);

    expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalledWith(
      'completeDeferredAccountCreation'
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should handle failure', async () => {
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});
    port.acceptResult = () => Promise.reject(new Error('broken'));
    await expect(flow.start()).rejects.toThrow(/broken/);

    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should continue with confirmation flow', async () => {
    const outputEnts = new Entitlements(
      'subscribe.google.com',
      'RaW',
      [new Entitlement('google', ['product1', 'product2'], 'G_SUB_TOKEN')],
      'pub1:product1',
      ack
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const blockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'blockNextNotification')
      .mockImplementation(() => {});
    const parseEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'parseEntitlements')
      .mockReturnValue(outputEnts);
    const confirmStartStub = vi
      .spyOn(PayCompleteFlow.prototype, 'start')
      .mockImplementation(() => {});
    const confirmCompleteStub = vi
      .spyOn(PayCompleteFlow.prototype, 'complete')
      .mockImplementation(() => Promise.resolve());
    resultResolver({
      data: {
        entitlements: 'OUTPUT_JWT',
        idToken: EMPTY_ID_TOK,
        purchaseData: {
          data: 'PURCHASE_DATA',
          signature: 'SIG(PURCHASE_DATA)',
        },
      },
    });

    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    const response = await flow.start();
    expect(response.entitlements).toBe(outputEnts);
    expect(response.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(response.userData.id).toBe('ID_TOK');
    expect(response.purchaseData.raw).toBe('PURCHASE_DATA');
    expect(response.purchaseData.signature).toBe('SIG(PURCHASE_DATA)');
    expect(response.purchaseDataList).toHaveLength(1);
    expect(response.purchaseDataList[0].raw).toBe('PURCHASE_DATA');
    expect(response.purchaseDataList[0].signature).toBe('SIG(PURCHASE_DATA)');

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(parseEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(parseEntitlementsSpy).toHaveBeenCalledWith({
      signedEntitlements: 'OUTPUT_JWT',
    });
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_NEW_DEFERRED_ACCOUNT,
      true
    );

    expect(confirmStartStub).toHaveBeenCalledTimes(1);
    const confirmRequest = confirmStartStub.mock.calls[0][0];
    expect(confirmRequest.entitlements).toBe(response.entitlements);
    expect(confirmRequest.userData).toBe(response.userData);
    expect(confirmRequest.purchaseData).toBe(response.purchaseDataList[0]);

    expect(confirmCompleteStub).not.toHaveBeenCalled();
    const completePromise = response.complete();
    expect(confirmCompleteStub).toHaveBeenCalledTimes(1);
    await completePromise;
  });

  it('should accept purchase data list', async () => {
    const outputEnts = new Entitlements(
      'subscribe.google.com',
      'RaW',
      [new Entitlement('google', ['product1', 'product2'], 'G_SUB_TOKEN')],
      'pub1:product1',
      ack
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const blockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'blockNextNotification')
      .mockImplementation(() => {});
    const parseEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'parseEntitlements')
      .mockReturnValue(outputEnts);
    const confirmStartStub = vi
      .spyOn(PayCompleteFlow.prototype, 'start')
      .mockImplementation(() => {});
    const confirmCompleteStub = vi
      .spyOn(PayCompleteFlow.prototype, 'complete')
      .mockImplementation(() => Promise.resolve());
    resultResolver({
      data: {
        entitlements: 'OUTPUT_JWT',
        idToken: EMPTY_ID_TOK,
        purchaseDataList: [
          {
            data: 'PURCHASE_DATA1',
            signature: 'SIG(PURCHASE_DATA1)',
          },
          {
            data: 'PURCHASE_DATA2',
            signature: 'SIG(PURCHASE_DATA2)',
          },
        ],
      },
    });

    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    const response = await flow.start();
    expect(response.entitlements).toBe(outputEnts);
    expect(response.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(response.userData.id).toBe('ID_TOK');
    expect(response.purchaseData.raw).toBe('PURCHASE_DATA1');
    expect(response.purchaseData.signature).toBe('SIG(PURCHASE_DATA1)');
    expect(response.purchaseDataList).toHaveLength(2);
    expect(response.purchaseDataList[0].raw).toBe('PURCHASE_DATA1');
    expect(response.purchaseDataList[0].signature).toBe('SIG(PURCHASE_DATA1)');
    expect(response.purchaseDataList[1].raw).toBe('PURCHASE_DATA2');
    expect(response.purchaseDataList[1].signature).toBe('SIG(PURCHASE_DATA2)');

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(parseEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(parseEntitlementsSpy).toHaveBeenCalledWith({
      signedEntitlements: 'OUTPUT_JWT',
    });
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_NEW_DEFERRED_ACCOUNT,
      true
    );

    expect(confirmStartStub).toHaveBeenCalledTimes(1);
    const confirmRequest = confirmStartStub.mock.calls[0][0];
    expect(confirmRequest.entitlements).toBe(response.entitlements);
    expect(confirmRequest.userData).toBe(response.userData);
    expect(confirmRequest.purchaseData).toBe(response.purchaseDataList[0]);

    expect(confirmCompleteStub).not.toHaveBeenCalled();
    const completePromise = response.complete();
    expect(confirmCompleteStub).toHaveBeenCalledTimes(1);
    await completePromise;
  });
});
