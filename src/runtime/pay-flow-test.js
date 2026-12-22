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
  AccountCreationRequest,
  AnalyticsEvent,
  CtaMode,
  EntitlementsResponse,
  EventParams,
} from '../proto/api_messages';
import {ActivityIframeView} from '../ui/activity-iframe-view';
import {ClientConfig} from '../model/client-config';
import {ConfiguredRuntime} from './runtime';
import {Entitlements} from '../api/entitlements';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {PayClient} from './pay-client';
import {
  PayCompleteFlow,
  PayStartFlow,
  RecurrenceMapping,
  ReplaceSkuProrationModeMapping,
  parseEntitlements,
  parseSubscriptionResponse,
  parseUserData,
} from './pay-flow';
import {
  ProductType,
  ReplaceSkuProrationMode,
  SubscriptionFlows,
} from '../api/subscriptions';
import {PurchaseData, SubscribeResponse} from '../api/subscribe-response';
import {StorageKeys} from '../utils/constants';
import {UserData} from '../api/user-data';
import {createElement} from '../utils/dom';
import {tick} from '../../test/tick';

const INTEGR_DATA_STRING =
  'eyJzd2dDYWxsYmFja0RhdGEiOnsicHVyY2hhc2VEYXRhIjoie1wib3JkZXJJZFwiOlwiT1' +
  'JERVJcIn0iLCJwdXJjaGFzZURhdGFTaWduYXR1cmUiOiJQRF9TSUciLCJpZFRva2VuIjoi' +
  'ZXlKaGJHY2lPaUpTVXpJMU5pSXNJblI1Y0NJNklrcFhWQ0o5LmV5SnpkV0lpT2lKSlJGOV' +
  'VUMHNpZlEuU0lHIiwic2lnbmVkRW50aXRsZW1lbnRzIjoiZXlKaGJHY2lPaUpJVXpJMU5p' +
  'SXNJblI1Y0NJNklrcFhWQ0o5LmV5SmxiblJwZEd4bGJXVnVkSE1pT2x0N0luTnZkWEpqWl' +
  'NJNklsUkZVMVFpZlYxOS5TSUcifX0=';

const INTEGR_DATA_STRING_NO_ENTITLEMENTS =
  'eyJzd2dDYWxsYmFja0RhdGEiOnsicHVyY2hhc2VEYXRhIjoie1wib3JkZXJJZFwiOlwiT1' +
  'JERVJcIn0iLCJwdXJjaGFzZURhdGFTaWduYXR1cmUiOiJQRF9TSUciLCJpZFRva2VuIjoi' +
  'ZXlKaGJHY2lPaUpTVXpJMU5pSXNJblI1Y0NJNklrcFhWQ0o5LmV5SnpkV0lpT2lKSlJGOV' +
  'VUMHNpZlEuU0lHIn19';

const EMPTY_ID_TOK =
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJJRF9UT0sifQ.SIG';

const ENTITLEMENTS_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9' +
  '.eyJlbnRpdGxlbWVudHMiOlt7InNvdXJjZSI6IlRFU1QifV19.SIG';

const INTEGR_DATA_OBJ = {
  'integratorClientCallbackData': INTEGR_DATA_STRING,
};

const INTEGR_DATA_OBJ_NO_ENTITLEMENTS = {
  'integratorClientCallbackData': INTEGR_DATA_STRING_NO_ENTITLEMENTS,
};

const INTEGR_DATA_OBJ_DECODED = {
  'swgCallbackData': {
    'purchaseData': '{"orderId":"ORDER"}',
    'purchaseDataSignature': 'PD_SIG',
    'idToken': EMPTY_ID_TOK,
    'signedEntitlements': ENTITLEMENTS_JWT,
  },
};

const INTEGR_DATA_OBJ_DECODED_NO_ENTITLEMENTS = {
  'swgCallbackData': {
    'purchaseData': '{"orderId":"ORDER"}',
    'purchaseDataSignature': 'PD_SIG',
    'idToken': EMPTY_ID_TOK,
  },
};

/**
 * @param {string} sku
 * @param {string=} subscriptionFlow
 * @param {CtaMode} ctaMode
 * @return {!EventParams}
 */
function getEventParams(
  sku,
  subscriptionFlow = null,
  ctaMode = CtaMode.CTA_MODE_POPUP
) {
  return new EventParams([
    undefined,
    undefined,
    undefined,
    undefined,
    sku,
    undefined,
    undefined,
    subscriptionFlow,
    undefined,
    undefined,
    undefined,
    ctaMode,
  ]);
}

const USER_ID_TOKEN = 'ID_TOK';
const USER_EMAIL = 'test@example.org';
const SERVICE_NAME = 'service1';
const RAW_ENTITLEMENTS = 'RaW';

/** @return {!UserData} */
function createDefaultUserData() {
  return new UserData(USER_ID_TOKEN, {'email': USER_EMAIL});
}

/** @return {!SubscribeResponse} */
function createDefaultSubscribeResponse() {
  const purchaseData = new PurchaseData();
  const userData = createDefaultUserData();
  const entitlements = new Entitlements(
    SERVICE_NAME,
    RAW_ENTITLEMENTS,
    [],
    null
  );
  return new SubscribeResponse(
    RAW_ENTITLEMENTS,
    purchaseData,
    userData,
    entitlements,
    ProductType.SUBSCRIPTION,
    null
  );
}

