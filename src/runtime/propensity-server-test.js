/**
 * Copyright 2019 The Subscribe with Google Authors. All Rights Reserved.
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
import * as PropensityApi from '../api/propensity-api';
import * as ServiceUrl from './services';
import {
  AnalyticsEvent,
  EventOriginator,
  EventParams,
} from '../proto/api_messages';
import {ClientEventManager} from './client-event-manager';
import {Event, SubscriptionState} from '../api/logger-api';
import {PageConfig} from '../model/page-config';
import {PropensityServer} from './propensity-server';
import {parseQueryString} from '../utils/url';

vi.mock('./services', {spy: true});

/**
 * Converts the URL sent to the propensity server into the propensity event
 * that generated the URL.
 * @param {!string} capturedUrl
 * @return {!PropensityApi.PropensityEvent}
 */
function getPropensityEventFromUrl(capturedUrl) {
  const queryString = parseQueryString(capturedUrl.split('?')[1]);
  const eventsStr = decodeURIComponent(queryString['events']).split(':');
  const extrainfoStr = decodeURIComponent(queryString['extrainfo']);
  const data = JSON.parse(extrainfoStr);
  return /* @typedef {PropensityEvent} */ {
    name: eventsStr[1],
    active: data['is_active'],
    data,
  };
}

