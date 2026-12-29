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
import {AnalyticsEvent, EntitlementResult} from '../proto/api_messages';
import {
  AnalyticsEventToGoogleAnalyticsEvent,
  ContributionSpecificAnalyticsEventToGoogleAnalyticsEvent,
  SubscriptionSpecificAnalyticsEventToGoogleAnalyticsEvent,
  analyticsEventToEntitlementResult,
  analyticsEventToGoogleAnalyticsEvent,
  publisherEventToAnalyticsEvent,
  showcaseEventToAnalyticsEvents,
} from './event-type-mapping';
import {Event} from '../api/logger-api';
import {ShowcaseEvent, SubscriptionFlows} from '../api/subscriptions';

describes.realWin('Publisher and analytics events', () => {
  it('maps every publisher event uniquely to an analytics event', () => {
    const mapped = new Set();
    for (const publisherEvent of Object.values(Event)) {
      const analyticsEvent = publisherEventToAnalyticsEvent(publisherEvent);
      expect(analyticsEvent).not.toBeNull();
      expect(analyticsEvent).not.toBeUndefined();
      expect(mapped.has(analyticsEvent)).toBe(false);
      mapped.add(analyticsEvent);
    }
  });
});

describes.realWin('showcaseEventToAnalyticsEvents', () => {
  it('all types mapped', () => {
    for (const publisherEvent in ShowcaseEvent) {
      const converted = showcaseEventToAnalyticsEvents(
        ShowcaseEvent[publisherEvent]
      );
      expect(converted && converted.length > 0).toBe(true);
      for (let x = 0; x < converted.length; x++) {
        expect(converted[x]).not.toBeNull();
      }
    }
  });

  it('returns empty array for unknown showcase event', () => {
    expect(showcaseEventToAnalyticsEvents('UNKNOWN_EVENT')).toEqual([]);
  });
});

describes.realWin('analyticsEventToEntitlementResult', () => {
  let mapped;

  beforeEach(() => {
    mapped = {};
    for (const event in AnalyticsEvent) {
      const result = analyticsEventToEntitlementResult(AnalyticsEvent[event]);
      // Not all analytics events are mapped
      if (!result) {
        continue;
      }
      // Each EntitlementResult should only be mapped to once
      expect(mapped[result]).toBeUndefined();
      mapped[result] = (mapped[result] || 0) + 1;
    }
  });

  it('not allow the same EntitlementResult to be mapped to twice', () => {
    // The beforeEach will fail
  });

  it('map every EntitlementResult except the unknown value', () => {
    for (const key in EntitlementResult) {
      // Ignore numerical keys from TypeScript's reverse mapping.
      // https://www.typescriptlang.org/docs/handbook/enums.html#reverse-mappings
      if (!isNaN(key)) {
        continue;
      }

      const result = EntitlementResult[key];
      // Every EntitlementResult should be mapped except the unknown value
      if (result == EntitlementResult.UNKNOWN_ENTITLEMENT_RESULT) {
        continue;
      }
      expect(mapped[result]).not.toBeUndefined();
    }
  });
});

describes.realWin('analyticsEventToGoogleAnalyticsEvent', () => {
  it('not allow the same event to be mapped twice', () => {
    const mapped = {};
    for (const key in AnalyticsEventToGoogleAnalyticsEvent) {
      const keyString = JSON.stringify(key);
      // Each event should only be mapped once
      expect(mapped[keyString]).toBeUndefined();
      mapped[keyString] = (mapped[keyString] || 0) + 1;
    }
  });

  it('uses subscriptionFlow param correctly on "subscription"', () => {
    const actual = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      SubscriptionFlows.SUBSCRIBE
    );
    const expected =
      SubscriptionSpecificAnalyticsEventToGoogleAnalyticsEvent[
        AnalyticsEvent.ACTION_PAYMENT_COMPLETE
      ];
    expect(actual).toBe(expected);
  });

  it('uses subscriptionFlow param correctly on "contribution"', () => {
    const actual = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      SubscriptionFlows.CONTRIBUTE
    );
    const expected =
      ContributionSpecificAnalyticsEventToGoogleAnalyticsEvent[
        AnalyticsEvent.ACTION_PAYMENT_COMPLETE
      ];
    expect(actual).toBe(expected);
  });

  it('should fallback to general mapping when subscriptionFlow passed in and event not specific', () => {
    const actual = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_OFFERS,
      SubscriptionFlows.SUBSCRIBE
    );
    const expected =
      AnalyticsEventToGoogleAnalyticsEvent[AnalyticsEvent.IMPRESSION_OFFERS];
    expect(actual).toBe(expected);
  });

  it('should get contribution offers impressions on "contribution"', () => {
    const actual = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
      SubscriptionFlows.CONTRIBUTE
    );
    const expected =
      AnalyticsEventToGoogleAnalyticsEvent[
        AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS
      ];
    expect(actual).toBe(expected);
  });

  it('returns undefined when event is falsy', () => {
    const actual = analyticsEventToGoogleAnalyticsEvent(
      null,
      SubscriptionFlows.CONTRIBUTE
    );
    const expected = undefined;
    expect(actual).toBe(expected);
  });

  it('falls back to general mapping for other subscription flows', () => {
    const actual = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_OFFERS,
      ''
    );
    expect(actual).toBe(
      AnalyticsEventToGoogleAnalyticsEvent[AnalyticsEvent.IMPRESSION_OFFERS]
    );
  });
});