describes.realWin('PayStartFlow', (env) => {
  let win;
  let pageConfig;
  let runtime;
  let flow;
  const productTypeRegex = /^(SUBSCRIPTION|UI_CONTRIBUTION|TIME_BOUND_PASS)$/;

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    flow = new PayStartFlow(runtime, {'skuId': 'sku1'});
  });

  it('should have valid flow constructed in payStartFlow', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await flow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith('subscribe', {
      skuId: 'sku1',
    });
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          skuId: 'sku1',
          publicationId: 'pub1',
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('sku1')
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PLAY_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('', null, CtaMode.CTA_MODE_POPUP)
    );
  });

  it('should trigger the contribution flow if given contribution productType', async () => {
    const subscriptionRequest = {
      skuId: 'sku1',
      publicationId: 'pub1',
    };
    const contribFlow = new PayStartFlow(
      runtime,
      subscriptionRequest,
      ProductType.UI_CONTRIBUTION
    );
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await contribFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'contribute',
      subscriptionRequest
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': subscriptionRequest,
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('sku1')
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PLAY_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('')
    );
  });

  it('should trigger the timeBoundPass flow if given timeBoundPass productType', async () => {
    const subscriptionRequest = {
      skuId: 'sku1',
      publicationId: 'pub1',
      oneTime: true,
    };
    const tbpFlow = new PayStartFlow(
      runtime,
      subscriptionRequest,
      ProductType.TIME_BOUND_PASS
    );
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await tbpFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'timeBoundPass',
      subscriptionRequest
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          skuId: 'sku1',
          publicationId: 'pub1',
          paymentRecurrence: RecurrenceMapping['ONE_TIME'],
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('sku1')
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PLAY_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('')
    );
  });

  it('should have valid flow constructed for one time', async () => {
    const subscriptionRequest = {
      skuId: 'newSku',
      oneTime: true,
      publicationId: 'pub1',
    };
    const oneTimeFlow = new PayStartFlow(runtime, subscriptionRequest);
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await oneTimeFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'subscribe',
      subscriptionRequest
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          skuId: 'newSku',
          paymentRecurrence: RecurrenceMapping['ONE_TIME'],
          publicationId: 'pub1',
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('newSku')
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PLAY_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('')
    );
  });

  it('should have valid flow constructed with metadata', async () => {
    const subscriptionRequest = {
      skuId: 'newSku',
      publicationId: 'pub1',
      metadata: {
        test: 'test',
      },
    };
    const metadataFlow = new PayStartFlow(runtime, subscriptionRequest);
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await metadataFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'subscribe',
      subscriptionRequest
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          skuId: 'newSku',
          publicationId: 'pub1',
          metadata: {
            test: 'test',
          },
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('newSku')
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PLAY_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('')
    );
  });

  it('should have valid replace flow constructed', async () => {
    const subscriptionRequest = {
      skuId: 'newSku1',
      oldSku: 'oldSku1',
      publicationId: 'pub1',
      replaceSkuProrationMode:
        ReplaceSkuProrationMode.IMMEDIATE_WITH_TIME_PRORATION,
    };
    const replaceFlow = new PayStartFlow(runtime, subscriptionRequest);
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const setSkuSpy = vi
      .spyOn(runtime.analytics(), 'setSku')
      .mockImplementation(() => {});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await replaceFlow.start();

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'subscribe',
      subscriptionRequest
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(setSkuSpy).toHaveBeenCalledTimes(1);
    expect(setSkuSpy).toHaveBeenCalledWith('oldSku1');
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          skuId: 'newSku1',
          oldSku: 'oldSku1',
          publicationId: 'pub1',
          replaceSkuProrationMode:
            ReplaceSkuProrationModeMapping.IMMEDIATE_WITH_TIME_PRORATION,
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('newSku1')
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PLAY_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('')
    );
  });

  it('should have valid replace flow constructed (no proration mode)', async () => {
    const subscriptionRequest = {
      skuId: 'newSku2',
      oldSku: 'oldSku2',
      publicationId: 'pub1',
    };
    const replaceFlowNoProrationMode = new PayStartFlow(
      runtime,
      subscriptionRequest
    );
    const getClientConfigSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getClientConfig')
      .mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});
    const setSkuSpy = vi
      .spyOn(runtime.analytics(), 'setSku')
      .mockImplementation(() => {});
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await replaceFlowNoProrationMode.start();

    expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledWith(
      'subscribe',
      subscriptionRequest
    );
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': Object.assign({}, subscriptionRequest, {
          replaceSkuProrationMode:
            ReplaceSkuProrationModeMapping.IMMEDIATE_WITH_TIME_PRORATION,
        }),
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
    expect(setSkuSpy).toHaveBeenCalledTimes(1);
    expect(setSkuSpy).toHaveBeenCalledWith('oldSku2');
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('newSku2')
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_PAY_PAYMENT_FLOW_STARTED,
      true,
      getEventParams('')
    );
  });

  it('should force redirect mode', async () => {
    runtime.configure({windowOpenMode: 'redirect'});
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});

    await flow.start();

    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          'publicationId': 'pub1',
          'skuId': 'sku1',
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: true,
        forceDisableNative: false,
      }
    );
  });

  it('should have paySwgVersion from clientConfig', async () => {
    const getClientConfigSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getClientConfig')
      .mockResolvedValue(new ClientConfig({paySwgVersion: '1'}));
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});

    await flow.start();

    expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          'skuId': 'sku1',
          'publicationId': 'pub1',
          'swgVersion': '1',
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: false,
      }
    );
  });

  it('should forceDisableNative for basic paySwgVersion', async () => {
    const getClientConfigSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getClientConfig')
      .mockResolvedValue(new ClientConfig({paySwgVersion: '2'}));
    const payClientStartSpy = vi
      .spyOn(runtime.payClient(), 'start')
      .mockImplementation(() => {});

    await flow.start();

    expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledTimes(1);
    expect(payClientStartSpy).toHaveBeenCalledWith(
      {
        'apiVersion': 1,
        'allowedPaymentMethods': ['CARD'],
        'environment': 'TEST',
        'playEnvironment': 'STAGING',
        'swg': {
          'skuId': 'sku1',
          'publicationId': 'pub1',
          'swgVersion': '2',
        },
        'i': {
          'startTimeMs': expect.anything(),
          'productType': expect.stringMatching(productTypeRegex),
        },
      },
      {
        forceRedirect: false,
        forceDisableNative: true,
      }
    );
  });
});