describes.realWin('PropensityServer', (env) => {
  let win;
  let propensityServer;
  let eventManager;
  let registeredCallback;
  let fetcher;
  let pageConfig;
  let defaultEvent;

  const config = {};
  const fakeDeps = {
    eventManager: () => eventManager,
    pageConfig: () => pageConfig,
    config: () => config,
  };
  const serverUrl = 'http://localhost:31862';
  const defaultParameters = {'custom': 'value'};

  const productsOrSkus = {'product': ['a', 'b', 'c']};

  beforeEach(() => {
    win = env.win;
    registeredCallback = null;
    fetcher = {fetch: () => {}};
    eventManager = new ClientEventManager(Promise.resolve());
    vi.spyOn(
      ClientEventManager.prototype,
      'registerEventListener'
    ).mockImplementation((callback) => (registeredCallback = callback));
    pageConfig = new PageConfig('pub1', true);
    propensityServer = new PropensityServer(win, fakeDeps, fetcher);
    vi.mocked(ServiceUrl.adsUrl).mockImplementation((url) => serverUrl + url);
    defaultEvent = {
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: null,
      additionalParameters: defaultParameters,
    };
  });

  describe('Subscription State', () => {
    it('should test sending subscription state', async () => {
      let capturedUrl;
      let capturedRequest;
      vi.spyOn(fetcher, 'fetch').mockImplementation((url, init) => {
        capturedUrl = url;
        capturedRequest = init;
        return Promise.reject(new Error('Publisher not allowlisted'));
      });
      vi.spyOn(
        PropensityServer.prototype,
        'getDocumentCookie_'
      ).mockImplementation(() => '__gads=aaaaaa');

      await expect(
        propensityServer.sendSubscriptionState(
          SubscriptionState.SUBSCRIBER,
          JSON.stringify(productsOrSkus)
        )
      ).rejects.toThrow(/Publisher not allowlisted/);

      const path = new URL(capturedUrl);
      expect(path.pathname).toBe('/subopt/data');
      const queryString = capturedUrl.split('?')[1];
      const queries = parseQueryString(queryString);
      expect(queries).not.toBeNull();
      expect('cookie' in queries).toBe(true);
      expect(queries['cookie']).toBe('aaaaaa');
      expect('v' in queries).toBe(true);
      expect(parseInt(queries['v'], 10)).toBe(propensityServer.version_);
      expect(queries['cdm']).not.toBeNull();
      expect('states' in queries).toBe(true);
      const states = queries['states'].split(':');
      expect(states[0]).toBe('pub1');
      expect(states[1]).toBe('subscriber');
      const products = decodeURIComponent(queries['extrainfo']);
      expect(products).toBe(JSON.stringify(productsOrSkus));
      expect(queries['extrainfo']).toBe(JSON.stringify(productsOrSkus));
      expect(capturedRequest.credentials).toBe('include');
      expect(capturedRequest.method).toBe('GET');
    });

    it('should allow subscription state change via event', () => {
      let receivedState;
      let receivedProducts;
      // Set experiments and config then make a news server with them enabled
      config.enablePropensity = true;
      const event = {
        eventType: AnalyticsEvent.EVENT_SUBSCRIPTION_STATE,
        eventOriginator: EventOriginator.PUBLISHER_CLIENT,
        isFromUserAction: null,
        additionalParameters: {
          'state': SubscriptionState.UNKNOWN,
          'productsOrSkus': JSON.stringify(productsOrSkus),
        },
      };

      vi.spyOn(
        PropensityServer.prototype,
        'sendSubscriptionState'
      ).mockImplementation((state, products) => {
        receivedState = state;
        receivedProducts = products;
      });

      registeredCallback(event);
      eventManager.logEvent(event);
      expect(receivedState).toBe(SubscriptionState.UNKNOWN);
      expect(receivedProducts).toBe(JSON.stringify(productsOrSkus));
    });
  });

  describe('Communications', () => {
    beforeEach(() => {
      vi.spyOn(
        PropensityServer.prototype,
        'getDocumentCookie_'
      ).mockImplementation(() => '__gads=aaaaaa');
    });

    it('should send events', () => {
      let capturedUrl;
      let capturedRequest;
      vi.spyOn(fetcher, 'fetch').mockImplementation((url, init) => {
        capturedUrl = url;
        capturedRequest = init;
        return Promise.reject(new Error('Not sent from allowed origin'));
      });
      const eventParam = {'is_active': false, 'offers_shown': ['a', 'b', 'c']};
      defaultEvent.additionalParameters = eventParam;
      registeredCallback(defaultEvent);
      const path = new URL(capturedUrl);
      expect(path.pathname).toBe('/subopt/data');
      const queryString = capturedUrl.split('?')[1];
      const queries = parseQueryString(queryString);
      expect(queries).not.toBeNull();
      expect('cookie' in queries).toBe(true);
      expect(queries['cookie']).toBe('aaaaaa');
      expect('v' in queries).toBe(true);
      expect(parseInt(queries['v'], 10)).toBe(propensityServer.version_);
      expect(queries['cdm']).not.toBeNull();
      expect('events' in queries).toBe(true);
      const events = queries['events'].split(':');
      expect(events[0]).toBe('pub1');
      expect(events[1]).toBe('offers_shown');
      expect(queries['extrainfo']).toBe(JSON.stringify(eventParam));
      expect(capturedRequest.credentials).toBe('include');
      expect(capturedRequest.method).toBe('GET');

      // Sending a second event without parameters omits extrainfo and reuses cached clientId.
      capturedUrl = null;
      defaultEvent.additionalParameters = undefined;
      registeredCallback(defaultEvent);
      const secondQueries = parseQueryString(capturedUrl.split('?')[1]);
      expect('extrainfo' in secondQueries).toBe(false);
      expect(secondQueries['cookie']).toBe('aaaaaa');

      defaultEvent.additionalParameters = defaultParameters;
    });

    it('should process failures', async () => {
      let capturedUrl;
      let capturedRequest;
      vi.spyOn(fetcher, 'fetch').mockImplementation((url, init) => {
        capturedUrl = url;
        capturedRequest = init;
        return Promise.reject(new Error('Invalid request'));
      });

      await expect(
        propensityServer.getPropensity(
          '/hello',
          PropensityApi.PropensityType.GENERAL
        )
      ).rejects.toThrow(/Invalid request/);

      const queryString = capturedUrl.split('?')[1];
      const queries = parseQueryString(queryString);
      expect(queries).not.toBeNull();
      expect('cookie' in queries).toBe(true);
      expect(queries['cookie']).toBe('aaaaaa');
      expect('v' in queries).toBe(true);
      expect(parseInt(queries['v'], 10)).toBe(propensityServer.version_);
      expect('cdm' in queries).toBe(true);
      expect(queries['cdm']).not.toBeNull();
      expect('products' in queries).toBe(true);
      expect(queries['products']).toBe('pub1');
      expect('type' in queries).toBe(true);
      expect(queries['type']).toBe('general');
      expect(capturedRequest.credentials).toBe('include');
      expect(capturedRequest.method).toBe('GET');
    });

    it('should listen for events from event manager', () => {
      expect(registeredCallback).not.toBeNull();
    });
  });

  describe('Scores', () => {
    it('should test get propensity bucketed scores', async () => {
      const propensityResponse = {
        'header': {'ok': true},
        'scores': [
          {
            'product': 'pub1',
            'score': 10,
            'score_type': 2,
          },
        ],
      };
      const response = new Response();
      const jsonSpy = vi
        .spyOn(response, 'json')
        .mockResolvedValue(propensityResponse);
      vi.spyOn(fetcher, 'fetch').mockImplementation(() =>
        Promise.resolve(response)
      );

      const actualResponse = await propensityServer.getPropensity(
        '/hello',
        PropensityApi.PropensityType.GENERAL
      );
      expect(jsonSpy).toHaveBeenCalledTimes(1);
      expect(actualResponse).not.toBeNull();
      const header = actualResponse['header'];
      expect(header).not.toBeNull();
      expect(header['ok']).toBe(true);
      const body = actualResponse['body'];
      expect(body).not.toBeNull();
      expect(body['scores']).not.toBeNull();
      const scores = body['scores'];
      expect(scores[0].product).toBe('pub1');
      expect(scores[0].score.value).toBe(10);
      expect(scores[0].score.bucketed).toBe(true);
      expect(scores.length).toBe(1);
    });

    it('should test only get propensity score for pub', async () => {
      const propensityResponse = {
        'header': {'ok': true},
        'scores': [
          {
            'product': 'pub2',
            'score': 90,
          },
          {
            'product': 'pub1:premium',
            'error_message': 'not available',
          },
        ],
      };
      const response = new Response();
      const jsonSpy = vi
        .spyOn(response, 'json')
        .mockResolvedValue(propensityResponse);
      vi.spyOn(fetcher, 'fetch').mockImplementation(() =>
        Promise.resolve(response)
      );

      const actualResponse = await propensityServer.getPropensity(
        '/hello',
        PropensityApi.PropensityType.GENERAL
      );
      expect(jsonSpy).toHaveBeenCalledTimes(1);
      expect(actualResponse).not.toBeNull();
      const header = actualResponse['header'];
      expect(header).not.toBeNull();
      expect(header['ok']).toBe(true);
      const body = actualResponse['body'];
      expect(body).not.toBeNull();
      expect(body['scores'].length).not.toBeNull();
      const scores = body['scores'];
      expect(scores[0].product).toBe('pub2');
      expect(scores[0].score.value).toBe(90);
      expect(scores[0].score.bucketed).toBe(false);
      expect(scores[1].product).toBe('pub1:premium');
      expect(scores[1].error).toBe('not available');
      expect(scores.length).toBe(2);
    });

    it('should test no propensity score available', async () => {
      const propensityResponse = {
        'header': {'ok': false},
        'error': 'Service not available',
      };
      const response = new Response();
      const jsonSpy = vi
        .spyOn(response, 'json')
        .mockResolvedValue(propensityResponse);
      vi.spyOn(fetcher, 'fetch').mockImplementation(() =>
        Promise.resolve(response)
      );

      const actualResponse = await propensityServer.getPropensity(
        '/hello',
        PropensityApi.PropensityType.GENERAL
      );
      expect(jsonSpy).toHaveBeenCalledTimes(1);
      expect(actualResponse).not.toBeNull();
      const header = actualResponse['header'];
      expect(header).not.toBeNull();
      expect(header['ok']).toBe(false);
      const body = actualResponse['body'];
      expect(body).not.toBeNull();
      expect(body['error']).toBe('Service not available');
    });

    it('returns default score if response has no header', async () => {
      const propensityResponse = {
        'header': false,
        'error': 'Service not available',
      };
      const mockResponse = new Response();
      const jsonSpy = vi
        .spyOn(mockResponse, 'json')
        .mockResolvedValue(propensityResponse);
      vi.spyOn(fetcher, 'fetch').mockImplementation(() =>
        Promise.resolve(mockResponse)
      );

      const response = await propensityServer.getPropensity(
        '/hello',
        PropensityApi.PropensityType.GENERAL
      );
      expect(jsonSpy).toHaveBeenCalledTimes(1);
      const header = response['header'];
      expect(header['ok']).toBe(false);
      const body = response['body'];
      expect(body['error']).toBe('No valid response');
    });
  });

  describe('ClientId', () => {
    it('should return the document cookies', () => {
      expect(propensityServer.getDocumentCookie_()).toBe(win.document.cookie);
    });

    it('should test getting right clientID with user consent', async () => {
      let capturedUrl;
      let capturedRequest;
      vi.spyOn(fetcher, 'fetch').mockImplementation((url, init) => {
        capturedUrl = url;
        capturedRequest = init;
        return Promise.reject(new Error('Invalid request'));
      });
      PropensityServer.prototype.getDocumentCookie_ = () => '__gads=aaaaaa';

      await expect(
        propensityServer.getPropensity(
          '/hello',
          PropensityApi.PropensityType.GENERAL
        )
      ).rejects.toThrow(/Invalid request/);

      const queryString = capturedUrl.split('?')[1];
      const queries = parseQueryString(queryString);
      expect(queries).not.toBeNull();
      expect('cookie' in queries).toBe(true);
      expect(queries['cookie']).toBe('aaaaaa');
      expect('v' in queries).toBe(true);
      expect(parseInt(queries['v'], 10)).toBe(propensityServer.version_);
      expect(queries['cdm']).not.toBeNull();
      expect('products' in queries).toBe(true);
      expect(queries['products']).toBe('pub1');
      expect('type' in queries).toBe(true);
      expect(queries['type']).toBe('general');
      expect(capturedRequest.credentials).toBe('include');
      expect(capturedRequest.method).toBe('GET');
    });

    it('should test getting right clientID without cookie', async () => {
      let capturedUrl;
      let capturedRequest;
      vi.spyOn(fetcher, 'fetch').mockImplementation((url, init) => {
        capturedUrl = url;
        capturedRequest = init;
        return Promise.reject(new Error('Invalid request'));
      });
      PropensityServer.prototype.getDocumentCookie_ = () =>
        '__someonelsescookie=abcd';

      await expect(
        propensityServer.getPropensity(
          '/hello',
          PropensityApi.PropensityType.GENERAL
        )
      ).rejects.toThrow(/Invalid request/);

      const path = new URL(capturedUrl);
      expect(path.pathname).toBe('/subopt/pts');
      const queryString = capturedUrl.split('?')[1];
      const queries = parseQueryString(queryString);
      expect(queries).not.toBeNull();
      expect('cookie' in queries).toBe(false);
      expect('v' in queries).toBe(true);
      expect(parseInt(queries['v'], 10)).toBe(propensityServer.version_);
      expect(queries['cdm']).not.toBeNull();
      expect('products' in queries).toBe(true);
      expect(queries['products']).toBe('pub1');
      expect('type' in queries).toBe(true);
      expect(queries['type']).toBe('general');
      expect(capturedRequest.credentials).toBe('include');
      expect(capturedRequest.method).toBe('GET');
    });
  });

  describe('Originators', () => {
    // Data about events transmitted by propensity-server
    let receivedType = null;
    let receivedContext = null;

    /**
     * @param {!EventOriginator} originator
     * @param {boolean} expectTransmit
     */
    function testOriginator(originator, expectTransmit) {
      defaultEvent.eventOriginator = originator;
      receivedType = null;
      receivedContext = null;

      registeredCallback(defaultEvent);
      if (expectTransmit) {
        expect(receivedType).toBe(Event.IMPRESSION_OFFERS);
        expect(receivedContext).toEqual(defaultEvent.additionalParameters);
      } else {
        expect(receivedType).toBeNull();
        expect(receivedContext).toBeNull();
      }
    }

    beforeEach(() => {
      config.enablePropensity = false;
      vi.spyOn(fetcher, 'fetch').mockImplementation((url) => {
        const event = getPropensityEventFromUrl(url);
        receivedType = event.name;
        receivedContext = event.data;
        return Promise.reject('Server down');
      });
    });

    it('should never send showcase events', () => {
      testOriginator(EventOriginator.SHOWCASE_CLIENT, false);
      config.enablePropensity = true;
      testOriginator(EventOriginator.SHOWCASE_CLIENT, false);
    });

    it('should always send propensity events', () => {
      testOriginator(EventOriginator.PROPENSITY_CLIENT, true);
      config.enablePropensity = true;
      testOriginator(EventOriginator.PROPENSITY_CLIENT, true);
    });

    it('should not send SwG events to Propensity Service', () => {
      testOriginator(EventOriginator.SWG_CLIENT, false);
    });

    it('should send SwG events to the Propensity Service', () => {
      config.enablePropensity = true;

      testOriginator(EventOriginator.SWG_CLIENT, true);
    });
  });

  describe('Additional Parameters', () => {
    let receivedAdditionalParameters;

    beforeEach(() => {
      receivedAdditionalParameters = null;
      vi.spyOn(propensityServer, 'sendEvent_').mockImplementation(
        (eventTypeUnused, additionalParameters) => {
          receivedAdditionalParameters = additionalParameters
            ? JSON.parse(additionalParameters)
            : undefined;
        }
      );
    });

    it('should process random objects', () => {
      const addParams = {value: 'aValue'};
      defaultEvent.additionalParameters = addParams;
      registeredCallback(defaultEvent);
      expect(receivedAdditionalParameters).toEqual(addParams);
    });

    it('should not process EventParams', () => {
      const addParams = new EventParams();
      defaultEvent.additionalParameters = addParams;
      registeredCallback(defaultEvent);
      expect(receivedAdditionalParameters).toBeUndefined();
    });

    it('sets `is_active` if event has an `isFromUserAction` boolean', () => {
      defaultEvent.isFromUserAction = true;
      registeredCallback(defaultEvent);
      expect(receivedAdditionalParameters.is_active).toBe(true);

      // Creates additionalParameters object if necessary.
      delete defaultEvent.additionalParameters;
      registeredCallback(defaultEvent);
      expect(receivedAdditionalParameters.is_active).toBe(true);
    });
  });
});
