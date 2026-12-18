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
import {AnalyticsEvent, EventOriginator} from '../proto/api_messages';
import {ClientEventManager} from './client-event-manager';
import {Event, SubscriptionState} from '../api/logger-api';
import {PageConfig} from '../model/page-config';
import {Propensity} from './propensity';
import {PropensityServer} from './propensity-server';
import {XhrFetcher} from './fetcher';

describes.realWin('Propensity', (env) => {
  let win;
  let propensity;
  let pageConfig;
  let eventManager;
  const fakeDeps = {
    pageConfig: () => pageConfig,
    eventManager: () => eventManager,
  };

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1', true);
    eventManager = new ClientEventManager();
    // Note: tests here don't use the fetcher (that's in propensity-server-test)
    propensity = new Propensity(win, fakeDeps, new XhrFetcher(win));
  });

  it('should provide valid subscription state', () => {
    //don't actually send data to the server
    vi.spyOn(
      PropensityServer.prototype,
      'sendSubscriptionState'
    ).mockImplementation(() => {});

    expect(() => {
      propensity.sendSubscriptionState(SubscriptionState.UNKNOWN);
    }).not.toThrow('Invalid subscription state provided');
    expect(() => {
      propensity.sendSubscriptionState('past');
    }).toThrow('Invalid subscription state provided');
  });

  it('should provide productsOrSkus for subscribed users', () => {
    //don't actually send data to the server
    vi.spyOn(
      PropensityServer.prototype,
      'sendSubscriptionState'
    ).mockImplementation(() => {});

    expect(() => {
      propensity.sendSubscriptionState(SubscriptionState.SUBSCRIBER);
    }).toThrow(
      'Entitlements must be provided for users with' +
        ' active or expired subscriptions'
    );
    expect(() => {
      propensity.sendSubscriptionState(SubscriptionState.PAST_SUBSCRIBER);
    }).toThrow(
      'Entitlements must be provided for users with' +
        ' active or expired subscriptions'
    );
    expect(() => {
      const productsOrSkus = {};
      productsOrSkus['product'] = 'basic-monthly';
      propensity.sendSubscriptionState(
        SubscriptionState.SUBSCRIBER,
        productsOrSkus
      );
    }).not.throw(
      'Entitlements must be provided for users with' +
        ' active or expired subscriptions'
    );
    expect(() => {
      const productsOrSkus = {};
      productsOrSkus['product'] = 'basic-monthly';
      propensity.sendSubscriptionState(
        SubscriptionState.PAST_SUBSCRIBER,
        productsOrSkus
      );
    }).not.throw(
      'Entitlements must be provided for users with' +
        ' active or expired subscriptions'
    );
    expect(() => {
      const productsOrSkus = ['basic-monthly'];
      propensity.sendSubscriptionState(
        SubscriptionState.SUBSCRIBER,
        productsOrSkus
      );
    }).throw(/Entitlements must be an Object/);
  });

  it('should request valid propensity type', () => {
    //don't make actual request to the server
    vi.spyOn(PropensityServer.prototype, 'getPropensity').mockImplementation(
      () => {}
    );

    expect(() => {
      propensity.getPropensity(PropensityApi.PropensityType.GENERAL);
    }).not.toThrow(/Invalid propensity type requested/);
    expect(() => {
      propensity.getPropensity('paywall-specific');
    }).toThrow(/Invalid propensity type requested/);
  });

  it('should send subscription state', () => {
    let subscriptionState = null;
    vi.spyOn(
      PropensityServer.prototype,
      'sendSubscriptionState'
    ).mockImplementation((state) => {
      subscriptionState = state;
    });
    expect(() => {
      propensity.sendSubscriptionState(SubscriptionState.UNKNOWN);
    }).not.toThrow('Invalid subscription state provided');
    expect(subscriptionState).toBe(SubscriptionState.UNKNOWN);
  });

  it('should report server errors', () => {
    vi.spyOn(
      PropensityServer.prototype,
      'sendSubscriptionState'
    ).mockImplementation(() => {
      throw new Error('publisher not allowlisted');
    });
    expect(() => {
      propensity.sendSubscriptionState(SubscriptionState.UNKNOWN);
    }).toThrow('publisher not allowlisted');
  });

  it('should send events to event manager', () => {
    let eventSent = null;
    vi.spyOn(ClientEventManager.prototype, 'logEvent').mockImplementation(
      (event) => (eventSent = event)
    );
    propensity.sendEvent({
      name: Event.IMPRESSION_PAYWALL,
    });
    expect(eventSent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: undefined,
      additionalParameters: null,
    });
  });

  it('adds additional parameters from `data` prop', () => {
    let eventSent = null;
    vi.spyOn(ClientEventManager.prototype, 'logEvent').mockImplementation(
      (event) => (eventSent = event)
    );
    propensity.sendEvent({
      name: Event.IMPRESSION_PAYWALL,
      data: {
        cool: true,
      },
    });
    expect(eventSent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: undefined,
      additionalParameters: {cool: true},
    });
  });

  it('should validate events sent to it and set appropriate defaults', () => {
    let receivedEvent;

    vi.spyOn(ClientEventManager.prototype, 'logEvent').mockImplementation(
      (event) => {
        receivedEvent = event;
      }
    );

    //ensure it rejects invalid Propensity.Event enum values
    expect(() =>
      propensity.sendEvent({
        name: 'invalid name',
      })
    ).toThrow('Invalid user event provided(invalid name)');

    //ensure it rejects invalid data objects
    expect(() =>
      propensity.sendEvent({
        name: Event.IMPRESSION_OFFERS,
        active: true,
        data: 'all_offers',
      })
    ).toThrow('Event data must be an Object(all_offers)');

    // Ensure it rejects invalid `active` values.
    expect(() =>
      propensity.sendEvent({
        name: Event.IMPRESSION_OFFERS,
        active: 'i dunno maybe?',
      })
    ).toThrow('Event active must be a boolean');

    const testSend = (event) => {
      receivedEvent = null;
      propensity.sendEvent(event);
    };

    //ensure it takes a valid enum with nothing else and fills in appropriate
    //defaults for other values
    testSend({
      name: Event.IMPRESSION_PAYWALL,
    });
    expect(receivedEvent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: undefined,
      additionalParameters: null,
    });

    //ensure it respects the active flag
    testSend({
      name: Event.IMPRESSION_OFFERS,
    });
    expect(receivedEvent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: undefined,
      additionalParameters: null,
    });

    testSend({
      name: Event.IMPRESSION_OFFERS,
      active: null,
    });
    expect(receivedEvent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: null,
      additionalParameters: null,
    });

    testSend({
      name: Event.IMPRESSION_OFFERS,
      active: true,
    });
    expect(receivedEvent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: true,
      additionalParameters: {'is_active': true},
    });

    testSend({
      name: Event.IMPRESSION_OFFERS,
      active: false,
    });
    expect(receivedEvent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: false,
      additionalParameters: {'is_active': false},
    });

    testSend({
      name: Event.IMPRESSION_OFFERS,
      data: {'foo': 'bar'},
      active: true,
    });
    expect(receivedEvent).toEqual({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.PROPENSITY_CLIENT,
      isFromUserAction: true,
      additionalParameters: {'foo': 'bar', 'is_active': true},
    });
  });

  it('should return propensity score from server', async () => {
    const scoreDetails = [
      {
        score: 42,
        bucketed: false,
      },
    ];
    vi.spyOn(PropensityServer.prototype, 'getPropensity').mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(() => {
            resolve({
              'header': {'ok': true},
              'body': {'scores': scoreDetails},
            });
          }, 10);
        }),
      10
    );

    const propensityScore = await propensity.getPropensity();
    expect(propensityScore).not.toBeNull();
    expect(propensityScore.header).not.toBeNull();
    expect(propensityScore.header.ok).toBe(true);
    expect(propensityScore.body).not.toBeNull();
    expect(propensityScore.body.scores).not.toBeNull();
    expect(propensityScore.body.scores[0].score).toBe(42);
  });
});