describes.realWin('PayCompleteFlow', (env) => {
  let win;
  let pageConfig;
  let runtime;
  let responseCallback;
  let flow;
  let port;
  let messageLabel;
  let messageMap;

  const TOKEN_HEADER = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
  const TOKEN_PAYLOAD =
    'eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4g4K-1' +
    'WuWKoOSFjOCoh-KYjsOIypjYut6dIiwiYWRtaW4iOnRydWV9';
  const TOKEN_SIG = 'TJVA95OrM7E2cBab30RMHrHDcEfxjoYZgeFONFh7HgQ';
  const TOKEN = `${TOKEN_HEADER}.${TOKEN_PAYLOAD}.${TOKEN_SIG}`;
  const WINDOW_LOCATION_DOMAIN = 'https://www.test.com';

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1');
    responseCallback = null;
    vi.spyOn(PayClient.prototype, 'onResponse').mockImplementation(
      (callback) => {
        responseCallback = callback;
      }
    );
    messageMap = {};
    runtime = new ConfiguredRuntime(win, pageConfig);

    vi.spyOn(runtime, 'win').mockReturnValue({
      location: {href: WINDOW_LOCATION_DOMAIN + '/page/1'},
      document: win.document,
      addEventListener: (...args) => win.addEventListener(...args),
      removeEventListener: (...args) => win.removeEventListener(...args),
      setTimeout: (...args) => win.setTimeout(...args),
      clearTimeout: (...args) => win.clearTimeout(...args),
    });

    flow = new PayCompleteFlow(runtime);
  });

  afterEach(() => {
    expect(PayClient.prototype.onResponse).toHaveBeenCalledTimes(1);
  });

  it('should have valid flow constructed', async () => {
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        idToken: USER_ID_TOKEN,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: false,
        isOneTime: false,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: false,
      }
    );
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
  });

  it(
    'triggers the payConfirmedOpened callback when dialog opens after flow' +
      'start',
    async () => {
      const response = createDefaultSubscribeResponse();
      const pushNextEntitlementsSpy = vi
        .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
        .mockImplementation(() => {});
      port = new MockActivityPort();
      port.onResizeRequest = () => {};
      port.whenReady = () => Promise.resolve();

      const triggerPayConfirmOpenedSpy = vi
        .spyOn(runtime.callbacks(), 'triggerPayConfirmOpened')
        .mockImplementation(() => {});
      const openIframeSpy = vi
        .spyOn(runtime.activities(), 'openIframe')
        .mockResolvedValue(port);

      await flow.start(response);
      await flow.readyPromise_;

      expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
      expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
      expect(triggerPayConfirmOpenedSpy).toHaveBeenCalledTimes(1);
      expect(triggerPayConfirmOpenedSpy).toHaveBeenCalledWith(
        expect.any(ActivityIframeView)
      );
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.anything()
      );
    }
  );

  it('should have valid flow constructed w/o entitlements', async () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const purchaseData = new PurchaseData();
    const userData = createDefaultUserData();
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      null,
      ProductType.SUBSCRIPTION,
      null
    );
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        loginHint: USER_EMAIL,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: false,
        isOneTime: false,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: false,
      }
    );
  });

  it('should have valid flow constructed w/ oldSku', async () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const purchaseData = new PurchaseData();
    const userData = createDefaultUserData();
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      null,
      ProductType.SUBSCRIPTION,
      null,
      'sku_to_replace'
    );
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        loginHint: USER_EMAIL,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: true,
        isOneTime: false,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: false,
      }
    );
  });

  it('should have valid flow constructed w/ one time contributions', async () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const purchaseData = new PurchaseData();
    const userData = createDefaultUserData();
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      null,
      ProductType.UI_CONTRIBUTION,
      null,
      null,
      null,
      2
    );
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        loginHint: USER_EMAIL,
        productType: ProductType.UI_CONTRIBUTION,
        isSubscriptionUpdate: false,
        isOneTime: true,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: false,
      }
    );
  });

  it('should have valid flow constructed w/ user token', async () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const purchaseData = new PurchaseData();
    const userData = createDefaultUserData();
    const entitlements = new Entitlements(
      SERVICE_NAME,
      RAW_ENTITLEMENTS,
      [],
      null
    );
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      entitlements,
      ProductType.SUBSCRIPTION,
      null,
      null,
      '123', // swgUserToken
      null
    );
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        idToken: USER_ID_TOKEN,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: false,
        isOneTime: false,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: false,
      }
    );
    expect(storageSetSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledWith(
      StorageKeys.USER_TOKEN,
      '123',
      true
    );
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
  });

  it('should have valid flow constructed w/ useUpdatedConfirmUi set to true', async () => {
    const getClientConfigSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getClientConfig')
      .mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));

    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        idToken: USER_ID_TOKEN,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: false,
        isOneTime: false,
        useUpdatedConfirmUi: true,
        skipAccountCreationScreen: false,
      }
    );
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
  });

  it('should have valid flow with skipAccountCreationScreen true', async () => {
    const getClientConfigSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getClientConfig')
      .mockResolvedValue(new ClientConfig({skipAccountCreationScreen: true}));
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        idToken: USER_ID_TOKEN,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: false,
        isOneTime: false,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: true,
      }
    );
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
  });

  it('constructs valid flow with forced language params', async () => {
    const shouldForceLangSpy = vi
      .spyOn(runtime.clientConfigManager(), 'shouldForceLangInIframes')
      .mockReturnValue(true);
    const getLanguageSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getLanguage')
      .mockReturnValue('fr-CA');
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(shouldForceLangSpy).toHaveBeenCalledTimes(1);
    expect(getLanguageSpy).toHaveBeenCalledTimes(3);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_&hl=fr-CA',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        idToken: USER_ID_TOKEN,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: false,
        isOneTime: false,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: false,
      }
    );
  });

  it('should complete the flow', async () => {
    const response = createDefaultSubscribeResponse();
    const port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const resetSpy = vi
      .spyOn(runtime.entitlementsManager(), 'reset')
      .mockImplementation(() => {});
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    const setToastShownSpy = vi
      .spyOn(runtime.entitlementsManager(), 'setToastShown')
      .mockImplementation(() => {});
    const unblockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'unblockNextNotification')
      .mockImplementation(() => {});
    const params = getEventParams('');
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});

    await flow.start(response);
    await flow.complete();
    const accountCreationRequest = new AccountCreationRequest();
    accountCreationRequest.setComplete(true);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(true); // Expected positive.
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(unblockNextNotificationSpy).toHaveBeenCalledWith();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      params
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ACCOUNT_CREATED,
      true,
      params
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ACCOUNT_ACKNOWLEDGED,
      true,
      params
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(accountCreationRequest);
  });

  it('should complete the flow without account creation if skipAccountCreationScreen: true', async () => {
    const getClientConfigSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getClientConfig')
      .mockResolvedValue(new ClientConfig({skipAccountCreationScreen: true}));
    const response = createDefaultSubscribeResponse();
    const port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const resetSpy = vi
      .spyOn(runtime.entitlementsManager(), 'reset')
      .mockImplementation(() => {});
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    const setToastShownSpy = vi
      .spyOn(runtime.entitlementsManager(), 'setToastShown')
      .mockImplementation(() => {});
    const unblockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'unblockNextNotification')
      .mockImplementation(() => {});

    await flow.start(response);
    expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
    await flow.complete();
    expect(getClientConfigSpy).toHaveBeenCalledTimes(2);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(true); // Expected positive.
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(unblockNextNotificationSpy).toHaveBeenCalledWith();
  });

  it('should complete the flow w/o entitlements', async () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const purchaseData = new PurchaseData();
    const userData = createDefaultUserData();
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      null,
      ProductType.SUBSCRIPTION,
      null
    );
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const resetSpy = vi
      .spyOn(runtime.entitlementsManager(), 'reset')
      .mockImplementation(() => {});
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    const setToastShownSpy = vi
      .spyOn(runtime.entitlementsManager(), 'setToastShown')
      .mockImplementation(() => {});
    const unblockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'unblockNextNotification')
      .mockImplementation(() => {});
    const params = getEventParams('');
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});

    await flow.start(response);
    await flow.complete();
    const accountCreationRequest = new AccountCreationRequest();
    accountCreationRequest.setComplete(true);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(true); // Expected positive.
    expect(pushNextEntitlementsSpy).not.toHaveBeenCalled();
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(unblockNextNotificationSpy).toHaveBeenCalledWith();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ACCOUNT_CREATED,
      true,
      params
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ACCOUNT_ACKNOWLEDGED,
      true,
      params
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      params
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(accountCreationRequest);
  });

  it('should accept consistent entitlements via messaging', async () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const purchaseData = new PurchaseData();
    const userData = createDefaultUserData();
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      null,
      ProductType.SUBSCRIPTION,
      null
    );
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.on = (ctor, cb) => {
      const messageType = new ctor();
      messageLabel = messageType.label();
      messageMap[messageLabel] = cb;
    };
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const order = [];
    const resetSpy = vi
      .spyOn(runtime.entitlementsManager(), 'reset')
      .mockImplementation(() => {
        if (order.indexOf('reset') == -1) {
          order.push('reset');
        }
      });
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {
        if (order.indexOf('pushNextEntitlements') == -1) {
          order.push('pushNextEntitlements');
        }
      });
    const setToastShownSpy = vi
      .spyOn(runtime.entitlementsManager(), 'setToastShown')
      .mockImplementation(() => {});
    const unblockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'unblockNextNotification')
      .mockImplementation(() => {});
    const params = getEventParams('');
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});

    await flow.start(response);
    await flow.readyPromise_;
    const entitlementsResponse = new EntitlementsResponse();
    entitlementsResponse.setJwt('ENTITLEMENTS_JWT');
    expect(messageLabel).toBe(entitlementsResponse.label());
    const cb = messageMap[messageLabel];
    cb(new EntitlementsResponse());
    expect(pushNextEntitlementsSpy).not.toHaveBeenCalled();
    cb(entitlementsResponse);

    await flow.complete();
    const accountCreationRequest = new AccountCreationRequest();
    accountCreationRequest.setComplete(true);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(true); // Expected positive.
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith('ENTITLEMENTS_JWT');
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(unblockNextNotificationSpy).toHaveBeenCalledWith();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ACCOUNT_CREATED,
      true,
      params
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ACCOUNT_ACKNOWLEDGED,
      true,
      params
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      params
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(accountCreationRequest);
    // Order must be strict: first reset, then pushNextEntitlements.
    expect(order).toEqual(['reset', 'pushNextEntitlements']);
  });

  it('should restore a SKU for redirect', async () => {
    const purchaseData = new PurchaseData(
      '{"orderId":"ORDER", "productId":"SKU"}',
      'SIG'
    );

    const userData = createDefaultUserData();
    const entitlements = new Entitlements(SERVICE_NAME, TOKEN, [], null);
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      entitlements,
      ProductType.SUBSCRIPTION,
      null
    );
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await flow.start(response);
    await flow.readyPromise_;

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('SKU')
    );
  });

  it('should tolerate unparseable purchase data', async () => {
    const purchaseData = new PurchaseData('unparseable', 'SIG');
    const setSkuSpy = vi
      .spyOn(runtime.analytics(), 'setSku')
      .mockImplementation(() => {});
    const userData = createDefaultUserData();
    const entitlements = new Entitlements(SERVICE_NAME, TOKEN, [], null);
    const response = new SubscribeResponse(
      RAW_ENTITLEMENTS,
      purchaseData,
      userData,
      entitlements,
      ProductType.SUBSCRIPTION,
      null
    );
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    await flow.start(response);
    await flow.readyPromise_;

    expect(setSkuSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
  });

  it('no iframe open if inline config id is empty', async () => {
    PayCompleteFlow.isInlineCta = true;
    PayCompleteFlow.inlineConfigId = '';
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockImplementation(() => {});

    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('', null, CtaMode.CTA_MODE_INLINE)
    );
    expect(openIframeSpy).not.toHaveBeenCalled();
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
  });

  it('no iframe open if inline code snippet not found', async () => {
    const subscriptionConfigId = 'subscription_config_id';
    PayCompleteFlow.isInlineCta = true;
    PayCompleteFlow.inlineConfigId = subscriptionConfigId;
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockImplementation(() => {});

    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('', null, CtaMode.CTA_MODE_INLINE)
    );
    expect(openIframeSpy).not.toHaveBeenCalled();
  });

  it('no iframe open if inline code snippet not match config id', async () => {
    PayCompleteFlow.isInlineCta = true;
    PayCompleteFlow.inlineConfigId = 'contribution_config_id';
    const subscriptionSnippet = createElement(win.document, 'div', {
      'rrm-inline-cta': 'subscription_config_id',
    });
    win.document.body.appendChild(subscriptionSnippet);
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockImplementation(() => {});

    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('', null, CtaMode.CTA_MODE_INLINE)
    );
    expect(openIframeSpy).not.toHaveBeenCalled();
  });

  it('child element removed when code snippet was found', async () => {
    const subscriptionConfigId = 'subscription_config_id';
    const subscriptionSnippet = createElement(win.document, 'div', {
      'rrm-inline-cta': subscriptionConfigId,
    });
    const childDiv = createElement(win.document, 'span', {
      'id': 'childElement',
    });
    subscriptionSnippet.appendChild(childDiv);
    win.document.body.appendChild(subscriptionSnippet);
    PayCompleteFlow.isInlineCta = true;
    PayCompleteFlow.inlineConfigId = subscriptionConfigId;
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    expect(win.document.getElementById('childElement')).not.toBeNull();
    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('', null, CtaMode.CTA_MODE_INLINE)
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
    expect(win.document.getElementById('childElement')).toBeNull();
  });

  it('should have valid flow constructed for inline CTA', async () => {
    const subscriptionConfigId = 'subscription_config_id';
    const subscriptionSnippet = createElement(win.document, 'div', {
      'rrm-inline-cta': subscriptionConfigId,
    });
    win.document.body.appendChild(subscriptionSnippet);
    PayCompleteFlow.isInlineCta = true;
    PayCompleteFlow.inlineConfigId = subscriptionConfigId;
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('', null, CtaMode.CTA_MODE_INLINE)
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/payconfirmiframe?_=_&ctaMode=CTA_MODE_INLINE',
      {
        _client: 'SwG 0.0.0',
        publicationId: 'pub1',
        idToken: USER_ID_TOKEN,
        productType: ProductType.SUBSCRIPTION,
        isSubscriptionUpdate: false,
        isOneTime: false,
        useUpdatedConfirmUi: false,
        skipAccountCreationScreen: false,
      }
    );
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
    expect(subscriptionSnippet.firstChild.style.width).toBe('100%');
  });

  it('should have valid flow for inline CTA with config id in quotation', async () => {
    const subscriptionConfigId = 'subscription_config_id';
    const subscriptionSnippet = createElement(win.document, 'div', {
      'rrm-inline-cta': '"' + subscriptionConfigId + '"',
    });
    win.document.body.appendChild(subscriptionSnippet);
    PayCompleteFlow.isInlineCta = true;
    PayCompleteFlow.inlineConfigId = subscriptionConfigId;
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await flow.start(response);
    await flow.readyPromise_;

    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('', null, CtaMode.CTA_MODE_INLINE)
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(PayCompleteFlow.waitingForPayClient).toBe(true);
  });

  it('defers opening iframe when document is hidden until visibilitychange', async () => {
    PayCompleteFlow.isInlineCta = false;
    PayCompleteFlow.inlineConfigId = null;
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    let visibilityState = 'hidden';
    Object.defineProperty(win.document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });

    let tickCallback;
    const origSetTimeout = win.setTimeout.bind(win);
    vi.spyOn(win, 'setTimeout').mockImplementation((cb, delay) => {
      if (delay === 50) {
        tickCallback = cb;
        return 1;
      }
      return origSetTimeout(cb, delay);
    });

    const openViewSpy = vi.spyOn(runtime.dialogManager(), 'openView');
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    const startPromise = flow.start(response);

    // Yield a macrotask so the event loop drains all pending microtasks
    // (such as getClientConfig()) up to the visibilityPromise await point.
    await new Promise((resolve) => origSetTimeout(resolve, 0));
    expect(openViewSpy).not.toHaveBeenCalled();

    // Dispatch visibilitychange while still hidden (should remain deferred).
    win.document.dispatchEvent(new Event('visibilitychange'));
    expect(tickCallback).toBeUndefined();

    // Transition to visible and trigger visibilitychange.
    visibilityState = 'visible';
    win.document.dispatchEvent(new Event('visibilitychange'));
    expect(typeof tickCallback).toBe('function');
    tickCallback();

    await startPromise;
    await flow.readyPromise_;
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledTimes(1);
  });

  it('defers opening iframe when document is hidden until window focus', async () => {
    PayCompleteFlow.isInlineCta = false;
    PayCompleteFlow.inlineConfigId = null;
    const response = createDefaultSubscribeResponse();
    const pushNextEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'pushNextEntitlements')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});

    Object.defineProperty(win.document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });

    let tickCallback;
    const origSetTimeout = win.setTimeout.bind(win);
    vi.spyOn(win, 'setTimeout').mockImplementation((cb, delay) => {
      if (delay === 50) {
        tickCallback = cb;
        return 1;
      }
      return origSetTimeout(cb, delay);
    });

    const openViewSpy = vi.spyOn(runtime.dialogManager(), 'openView');
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    const startPromise = flow.start(response);

    // Yield a macrotask so the event loop drains all pending microtasks
    // (such as getClientConfig()) up to the visibilityPromise await point.
    await new Promise((resolve) => origSetTimeout(resolve, 0));
    expect(openViewSpy).not.toHaveBeenCalled();

    // Trigger window focus event.
    win.dispatchEvent(new Event('focus'));
    expect(typeof tickCallback).toBe('function');
    tickCallback();

    await startPromise;
    await flow.readyPromise_;
    expect(pushNextEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(pushNextEntitlementsSpy).toHaveBeenCalledWith(RAW_ENTITLEMENTS);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ACCOUNT_CHANGED,
      true,
      getEventParams('')
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledTimes(1);
  });

  describe('payments response', () => {
    let startStub;
    let triggerPromise;
    let triggerPaymentResponseSpy;

    beforeEach(() => {
      PayCompleteFlow.isInlineCta = false;
      startStub = vi
        .spyOn(PayCompleteFlow.prototype, 'start')
        .mockImplementation(() => {});
      triggerPromise = undefined;
      triggerPaymentResponseSpy = vi
        .spyOn(runtime.callbacks(), 'triggerPaymentResponse')
        .mockImplementation((arg) => {
          triggerPromise = arg;
        });
    });

    afterEach(() => {
      expect(triggerPaymentResponseSpy).toHaveBeenCalledTimes(1);
      expect(triggerPaymentResponseSpy).toHaveBeenCalledWith(triggerPromise);
    });

    it('should NOT start flow on a response failure', async () => {
      const error = new Error('intentional');
      const setTransactionIdSpy = vi
        .spyOn(runtime.analytics(), 'setTransactionId')
        .mockImplementation(() => {});
      const addLabelsSpy = vi
        .spyOn(runtime.analytics(), 'addLabels')
        .mockImplementation(() => {});
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});
      const errorSpy = vi
        .spyOn(runtime.jserror(), 'error')
        .mockImplementation(() => {});

      await expect(responseCallback(Promise.reject(error))).rejects.toThrow(
        /intentional/
      );
      expect(startStub).not.toHaveBeenCalled();
      expect(triggerPromise).toBeTruthy();
      expect(setTransactionIdSpy).not.toHaveBeenCalled();
      expect(addLabelsSpy).not.toHaveBeenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_PAYMENT_FAILED,
        false,
        getEventParams('')
      );
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith('Pay failed', error);

      await expect(triggerPromise).rejects.toThrow(/intentional/);
    });

    it('should indicate contribution product type if error indicates it', async () => {
      const error = new Error('intentional');
      error.name = 'AbortError';
      error.productType = ProductType.UI_CONTRIBUTION;
      const setTransactionIdSpy = vi
        .spyOn(runtime.analytics(), 'setTransactionId')
        .mockImplementation(() => {});
      const addLabelsSpy = vi
        .spyOn(runtime.analytics(), 'addLabels')
        .mockImplementation(() => {});
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});
      const triggerFlowCanceledSpy = vi
        .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
        .mockImplementation(() => {});

      await responseCallback(Promise.reject(error));

      expect(startStub).not.toHaveBeenCalled();
      expect(setTransactionIdSpy).not.toHaveBeenCalled();
      expect(addLabelsSpy).not.toHaveBeenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_USER_CANCELED_PAYFLOW,
        true,
        getEventParams('')
      );
      expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowCanceledSpy).toHaveBeenCalledWith('contribute');

      await expect(triggerPromise).rejects.toThrow(/intentional/);
    });

    it('should indicate time bound pass product type if error indicates it', async () => {
      const error = new Error('intentional');
      error.name = 'AbortError';
      error.productType = ProductType.TIME_BOUND_PASS;
      const setTransactionIdSpy = vi
        .spyOn(runtime.analytics(), 'setTransactionId')
        .mockImplementation(() => {});
      const addLabelsSpy = vi
        .spyOn(runtime.analytics(), 'addLabels')
        .mockImplementation(() => {});
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});
      const triggerFlowCanceledSpy = vi
        .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
        .mockImplementation(() => {});

      await responseCallback(Promise.reject(error));

      expect(startStub).not.toHaveBeenCalled();
      expect(setTransactionIdSpy).not.toHaveBeenCalled();
      expect(addLabelsSpy).not.toHaveBeenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_USER_CANCELED_PAYFLOW,
        true,
        getEventParams('')
      );
      expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowCanceledSpy).toHaveBeenCalledWith('timeBoundPass');

      await expect(triggerPromise).rejects.toThrow(/intentional/);
    });

    it('should start flow on a correct payment response', async () => {
      const setTransactionIdSpy = vi
        .spyOn(runtime.analytics(), 'setTransactionId')
        .mockImplementation(() => {});
      const triggerFlowCanceledSpy = vi
        .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
        .mockImplementation(() => {});
      const blockNextNotificationSpy = vi
        .spyOn(runtime.entitlementsManager(), 'blockNextNotification')
        .mockImplementation(() => {});
      const completeStub = vi
        .spyOn(PayCompleteFlow.prototype, 'complete')
        .mockImplementation(() => {});

      await responseCallback(Promise.resolve(INTEGR_DATA_OBJ));
      expect(setTransactionIdSpy).not.toHaveBeenCalled();
      expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
      expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(startStub.mock.calls[0][0]).toBeInstanceOf(SubscribeResponse);
      expect(triggerPromise).toBeTruthy();

      const response = await triggerPromise;
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      expect(response.purchaseData.signature).toBe('PD_SIG');
      expect(response.userData.idToken).toBe(EMPTY_ID_TOK);
      expect(JSON.parse(response.raw)).toEqual(
        JSON.parse(atob(INTEGR_DATA_STRING))['swgCallbackData']
      );
      expect(completeStub).not.toHaveBeenCalled();
      response.complete();
      expect(completeStub).toHaveBeenCalledTimes(1);
    });

    describe('Transaction IDs', () => {
      it('should log cannot confirm TX ID for redirect case', async () => {
        const setTransactionIdSpy = vi
          .spyOn(runtime.analytics(), 'setTransactionId')
          .mockImplementation(() => {});
        const logSwgEventSpy = vi
          .spyOn(runtime.eventManager(), 'logSwgEvent')
          .mockImplementation(() => {});
        const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
        data['googleTransactionId'] = 'NEW_TRANSACTION_ID';

        await responseCallback(Promise.resolve(data));
        const response = await triggerPromise;
        expect(setTransactionIdSpy).toHaveBeenCalledTimes(1);
        expect(setTransactionIdSpy).toHaveBeenCalledWith('NEW_TRANSACTION_ID');
        expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_GPAY_CANNOT_CONFIRM_TX_ID,
          true,
          undefined
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(response).toBeInstanceOf(SubscribeResponse);
        expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      });

      it('should log confirm TX ID for non-redirect case', async () => {
        PayCompleteFlow.waitingForPayClient = true;
        const logSwgEventSpy = vi
          .spyOn(runtime.eventManager(), 'logSwgEvent')
          .mockImplementation(() => {});
        const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
        data['googleTransactionId'] = runtime.analytics().getTransactionId();

        await responseCallback(Promise.resolve(data));
        const response = await triggerPromise;
        expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_CONFIRM_TX_ID,
          true,
          undefined
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(response).toBeInstanceOf(SubscribeResponse);
        expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      });

      it('should log a change in TX ID for non-redirect case', async () => {
        PayCompleteFlow.waitingForPayClient = true;
        const newTxId = 'NEW_TRANSACTION_ID';
        const eventParams = new EventParams();
        eventParams.setGpayTransactionId(newTxId);
        const logSwgEventSpy = vi
          .spyOn(runtime.eventManager(), 'logSwgEvent')
          .mockImplementation(() => {});
        const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
        data['googleTransactionId'] = newTxId;

        await responseCallback(Promise.resolve(data));
        const response = await triggerPromise;
        expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_CHANGED_TX_ID,
          true,
          eventParams
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(response).toBeInstanceOf(SubscribeResponse);
        expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      });

      it('log no TX ID from gPay and that logging has occured', async () => {
        PayCompleteFlow.waitingForPayClient = true;
        const eventParams = new EventParams();
        eventParams.setHadLogged(true);
        const logSwgEventSpy = vi
          .spyOn(runtime.eventManager(), 'logSwgEvent')
          .mockImplementation(() => {});
        const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);

        await responseCallback(Promise.resolve(data));
        const response = await triggerPromise;
        expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_GPAY_NO_TX_ID,
          true,
          eventParams
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(response).toBeInstanceOf(SubscribeResponse);
        expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      });

      it('log no TX ID from gPay and that logging has not occured', async () => {
        const eventParams = new EventParams();
        eventParams.setHadLogged(false);
        const logSwgEventSpy = vi
          .spyOn(runtime.eventManager(), 'logSwgEvent')
          .mockImplementation(() => {});
        const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);

        await responseCallback(Promise.resolve(data));
        const response = await triggerPromise;
        expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_GPAY_NO_TX_ID,
          true,
          eventParams
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(logSwgEventSpy).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
          true,
          getEventParams('', SubscriptionFlows.SUBSCRIBE)
        );
        expect(response).toBeInstanceOf(SubscribeResponse);
        expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      });
    });

    it('should log EVENT_PAY_PAYMENT_COMPLETE with useUpdatedOfferFlows config', async () => {
      PayCompleteFlow.waitingForPayClient = true;
      const getClientConfigSpy = vi
        .spyOn(runtime.clientConfigManager(), 'getClientConfig')
        .mockResolvedValue(new ClientConfig({useUpdatedOfferFlows: true}));
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});

      const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
      data['googleTransactionId'] = runtime.analytics().getTransactionId();
      data['paymentRequest'] = {
        'swg': {'oldSku': 'sku_to_replace'},
        'i': {'productType': ProductType.UI_CONTRIBUTION},
      };
      await responseCallback(Promise.resolve(data));
      const response = await triggerPromise;
      expect(getClientConfigSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(4);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_CONFIRM_TX_ID,
        true,
        undefined
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_PAY_PAYMENT_COMPLETE,
        true,
        getEventParams('')
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.CONTRIBUTE)
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.CONTRIBUTE)
      );
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.productType).toBe(ProductType.UI_CONTRIBUTION);
      expect(response.productType).toBe(ProductType.UI_CONTRIBUTION);
    });

    it('should log ACTION_PAYMENT_COMPLETE with time bound pass param', async () => {
      PayCompleteFlow.waitingForPayClient = true;
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});

      const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
      data['googleTransactionId'] = runtime.analytics().getTransactionId();
      data['paymentRequest'] = {
        'swg': {'oldSku': 'sku_to_replace'},
        'i': {'productType': ProductType.TIME_BOUND_PASS},
      };
      await responseCallback(Promise.resolve(data));
      const response = await triggerPromise;
      expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_CONFIRM_TX_ID,
        true,
        undefined
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.TIME_BOUND_PASS)
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_TIME_BOUND_PASS_PAYMENT_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.TIME_BOUND_PASS)
      );
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.productType).toBe(ProductType.TIME_BOUND_PASS);
    });

    it('should log ACTION_PAYMENT_COMPLETE without product-specific event for unknown productType', async () => {
      PayCompleteFlow.waitingForPayClient = true;
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});

      const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
      data['googleTransactionId'] = runtime.analytics().getTransactionId();
      data['paymentRequest'] = {
        'i': {'productType': 'UNKNOWN_TYPE'},
      };
      await responseCallback(Promise.resolve(data));
      const response = await triggerPromise;
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(response.productType).toBe('UNKNOWN_TYPE');
    });

    it('should log ACTION_PAYMENT_COMPLETE with contribution param', async () => {
      PayCompleteFlow.waitingForPayClient = true;
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});

      const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
      data['googleTransactionId'] = runtime.analytics().getTransactionId();
      data['paymentRequest'] = {
        'swg': {'oldSku': 'sku_to_replace'},
        'i': {'productType': ProductType.UI_CONTRIBUTION},
      };
      await responseCallback(Promise.resolve(data));
      const response = await triggerPromise;
      expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_CONFIRM_TX_ID,
        true,
        undefined
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.CONTRIBUTE)
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.CONTRIBUTE)
      );
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.productType).toBe(ProductType.UI_CONTRIBUTION);
    });

    it('should log EVENT_SUBSCRIPTION_PLAN_CHANGE_COMPLETE when oldSku is present', async () => {
      PayCompleteFlow.waitingForPayClient = true;
      const logSwgEventSpy = vi
        .spyOn(runtime.eventManager(), 'logSwgEvent')
        .mockImplementation(() => {});

      const data = Object.assign({}, INTEGR_DATA_OBJ_DECODED);
      data['googleTransactionId'] = runtime.analytics().getTransactionId();
      data['paymentRequest'] = {
        'swg': {'oldSku': 'sku_to_replace'},
        'i': {'productType': ProductType.SUBSCRIPTION},
      };
      await responseCallback(Promise.resolve(data));
      const response = await triggerPromise;
      expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_CONFIRM_TX_ID,
        true,
        undefined
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.SUBSCRIBE)
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_SUBSCRIPTION_PLAN_CHANGE_COMPLETE,
        true,
        getEventParams('', SubscriptionFlows.SUBSCRIBE)
      );
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.productType).toBe(ProductType.SUBSCRIPTION);
      expect(response.oldSku).toBe('sku_to_replace');
    });

    it('should start flow on correct payment response w/o entitlements', async () => {
      // TODO(dvoytenko, #400): cleanup once entitlements is launched.
      const triggerFlowCanceledSpy = vi
        .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
        .mockImplementation(() => {});
      const blockNextNotificationSpy = vi
        .spyOn(runtime.entitlementsManager(), 'blockNextNotification')
        .mockImplementation(() => {});
      const completeStub = vi
        .spyOn(PayCompleteFlow.prototype, 'complete')
        .mockImplementation(() => {});
      const result = INTEGR_DATA_OBJ_NO_ENTITLEMENTS;

      await responseCallback(Promise.resolve(result));
      expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
      expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(startStub.mock.calls[0][0]).toBeInstanceOf(SubscribeResponse);
      expect(triggerPromise).toBeTruthy();

      const response = await triggerPromise;
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      expect(response.purchaseData.signature).toBe('PD_SIG');
      expect(response.userData.idToken).toBe(EMPTY_ID_TOK);
      expect(JSON.parse(response.raw)).toEqual(
        JSON.parse(atob(INTEGR_DATA_STRING_NO_ENTITLEMENTS))['swgCallbackData']
      );
      expect(completeStub).not.toHaveBeenCalled();
      response.complete();
      expect(completeStub).toHaveBeenCalledTimes(1);
    });

    it('should start flow on correct payment response as decoded obj', async () => {
      const setTransactionIdSpy = vi
        .spyOn(runtime.analytics(), 'setTransactionId')
        .mockImplementation(() => {});
      const completeStub = vi
        .spyOn(PayCompleteFlow.prototype, 'complete')
        .mockImplementation(() => {});
      const result = INTEGR_DATA_OBJ_DECODED;

      await responseCallback(Promise.resolve(result));
      expect(setTransactionIdSpy).not.toHaveBeenCalled();
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(triggerPromise).toBeTruthy();

      const response = await triggerPromise;
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      expect(response.purchaseData.signature).toBe('PD_SIG');
      expect(response.userData.idToken).toBe(EMPTY_ID_TOK);
      expect(JSON.parse(response.raw)).toEqual(
        JSON.parse(atob(INTEGR_DATA_STRING))['swgCallbackData']
      );
      expect(completeStub).not.toHaveBeenCalled();
      response.complete();
      expect(completeStub).toHaveBeenCalledTimes(1);
    });

    it('should start flow with data from request', async () => {
      const setTransactionIdSpy = vi
        .spyOn(runtime.analytics(), 'setTransactionId')
        .mockImplementation(() => {});
      const triggerFlowCanceledSpy = vi
        .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
        .mockImplementation(() => {});
      const blockNextNotificationSpy = vi
        .spyOn(runtime.entitlementsManager(), 'blockNextNotification')
        .mockImplementation(() => {});
      const completeStub = vi
        .spyOn(PayCompleteFlow.prototype, 'complete')
        .mockImplementation(() => {});

      const data = Object.assign({}, INTEGR_DATA_OBJ);
      data['paymentRequest'] = {
        'swg': {'oldSku': 'sku_to_replace'},
        'i': {'productType': ProductType.UI_CONTRIBUTION},
      };

      await responseCallback(Promise.resolve(data));
      expect(setTransactionIdSpy).not.toHaveBeenCalled();
      expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
      expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(startStub.mock.calls[0][0]).toBeInstanceOf(SubscribeResponse);
      expect(triggerPromise).toBeTruthy();

      const response = await triggerPromise;
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.productType).toBe(ProductType.UI_CONTRIBUTION);
      expect(response.oldSku).toBe('sku_to_replace');
      expect(completeStub).not.toHaveBeenCalled();
      response.complete();
      expect(completeStub).toHaveBeenCalledTimes(1);
    });

    it('should start flow on decoded response w/o entitlements', async () => {
      // TODO(dvoytenko, #400): cleanup once entitlements is launched.
      const completeStub = vi
        .spyOn(PayCompleteFlow.prototype, 'complete')
        .mockImplementation(() => {});
      const result = INTEGR_DATA_OBJ_DECODED_NO_ENTITLEMENTS;

      await responseCallback(Promise.resolve(result));
      expect(startStub).toHaveBeenCalledTimes(1);
      expect(triggerPromise).toBeTruthy();

      const response = await triggerPromise;
      expect(response).toBeInstanceOf(SubscribeResponse);
      expect(response.purchaseData.raw).toBe('{"orderId":"ORDER"}');
      expect(response.purchaseData.signature).toBe('PD_SIG');
      expect(response.userData.idToken).toBe(EMPTY_ID_TOK);
      expect(JSON.parse(response.raw)).toEqual(
        JSON.parse(atob(INTEGR_DATA_STRING_NO_ENTITLEMENTS))['swgCallbackData']
      );
      expect(completeStub).not.toHaveBeenCalled();
      response.complete();
      expect(completeStub).toHaveBeenCalledTimes(1);
    });

    it('should NOT start flow on cancelation', async () => {
      const setTransactionIdSpy = vi
        .spyOn(runtime.analytics(), 'setTransactionId')
        .mockImplementation(() => {});
      const triggerFlowCanceledSpy = vi
        .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
        .mockImplementation(() => {});
      const cancel = new DOMException('cancel', 'AbortError');
      responseCallback(Promise.reject(cancel));

      await tick(2);
      expect(startStub).not.toHaveBeenCalled();
      expect(setTransactionIdSpy).not.toHaveBeenCalled();
      expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
      expect(triggerFlowCanceledSpy).toHaveBeenCalledWith('subscribe');
    });
  });
});

