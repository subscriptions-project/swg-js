/**
 * Copyright 2021 The Subscribe with Google Authors. All Rights Reserved.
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
  EventOriginator,
  EventParams,
} from '../proto/api_messages';
import {ClientEventManager} from './client-event-manager';
import {GoogleAnalyticsEventListener} from './google-analytics-event-listener';
import {MockDeps} from '../../test/mock-deps';
import {SubscriptionFlows} from '../api/subscriptions';
import {analyticsEventToGoogleAnalyticsEvent} from './event-type-mapping';

describes.realWin('GoogleAnalyticsEventListener', (env) => {
  let win;
  let gaSpy;
  let gtagSpy;
  let eventManager;
  let deps;
  let listener;
  let gtmEventPushFn;

  beforeEach(() => {
    vi.spyOn(self.console, 'log').mockImplementation(() => {});
    gtmEventPushFn = vi.fn();
  });

  function setupEnvironment(wind, callStart, addDataLayer) {
    win = wind;
    if (addDataLayer) {
      win.dataLayer = {
        push: gtmEventPushFn,
      };
    }
    gaSpy = win.ga ? vi.spyOn(win, 'ga') : null;
    gtagSpy = win.gtag ? vi.spyOn(win, 'gtag') : null;
    eventManager = new ClientEventManager(Promise.resolve());
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(win);
    vi.spyOn(deps, 'eventManager').mockReturnValue(eventManager);
    listener = new GoogleAnalyticsEventListener(deps);
    if (callStart) {
      listener.start();
    }
  }

  it('Should log ga event on valid event (IMPRESSION_OFFERS)', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_OFFERS
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).toHaveBeenCalledTimes(1);
    expectEventLoggedToGa(gaEvent);
    expectEventLoggedToGtag(gaEvent);
  });

  it('Should log ga event on valid event (ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLICK)', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLICK
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLICK,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).toHaveBeenCalledTimes(1);
    expectEventLoggedToGa(gaEvent);
    expectEventLoggedToGtag(gaEvent);
  });

  it('Should log contribution pay complete', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      SubscriptionFlows.CONTRIBUTE
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      eventOriginator: EventOriginator.SWG_CLIENT,
      additionalParameters: {
        subscriptionFlow: SubscriptionFlows.CONTRIBUTE,
        isUserRegistered: true,
      },
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).toHaveBeenCalledTimes(1);
    expectEventLoggedToGa(gaEvent);
    expectEventLoggedToGtag(gaEvent);
  });

  it('Should log subscription pay complete', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      SubscriptionFlows.SUBSCRIBE
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      eventOriginator: EventOriginator.SWG_CLIENT,
      additionalParameters: {
        subscriptionFlow: SubscriptionFlows.SUBSCRIBE,
        isUserRegistered: true,
      },
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).toHaveBeenCalledTimes(1);
    expectEventLoggedToGa(gaEvent);
    expectEventLoggedToGtag(gaEvent);
  });

  it('Should log subscription pay complete with EventParams as additionalParams', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      SubscriptionFlows.CONTRIBUTE
    );
    const eventParams = new EventParams();
    eventParams.setSubscriptionFlow(SubscriptionFlows.CONTRIBUTE);
    eventParams.setIsUserRegistered(true);
    eventManager.logEvent({
      eventType: AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      eventOriginator: EventOriginator.SWG_CLIENT,
      additionalParameters: eventParams,
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).toHaveBeenCalledTimes(1);
    expectEventLoggedToGa(gaEvent);
    expectEventLoggedToGtag(gaEvent);
  });

  it('Should log with additional gaParams and gtagParams', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_OFFERS
    );
    const gaEventWithParams = Object.assign({}, gaEvent, {
      eventCategory: 'TEST CATEGORY',
      eventLabel: 'TEST LABEL',
    });

    const eventParams = {
      googleAnalyticsParameters: {
        'event_category': 'TEST CATEGORY',
        'event_label': 'TEST LABEL',
        'survey_question': 'TEST QUESTION',
        'survey_answer_category': 'TEST CATEGORY',
      },
    };
    eventManager.logEvent(
      {
        eventType: AnalyticsEvent.IMPRESSION_OFFERS,
        eventOriginator: EventOriginator.SWG_CLIENT,
      },
      eventParams
    );
    await eventManager.lastAction_;

    expect(gtmEventPushFn).toHaveBeenCalledWith({
      'event': gaEvent.eventAction,
      'event_category': 'TEST CATEGORY',
      'survey_question': 'TEST QUESTION',
      'survey_answer_category': 'TEST CATEGORY',
      'event_label': 'TEST LABEL',
      'non_interaction': gaEvent.nonInteraction,
      'configurationId': '',
    });
    expectEventLoggedToGa(gaEventWithParams);
    expect(gtagSpy).toHaveBeenCalledTimes(1);
    expect(gtagSpy).toHaveBeenCalledWith('event', gaEvent.eventAction, {
      'event_category': 'TEST CATEGORY',
      'survey_question': 'TEST QUESTION',
      'survey_answer_category': 'TEST CATEGORY',
      'event_label': 'TEST LABEL',
      'non_interaction': gaEvent.nonInteraction,
    });
  });

  it('Should log with cta mode param', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_NEWSLETTER_OPT_IN
    );

    eventManager.logEvent({
      eventType: AnalyticsEvent.IMPRESSION_NEWSLETTER_OPT_IN,
      eventOriginator: EventOriginator.SWG_CLIENT,
      additionalParameters: {
        ctaMode: CtaMode.CTA_MODE_INLINE,
      },
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).toHaveBeenCalledWith({
      'event': gaEvent.eventAction,
      'event_category': gaEvent.eventCategory,
      'event_label': gaEvent.eventLabel,
      'non_interaction': gaEvent.nonInteraction,
      'configurationId': '',
      'cta_mode': 'inline',
    });
    expectEventLoggedToGa(gaEvent);
    expect(gtagSpy).toHaveBeenCalledTimes(1);
    expect(gtagSpy).toHaveBeenCalledWith('event', gaEvent.eventAction, {
      'event_category': gaEvent.eventCategory,
      'event_label': gaEvent.eventLabel,
      'non_interaction': gaEvent.nonInteraction,
      'cta_mode': 'inline',
    });
  });

  it('Should not log pay complete when missing subscriptionFlow', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.ACTION_PAYMENT_COMPLETE,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).not.toHaveBeenCalled();
    expect(gaSpy).not.toHaveBeenCalled();
    expect(gtagSpy).not.toHaveBeenCalled();
  });

  it('Should not log on invalid event (IMPRESSION_REGWALL)', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.IMPRESSION_REGWALL,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).not.toHaveBeenCalled();
    expect(gaSpy).not.toHaveBeenCalled();
    expect(gtagSpy).not.toHaveBeenCalled();
  });

  it('Should not log to ga if not present', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_OFFERS
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    // Expect that a TypeError hasn't been thrown.
    expect(self.console.log).not.toHaveBeenCalled();
    expect(gtmEventPushFn).toHaveBeenCalled();
    expectEventLoggedToGtag(gaEvent);
  });

  it('Should not log to gtag if not present', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ true
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_OFFERS
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    // Expect that a TypeError hasn't been thrown.
    expect(self.console.log).not.toHaveBeenCalled();
    expect(gtmEventPushFn).toHaveBeenCalled();
    expectEventLoggedToGa(gaEvent);
  });

  it('Should not log to gtm if not present', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ true,
      /* addDataLayer= */ false
    );
    const gaEvent = analyticsEventToGoogleAnalyticsEvent(
      AnalyticsEvent.IMPRESSION_OFFERS
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    // Expect that a TypeError hasn't been thrown.
    expect(self.console.log).not.toHaveBeenCalled();
    expect(gtmEventPushFn).not.toHaveBeenCalled();
    expectEventLoggedToGtag(gaEvent);
    expectEventLoggedToGa(gaEvent);
  });

  it('Should not log if start has not been called', async () => {
    setupEnvironment(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      }),
      /* callStart= */ false,
      /* addDataLayer= */ true
    );
    eventManager.logEvent({
      eventType: AnalyticsEvent.IMPRESSION_OFFERS,
      eventOriginator: EventOriginator.SWG_CLIENT,
    });
    await eventManager.lastAction_;

    expect(gtmEventPushFn).not.toHaveBeenCalled();
    expect(gaSpy).not.toHaveBeenCalled();
    expect(gtagSpy).not.toHaveBeenCalled();
  });

  it('Should be ga eligible', async () => {
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGaEligible(deps)).toBe(true);
    deps.win.mockRestore();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        ga: () => {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGaEligible(deps)).toBe(true);
  });

  it('Should be ga ineligible without valid ga', async () => {
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        gtag: () => {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGaEligible(deps)).toBe(false);
    deps.win.mockRestore();
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(Object.assign({}, env.win));
    expect(GoogleAnalyticsEventListener.isGaEligible(deps)).toBe(false);
  });

  it('Should be gtag eligible', async () => {
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGtagEligible(deps)).toBe(true);
    deps.win.mockRestore();
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        gtag: () => {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGtagEligible(deps)).toBe(true);
  });

  it('Should be gtag ineligible without valid gtag', async () => {
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        ga: () => {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGtagEligible(deps)).toBe(false);
    deps.win.mockRestore();
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(Object.assign({}, env.win));
    expect(GoogleAnalyticsEventListener.isGtagEligible(deps)).toBe(false);
  });

  it('Should be gtm eligible', async () => {
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
        dataLayer: {
          push: () => {},
        },
      })
    );
    expect(GoogleAnalyticsEventListener.isGtmEligible(deps)).toBe(true);

    deps.win.mockRestore();
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        dataLayer: {
          push: () => {},
        },
      })
    );
    expect(GoogleAnalyticsEventListener.isGtmEligible(deps)).toBe(true);
  });

  it('Should be gtm ineligible without valid dataLayer', async () => {
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGtmEligible(deps)).toBe(false);

    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(
      Object.assign({}, env.win, {
        ga: () => {},
        gtag: () => {},
        dataLayer: {},
      })
    );
    expect(GoogleAnalyticsEventListener.isGtmEligible(deps)).toBe(false);

    deps.win.mockRestore();
    deps = new MockDeps();
    vi.spyOn(deps, 'win').mockReturnValue(Object.assign({}, env.win));
    expect(GoogleAnalyticsEventListener.isGtmEligible(deps)).toBe(false);
  });

  function expectEventLoggedToGa(gaEvent) {
    expect(gaSpy).toHaveBeenCalledTimes(1);
    expect(gaSpy).toHaveBeenCalledWith('send', 'event', gaEvent);
  }

  function expectEventLoggedToGtag(gaEvent) {
    expect(gtagSpy).toHaveBeenCalledTimes(1);
    expect(gtagSpy).toHaveBeenCalledWith('event', gaEvent.eventAction, {
      'event_category': gaEvent.eventCategory,
      'event_label': gaEvent.eventLabel,
      'non_interaction': gaEvent.nonInteraction,
    });
  }
});
