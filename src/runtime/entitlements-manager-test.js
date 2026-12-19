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

import * as audienceActionFlow from './audience-action-flow';
import * as ctaUtils from '../utils/cta-utils';
import {ActivityPorts} from '../components/activities';
import {
  AnalyticsContext,
  AnalyticsEvent,
  EntitlementJwt,
  EntitlementResult,
  EntitlementSource,
  EntitlementsRequest,
  EventOriginator,
  EventParams,
} from '../proto/api_messages';
import {AnalyticsService} from './analytics-service';
import {AvailableIntervention} from '../api/available-intervention';
import {Callbacks} from './callbacks';
import {ClientConfigManager} from './client-config-manager';
import {ClientEventManager} from './client-event-manager';
import {DialogManager} from '../components/dialog-manager';
import {
  Entitlement,
  Entitlements,
  GOOGLE_METERING_SOURCE,
  PRIVILEGED_SOURCE,
} from '../api/entitlements';
import {EntitlementsManager} from './entitlements-manager';
import {GlobalDoc} from '../model/doc';
import {MeterClientTypes} from '../api/metering';
import {MockDeps} from '../../test/mock-deps';
import {PageConfig} from '../model/page-config';
import {Storage} from './storage';
import {StorageKeys} from '../utils/constants';
import {Toast} from '../ui/toast';
import {XhrFetcher} from './fetcher';
import {analyticsEventToEntitlementResult} from './event-type-mapping';
import {base64UrlEncodeFromBytes, utf8EncodeSync} from '../utils/bytes';
import {defaultConfig} from '../api/subscriptions';
import {serializeProtoMessageForUrl} from '../utils/url';
import {toTimestamp} from '../utils/date-utils';

vi.mock('./audience-action-flow', {spy: true});
vi.mock('../utils/cta-utils', {spy: true});

const ENTITLEMENTS_URL =
  'https://news.google.com/swg/_/api/v1/publication/pub1/article';

const MOCK_TIME_ARRAY = [1600389016, 959000000];

const CANONICAL_URL = 'https://norcal.com/article';

const HASHED_CANONICAL_URL =
  'c275572c0f2fe80215a63e040c29a0ce3d1f6a9ed537e0c8c8e0a642f447531ff82a49aa439dc6ffa5bd8bb5efe2b05c03ee49fcf1e5f995bf97c883f26c40e6';

const SUBSCRIPTION_TIMESTAMP = toTimestamp(1665445119);