describes.realWin('parseSubscriptionResponse', (env) => {
  let pageConfig;
  let runtime;

  beforeEach(() => {
    pageConfig = new PageConfig('pub1');
    runtime = new ConfiguredRuntime(env.win, pageConfig);
  });

  it('should pass through the callback', () => {
    const complete = vi.fn();
    const sr = parseSubscriptionResponse(runtime, INTEGR_DATA_STRING, complete);
    sr.complete();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('should pass through the callback w/o entitlements', () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const complete = vi.fn();
    const sr = parseSubscriptionResponse(
      runtime,
      INTEGR_DATA_STRING_NO_ENTITLEMENTS,
      complete
    );
    sr.complete();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('should parse a string response', () => {
    const sr = parseSubscriptionResponse(runtime, INTEGR_DATA_STRING);
    expect(JSON.parse(sr.raw)).toEqual(
      JSON.parse(atob(INTEGR_DATA_STRING))['swgCallbackData']
    );
    expect(sr.purchaseData.raw).toBe('{"orderId":"ORDER"}');
    expect(sr.purchaseData.signature).toBe('PD_SIG');
    expect(sr.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(sr.entitlements.raw).toBe(ENTITLEMENTS_JWT);
  });

  it('should parse a string response w/o entitlements', () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const sr = parseSubscriptionResponse(
      runtime,
      INTEGR_DATA_STRING_NO_ENTITLEMENTS
    );
    expect(JSON.parse(sr.raw)).toEqual(
      JSON.parse(atob(INTEGR_DATA_STRING_NO_ENTITLEMENTS))['swgCallbackData']
    );
    expect(sr.purchaseData.raw).toBe('{"orderId":"ORDER"}');
    expect(sr.purchaseData.signature).toBe('PD_SIG');
    expect(sr.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(sr.entitlements).toBeNull();
  });

  it('should parse a json response', () => {
    const sr = parseSubscriptionResponse(runtime, INTEGR_DATA_OBJ);
    expect(JSON.parse(sr.raw)).toEqual(
      JSON.parse(atob(INTEGR_DATA_STRING))['swgCallbackData']
    );
    expect(sr.purchaseData.raw).toBe('{"orderId":"ORDER"}');
    expect(sr.purchaseData.signature).toBe('PD_SIG');
    expect(sr.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(sr.entitlements.raw).toBe(ENTITLEMENTS_JWT);
    expect(sr.productType).toBe(ProductType.SUBSCRIPTION);
    expect(sr.oldSku).toBeNull();
  });

  it('should parse a json response w/o entitlements', () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const sr = parseSubscriptionResponse(
      runtime,
      INTEGR_DATA_OBJ_NO_ENTITLEMENTS
    );
    expect(JSON.parse(sr.raw)).toEqual(
      JSON.parse(atob(INTEGR_DATA_STRING_NO_ENTITLEMENTS))['swgCallbackData']
    );
    expect(sr.purchaseData.raw).toBe('{"orderId":"ORDER"}');
    expect(sr.purchaseData.signature).toBe('PD_SIG');
    expect(sr.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(sr.entitlements).toBeNull();
  });

  it('should parse a decoded json response', () => {
    const sr = parseSubscriptionResponse(runtime, INTEGR_DATA_OBJ_DECODED);
    expect(JSON.parse(sr.raw)).toEqual(
      JSON.parse(atob(INTEGR_DATA_STRING))['swgCallbackData']
    );
    expect(sr.purchaseData.raw).toBe('{"orderId":"ORDER"}');
    expect(sr.purchaseData.signature).toBe('PD_SIG');
    expect(sr.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(sr.entitlements.raw).toBe(ENTITLEMENTS_JWT);
  });

  it('should parse a decoded json response w/o entitlements', () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    const sr = parseSubscriptionResponse(
      runtime,
      INTEGR_DATA_OBJ_DECODED_NO_ENTITLEMENTS
    );
    expect(JSON.parse(sr.raw)).toEqual(
      JSON.parse(atob(INTEGR_DATA_STRING_NO_ENTITLEMENTS))['swgCallbackData']
    );
    expect(sr.purchaseData.raw).toBe('{"orderId":"ORDER"}');
    expect(sr.purchaseData.signature).toBe('PD_SIG');
    expect(sr.userData.idToken).toBe(EMPTY_ID_TOK);
    expect(sr.entitlements).toBeNull();
  });

  it('should parse productType and oldSku', () => {
    const data = Object.assign({}, INTEGR_DATA_OBJ);
    data['paymentRequest'] = {
      'swg': {'oldSku': 'sku_to_replace'},
      'i': {'productType': ProductType.UI_CONTRIBUTION},
    };
    const sr = parseSubscriptionResponse(runtime, data);
    expect(sr.productType).toBe(ProductType.UI_CONTRIBUTION);
    expect(sr.oldSku).toBe('sku_to_replace');
  });

  it('handles missing "swg" and "i" objects', () => {
    const data = Object.assign({}, INTEGR_DATA_OBJ);
    data['paymentRequest'] = {};
    const sr = parseSubscriptionResponse(runtime, data);
    expect(sr.productType).toBe(ProductType.SUBSCRIPTION);
    expect(sr.oldSku).toBeNull();
  });

  it('parses productType when paymentRequest is not present', () => {
    const data = Object.assign({}, INTEGR_DATA_OBJ);
    data['productType'] = ProductType.UI_CONTRIBUTION;

    const response = parseSubscriptionResponse(runtime, data);

    expect(response.productType).toBe(ProductType.UI_CONTRIBUTION);
  });

  it('should throw error', () => {
    expect(() => parseSubscriptionResponse(runtime, null)).toThrow(
      'unexpected payment response'
    );
    expect(() => parseSubscriptionResponse(runtime, {})).toThrow(
      'unexpected payment response'
    );
    expect(() =>
      parseSubscriptionResponse(runtime, {integratorClientCallbackData: ' '})
    ).toThrow('unexpected payment response');
  });

  it('should parse complete idToken', () => {
    const idToken =
      'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NS' +
      'IsImVtYWlsIjoidGVzdEBleGFtcGxlLm9yZyIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlL' +
      'CJuYW1lIjoiVGVzdCBPbmUiLCJwaWN0dXJlIjoiaHR0cHM6Ly9leGFtcGxlLm9yZy9h' +
      'dmF0YXIvdGVzdCIsImdpdmVuX25hbWUiOiJUZXN0IiwiZmFtaWx5X25hbWUiOiJPbmU' +
      'ifQ.SIG';
    const ud = parseUserData({idToken});
    expect(ud.idToken).toBe(idToken);
    expect(ud.id).toBe('12345');
    expect(ud.email).toBe(USER_EMAIL);
    expect(ud.emailVerified).toBe(true);
    expect(ud.name).toBe('Test One');
    expect(ud.givenName).toBe('Test');
    expect(ud.familyName).toBe('One');
    expect(ud.pictureUrl).toBe('https://example.org/avatar/test');
  });

  it('should return null for bad token', () => {
    expect(parseUserData({})).toBeNull();
  });

  it('should parse absent entitlements', () => {
    expect(parseEntitlements(runtime, {})).toBeNull();
  });

  it('should parse complete entitlements', () => {
    const ent = parseEntitlements(runtime, {
      'signedEntitlements': ENTITLEMENTS_JWT,
    });
    expect(ent.raw).toBe(ENTITLEMENTS_JWT);
    expect(ent.entitlements[0].source).toBe('TEST');
  });
});
