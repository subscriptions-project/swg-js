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

import {ActivityIframePort} from '../components/activities';
import {
  AnalyticsEvent,
  EventOriginator,
  EventParams,
  FinishedLoggingResponse,
} from '../proto/api_messages';
import {AnalyticsService} from './analytics-service';
import {ClientEventManager} from './client-event-manager';
import {ConfiguredRuntime} from './runtime';
import {PageConfig} from '../model/page-config';
import {StorageKeys} from '../utils/constants';
import {feUrl} from './services';
import {getStyle} from '../utils/style';
import {setExperimentsStringForTesting} from './experiments';
import {toDuration, toTimestamp} from '../utils/date-utils';

const URL = 'www.news.com';

describes.realWin('AnalyticsService', (env) => {
  let src;
  let activityPorts;
  let activityIframePort;
  let analyticsService;
  let pageConfig;
  let runtime;
  let eventManagerCallback;
  let pretendPortWorks;
  let loggedErrors;

  const productId = 'pub1:label1';
  const defEventType = AnalyticsEvent.IMPRESSION_PAYWALL;
  const event = {
    eventType: defEventType,
    eventOriginator: EventOriginator.SWG_CLIENT,
    isFromUserAction: null,
    additionalParameters: {},
  };

  const IFRAME_STYLES = {
    opacity: '0',
    position: 'absolute',
    top: '-10px',
    left: '-10px',
    height: '1px',
    width: '1px',
  };

  beforeEach(() => {
    setExperimentsStringForTesting('');

    // Work around `location.search` being non-configurable,
    // which means `vi.spyOn` can't stub it normally.
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Errors/Cant_redefine_property
    env.win = Object.assign({}, env.win, {
      location: {
        search: '?utm_source=scenic&utm_medium=email&utm_campaign=campaign',
      },
      addEventListener: () => {},
    });

    vi.spyOn(env.win.document, 'referrer', 'get').mockImplementation(
      () => 'https://scenic-2017.appspot.com/landing.html'
    );

    vi.spyOn(
      ClientEventManager.prototype,
      'registerEventListener'
    ).mockImplementation((callback) => (eventManagerCallback = callback));

    src = '/serviceiframe';
    pageConfig = new PageConfig(productId, true);
    runtime = new ConfiguredRuntime(env.win, pageConfig);
    const mockGetCreationTimestamp = vi.fn(() => {
      return 22222;
    });
    runtime.creationTimestamp = mockGetCreationTimestamp;
    activityPorts = runtime.activities();
    vi.spyOn(runtime.doc(), 'getRootNode').mockImplementation(() => {
      return {
        querySelector: () => {
          return {href: URL};
        },
      };
    });
    analyticsService = new AnalyticsService(runtime);
    activityIframePort = new ActivityIframePort(
      analyticsService.getElement(),
      feUrl(src),
      runtime
    );
    pretendPortWorks = true;
    vi.spyOn(activityPorts, 'openIframe').mockImplementation(() => {
      if (pretendPortWorks) {
        return Promise.resolve(activityIframePort);
      }
      return Promise.reject('Could not open iframe');
    });

    vi.spyOn(activityIframePort, 'whenReady').mockImplementation(() =>
      Promise.resolve(true)
    );

    vi.spyOn(console, 'log').mockImplementation((error) => {
      loggedErrors.push(error);
    });
    loggedErrors = [];
  });

  describe('Construction', () => {
    it('should be listening for events from events manager', () => {
      expect(eventManagerCallback).not.toBeNull();
    });

    it('constructs analyticsService', () => {
      const transactionId = analyticsService.getTransactionId();
      expect(transactionId).toMatch(/^.{8}-.{4}-.{4}-.{4}-.{12}\.swg$/g);

      const activityIframe = analyticsService.getElement();
      expect(activityIframe.nodeType).toBe(1);
      expect(activityIframe.nodeName).toBe('IFRAME');
      expect(activityIframe.getAttribute('title')).toBe(
        'Subscribe with Google Service'
      );
      for (const key in IFRAME_STYLES) {
        if (typeof IFRAME_STYLES[key] === 'string') {
          expect(getStyle(activityIframe, key)).toBe(IFRAME_STYLES[key]);
        }
      }
      const txId = 'tx-id-101';
      analyticsService.setTransactionId(txId);
      expect(analyticsService.getTransactionId()).toBe(txId);
      // Setting the same transaction ID again should not log a new tx event.
      const logSwgEventSpy = vi.spyOn(runtime.eventManager(), 'logSwgEvent');
      analyticsService.setTransactionId(txId);
      expect(logSwgEventSpy).not.toHaveBeenCalled();
      expect(analyticsService.getContext().getUrl()).toBe(URL);
      expect(analyticsService.getContext().getIsLockedContent()).toBe(true);
    });

    it('returns 0 load event start delay when timing diff is not positive', () => {
      vi.spyOn(analyticsService, 'getPerformanceEntryList_').mockReturnValue([
        {loadEventStart: 10, unloadEventEnd: 10},
      ]);
      expect(analyticsService.getLoadEventStartDelay_()).toBe(0);
    });

    it('should close', () => {
      const activityIframe = analyticsService.getElement();
      expect(activityIframe.parentNode).toBe(runtime.doc().getBody());
      analyticsService.close();
      expect(activityIframe.parentNode).toBeNull();
    });
  });

  describe('Communications', () => {
    let iframeCallback;
    let expectOpenIframe;

    beforeEach(() => {
      iframeCallback = null;
      vi.spyOn(activityIframePort, 'on').mockImplementation(
        (constructor, callback) => {
          if (constructor === FinishedLoggingResponse) {
            iframeCallback = callback;
          }
        }
      );
      expectOpenIframe = false;
    });
    afterEach(async () => {
      // Ensure that analytics service registers a callback to listen for when
      // logging is finished.
      expect(iframeCallback).not.toBeNull();
      if (expectOpenIframe) {
        expect(activityPorts.openIframe).toHaveBeenCalledTimes(1);
        const args = activityPorts.openIframe.mock.calls[0];
        expect(args[0].nodeName).toBe('IFRAME');
        expect(args[1]).toBe(feUrl(src));
        expect(args[2]).toBeNull();
        expect(args[3]).toBe(true);
      }
    });

    it('should call openIframe after client event', () => {
      analyticsService.setReadyForLogging();
      analyticsService.handleClientEvent_(event);
      expectOpenIframe = true;
      return activityIframePort.whenReady();
    });

    it('should call openIframe with swg user token url param if in storage', () => {
      analyticsService.setReadyForLogging();
      vi.spyOn(runtime.storage(), 'get').mockImplementation((key) =>
        key === StorageKeys.USER_TOKEN
          ? Promise.resolve('swgUserToken')
          : Promise.resolve(null)
      );
      analyticsService.start();
      expectOpenIframe = true;
      return activityIframePort.whenReady();
    });

    it('should not call openIframe until ready for logging', () => {
      analyticsService.handleClientEvent_(event);
      expect(iframeCallback).toBeNull();
      analyticsService.setReadyForLogging();
      expectOpenIframe = true;
      return activityIframePort.whenReady();
    });

    it('should send message on port and openIframe called only once', async () => {
      analyticsService.setReadyForLogging();

      // This ensures nothing gets sent to the server.
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});

      // This triggers an event.
      eventManagerCallback({
        eventType: AnalyticsEvent.UNKNOWN,
        eventOriginator: EventOriginator.UNKNOWN_CLIENT,
        isFromUserAction: null,
        additionalParameters: null,
      });

      // These wait for analytics server to be ready to send data.
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      await activityIframePort.whenReady();

      // These ensure the right event was communicated.
      expectOpenIframe = true;
      const /* {?AnalyticsRequest} */ request1 =
          activityIframePort.execute.mock.calls[0][0];
      expect(request1.getEvent()).toBe(AnalyticsEvent.UNKNOWN);
      expect(request1.getMeta().getEventOriginator()).toBe(
        EventOriginator.UNKNOWN_CLIENT
      );
      expect(request1.getMeta().getIsFromUserAction()).toBe(false);
      expect(request1.getMeta().getConfigurationId()).toBeNull();
      // This sends another event and waits for it to be sent
      eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: true,
        additionalParameters: {droppedData: true},
        configurationId: 'configurationId',
      });
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;

      // This ensures communications were successful
      const /* {?AnalyticsRequest} */ request2 =
          activityIframePort.execute.mock.calls[1][0];
      expect(request2).not.toBeNull();
      const meta = request2.getMeta();
      expect(request2.getEvent()).toBe(AnalyticsEvent.IMPRESSION_PAYWALL);
      expect(meta.getEventOriginator()).toBe(EventOriginator.SWG_CLIENT);
      expect(meta.getIsFromUserAction()).toBe(true);
      expect(meta.getConfigurationId()).toBe('configurationId');

      // It should have a working logging promise
      const p = analyticsService.getLoggingPromise();

      // It should be waiting for 2 logging responses
      expect(p).not.toBe(Promise.resolve());
      const loggingResponse = new FinishedLoggingResponse();
      loggingResponse.setComplete(true);
      // Simulate 1 logging response
      iframeCallback(loggingResponse);

      // It should still be waiting for 1
      expect(analyticsService.getLoggingPromise()).not.toBe(Promise.resolve());
      iframeCallback(loggingResponse);

      // Ensure it is done waiting
      await p;
      await analyticsService.getLoggingPromise();
      expect(loggedErrors.length).toBe(0);
    });
  });

  describe('Promise to log', () => {
    let iframeCallback;

    beforeEach(() => {
      // This ensure nothing gets sent to the server.
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});
      analyticsService.setReadyForLogging();

      iframeCallback = null;
      vi.spyOn(activityIframePort, 'on').mockImplementation(
        (constructor, callback) => {
          if (constructor === FinishedLoggingResponse) {
            iframeCallback = callback;
          }
        }
      );
    });

    it('should not wait forever when port is broken', async () => {
      pretendPortWorks = false;
      // This sends another event and waits for it to be sent
      eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: true,
        additionalParameters: null,
      });
      await analyticsService.getLoggingPromise();
      expect(loggedErrors.length).toBe(1);
      expect(analyticsService.loggingBroken_).toBe(true);
    });

    it('should not wait forever when things seem functional', async () => {
      vi.useFakeTimers();
      // This sends another event and waits for it to be sent
      eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: true,
        additionalParameters: null,
      });
      // Tests will not automatically inform analytics service when they are
      // done logging the way a real setup would (no inner iframe for tests).
      // So waiting should trigger a timeout error and resolve the promise.
      const loggingPromise = analyticsService.getLoggingPromise();
      await vi.advanceTimersByTimeAsync(500);
      await loggingPromise;
      expect(loggedErrors.length).toBe(1);
    });

    it('should report error with log', async () => {
      const err = 'Fake error';
      eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: true,
        additionalParameters: null,
      });
      const loggingResponse = new FinishedLoggingResponse();
      loggingResponse.setComplete(false);
      loggingResponse.setError(err);
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      const p = analyticsService.getLoggingPromise();
      iframeCallback(loggingResponse);
      await p;
      expect(loggedErrors.length).toBe(1);
      expect(loggedErrors[0]).toBe('Error when logging: ' + err);
    });

    it('Should work without waiting for the promise', async () => {
      // This sends another event and waits for it to be sent
      eventManagerCallback({
        eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
        eventOriginator: EventOriginator.SWG_CLIENT,
        isFromUserAction: true,
        additionalParameters: {droppedData: true},
      });
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      const loggingResponse = new FinishedLoggingResponse();
      loggingResponse.setComplete(true);
      // Simulate 1 logging response that occurs before anyone calls
      // getLoggingPromise
      iframeCallback(loggingResponse);
      expect(analyticsService.unfinishedLogs_).toBe(0);
      const val = await analyticsService.getLoggingPromise();
      expect(val).toBe(true);
    });

    it('reduces timeout after successful event', async () => {
      vi.spyOn(self, 'setTimeout').mockImplementation(() => {});

      async function fireEvent() {
        eventManagerCallback({
          eventType: AnalyticsEvent.IMPRESSION_PAYWALL,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {droppedData: true},
        });
        await analyticsService.lastAction;
        const loggingPromise = analyticsService.getLoggingPromise();
        const loggingResponse = new FinishedLoggingResponse();
        loggingResponse.setComplete(true);
        iframeCallback(loggingResponse);
        await loggingPromise;
      }

      // Fire first event.
      await fireEvent();
      expect(self.setTimeout).toHaveBeenCalledWith(expect.anything(), 500);
      self.setTimeout.mockClear();

      // Fire second event.
      await fireEvent();
      expect(self.setTimeout).toHaveBeenCalledWith(expect.anything(), 200);
    });
  });

  it('should not log the subscription state change event', () => {
    analyticsService.lastAction = null;
    event.eventType = AnalyticsEvent.EVENT_SUBSCRIPTION_STATE;
    eventManagerCallback(event);
    expect(analyticsService.lastAction).toBeNull();
    event.eventType = defEventType;
  });

  describe('Context, experiments & labels', () => {
    beforeEach(() => {
      analyticsService.setReadyForLogging();
    });

    it('should create correct context for logging', async () => {
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});
      analyticsService.setReadyToPay(true);
      analyticsService.setSku('basic');
      analyticsService.addLabels(['label']);
      eventManagerCallback(event);

      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request).not.toBeNull();
      expect(request.getEvent()).toEqual(defEventType);
      const context = request.getContext();
      expect(context).not.toBeNull();
      expect(context.getUtmMedium()).toBe('email');
      expect(context.getUtmSource()).toBe('scenic');
      expect(context.getUtmCampaign()).toBe('campaign');
      expect(context.getSku()).toBe('basic');
      expect(context.getUrl()).toBe(URL);
      expect(context.getIsLockedContent()).toBe(true);
      expect(context.getReadyToPay()).toBe(true);
      expect(context.getTransactionId()).toMatch(
        /^.{8}-.{4}-.{4}-.{4}-.{12}\.swg$/g
      );
      expect(context.getReferringOrigin()).toBe(
        'https://scenic-2017.appspot.com'
      );
      expect(context.getUrlFromMarkup()).toBe(URL);
      expect(analyticsService.getSku()).toBe('basic');
      const labels = context.getLabelList();
      expect(labels.length).toBe(1);
      expect(labels[0]).toBe('label');
    });

    it('should set client timestamp in context', async () => {
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});

      event.timestamp = 12345;

      eventManagerCallback(event);

      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request).not.toBeNull();
      expect(request.getContext().getClientTimestamp()).toEqual(
        toTimestamp(12345)
      );
    });

    it('should set runtime creation timestamp in context', async () => {
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});

      eventManagerCallback(event);

      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request).not.toBeNull();
      expect(request.getContext().getRuntimeCreationTimestamp()).toEqual(
        toTimestamp(22222)
      );
    });

    it('should set load event start delay in context', async () => {
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});

      const mockGetLoadEventStartDelay = vi.fn(() => {
        return 33333;
      });
      const temp = analyticsService.getLoadEventStartDelay_;
      analyticsService.getLoadEventStartDelay_ = mockGetLoadEventStartDelay;

      eventManagerCallback(event);

      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request).not.toBeNull();
      expect(request.getContext().getLoadEventStartDelay()).toEqual(
        toDuration(33333)
      );
      analyticsService.getLoadEventStartDelay_ = temp;
    });

    it('should not set load event start delay in context when missing', async () => {
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});

      const mockGetPerformanceEntryList = vi.fn(() => {
        return [];
      });
      analyticsService.getPerformanceEntryList_ = mockGetPerformanceEntryList;

      eventManagerCallback(event);

      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request).not.toBeNull();
      expect(!request.getContext().getLoadEventStartDelay());
    });

    it('should set context for empty experiments', async () => {
      setExperimentsStringForTesting('');
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});
      eventManagerCallback(event);
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request).not.toBeNull();
      expect(request.getContext().getLabelList()).toEqual([]);
    });

    it('should set context for non-empty experiments', async () => {
      setExperimentsStringForTesting('experiment-A,experiment-B');
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});
      await activityIframePort.whenReady();
      eventManagerCallback(event);
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request).not.toBeNull();
      expect(request.getContext().getLabelList()).toEqual([
        'experiment-A',
        'experiment-B',
      ]);
    });

    it('should add additional labels to experiments', async () => {
      analyticsService.addLabels(['L1', 'L2']);
      setExperimentsStringForTesting('E1,E2');
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});
      eventManagerCallback(event);
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      const /** {?AnalyticsRequest} */ request1 =
          activityIframePort.execute.mock.calls[0][0];
      expect(request1.getContext().getLabelList()).toEqual([
        'L1',
        'L2',
        'E1',
        'E2',
      ]);

      analyticsService.addLabels(['L3', 'L4']);
      eventManagerCallback(event);
      expect(analyticsService.lastAction).not.toBeNull();
      await analyticsService.lastAction;
      const /** {?AnalyticsRequest} */ request2 =
          activityIframePort.execute.mock.calls[1][0];
      expect(request2.getContext().getLabelList()).toEqual([
        'L1',
        'L2',
        'E1',
        'E2',
        'L3',
        'L4',
      ]);
    });

    it('should dedupe duplicate labels', () => {
      analyticsService.addLabels(['L1', 'L2', 'L1', 'L2']);
      expect(analyticsService.context_.getLabelList()).toEqual(['L1', 'L2']);
      analyticsService.addLabels(['L1', 'L2', 'L3']);
      expect(analyticsService.context_.getLabelList()).toEqual([
        'L1',
        'L2',
        'L3',
      ]);
    });

    it('can remove labels', () => {
      analyticsService.addLabels(['L1', 'L2']);
      expect(analyticsService.context_.getLabelList()).toEqual(['L1', 'L2']);

      analyticsService.removeLabels([]);
      expect(analyticsService.context_.getLabelList()).toEqual(['L1', 'L2']);

      analyticsService.removeLabels(['L2', 'L2', 'L3']);
      expect(analyticsService.context_.getLabelList()).toEqual(['L1']);
    });

    it('should respect custom URLs', async () => {
      vi.spyOn(activityIframePort, 'execute').mockImplementation(() => {});
      analyticsService.setUrl('diffUrl');
      eventManagerCallback(event);
      await analyticsService.lastAction;
      await activityIframePort.whenReady();
      expect(activityIframePort.execute).toHaveBeenCalledTimes(1);
      const /* {?AnalyticsRequest} */ request =
          activityIframePort.execute.mock.calls[0][0];
      expect(request.getContext().getUrl()).toBe('diffUrl');
    });

    it('should restrict context URL to HTTP(S) origin and omit urlFromMarkup and utm params when deps.isPublisher() is true', () => {
      const publisherRuntime = new ConfiguredRuntime(env.win, pageConfig, {
        isPublisher: true,
      });
      vi.spyOn(publisherRuntime.doc(), 'getRootNode').mockImplementation(
        () => ({
          querySelector: () => ({
            href: 'https://www.example.com/news/article-123?utm_source=x#top',
          }),
        })
      );

      const publisherAnalytics = new AnalyticsService(publisherRuntime);
      const context = publisherAnalytics.getContext();

      expect(context.getUrl()).toBe('https://www.example.com');
      expect(context.getUrlFromMarkup()).toBeNull();
      expect(context.getUtmSource()).toBeNull();
      expect(context.getUtmMedium()).toBeNull();
      expect(context.getUtmCampaign()).toBeNull();
      publisherAnalytics.close();
    });

    it('should omit context URL cleanly when deps.isPublisher() is true and canonical URL has no HTTP(S) origin', () => {
      const publisherRuntime = new ConfiguredRuntime(env.win, pageConfig, {
        isPublisher: true,
      });
      vi.spyOn(publisherRuntime.doc(), 'getRootNode').mockImplementation(
        () => ({
          querySelector: () => ({href: 'about:blank'}),
        })
      );

      const publisherAnalytics = new AnalyticsService(publisherRuntime);
      const context = publisherAnalytics.getContext();

      expect(context.getUrl()).toBeNull();
      expect(context.getUrlFromMarkup()).toBeNull();
      expect(context.getUtmSource()).toBeNull();
      expect(context.getUtmMedium()).toBeNull();
      expect(context.getUtmCampaign()).toBeNull();
      publisherAnalytics.close();
    });
  });

  describe('Publisher Events', () => {
    beforeEach(() => {
      analyticsService.setReadyForLogging();
    });

    /**
     * Ensure that analytics service is only logging events from the passed
     * originator if shouldLog is true.
     * @param {!EventOriginator} originator
     * @param {boolean} shouldLog
     */
    const testOriginator = (originator, shouldLog) => {
      const prevOriginator = event.eventOriginator;
      analyticsService.lastAction = null;
      event.eventOriginator = originator;
      eventManagerCallback(event);
      const didLog = analyticsService.lastAction !== null;
      expect(shouldLog).toBe(didLog);
      event.eventOriginator = prevOriginator;
    };

    it('should never log showcase events', () => {
      testOriginator(EventOriginator.SHOWCASE_CLIENT, false);
    });

    it('should not log publisher events by default', () => {
      testOriginator(EventOriginator.SWG_CLIENT, true);
      testOriginator(EventOriginator.SWG_SERVER, true);
      testOriginator(EventOriginator.PROPENSITY_CLIENT, false);
      testOriginator(EventOriginator.PUBLISHER_CLIENT, false);
    });

    it('should log publisher events if configured', () => {
      runtime.configure({enableSwgAnalytics: true});
      testOriginator(EventOriginator.SWG_CLIENT, true);
      testOriginator(EventOriginator.PROPENSITY_CLIENT, true);
      testOriginator(EventOriginator.PUBLISHER_CLIENT, true);

      // Should still not log showcase events
      testOriginator(EventOriginator.SHOWCASE_CLIENT, false);
    });
  });

  describe('EventParams', () => {
    it('should ignore additionalParameters', () => {
      const logRequest = analyticsService.createLogRequest_(event);
      expect(logRequest.setParams()).toBeUndefined();
    });

    it('should process EventParams', () => {
      event.additionalParameters = new EventParams();
      const logRequest = analyticsService.createLogRequest_(event);
      expect(logRequest.getParams()).toBeInstanceOf(EventParams);
      event.additionalParameters = {};
    });
  });
});