describes.realWin('EntitlementsManager', (env) => {
  let win;
  let nowStub;
  let consoleWarnSpy;
  let pageConfig;
  let manager;
  let fetcher;
  let fetcherSpy;
  let callbacks;
  let storageValues;
  let storageGetSpy;
  let storageSetSpy;
  let storageRemoveSpy;
  let config;
  let setReadyToPaySpy;
  let deps;
  let encryptedDocumentKey;
  let dialogManager;
  let eventManager;
  let defaultGoogleMeteringEncodedParams;
  let noClientTypeParams;

  beforeEach(() => {
    // Work around `location.search` being non-configurable.
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Errors/Cant_redefine_property
    win = Object.assign({}, env.win, {
      location: {
        search: '?gaa_at=at&gaa_n=token&gaa_sig=sig&gaa_ts=60389016',
      },
    });
    vi.spyOn(win, 'matchMedia').mockReturnValue({
      'matches': true,
      'addListener': (callback) => callback,
    });
    win['addEventListener'] = () => {};
    pageConfig = new PageConfig('pub1:label1', true);
    fetcher = new XhrFetcher(win);
    fetcherSpy = vi.spyOn(fetcher, 'fetch').mockResolvedValue();
    eventManager = new ClientEventManager(Promise.resolve());
    config = defaultConfig();
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(win);
    const globalDoc = new GlobalDoc(win);

    globalDoc.getRootNode = () => ({
      querySelector: (unused) => ({href: CANONICAL_URL}),
    });

    vi.spyOn(deps, 'doc').mockReturnValue(globalDoc);
    callbacks = new Callbacks();
    vi.spyOn(deps, 'callbacks').mockReturnValue(callbacks);
    const storage = new Storage(win);
    storageValues = {};
    storageGetSpy = vi
      .spyOn(storage, 'get')
      .mockImplementation((key) =>
        Promise.resolve(key in storageValues ? storageValues[key] : null)
      );
    storageSetSpy = vi.spyOn(storage, 'set').mockResolvedValue();
    storageRemoveSpy = vi.spyOn(storage, 'remove').mockResolvedValue();
    dialogManager = new DialogManager(new GlobalDoc(win));
    vi.spyOn(deps, 'storage').mockReturnValue(storage);
    vi.spyOn(deps, 'pageConfig').mockReturnValue(pageConfig);
    vi.spyOn(deps, 'config').mockReturnValue(config);
    vi.spyOn(deps, 'eventManager').mockReturnValue(eventManager);
    vi.spyOn(deps, 'dialogManager').mockReturnValue(dialogManager);
    vi.spyOn(deps, 'creationTimestamp').mockReturnValue(0);
    const activityPorts = new ActivityPorts(deps);
    vi.spyOn(deps, 'activities').mockReturnValue(activityPorts);
    const analyticsService = new AnalyticsService(deps);
    setReadyToPaySpy = vi.spyOn(analyticsService, 'setReadyToPay');
    vi.spyOn(analyticsService, 'getContext').mockReturnValue(
      new AnalyticsContext()
    );
    vi.spyOn(deps, 'analytics').mockReturnValue(analyticsService);
    const clientConfigManager = new ClientConfigManager(deps);
    vi.spyOn(deps, 'clientConfigManager').mockReturnValue(clientConfigManager);

    manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
    vi.mocked(ctaUtils.getTimestamps).mockResolvedValue({});
    vi.mocked(ctaUtils.getVisitFrequency).mockReturnValue(
      'VISIT_FREQUENCY_NEW'
    );
    encryptedDocumentKey =
      '{"accessRequirements": ' +
      '["norcal.com:premium"], "key":"aBcDef781-2-4/sjfdi"}';

    consoleWarnSpy = vi
      .spyOn(self.console, 'warn')
      .mockImplementation(() => {});
    nowStub = vi.spyOn(Date, 'now').mockReturnValue(1600389016959);
    defaultGoogleMeteringEncodedParams = base64UrlEncodeFromBytes(
      utf8EncodeSync(
        `{"metering":{"clientTypes":[2],"owner":"pub1","resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"}}}`
      )
    );
    noClientTypeParams = base64UrlEncodeFromBytes(
      utf8EncodeSync(
        `{"metering":{"resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"}}}`
      )
    );
  });

  afterEach(async () => {
    // Wait for POST requests to complete.
    if (manager.entitlementsPostPromise) {
      await manager.entitlementsPostPromise;
    }
  });

  function createFetchResponse(body = {}) {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return {
      text: () => Promise.resolve(text),
    };
  }

  function stubNoResponse() {
    fetcherSpy.mockResolvedValueOnce(createFetchResponse({}));
  }

  function entitlementsResponse(entitlements, options, isReadyToPay) {
    function enc(obj) {
      return base64UrlEncodeFromBytes(utf8EncodeSync(JSON.stringify(obj)));
    }
    options = Object.assign(
      {
        exp: Math.floor(Date.now() / 1000) + 10, // 10 seconds in the future.
      },
      options
    );
    const header = {};
    const payload = {
      'iss': 'google.com',
      'exp': options.exp,
      'entitlements': entitlements,
    };
    return {
      entitlements: {
        'signedEntitlements': enc(header) + '.' + enc(payload) + '.SIG',
        'isReadyToPay': isReadyToPay,
      },
    };
  }

  function stubGoogleResponse(options, isReadyToPay) {
    const resp = entitlementsResponse(
      {
        source: 'google',
        products: ['pub1:label1'],
        subscriptionToken: 's1',
        subscriptionTimestamp: SUBSCRIPTION_TIMESTAMP,
      },
      options,
      isReadyToPay
    );
    fetcherSpy.mockResolvedValueOnce(createFetchResponse(resp));
    return resp;
  }

  function stubNonGoogleResponse(options, isReadyToPay) {
    const resp = entitlementsResponse(
      {
        source: 'pub1',
        products: ['pub1:label1'],
        subscriptionToken: 's2',
      },
      options,
      isReadyToPay
    );
    fetcherSpy.mockResolvedValueOnce(createFetchResponse(resp));
    return resp;
  }

  function getEventParams(isUserRegistered, subscriptionTimestamp = null) {
    const params = new EventParams();
    params.setIsUserRegistered(isUserRegistered);
    params.setSubscriptionTimestamp(subscriptionTimestamp);
    return params;
  }

  async function flushPingback() {
    if (eventManager.lastAction) {
      await eventManager.lastAction;
    }
    if (manager.entitlementsPostPromise) {
      await manager.entitlementsPostPromise;
    }
  }

  function expectGet(url) {
    expect(fetcherSpy).toHaveBeenCalledWith(url, {
      method: 'GET',
      headers: {'Accept': 'text/plain, application/json'},
      credentials: 'include',
    });
  }

  function expectPost(url, message) {
    expect(fetcherSpy).toHaveBeenCalledWith(url, {
      body: 'f.req=' + serializeProtoMessageForUrl(message),
      credentials: 'include',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      method: 'POST',
    });
  }

  function expectEntitlementPingback({
    entitlementSource = '',
    entitlementResult = 0,
    jwtString = null,
    jwtSource = null,
    isUserRegistered = null,
    pingbackUrl = '',
    devModeParams = '',
    gaaToken = 'token',
    mockTimeArray = MOCK_TIME_ARRAY,
    userToken = null,
    subscriptionTimestamp = null,
  } = {}) {
    const encodedParams = base64UrlEncodeFromBytes(
      utf8EncodeSync(
        `{"metering":{"resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"}}}`
      )
    );
    const url =
      pingbackUrl ||
      ENTITLEMENTS_URL +
        '?' +
        (userToken ? `sut=${userToken}&` : '') +
        (devModeParams ? `devEnt=${devModeParams}&` : '') +
        `encodedEntitlementsParams=${encodedParams}`;
    const request = new EntitlementsRequest(
      [
        new EntitlementJwt([jwtString, jwtSource], false).toArray(false),
        mockTimeArray,
        entitlementSource,
        entitlementResult,
        gaaToken,
        isUserRegistered,
      ],
      false
    );
    request.setSubscriptionTimestamp(subscriptionTimestamp);
    expectPost(url, request);
  }

  function expectGoogleResponsePingback() {
    expectEntitlementPingback({
      entitlementSource: EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT,
      entitlementResult: EntitlementResult.UNLOCKED_SUBSCRIBER,
      isUserRegistered: true,
      subscriptionTimestamp: SUBSCRIPTION_TIMESTAMP,
    });
  }

  function expectNonGoogleResponsePingback() {
    expectEntitlementPingback({
      entitlementSource: EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT,
      entitlementResult: EntitlementResult.UNLOCKED_SUBSCRIBER,
      isUserRegistered: true,
    });
  }

  function getExactCalls(spy, ...expectedArgs) {
    return spy.mock.calls.filter(
      (call) =>
        call.length === expectedArgs.length &&
        call.every((arg, i) => arg === expectedArgs[i])
    );
  }

  function expectGetSwgUserTokenCalled(times = 1) {
    expect(
      getExactCalls(storageGetSpy, StorageKeys.USER_TOKEN, true)
    ).toHaveLength(times);
  }

  describe('fetching', () => {
    it('should fetch empty response', async () => {
      stubNoResponse();
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const ents = await manager.getEntitlements();
      expect(ents.service).toBe('subscribe.google.com');
      expect(ents.raw).toBe('');
      expect(ents.entitlements).toEqual([]);
      expect(ents.product_).toBe('pub1:label1');
      expect(ents.enablesThis()).toBe(false);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled();
    });

    it('adds dev mode params to request when present on the URL', async () => {
      const scenario = 'TEST_SCENARIO';
      win.location.hash = `#swg.debug=1&swg.deventitlement=${scenario}`;
      stubNoResponse();

      await manager.getEntitlements({
        encryption: {encryptedDocumentKey},
      });

      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?devEnt=' +
          encodeURIComponent(scenario) +
          '&crypt=' +
          encodeURIComponent(encryptedDocumentKey) +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expectGetSwgUserTokenCalled();
    });

    it('adds pageReferrer param to request when document.referrer is present', async () => {
      vi.spyOn(win.document, 'referrer', 'get').mockReturnValue(
        'https://www.google.com/search'
      );
      stubNoResponse();

      await manager.getEntitlements();

      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?pageReferrer=google.com&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expectGetSwgUserTokenCalled();
    });

    it('should accept encrypted document key', async () => {
      stubNoResponse();
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const ents = await manager.getEntitlements({
        encryption: {encryptedDocumentKey},
      });
      expect(ents.service).toBe('subscribe.google.com');
      expect(ents.raw).toBe('');
      expect(ents.entitlements).toEqual([]);
      expect(ents.product_).toBe('pub1:label1');
      expect(ents.enablesThis()).toBe(false);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?crypt=' +
          encodeURIComponent(encryptedDocumentKey) +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled();
    });

    it('should accept swgUserToken from local storage', async () => {
      stubNoResponse();
      storageValues[StorageKeys.USER_TOKEN] = 'abc';
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      // getEntitlements params do not include swgUserToken
      const ents = await manager.getEntitlements({
        encryption: {
          encryptedDocumentKey:
            '{"accessRequirements": ' +
            '["norcal.com:premium"], "key":"aBcDef781-2-4/sjfdi"}',
        },
      });
      expect(ents.service).toBe('subscribe.google.com');
      expect(ents.raw).toBe('');
      expect(ents.entitlements).toEqual([]);
      expect(ents.product_).toBe('pub1:label1');
      expect(ents.enablesThis()).toBe(false);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?crypt=' +
          encodeURIComponent(encryptedDocumentKey) +
          '&sut=' +
          encodeURIComponent('abc') +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled();
    });

    it('should handle present decrypted document key', async () => {
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
          },
        })
        .mockReturnValueOnce({
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        });
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            signedEntitlements: 'SIGNED_DATA',
            decryptedDocumentKey: 'ddk1',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const ents = await manager.getEntitlements(encryptedDocumentKey);
      expect(ents.decryptedDocumentKey).toBe('ddk1');
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?crypt=' +
          encodeURIComponent(encryptedDocumentKey) +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
        false,
        getEventParams(true)
      );
      expectGetSwgUserTokenCalled(2);
    });

    it('should handle and store swgUserToken if it exists in the response with JWT entitlements', async () => {
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
          },
        })
        .mockReturnValueOnce({
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        });
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            signedEntitlements: 'SIGNED_DATA',
            decryptedDocumentKey: 'ddk1',
            swgUserToken: 'abc',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const ents = await manager.getEntitlements(encryptedDocumentKey);
      expect(ents.decryptedDocumentKey).toBe('ddk1');
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?crypt=' +
          encodeURIComponent(encryptedDocumentKey) +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
        false,
        getEventParams(true)
      );
      expectGetSwgUserTokenCalled(2);
      expect(storageSetSpy).toHaveBeenCalledTimes(2);
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.USER_TOKEN,
        'abc',
        true
      );
      expect(storageSetSpy).toHaveBeenCalledWith('ents', 'SIGNED_DATA');
    });

    it('should handle and store swgUserToken if it exists in the response with plain entitlements', async () => {
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            entitlements: {
              products: ['pub1:label1'],
              subscriptionToken: 's1',
            },
            swgUserToken: 'abc',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const entitlements = await manager.getEntitlements();
      expect(entitlements.entitlements[0].subscriptionToken).toBe('s1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
        false,
        getEventParams(true)
      );
      expectGetSwgUserTokenCalled(2);
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.USER_TOKEN,
        'abc',
        true
      );
    });

    it('should handle and store swgUserToken if no entitlements', async () => {
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            swgUserToken: 'abc',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled();
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.USER_TOKEN,
        'abc',
        true
      );
    });

    it('should handle missing decrypted document key', async () => {
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
          },
        })
        .mockReturnValueOnce({
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        });
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            signedEntitlements: 'SIGNED_DATA',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const ents = await manager.getEntitlements(encryptedDocumentKey);
      expect(ents.decryptedDocumentKey).toBeNull();
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?crypt=' +
          encodeURIComponent(encryptedDocumentKey) +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
        false,
        getEventParams(true)
      );
      expectGetSwgUserTokenCalled(2);
    });

    it('should fetch non-empty response', async () => {
      const testSubscriptionTokenContents = {
        metering: {
          ownerId: 'scenic-2017.appspot.com',
          action: 'READ',
          clientUserAttribute: 'standard_registered_user',
        },
      };
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
            subscriptionTimestamp: SUBSCRIPTION_TIMESTAMP,
            readerId: 'readerId',
          },
        })
        .mockReturnValueOnce(testSubscriptionTokenContents);
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            signedEntitlements: 'SIGNED_DATA',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const ents = await manager.getEntitlements();
      expect(ents.service).toBe('subscribe.google.com');
      expect(ents.raw).toBe('SIGNED_DATA');
      expect(ents.entitlements).toEqual([
        {
          source: '',
          products: ['pub1:label1'],
          subscriptionToken: 'token1',
          subscriptionTokenContents: testSubscriptionTokenContents,
          subscriptionTimestamp: SUBSCRIPTION_TIMESTAMP,
          readerId: 'readerId',
        },
      ]);

      expect(ents.enablesThis()).toBe(true);
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
        false,
        getEventParams(true, SUBSCRIPTION_TIMESTAMP)
      );
      expectGetSwgUserTokenCalled(2);
    });

    it('logs a special event when unlocking for crawlers', async () => {
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
            source: PRIVILEGED_SOURCE,
          },
        })
        .mockReturnValueOnce({
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        });
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            signedEntitlements: 'SIGNED_DATA',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.getEntitlements();
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_UNLOCKED_FOR_CRAWLER,
        false,
        getEventParams(true)
      );
      expectGetSwgUserTokenCalled(2);
    });

    it('should only fetch once', async () => {
      stubNoResponse();
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.getEntitlements();

      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled();
    });

    it('should re-fetch after reset', async () => {
      fetcherSpy
        .mockResolvedValueOnce(createFetchResponse({}))
        .mockResolvedValueOnce(createFetchResponse({}));
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled(1);

      manager.reset();
      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(4);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        3,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        4,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled(2);
    });

    it('should reset with positive expectation', () => {
      manager.reset();
      expect(manager.positiveRetries_).toBe(0);
      manager.reset(true);
      expect(manager.positiveRetries_).toBe(3);
      manager.reset(true);
      expect(manager.positiveRetries_).toBe(3);
      manager.reset();
      expect(manager.positiveRetries_).toBe(3);
    });

    it('should fetch with positive expectation with one attempt', async () => {
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            entitlements: {
              products: ['pub1:label1'],
              subscriptionToken: 's1',
            },
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);
      manager.reset(true);
      expect(manager.positiveRetries_).toBe(3);

      const entitlements = await manager.getEntitlements();
      expect(manager.positiveRetries_).toBe(0);
      expect(entitlements.entitlements[0].subscriptionToken).toBe('s1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
        false,
        getEventParams(true)
      );
      expectGetSwgUserTokenCalled(2);
    });

    it('should fetch with positive expectation with two attempts', async () => {
      let totalTime = 0;
      vi.spyOn(win, 'setTimeout').mockImplementation((callback, timeout) => {
        totalTime += timeout;
        callback();
      });
      fetcherSpy
        .mockResolvedValueOnce(
          createFetchResponse({
            entitlements: {
              entitlements: {
                products: ['pub1:label2'],
                subscriptionToken: 's2',
              },
            },
          })
        )
        .mockResolvedValueOnce(
          createFetchResponse({
            entitlements: {
              entitlements: {
                products: ['pub1:label1'],
                subscriptionToken: 's1',
              },
            },
          })
        );
      manager.reset(true);
      expect(manager.positiveRetries_).toBe(3);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(manager.positiveRetries_).toBe(0);
      expect(entitlements.entitlements[0].subscriptionToken).toBe('s1');
      expect(totalTime).toBeGreaterThan(499);
      expect(fetcherSpy).toHaveBeenCalledTimes(3);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT,
        entitlementResult: EntitlementResult.UNLOCKED_SUBSCRIBER,
        isUserRegistered: true,
      });
      expectGetSwgUserTokenCalled(4);
    });

    it('should fetch with positive expectation with max attempts', async () => {
      let totalTime = 0;
      vi.spyOn(win, 'setTimeout').mockImplementation((callback, timeout) => {
        totalTime += timeout;
        callback();
      });
      const response = createFetchResponse({
        entitlements: {
          entitlements: {
            products: ['pub1:label2'],
            subscriptionToken: 's2',
          },
        },
      });
      fetcherSpy
        .mockResolvedValueOnce(response)
        .mockResolvedValueOnce(response)
        .mockResolvedValueOnce(response);
      manager.reset(true);
      expect(manager.positiveRetries_).toBe(3);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(manager.positiveRetries_).toBe(0);
      expect(entitlements.entitlements).toHaveLength(1);
      expect(entitlements.entitlements[0].subscriptionToken).toBe('s2');
      expect(totalTime).toBeGreaterThan(999);
      expect(fetcherSpy).toHaveBeenCalledTimes(3);
      expectGetSwgUserTokenCalled(3);
    });

    it('should re-fetch after clear', async () => {
      fetcherSpy
        .mockResolvedValueOnce(createFetchResponse({}))
        .mockResolvedValueOnce(createFetchResponse({}));
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled(1);

      manager.clear();
      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenCalledTimes(4);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        3,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        4,
        AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
        false
      );
      expectGetSwgUserTokenCalled(2);
    });

    it('should clear all state and cache', () => {
      manager.reset(true);
      manager.blockNextNotification();
      manager.responsePromise_ = Promise.reject();
      expect(manager.positiveRetries_).toBe(3);
      expect(manager.blockNextNotification_).toBe(true);
      storageRemoveSpy.mockClear();

      manager.clear();
      expect(manager.positiveRetries_).toBe(0);
      expect(manager.blockNextNotification_).toBe(false);
      expect(manager.responsePromise_).toBeNull();
      expect(storageRemoveSpy).toHaveBeenCalledTimes(3);
      expect(storageRemoveSpy).toHaveBeenCalledWith('ents');
      expect(storageRemoveSpy).toHaveBeenCalledWith('toast');
      expect(storageRemoveSpy).toHaveBeenCalledWith('isreadytopay');
    });

    it('should fetch metering entitlements', async () => {
      const testSubscriptionTokenContents = {
        metering: {
          ownerId: 'scenic-2017.appspot.com',
          action: 'READ',
          clientUserAttribute: 'standard_registered_user',
        },
      };
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
            source: 'google:metering',
          },
        })
        .mockReturnValueOnce(testSubscriptionTokenContents);
      const encodedParams = base64UrlEncodeFromBytes(
        utf8EncodeSync(
          `{"metering":{"clientTypes":[1],"owner":"pub1","resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"},"state":{"id":"u1","attributes":[{"name":"standard_att1","timestamp":1234567},{"name":"custom_att2","timestamp":1234567}]},"token":"token"}}`
        )
      );
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          entitlements: {
            signedEntitlements: 'SIGNED_DATA',
          },
        })
      );
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      const ents = await manager.getEntitlements({
        metering: {
          state: {
            id: 'u1',
            standardAttributes: {'att1': {timestamp: 1234567}},
            customAttributes: {'att2': {timestamp: 1234567}},
          },
        },
      });
      expect(ents.service).toBe('subscribe.google.com');
      expect(ents.raw).toBe('SIGNED_DATA');
      expect(ents.entitlements).toEqual([
        {
          source: 'google:metering',
          products: ['pub1:label1'],
          subscriptionToken: 'token1',
          subscriptionTokenContents: testSubscriptionTokenContents,
          subscriptionTimestamp: null,
          readerId: undefined,
        },
      ]);
      expect(ents.enablesThis()).toBe(true);
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        `https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&encodedEntitlementsParams=${encodedParams}&visitFrequency=VISIT_FREQUENCY_NEW`
      );
      // Toast shouldn't open.
      expect(storageGetSpy).not.toHaveBeenCalledWith('toast');
      expectGetSwgUserTokenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        1,
        AnalyticsEvent.ACTION_GET_ENTITLEMENTS,
        false
      );
      expect(logSwgEventSpy).toHaveBeenNthCalledWith(
        2,
        AnalyticsEvent.EVENT_HAS_METERING_ENTITLEMENTS,
        false
      );
    });

    it('should warn about invalid attribute timestamps', async () => {
      const invalidTimestamps = [
        undefined,
        null,
        0,
        '0',
        Date.now(), // In milliseconds, instead of seconds
        'Friday, 7 May 2021 18:16:51',
      ];

      for (const invalidTimestamp of invalidTimestamps) {
        consoleWarnSpy.mockClear();
        fetcherSpy.mockClear();
        storageGetSpy.mockClear();
        manager.clear();

        stubNoResponse();

        await manager.getEntitlements({
          metering: {
            state: {
              id: 'u1',
              standardAttributes: {'att1': {timestamp: invalidTimestamp}},
            },
          },
        });

        expect(consoleWarnSpy).toHaveBeenCalledWith(
          `SwG Entitlements: Please specify a Unix timestamp, in seconds, for the "att1" standard attribute. The timestamp you passed (${invalidTimestamp}) looks invalid.`
        );
        expect(fetcherSpy).toHaveBeenCalledTimes(1);
        expectGetSwgUserTokenCalled();
      }
    });

    it('should warn about missing meter state ID', async () => {
      const invalidMeterStateIds = [undefined, null, false, {}, ''];

      for (const invalidMeterStateId of invalidMeterStateIds) {
        consoleWarnSpy.mockClear();
        fetcherSpy.mockClear();
        storageGetSpy.mockClear();
        manager.clear();

        stubNoResponse();

        await manager.getEntitlements({
          metering: {
            state: {
              id: invalidMeterStateId,
            },
          },
        });

        expect(consoleWarnSpy).toHaveBeenCalledWith(
          `SwG Entitlements: Please specify a metering state ID string, ideally a hash to avoid PII.`
        );
        expect(fetcherSpy).toHaveBeenCalledTimes(1);
        expectGetSwgUserTokenCalled();
      }
    });

    it('calls onCloseDialog callback if available', async () => {
      const openDialogSpy = vi.spyOn(dialogManager, 'openDialog');

      const ents = new Entitlements(
        'service1',
        'RaW',
        [
          new Entitlement(
            GOOGLE_METERING_SOURCE,
            ['product1', 'product2'],
            'token1',
            {
              metering: {
                ownerId: 'scenic-2017.appspot.com',
                action: 'READ',
                clientUserAttribute: 'standard_registered_user',
              },
            }
          ),
        ],
        'product1'
      );

      const onCloseDialogMock = vi.fn();
      manager.consume_(ents, onCloseDialogMock);
      await flushPingback();
      expect(onCloseDialogMock).toHaveBeenCalledTimes(1);
      expect(openDialogSpy).not.toHaveBeenCalled();
      expectGetSwgUserTokenCalled();
    });

    it('should not open metering dialog when metering entitlements are consumed and showToast is not provided', async () => {
      const openDialogSpy = vi.spyOn(dialogManager, 'openDialog');

      const ents = new Entitlements(
        'service1',
        'RaW',
        [
          new Entitlement(
            GOOGLE_METERING_SOURCE,
            ['product1', 'product2'],
            'token1',
            {
              metering: {
                ownerId: 'scenic-2017.appspot.com',
                action: 'READ',
                clientUserAttribute: 'standard_registered_user',
              },
            }
          ),
        ],
        'product1'
      );

      manager.consume_(ents);
      await flushPingback();
      expect(openDialogSpy).not.toHaveBeenCalled();
      expectGetSwgUserTokenCalled();
    });

    it('should not open metering dialog when metering entitlements are consumed and signJwt throws', () => {
      const openDialogSpy = vi.spyOn(dialogManager, 'openDialog');
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockImplementation(() => {
          throw new Error('parsing failed');
        });

      const ents = manager.createEntitlements_('RaW', [
        new Entitlement(
          GOOGLE_METERING_SOURCE,
          ['product1', 'product2'],
          'token1'
        ).json(),
      ]);

      manager.consume_(ents);
      expect(openDialogSpy).not.toHaveBeenCalled();
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(1);
      expect(jwtDecodeSpy).toHaveBeenCalledWith('token1');
    });

    it('should open metering dialog when metering entitlements are consumed and showToast is true', async () => {
      const openDialogSpy = vi
        .spyOn(dialogManager, 'openDialog')
        .mockResolvedValue({
          'openView': () => {
            return Promise.resolve({});
          },
        });
      const element = {
        'style': {
          'setProperty': () => {},
        },
      };
      const dialog = {
        'getElement': () => {
          return element;
        },
        'getLoadingView': () => {
          return {
            'getElement': () => {
              return element;
            },
          };
        },
      };
      const getDialogSpy = vi
        .spyOn(dialogManager, 'getDialog')
        .mockReturnValue(dialog);

      const ents = new Entitlements(
        'service1',
        'RaW',
        [
          new Entitlement(
            GOOGLE_METERING_SOURCE,
            ['product1', 'product2'],
            'token1',
            {
              metering: {
                ownerId: 'scenic-2017.appspot.com',
                action: 'READ',
                clientUserAttribute: 'standard_registered_user',
                showToast: true,
              },
            }
          ),
        ],
        'product1'
      );

      await manager.consume_(ents);
      expect(openDialogSpy).toHaveBeenCalledTimes(1);
      expect(getDialogSpy).toHaveBeenCalled();
    });

    it('should not open metering dialog when metering entitlements are consumed and showToast is false', async () => {
      const openDialogSpy = vi.spyOn(dialogManager, 'openDialog');
      const ents = new Entitlements(
        'service1',
        'RaW',
        [
          new Entitlement(
            GOOGLE_METERING_SOURCE,
            ['product1', 'product2'],
            'token1',
            {
              metering: {
                ownerId: 'scenic-2017.appspot.com',
                action: 'READ',
                clientUserAttribute: 'standard_registered_user',
                showToast: false,
              },
            }
          ),
        ],
        'product1'
      );

      manager.consume_(ents);
      await flushPingback();
      expect(openDialogSpy).not.toHaveBeenCalled();
      expectGetSwgUserTokenCalled();
    });

    it('does not open metering dialog when subscription token contents are missing', async () => {
      const openDialogSpy = vi.spyOn(dialogManager, 'openDialog');
      const entitlement = new Entitlement(
        GOOGLE_METERING_SOURCE,
        ['product1', 'product2'],
        'token1'
      );
      const ents = new Entitlements(
        'service1',
        'RaW',
        [entitlement],
        'product1'
      );

      manager.consume_(ents);
      await flushPingback();
      expect(openDialogSpy).not.toHaveBeenCalled();
      expectGetSwgUserTokenCalled();
    });

    it('should not open metering dialog when non-metering entitlements are consumed', () => {
      const openViewSpy = vi.spyOn(dialogManager, 'openView');
      const logSwgEventSpy = vi.spyOn(eventManager, 'logSwgEvent');

      const ents = new Entitlements(
        'service1',
        'RaW',
        [new Entitlement('google', ['product1', 'product2'])],
        'product1'
      );

      manager.consume_(ents);
      expect(openViewSpy).not.toHaveBeenCalled();
      expect(logSwgEventSpy).not.toHaveBeenCalled();
    });

    it('should send pingback with metering entitlements', async () => {
      const ent = new Entitlement(
        GOOGLE_METERING_SOURCE,
        ['product1', 'product2'],
        'token1',
        {
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        }
      );
      storageValues[StorageKeys.USER_TOKEN] = 'abc';
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.consumeMeter_(ent);
      await flushPingback();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SHOWCASE_METERING_SERVICE,
        entitlementResult: EntitlementResult.UNLOCKED_METER,
        jwtString: 'token1',
        jwtSource: GOOGLE_METERING_SOURCE,
        pingbackUrl: `${ENTITLEMENTS_URL}?sut=abc&encodedEntitlementsParams=${noClientTypeParams}`,
        userToken: 'abc',
      });
      expectGetSwgUserTokenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
        false
      );
    });

    it('when MeterClientType is METERED_BY_GOOGLE, pingback should have EntitlementSource.SUBSCRIBE_WITH_GOOGLE_METERING_SERVICE', async () => {
      const ent = new Entitlement(
        GOOGLE_METERING_SOURCE,
        ['product1', 'product2'],
        'token1',
        {
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
            clientType: MeterClientTypes.METERED_BY_GOOGLE.valueOf(),
          },
        }
      );
      storageValues[StorageKeys.USER_TOKEN] = 'abc';
      manager.encodedParams_ = '3ncod3dM3t3ringParams';
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.consumeMeter_(ent);
      await flushPingback();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource:
          EntitlementSource.SUBSCRIBE_WITH_GOOGLE_METERING_SERVICE,
        entitlementResult: EntitlementResult.UNLOCKED_METER,
        jwtString: 'token1',
        jwtSource: GOOGLE_METERING_SOURCE,
        pingbackUrl: `${ENTITLEMENTS_URL}?sut=abc&encodedEntitlementsParams=3ncod3dM3t3ringParams`,
        gaaToken: '',
        userToken: 'abc',
      });
      expectGetSwgUserTokenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
        false
      );
    });

    it('should send pingback with metering entitlements and meter params', async () => {
      const ent = new Entitlement(
        GOOGLE_METERING_SOURCE,
        ['product1', 'product2'],
        'token1',
        {
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
            clientType: MeterClientTypes.LICENSED_BY_GOOGLE.valueOf(),
          },
        }
      );
      manager.encodedParams_ = '3ncod3dM3t3ringParams';
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.consumeMeter_(ent);
      await flushPingback();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SHOWCASE_METERING_SERVICE,
        entitlementResult: EntitlementResult.UNLOCKED_METER,
        jwtString: 'token1',
        jwtSource: GOOGLE_METERING_SOURCE,
        pingbackUrl:
          ENTITLEMENTS_URL + '?encodedEntitlementsParams=3ncod3dM3t3ringParams',
      });
      expectGetSwgUserTokenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
        false
      );
    });

    it('sends pingback with dev mode params from URL', async () => {
      const ent = new Entitlement(
        GOOGLE_METERING_SOURCE,
        ['product1', 'product2'],
        'token1',
        {
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        }
      );
      const scenario = 'TEST_SCENARIO';
      win.location.hash = `#swg.debug=1&swg.deventitlement=${scenario}`;
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.consumeMeter_(ent);
      await flushPingback();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SHOWCASE_METERING_SERVICE,
        entitlementResult: EntitlementResult.UNLOCKED_METER,
        jwtString: 'token1',
        jwtSource: GOOGLE_METERING_SOURCE,
        pingbackUrl:
          ENTITLEMENTS_URL +
          `?devEnt=${scenario}&encodedEntitlementsParams=${noClientTypeParams}`,
        devModeParams: scenario,
      });
      expectGetSwgUserTokenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
        false
      );
    });

    it('should not send pingback with non-metering entitlements', async () => {
      const logSwgEventSpy = vi.spyOn(eventManager, 'logSwgEvent');

      const ent = new Entitlement(
        'source1',
        ['product1', 'product2'],
        'token1'
      );
      await manager.consumeMeter_(ent);
      await flushPingback();
      expect(fetcherSpy).not.toHaveBeenCalled();
      expect(logSwgEventSpy).not.toHaveBeenCalled();
    });

    it('should not send pingback with invalid GAA params for showcase without JWT', async () => {
      // Stub out Date.now() to some time past the URL timestamp expiration.
      nowStub.mockReturnValue(3600389016959);
      const logSwgEventSpy = vi.spyOn(eventManager, 'logSwgEvent');

      const ent = new Entitlement(GOOGLE_METERING_SOURCE, [
        'product1',
        'product2',
      ]);
      await manager.consumeMeter_(ent);
      await flushPingback();
      expect(fetcherSpy).not.toHaveBeenCalled();
      expect(logSwgEventSpy).not.toHaveBeenCalled();
    });

    it('should not send pingback with invalid GAA params for showcase with JWT', async () => {
      // Stub out Date.now() to some time past the URL timestamp expiration.
      nowStub.mockReturnValue(3600389016959);
      const logSwgEventSpy = vi.spyOn(eventManager, 'logSwgEvent');

      const ent = new Entitlement(
        GOOGLE_METERING_SOURCE,
        ['product1', 'product2'],
        'token1',
        {
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        }
      );
      const jwtContents = {
        metering: {
          clientType: MeterClientTypes.LICENSED_BY_GOOGLE.valueOf(),
        },
      };
      await manager.consumeMeter_(ent, jwtContents);
      await flushPingback();
      expect(fetcherSpy).not.toHaveBeenCalled();
      expect(logSwgEventSpy).not.toHaveBeenCalled();
    });

    it('should pingback for metering without GAA params for METERED_BY_GOOGLE ', async () => {
      // Reset the win.location to clear the default from beforeEach
      win.location = {'search': ''};

      const ent = new Entitlement(
        GOOGLE_METERING_SOURCE,
        ['product1', 'product2'],
        'token1',
        {
          metering: {
            clientType: MeterClientTypes.METERED_BY_GOOGLE.valueOf(),
          },
        }
      );
      storageValues[StorageKeys.USER_TOKEN] = 'abc';
      manager.encodedParams_ = '3ncod3dM3t3ringParams';
      const logSwgEventSpy = vi
        .spyOn(eventManager, 'logSwgEvent')
        .mockReturnValue(null);

      await manager.consumeMeter_(ent);
      await flushPingback();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource:
          EntitlementSource.SUBSCRIBE_WITH_GOOGLE_METERING_SERVICE,
        entitlementResult: EntitlementResult.UNLOCKED_METER,
        jwtString: 'token1',
        jwtSource: GOOGLE_METERING_SOURCE,
        pingbackUrl: `${ENTITLEMENTS_URL}?sut=abc&encodedEntitlementsParams=3ncod3dM3t3ringParams`,
        gaaToken: '',
        userToken: 'abc',
      });
      expectGetSwgUserTokenCalled();
      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
        false
      );
    });

    it('should log error messages from entitlements server', async () => {
      fetcherSpy.mockResolvedValueOnce(
        createFetchResponse({
          errorMessages: ['Something went wrong'],
        })
      );
      await manager.getEntitlements();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        'SwG Entitlements: Something went wrong'
      );
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expectGetSwgUserTokenCalled();
    });

    it('should warn users about deprecated param', async () => {
      stubNoResponse();
      await manager.getEntitlements('deprecated');
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        '[swg.js:getEntitlements]: If present, the first param of getEntitlements() should be an object of type GetEntitlementsParamsExternalDef.'
      );
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?crypt=deprecated&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expectGetSwgUserTokenCalled();
    });

    it('should be able to fetch experiment flags in the article endpoint if specified', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const article = {
        experimentConfig: {
          experimentFlags: ['flag1', 'flag2'],
        },
      };
      vi.spyOn(manager, 'getArticle').mockResolvedValue(article);
      const expFlags = await manager.getExperimentConfigFlags();
      expect(expFlags[0]).toBe('flag1');
      expect(expFlags[1]).toBe('flag2');
    });

    it('should fetch empty experiment list if no experiment flags specified in article endpoint', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const article = {
        experimentConfig: {},
      };
      vi.spyOn(manager, 'getArticle').mockResolvedValue(article);
      const expFlags = await manager.getExperimentConfigFlags();
      expect(expFlags).toHaveLength(0);
    });

    it('should fetch empty experiment list if no experiment config specified in article endpoint', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const article = {};
      vi.spyOn(manager, 'getArticle').mockResolvedValue(article);
      const expFlags = await manager.getExperimentConfigFlags();
      expect(expFlags).toHaveLength(0);
    });

    it('should use the article endpoint and correct parameters if configured', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const testSubscriptionTokenContents = {
        metering: {
          ownerId: 'scenic-2017.appspot.com',
          action: 'READ',
          clientUserAttribute: 'standard_registered_user',
        },
      };
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
            source: 'google:metering',
          },
        })
        .mockReturnValueOnce(testSubscriptionTokenContents);
      const article = {
        entitlements: {
          signedEntitlements: 'SIGNED_DATA',
        },
        clientConfig: {
          id: 'foo',
        },
      };
      const encodedParams = base64UrlEncodeFromBytes(
        utf8EncodeSync(
          `{"metering":{"clientTypes":[1],"owner":"pub1","resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"},"state":{"id":"u1","attributes":[]},"token":"token"}}`
        )
      );
      fetcherSpy.mockResolvedValueOnce(createFetchResponse(article));

      const ents = await manager.getEntitlements({
        metering: {
          state: {
            id: 'u1',
          },
        },
      });

      expect(ents.entitlements).toEqual([
        {
          source: 'google:metering',
          products: ['pub1:label1'],
          subscriptionToken: 'token1',
          subscriptionTokenContents: testSubscriptionTokenContents,
          subscriptionTimestamp: null,
          readerId: undefined,
        },
      ]);
      expect(ents.raw).toBe('SIGNED_DATA');
      expect(
        await manager.getArticle(),
        'getArticle should return the article endpoint response'
      ).toEqual(article);
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        `https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&encodedEntitlementsParams=${encodedParams}&visitFrequency=VISIT_FREQUENCY_NEW`
      );
      expectGetSwgUserTokenCalled();
    });

    it('should pass OPEN contentType for unlocked content to the article endpoint', async () => {
      pageConfig = new PageConfig('pub1:label1', false);
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const testSubscriptionTokenContents = {
        metering: {
          ownerId: 'scenic-2017.appspot.com',
          action: 'READ',
          clientUserAttribute: 'standard_registered_user',
        },
      };
      const jwtDecodeSpy = vi
        .spyOn(manager.jwtHelper_, 'decode')
        .mockReturnValueOnce({
          entitlements: {
            products: ['pub1:label1'],
            subscriptionToken: 'token1',
            source: 'google:metering',
          },
        })
        .mockReturnValueOnce(testSubscriptionTokenContents);
      const article = {
        entitlements: {
          signedEntitlements: 'SIGNED_DATA',
        },
        clientConfig: {
          id: 'foo',
        },
      };
      const encodedParams = base64UrlEncodeFromBytes(
        utf8EncodeSync(
          `{"metering":{"clientTypes":[1],"owner":"pub1","resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"},"state":{"id":"u1","attributes":[]},"token":"token"}}`
        )
      );
      fetcherSpy.mockResolvedValueOnce(createFetchResponse(article));

      await manager.getEntitlements({
        metering: {
          state: {
            id: 'u1',
          },
        },
      });
      await manager.getArticle();
      expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
      expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        `https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=false&contentType=OPEN&encodedEntitlementsParams=${encodedParams}&visitFrequency=VISIT_FREQUENCY_NEW`
      );
      expectGetSwgUserTokenCalled();
    });

    it('should use the article endpoint with preview config id param', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);

      const article = {
        entitlements: {},
        clientConfig: {
          id: 'foo',
        },
      };
      const encodedParams = base64UrlEncodeFromBytes(
        utf8EncodeSync(
          `{"metering":{"clientTypes":[1],"owner":"pub1","resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"},"state":{"id":"u1","attributes":[]},"token":"token"}}`
        )
      );
      const configId = 'test_id';
      win.location.hash = `#swg.debug=1&rrmPromptRequested=${configId}`;
      fetcherSpy.mockResolvedValueOnce(createFetchResponse(article));

      const ents = await manager.getEntitlements({
        metering: {
          state: {
            id: 'u1',
          },
        },
      });

      expect(ents.entitlements).toEqual([]);
      expect(
        await manager.getArticle(),
        'getArticle should return the article endpoint response'
      ).toEqual(article);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        `https://news.google.com/swg/_/api/v1/publication/pub1/article?previewConfigId=${configId}&locked=true&contentType=CLOSED&encodedEntitlementsParams=${encodedParams}&visitFrequency=VISIT_FREQUENCY_NEW`
      );
      expectGetSwgUserTokenCalled();
    });

    it('should use the article endpoint with preview key param', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);

      const article = {
        entitlements: {},
        clientConfig: {
          id: 'foo',
        },
      };
      const encodedParams = base64UrlEncodeFromBytes(
        utf8EncodeSync(
          `{"metering":{"clientTypes":[1],"owner":"pub1","resource":{"hashedCanonicalUrl":"${HASHED_CANONICAL_URL}"},"state":{"id":"u1","attributes":[]},"token":"token"}}`
        )
      );
      const configId = 'test_id';
      const previewKey = 'test_key';
      win.location.hash = `#swg.debug=1&rrmPromptRequested=${configId}&rrmPreviewKey=${previewKey}`;
      fetcherSpy.mockResolvedValueOnce(createFetchResponse(article));

      const ents = await manager.getEntitlements({
        metering: {
          state: {
            id: 'u1',
          },
        },
      });

      expect(ents.entitlements).toEqual([]);
      expect(
        await manager.getArticle(),
        'getArticle should return the article endpoint response'
      ).toEqual(article);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        `https://news.google.com/swg/_/api/v1/publication/pub1/article?previewConfigId=${configId}&previewKey=${previewKey}&locked=true&contentType=CLOSED&encodedEntitlementsParams=${encodedParams}&visitFrequency=VISIT_FREQUENCY_NEW`
      );
      expectGetSwgUserTokenCalled();
    });

    it('should only include METERED_BY_GOOGLE client type if explicitly enabled', async () => {
      stubNoResponse();
      manager.enableMeteredByGoogle();

      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        `https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&encodedEntitlementsParams=${defaultGoogleMeteringEncodedParams}&visitFrequency=VISIT_FREQUENCY_NEW`
      );
      expectGetSwgUserTokenCalled();
    });

    it('should add the publisherProvidedId param from the config', async () => {
      stubNoResponse();
      config.publisherProvidedId = 'publisherProvidedId';
      storageValues[StorageKeys.USER_TOKEN] = 'abc';

      await manager.getEntitlements();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?sut=' +
          encodeURIComponent('abc') +
          '&ppid=' +
          encodeURIComponent('publisherProvidedId') +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expectGetSwgUserTokenCalled();
    });

    it('should add the publisherProvidedId param from the getEntitlements params', async () => {
      stubNoResponse();
      storageValues[StorageKeys.USER_TOKEN] = 'abc';

      await manager.getEntitlements({
        publisherProvidedId: 'publisherProvidedId',
      });
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?sut=' +
          encodeURIComponent('abc') +
          '&ppid=' +
          encodeURIComponent('publisherProvidedId') +
          '&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
      expectGetSwgUserTokenCalled();
    });

    it('should send interaction_age with readTime', async () => {
      const CURRENT_TIME = 1615416442000;
      const LAST_TIME_STRING = '1615416440000';
      storageValues[StorageKeys.READ_TIME] = LAST_TIME_STRING;
      nowStub.mockReturnValue(CURRENT_TIME);
      stubNoResponse();

      await manager.getEntitlements();
      expect(storageGetSpy).toHaveBeenCalledWith(StorageKeys.READ_TIME, false);
      expectGetSwgUserTokenCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?interaction_age=2&locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
    });

    it('should not send interaction_age with future readTime', async () => {
      const CURRENT_TIME = 1615416442000;
      const LAST_TIME_STRING = '1615416444000';
      storageValues[StorageKeys.READ_TIME] = LAST_TIME_STRING;
      nowStub.mockReturnValue(CURRENT_TIME);
      stubNoResponse();

      await manager.getEntitlements();
      expect(storageGetSpy).toHaveBeenCalledWith(StorageKeys.READ_TIME, false);
      expectGetSwgUserTokenCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
    });

    it('should not send interaction_age with unparseable readTime', async () => {
      const CURRENT_TIME = 1615416442000;
      const LAST_TIME_STRING = 'unparseable number';
      storageValues[StorageKeys.READ_TIME] = LAST_TIME_STRING;
      nowStub.mockReturnValue(CURRENT_TIME);
      stubNoResponse();

      await manager.getEntitlements();
      expect(storageGetSpy).toHaveBeenCalledWith(StorageKeys.READ_TIME, false);
      expectGetSwgUserTokenCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGet(
        'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
      );
    });

    it('should return correct AvailableInterventions', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const article = {
        audienceActions: {
          actions: [
            {
              type: 'TYPE_NEWSLETTER_SIGNUP',
              configurationId: 'TEST_CONFIGURATION_ID',
              preference: 'PREFERENCE_GOOGLE_PROVIDED_PROMPT',
            },
          ],
        },
      };
      vi.spyOn(manager, 'getArticle').mockResolvedValue(article);
      expect(
        await manager.getAvailableInterventions(),
        'getAvailableInterventions should return correct action'
      ).toEqual([
        new AvailableIntervention(
          {
            type: 'TYPE_NEWSLETTER_SIGNUP',
            configurationId: 'TEST_CONFIGURATION_ID',
            preference: 'PREFERENCE_GOOGLE_PROVIDED_PROMPT',
          },
          deps
        ),
      ]);
    });

    it('should return correct AvailableInterventions without prompt preference', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const article = {
        audienceActions: {
          actions: [
            {
              type: 'TYPE_NEWSLETTER_SIGNUP',
              configurationId: 'TEST_CONFIGURATION_ID',
            },
          ],
        },
      };
      vi.spyOn(manager, 'getArticle').mockResolvedValue(article);
      expect(
        await manager.getAvailableInterventions(),
        'getAvailableInterventions should return correct action'
      ).toEqual([
        new AvailableIntervention(
          {
            type: 'TYPE_NEWSLETTER_SIGNUP',
            configurationId: 'TEST_CONFIGURATION_ID',
          },
          deps
        ),
      ]);
    });

    it('should filter intervention not enabled', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      const article = {
        audienceActions: {
          actions: [
            {
              type: 'TYPE_ACTION',
              configurationId: 'TEST_CONFIGURATION_ID',
              preference: 'PREFERENCE_GOOGLE_PROVIDED_PROMPT',
            },
          ],
        },
      };
      vi.spyOn(manager, 'getArticle').mockResolvedValue(article);

      expect(
        await manager.getAvailableInterventions(),
        'getAvailableInterventions should return correct action'
      ).toEqual([]);
    });

    it('should return null for getAvailableInterventions when article is null', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      vi.spyOn(manager, 'getArticle').mockResolvedValue(null);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(await manager.getAvailableInterventions()).toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        '[swg.js:getAvailableInterventions] Article is null.'
      );
    });

    it('should return empty array for getAvailableInterventions when article has no actions', async () => {
      manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
      vi.spyOn(manager, 'getArticle').mockResolvedValue({});

      expect(await manager.getAvailableInterventions()).toEqual([]);
    });

    describe('visitFrequency parameter', () => {
      let article;

      beforeEach(() => {
        article = {
          entitlements: {
            signedEntitlements: 'SIGNED_DATA',
          },
          clientConfig: {
            id: 'foo',
          },
        };
        vi.spyOn(eventManager, 'logSwgEvent').mockImplementation(() => {});
        const testSubscriptionTokenContents = {
          metering: {
            ownerId: 'scenic-2017.appspot.com',
            action: 'READ',
            clientUserAttribute: 'standard_registered_user',
          },
        };
        vi.spyOn(manager.jwtHelper_, 'decode').mockImplementation((token) => {
          if (token === 'SIGNED_DATA') {
            return {
              entitlements: {
                products: ['pub1:label1'],
                subscriptionToken: 'token1',
                source: 'google:metering',
              },
            };
          }
          if (token === 'token1') {
            return testSubscriptionTokenContents;
          }
          return null;
        });
      });

      it('should append visitFrequency parameter returned by getVisitFrequency helper to the article URL', async () => {
        // Given the getVisitFrequency helper returns 'MOCK_FREQUENCY_VALUE'
        vi.mocked(ctaUtils.getVisitFrequency).mockReturnValue(
          'MOCK_FREQUENCY_VALUE'
        );
        fetcherSpy.mockResolvedValueOnce(createFetchResponse(article));

        // When the entitlements are retrieved
        await manager.getEntitlements();

        // Then the visitFrequency parameter is appended to the article fetch URL
        expect(fetcherSpy).toHaveBeenCalledTimes(1);
        expectGet(
          'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=MOCK_FREQUENCY_VALUE'
        );
        expectGetSwgUserTokenCalled();
      });
    });
  });

  describe('event listening', () => {
    const GOOGLE_SOURCE = EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT;

    async function expectNoPingback(
      event,
      originator,
      params = getEventParams(null)
    ) {
      fetcherSpy.mockClear();
      eventManager.logEvent({
        eventType: event,
        eventOriginator: originator,
        additionalParameters: params,
      });
      await eventManager.lastAction;
      await flushPingback();
      expect(fetcherSpy).not.toHaveBeenCalled();
    }

    async function expectPingback(
      event,
      originator,
      expectedSource,
      params = getEventParams(null)
    ) {
      const result = analyticsEventToEntitlementResult(event);
      eventManager.logEvent({
        eventType: event,
        eventOriginator: originator,
        additionalParameters: params,
      });
      await eventManager.lastAction;
      await flushPingback();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: expectedSource,
        entitlementResult: result,
        isUserRegistered: params.getIsUserRegistered(),
        pingbackUrl:
          ENTITLEMENTS_URL + `?encodedEntitlementsParams=${noClientTypeParams}`,
        subscriptionTimestamp: params.getSubscriptionTimestamp(),
      });
      expectGetSwgUserTokenCalled();
    }

    const PINGBACK_EVENTS = {
      [AnalyticsEvent.IMPRESSION_REGWALL]: 1,
      [AnalyticsEvent.EVENT_UNLOCKED_BY_METER]: 1,
      [AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION]: 1,
      [AnalyticsEvent.EVENT_UNLOCKED_FREE_PAGE]: 1,
      [AnalyticsEvent.IMPRESSION_PAYWALL]: 1,
      [AnalyticsEvent.EVENT_INELIGIBLE_PAYWALL]: 1,
      [AnalyticsEvent.UNKNOWN]: 1,
    };

    describe('SWG_CLIENT', () => {
      it('should pingback IMPRESSION_REGWALL', () =>
        expectPingback(
          AnalyticsEvent.IMPRESSION_REGWALL,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE
        ));

      it('should NOT pingback EVENT_UNLOCKED_BY_METER', () =>
        expectNoPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
          EventOriginator.SWG_CLIENT
        ));

      it('should pingback EVENT_UNLOCKED_BY_SUBSCRIPTION', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE,
          getEventParams(true, SUBSCRIPTION_TIMESTAMP)
        ));

      it('should pingback EVENT_UNLOCKED_FREE_PAGE', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_FREE_PAGE,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE
        ));

      it('should pingback IMPRESSION_PAYWALL', () =>
        expectPingback(
          AnalyticsEvent.IMPRESSION_PAYWALL,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE
        ));

      it('should pingback EVENT_INELIGIBLE_PAYWALL', () =>
        expectPingback(
          AnalyticsEvent.EVENT_INELIGIBLE_PAYWALL,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE
        ));

      it('should pingback with isUserRegistered == true on valid event', () =>
        expectPingback(
          AnalyticsEvent.IMPRESSION_PAYWALL,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE,
          getEventParams(true)
        ));

      it('should pingback with isUserRegistered == false on valid event', () =>
        expectPingback(
          AnalyticsEvent.IMPRESSION_PAYWALL,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE,
          getEventParams(false)
        ));

      it('should pingback with subscriptionTimestamp is null on valid event', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE,
          getEventParams(true, null)
        ));

      it('should pingback with subscriptionTimestamp is not null on valid event', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE,
          getEventParams(true, SUBSCRIPTION_TIMESTAMP)
        ));

      it('should NOT pingback on invalid GAA params', async () => {
        // Stub out Date.now() to some time past the URL timestamp expiration.
        nowStub.mockReturnValue(3600389016959);
        await expectNoPingback(
          AnalyticsEvent.IMPRESSION_PAYWALL,
          EventOriginator.SWG_CLIENT
        );
      });

      it('should NOT pingback other events', async () => {
        for (const eventKey in AnalyticsEvent) {
          const event = AnalyticsEvent[eventKey];
          if (PINGBACK_EVENTS[event]) {
            continue;
          }
          await expectNoPingback(event, EventOriginator.SWG_CLIENT);
        }
      });
    });

    describe('SHOWCASE_CLIENT', () => {
      it('should pingback IMPRESSION_REGWALL', () =>
        expectPingback(
          AnalyticsEvent.IMPRESSION_REGWALL,
          EventOriginator.SHOWCASE_CLIENT,
          EntitlementSource.PUBLISHER_ENTITLEMENT
        ));

      it('should pingback EVENT_UNLOCKED_BY_METER', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
          EventOriginator.SHOWCASE_CLIENT,
          EntitlementSource.PUBLISHER_ENTITLEMENT
        ));

      it('should pingback EVENT_UNLOCKED_BY_SUBSCRIPTION', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
          EventOriginator.SHOWCASE_CLIENT,
          EntitlementSource.PUBLISHER_ENTITLEMENT,
          getEventParams(true, SUBSCRIPTION_TIMESTAMP)
        ));

      it('should pingback EVENT_UNLOCKED_FREE_PAGE', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_FREE_PAGE,
          EventOriginator.SHOWCASE_CLIENT,
          EntitlementSource.PUBLISHER_ENTITLEMENT
        ));

      it('should pingback IMPRESSION_PAYWALL', () =>
        expectPingback(
          AnalyticsEvent.IMPRESSION_PAYWALL,
          EventOriginator.SHOWCASE_CLIENT,
          EntitlementSource.PUBLISHER_ENTITLEMENT
        ));

      it('should pingback with subscriptionTimestamp is null on valid event', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE,
          getEventParams(true, null)
        ));

      it('should pingback with subscriptionTimestamp is not null on valid event', () =>
        expectPingback(
          AnalyticsEvent.EVENT_UNLOCKED_BY_SUBSCRIPTION,
          EventOriginator.SWG_CLIENT,
          GOOGLE_SOURCE,
          getEventParams(true, SUBSCRIPTION_TIMESTAMP)
        ));

      it('should NOT pingback on invalid GAA params', async () => {
        // Stub out Date.now() to some time past the URL timestamp expiration.
        nowStub.mockReturnValue(3600389016959);
        await expectNoPingback(
          AnalyticsEvent.IMPRESSION_PAYWALL,
          EventOriginator.SHOWCASE_CLIENT
        );
      });

      it('should NOT pingback other events', async () => {
        for (const eventKey in AnalyticsEvent) {
          const event = AnalyticsEvent[eventKey];
          if (PINGBACK_EVENTS[event]) {
            continue;
          }
          await expectNoPingback(event, EventOriginator.SHOWCASE_CLIENT);
        }
      });
    });

    it('should NOT pingback from other originators', async () => {
      const SKIP = {
        [EventOriginator.UNKNOWN_CLIENT]: 1,
        [EventOriginator.SWG_CLIENT]: 1,
        [EventOriginator.SWG_SERVER]: 1,
        [EventOriginator.SHOWCASE_CLIENT]: 1,
      };
      for (const originKey in EventOriginator) {
        // Ignore numerical keys from TypeScript's reverse mapping.
        // https://www.typescriptlang.org/docs/handbook/enums.html#reverse-mappings
        if (!isNaN(originKey)) {
          continue;
        }

        const origin = EventOriginator[originKey];
        if (SKIP[origin]) {
          continue;
        }
        for (const eventKey in AnalyticsEvent) {
          if (eventKey == 'UNKNOWN') {
            continue;
          }
          await expectNoPingback(AnalyticsEvent[eventKey], origin);
        }
      }
    });
  });

  describe('flow', () => {
    let toastOpenStub;
    let toast;

    beforeEach(() => {
      toastOpenStub = vi
        .spyOn(Toast.prototype, 'open')
        .mockImplementation(function () {
          toast = this;
        });
    });

    function expectGetToastCalled(times = 1) {
      expect(getExactCalls(storageGetSpy, 'toast')).toHaveLength(times);
    }

    function expectGetIsReadyToPayCalled(times = 1) {
      expect(getExactCalls(storageGetSpy, 'isreadytopay')).toHaveLength(times);
    }

    it('should set toast flag', () => {
      manager.setToastShown(true);
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith('toast', '1');
    });

    it('should unset toast flag', () => {
      manager.setToastShown(false);
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith('toast', '0');
    });

    it('should trigger entitlements event for empty response', async () => {
      stubNoResponse();

      const entitlements1 = await manager.getEntitlements();
      expect(entitlements1.enablesAny()).toBe(false);
      expect(callbacks.hasEntitlementsResponsePending()).toBe(true);

      const entitlements2 = await new Promise((resolve) => {
        callbacks.setOnEntitlementsResponse(resolve);
      });
      expect(entitlements2.enablesAny()).toBe(false);
      expect(toastOpenStub).not.toHaveBeenCalled();
      expectGetToastCalled(0);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'toast')
      ).toHaveLength(0);
      expectGetIsReadyToPayCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGetSwgUserTokenCalled();
    });

    it('should trigger entitlements event for Google response', async () => {
      storageValues['toast'] = '0';
      stubGoogleResponse();

      const entitlements1 = await manager.getEntitlements();
      expect(entitlements1.enablesAny()).toBe(true);
      expect(entitlements1.enablesThis()).toBe(true);
      expect(entitlements1.getEntitlementForThis().source).toBe('google');
      expect(callbacks.hasEntitlementsResponsePending()).toBe(true);

      const entitlements2 = await new Promise((resolve) => {
        callbacks.setOnEntitlementsResponse(resolve);
      });
      await flushPingback();
      expect(entitlements2.getEntitlementForThis().source).toBe('google');
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      expect(toast.args_.source).toBe('google');
      expectGetToastCalled();
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'toast')
      ).toHaveLength(0);
      expectGetIsReadyToPayCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should trigger entitlements event with readyToPay true', async () => {
      storageValues['toast'] = '0';
      storageValues['isreadytopay'] = 'true';
      stubGoogleResponse(/* options */ undefined, /* isReadyToPay */ true);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.isReadyToPay).toBe(true);
      expectGetToastCalled();
      expect(getExactCalls(storageSetSpy, 'isreadytopay', 'true')).toHaveLength(
        1
      );
      expectGetIsReadyToPayCalled();
      expect(setReadyToPaySpy).toHaveBeenCalledTimes(1);
      expect(setReadyToPaySpy).toHaveBeenCalledWith(true);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should trigger entitlements event with readyToPay false', async () => {
      storageValues['toast'] = '0';
      storageValues['isreadytopay'] = 'false';
      stubGoogleResponse(/* options */ undefined, /* isReadyToPay */ false);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.isReadyToPay).toBe(false);
      expectGetToastCalled();
      expect(
        getExactCalls(storageSetSpy, 'isreadytopay', 'false')
      ).toHaveLength(1);
      expectGetIsReadyToPayCalled();
      expect(setReadyToPaySpy).toHaveBeenCalledTimes(1);
      expect(setReadyToPaySpy).toHaveBeenCalledWith(false);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should trigger entitlements with default readyToPay', async () => {
      storageValues['toast'] = '0';
      stubGoogleResponse();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.isReadyToPay).toBe(false);
      expectGetToastCalled();
      expectGetIsReadyToPayCalled();
      expect(setReadyToPaySpy).toHaveBeenCalledTimes(1);
      expect(setReadyToPaySpy).toHaveBeenCalledWith(false);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should tolerate expired response from server', async () => {
      storageValues['toast'] = '0';
      stubGoogleResponse({
        exp: Date.now() / 1000 - 10000, // Far back.
      });

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.enablesAny()).toBe(true);
      expect(entitlements.enablesThis()).toBe(true);
      expect(entitlements.getEntitlementForThis().source).toBe('google');
      expectGetToastCalled();
      expectGetIsReadyToPayCalled();
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'toast')
      ).toHaveLength(0);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should acknowledge and update the toast bit', async () => {
      storageValues['toast'] = '0';
      stubGoogleResponse();

      const entitlements = await manager.getEntitlements();
      expect(entitlements.enablesThis()).toBe(true);
      entitlements.ack();
      await flushPingback();
      expectGetToastCalled();
      expectGetIsReadyToPayCalled();
      expect(getExactCalls(storageSetSpy, 'toast', '1')).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should acknowledge and NOT update the toast bit', async () => {
      stubNoResponse();

      const entitlements = await manager.getEntitlements();
      expect(entitlements.enablesThis()).toBe(false);
      entitlements.ack();
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'toast')
      ).toHaveLength(0);
      expectGetIsReadyToPayCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(setReadyToPaySpy).toHaveBeenCalledTimes(1);
      expect(setReadyToPaySpy).toHaveBeenCalledWith(false);
      expectGetSwgUserTokenCalled();
    });

    it('should trigger entitlements event for non-Google response', async () => {
      storageValues['toast'] = '0';
      stubNonGoogleResponse();

      const entitlements1 = await manager.getEntitlements();
      expect(entitlements1.enablesAny()).toBe(true);
      expect(entitlements1.enablesThis()).toBe(true);
      expect(entitlements1.getEntitlementForThis().source).toBe('pub1');
      expect(callbacks.hasEntitlementsResponsePending()).toBe(true);

      const entitlements2 = await new Promise((resolve) => {
        callbacks.setOnEntitlementsResponse(resolve);
      });
      entitlements2.ack();
      await flushPingback();
      expect(entitlements2.getEntitlementForThis().source).toBe('pub1');
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      expect(toast.args_.source).toBe('pub1');
      expectGetToastCalled();
      expectGetIsReadyToPayCalled();
      expect(getExactCalls(storageSetSpy, 'toast', '1')).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectNonGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should NOT trigger entitlements when notification is blocked', async () => {
      const resp = entitlementsResponse({
        source: 'google',
        products: ['pub1:label1'],
        subscriptionToken: 's1',
      });
      fetcherSpy.mockResolvedValueOnce(createFetchResponse(resp));
      manager.blockNextNotification();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(manager.blockNextNotification_).toBe(false); // Reset.
      expect(entitlements.enablesThis()).toBe(true);
      expect(callbacks.hasEntitlementsResponsePending()).toBe(false);
      expect(toastOpenStub).not.toHaveBeenCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGetIsReadyToPayCalled();
      expectGetSwgUserTokenCalled();
    });

    it('should NOT trigger toast when toast is blocked', async () => {
      const resp = entitlementsResponse({
        source: 'google',
        products: ['pub1:label1'],
        subscriptionToken: 's1',
      });
      fetcherSpy.mockResolvedValueOnce(createFetchResponse(resp));
      manager.blockNextToast();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(manager.blockNextToast_).toBe(false); // Reset.
      expect(entitlements.enablesThis()).toBe(true);
      expect(callbacks.hasEntitlementsResponsePending()).toBe(true);
      expect(toastOpenStub).not.toHaveBeenCalled();
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGetIsReadyToPayCalled();
      expectGetSwgUserTokenCalled();
    });

    it('should reset blocked state', () => {
      manager.blockNextNotification();
      expect(manager.blockNextNotification_).toBe(true);
      manager.unblockNextNotification();
      expect(manager.blockNextNotification_).toBe(false); // Reset.
    });

    it('should NOT show toast if already shown', async () => {
      storageValues['toast'] = '1';
      stubGoogleResponse();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.getEntitlementForThis().source).toBe('google');
      expect(toastOpenStub).not.toHaveBeenCalled();
      expectGetToastCalled();
      expectGetIsReadyToPayCalled();
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'toast')
      ).toHaveLength(0);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    describe('enableDefaultMeteringHandler', () => {
      function stubSignedEntitlementsReturnsGoogleMeter() {
        const jwtDecodeSpy = vi
          .spyOn(manager.jwtHelper_, 'decode')
          .mockReturnValueOnce({
            entitlements: {
              source: GOOGLE_METERING_SOURCE,
              products: ['pub1:label1'],
              subscriptionToken: 'token1',
            },
          })
          .mockReturnValueOnce({
            metering: {
              ownerId: 'scenic-2017.appspot.com',
              action: 'READ',
              clientUserAttribute: 'standard_registered_user',
              clientType: MeterClientTypes.METERED_BY_GOOGLE.valueOf(),
            },
          });
        fetcherSpy.mockResolvedValueOnce(
          createFetchResponse({
            entitlements: {
              signedEntitlements: 'SIGNED_DATA',
            },
          })
        );
        return jwtDecodeSpy;
      }

      it('should NOT consume a Google meter entitlement by default', async () => {
        manager = new EntitlementsManager(win, pageConfig, fetcher, deps);
        const jwtDecodeSpy = stubSignedEntitlementsReturnsGoogleMeter();

        const entitlements = await manager.getEntitlements();
        await flushPingback();

        // Verify that the entitlement created should trigger the handler.
        expect(entitlements.enablesThisWithGoogleMetering()).toBe(true);
        expect(jwtDecodeSpy).toHaveBeenCalledTimes(2);
        expect(jwtDecodeSpy).toHaveBeenNthCalledWith(1, 'SIGNED_DATA');
        expect(jwtDecodeSpy).toHaveBeenNthCalledWith(2, 'token1');
        expect(fetcherSpy).toHaveBeenCalledTimes(1);
        expectGet(
          'https://news.google.com/swg/_/api/v1/publication/pub1/article?locked=true&contentType=CLOSED&visitFrequency=VISIT_FREQUENCY_NEW'
        );
        expect(fetcherSpy).not.toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            method: 'POST',
          })
        );
        expectGetIsReadyToPayCalled();
        expectGetSwgUserTokenCalled();
      });

      it('should consume a Google meter entitlement when enableDefaultMeteringHandler is true', async () => {
        manager = new EntitlementsManager(
          win,
          pageConfig,
          fetcher,
          deps,
          /* enableDefaultMeteringHandler */ true
        );
        stubSignedEntitlementsReturnsGoogleMeter();
        const consumeSpy = vi
          .spyOn(Entitlements.prototype, 'consume')
          .mockImplementation(() => {});

        const entitlements = await manager.getEntitlements();
        await flushPingback();

        expect(entitlements.enablesThisWithGoogleMetering()).toBe(true);
        expect(consumeSpy).toHaveBeenCalledTimes(1);
      });

      it('should NOT consume a non-metering entitlement when enableDefaultMeteringHandler is true', async () => {
        manager = new EntitlementsManager(
          win,
          pageConfig,
          fetcher,
          deps,
          /* enableDefaultMeteringHandler */ true
        );
        stubGoogleResponse();
        const consumeSpy = vi
          .spyOn(Entitlements.prototype, 'consume')
          .mockImplementation(() => {});

        const entitlements = await manager.getEntitlements();
        await flushPingback();

        expect(entitlements.enablesThisWithGoogleMetering()).toBe(false);
        expect(consumeSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('flow with cache', () => {
    beforeEach(() => {
      vi.spyOn(Toast.prototype, 'open').mockImplementation(() => {});
    });

    it('should not store empty response', async () => {
      stubNoResponse();

      const entitlements = await manager.getEntitlements();
      expect(entitlements.enablesAny()).toBe(false);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(0);
      expectGetSwgUserTokenCalled();
    });

    it('should store non-empty Google response', async () => {
      const raw = stubGoogleResponse()['entitlements']['signedEntitlements'];
      expect(raw).toMatch(/e30\.eyJpc3MiOiJnb/);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.enablesAny()).toBe(true);
      expect(entitlements.enablesThis()).toBe(true);
      expect(entitlements.getEntitlementForThis().source).toBe('google');
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(getExactCalls(storageSetSpy, 'ents', raw)).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should store non-empty non-Google response', async () => {
      const raw = stubNonGoogleResponse()['entitlements']['signedEntitlements'];
      expect(raw).toMatch(/e30\.eyJpc3MiOiJnb/);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.enablesAny()).toBe(true);
      expect(entitlements.enablesThis()).toBe(true);
      expect(entitlements.getEntitlementForThis().source).toBe('pub1');
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(getExactCalls(storageSetSpy, 'ents', raw)).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectNonGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should retrieve a Google response from cache, rtp default', async () => {
      const raw = entitlementsResponse({
        source: 'google',
        products: ['pub1:label1'],
        subscriptionToken: 's1',
      })['entitlements']['signedEntitlements'];
      storageValues['ents'] = raw;
      manager.reset(true);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(manager.positiveRetries_).toBe(0); // Retries are reset.
      expect(entitlements.enablesAny()).toBe(true);
      expect(entitlements.enablesThis()).toBe(true);
      expect(entitlements.getEntitlementForThis().source).toBe('google');
      expect(entitlements.isReadyToPay).toBe(false);
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(0);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT,
        entitlementResult: EntitlementResult.UNLOCKED_SUBSCRIBER,
        isUserRegistered: true,
        pingbackUrl:
          ENTITLEMENTS_URL + `?encodedEntitlementsParams=${noClientTypeParams}`,
      });
      expectGetSwgUserTokenCalled();
    });

    it('should retrieve a Google response from cache, rtp true', async () => {
      const raw = entitlementsResponse({
        source: 'google',
        products: ['pub1:label1'],
        subscriptionToken: 's1',
      })['entitlements']['signedEntitlements'];
      storageValues['isreadytopay'] = 'true';
      storageValues['ents'] = raw;
      manager.reset(true);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.isReadyToPay).toBe(true);
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(0);
      expect(setReadyToPaySpy).toHaveBeenCalledTimes(1);
      expect(setReadyToPaySpy).toHaveBeenCalledWith(true);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT,
        entitlementResult: EntitlementResult.UNLOCKED_SUBSCRIBER,
        isUserRegistered: true,
        pingbackUrl:
          ENTITLEMENTS_URL + `?encodedEntitlementsParams=${noClientTypeParams}`,
      });
      expectGetSwgUserTokenCalled();
    });

    it('should retrieve a Google response from cache, rtp false', async () => {
      const raw = entitlementsResponse({
        source: 'google',
        products: ['pub1:label1'],
        subscriptionToken: 's1',
      })['entitlements']['signedEntitlements'];
      storageValues['isreadytopay'] = 'false';
      storageValues['ents'] = raw;
      manager.reset(true);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(entitlements.isReadyToPay).toBe(false);
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(0);
      expect(setReadyToPaySpy).toHaveBeenCalledTimes(1);
      expect(setReadyToPaySpy).toHaveBeenCalledWith(false);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT,
        entitlementResult: EntitlementResult.UNLOCKED_SUBSCRIBER,
        isUserRegistered: true,
        pingbackUrl:
          ENTITLEMENTS_URL + `?encodedEntitlementsParams=${noClientTypeParams}`,
      });
      expectGetSwgUserTokenCalled();
    });

    it('should retrieve a non-Google response from cache', async () => {
      const raw = entitlementsResponse({
        source: 'pub1',
        products: ['pub1:label1'],
        subscriptionToken: 's2',
      })['entitlements']['signedEntitlements'];
      storageValues['ents'] = raw;
      manager.reset(true);

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      expect(manager.positiveRetries_).toBe(0); // Retries are reset.
      expect(entitlements.enablesAny()).toBe(true);
      expect(entitlements.enablesThis()).toBe(true);
      expect(entitlements.getEntitlementForThis().source).toBe('pub1');
      expect(entitlements.isReadyToPay).toBe(false);
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(0);
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectEntitlementPingback({
        entitlementSource: EntitlementSource.GOOGLE_SUBSCRIBER_ENTITLEMENT,
        entitlementResult: EntitlementResult.UNLOCKED_SUBSCRIBER,
        isUserRegistered: true,
        pingbackUrl:
          ENTITLEMENTS_URL + `?encodedEntitlementsParams=${noClientTypeParams}`,
      });
      expectGetSwgUserTokenCalled();
    });

    it('should not accept expired response in cache', async () => {
      const raw = entitlementsResponse(
        {
          source: 'google',
          products: ['pub1:label1'],
          subscriptionToken: 's1',
        },
        {
          exp: Date.now() / 1000 - 100000, // Far back.
        }
      )['entitlements']['signedEntitlements'];
      storageValues['ents'] = raw;
      stubNonGoogleResponse();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      // Cached response is from Google, but refresh response is from "pub1".
      expect(entitlements.getEntitlementForThis().source).toBe('pub1');
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectNonGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should not accept response in cache for a different product', async () => {
      const raw = entitlementsResponse({
        source: 'google',
        products: ['pub1:other'],
        subscriptionToken: 's1',
      })['entitlements']['signedEntitlements'];
      storageValues['ents'] = raw;
      stubNonGoogleResponse();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      // Cached response is from Google, but refresh response is from "pub1".
      expect(entitlements.getEntitlementForThis().source).toBe('pub1');
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectNonGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should not accept empty response in cache', async () => {
      const raw = entitlementsResponse({})['entitlements'][
        'signedEntitlements'
      ];
      storageValues['ents'] = raw;
      stubNonGoogleResponse();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      // Cached response is from Google, but refresh response is from "pub1".
      expect(entitlements.getEntitlementForThis().source).toBe('pub1');
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectNonGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should tolerate malformed cache', async () => {
      // Handle async error caused by invalid token.
      const setTimeoutSpy = vi
        .spyOn(win, 'setTimeout')
        .mockImplementation((callback) => {
          expect(callback).toThrow('Invalid token: "VeRy BroKen"');
        });
      storageValues['ents'] = 'VeRy BroKen';
      stubNonGoogleResponse();

      const entitlements = await manager.getEntitlements();
      await flushPingback();
      // Cached response is from Google, but refresh response is from "pub1".
      expect(entitlements.getEntitlementForThis().source).toBe('pub1');

      // Expect async error.
      expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
      expect(getExactCalls(storageGetSpy, 'ents')).toHaveLength(1);
      expect(
        storageSetSpy.mock.calls.filter(([key]) => key === 'ents')
      ).toHaveLength(1);
      expect(fetcherSpy).toHaveBeenCalledTimes(2);
      expectNonGoogleResponsePingback();
      expectGetSwgUserTokenCalled(2);
    });

    it('should push entitlements', () => {
      const raw = entitlementsResponse({
        source: 'google',
        products: ['pub1:label1'],
        subscriptionToken: 's1',
      })['entitlements']['signedEntitlements'];
      const res = manager.pushNextEntitlements(raw);
      expect(res).toBe(true);
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith('ents', raw);
      manager.reset(true);
    });

    it('should ignore expired pushed entitlements', () => {
      const raw = entitlementsResponse(
        {
          source: 'google',
          products: ['pub1:label1'],
          subscriptionToken: 's1',
        },
        {
          exp: Date.now() / 1000 - 10000, // Far back.
        }
      )['entitlements']['signedEntitlements'];
      const res = manager.pushNextEntitlements(raw);
      expect(res).toBe(false);
      expect(storageSetSpy).not.toHaveBeenCalled();
    });

    it('should ignore unrelated pushed entitlements', () => {
      const raw = entitlementsResponse(
        {
          source: 'google',
          products: ['pub1:other'],
          subscriptionToken: 's1',
        },
        {}
      )['entitlements']['signedEntitlements'];
      const res = manager.pushNextEntitlements(raw);
      expect(res).toBe(false);
      expect(storageSetSpy).not.toHaveBeenCalled();
    });

    it('should ignore malformed pushed entitlements', () => {
      vi.spyOn(win, 'setTimeout').mockReturnValue(1);
      const res = manager.pushNextEntitlements('VeRy BroKen');
      expect(res).toBe(false);
      expect(storageSetSpy).not.toHaveBeenCalled();
    });

    it('should reset w/o clearing cache', () => {
      manager.reset();
      expect(storageRemoveSpy).not.toHaveBeenCalled();
    });

    it('should reset and clearing cache', () => {
      manager.reset(true);
      expect(storageRemoveSpy).toHaveBeenCalledTimes(2);
      expect(storageRemoveSpy).toHaveBeenCalledWith('ents');
      expect(storageRemoveSpy).toHaveBeenCalledWith('isreadytopay');
    });

    it('should update entitlements', async () => {
      stubNoResponse();

      await manager.updateEntitlements('test-token');
      expect(getExactCalls(storageRemoveSpy, 'ents')).toHaveLength(1);
      expect(getExactCalls(storageRemoveSpy, 'toast')).toHaveLength(1);
      expect(
        getExactCalls(storageRemoveSpy, 'isreadytopay').length
      ).toBeGreaterThanOrEqual(1);
      expect(storageGetSpy).toHaveBeenCalledWith('ents');
      expect(storageGetSpy).toHaveBeenCalledWith('isreadytopay');
      expect(storageSetSpy).toHaveBeenCalledTimes(2);
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.USER_TOKEN,
        'test-token',
        true
      );
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.READ_TIME,
        '1600389016959',
        false
      );
      expect(fetcherSpy).toHaveBeenCalledTimes(1);
      expectGetSwgUserTokenCalled();
    });

    it('should update entitlements without storing user token when token is omitted', async () => {
      stubNoResponse();

      await manager.updateEntitlements();
      expect(storageSetSpy).not.toHaveBeenCalledWith(
        StorageKeys.USER_TOKEN,
        expect.anything(),
        true
      );
      expect(storageSetSpy).toHaveBeenCalledWith(
        StorageKeys.READ_TIME,
        '1600389016959',
        false
      );
    });

    it('should not warn on legacy string param before deprecation timestamp', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1600289016959);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      stubNoResponse();

      await manager.getEntitlements('legacy-key');
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });

  describe('AvailableIntervention', () => {
    it('calls audience action flow', () => {
      const availableIntervention = new AvailableIntervention(
        {
          type: 'TYPE_NEWSLETTER_SIGNUP',
          configurationId: 'TEST_CONFIGURATION_ID',
          preference: 'TEST_PREFERENCE',
        },
        deps
      );

      const actionFlowSpy = vi.mocked(
        audienceActionFlow.AudienceActionIframeFlow
      );
      const startSpy = vi
        .spyOn(audienceActionFlow.AudienceActionIframeFlow.prototype, 'start')
        .mockResolvedValue();

      availableIntervention.show({
        isClosable: true,
        suppressToast: true,
      });

      expect(actionFlowSpy).toHaveBeenCalledWith(deps, {
        isClosable: true,
        action: 'TYPE_NEWSLETTER_SIGNUP',
        configurationId: 'TEST_CONFIGURATION_ID',
        onResult: undefined,
        calledManually: true,
        suppressToast: true,
        onAlternateAction: undefined,
        onSignIn: undefined,
        preference: 'TEST_PREFERENCE',
      });
      expect(startSpy).toHaveBeenCalledTimes(1);
    });
  });
});
