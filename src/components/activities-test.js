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
  ActivityIframePort,
  ActivityPopupPort,
  ActivityPorts,
} from './activities';
import {
  ActivityResult,
  ActivityIframePort as WebActivityIframePort,
  ActivityPort as WebActivityPort,
  ActivityPorts as WebActivityPorts,
} from 'web-activities/activity-ports';
import {
  AnalyticsEvent,
  AnalyticsEventMeta,
  AnalyticsRequest,
} from '../proto/api_messages';
import {AnalyticsService} from '../runtime/analytics-service';
import {ClientEventManager} from '../runtime/client-event-manager';
import {Dialog} from '../components/dialog';
import {GlobalDoc} from '../model/doc';
import {PageConfig} from '../model/page-config';
import {tick} from '../../test/tick';

const publicationId = 'PUB_ID';
const TOKEN = 'abc';
const CONFIGURATION_ID = 'CONFIGURATION_ID';

describes.realWin('Activity Components', (env) => {
  let win, iframe, url, dialog, doc, deps, pageConfig, analytics, activityPorts;
  let eventManager;

  beforeEach(() => {
    url = 'https://www.google.com/';
    win = env.win;
    doc = new GlobalDoc(win);
    dialog = new Dialog(new GlobalDoc(win), {height: '100px'});
    iframe = dialog.getElement();
    doc.getBody().appendChild(iframe);
    eventManager = new ClientEventManager(Promise.resolve());

    pageConfig = new PageConfig(publicationId, false);
    deps = {
      win: () => win,
      pageConfig: () => pageConfig,
      doc: () => doc,
      eventManager: () => eventManager,
      storage: () => ({get: () => Promise.resolve(TOKEN)}),
      creationTimestamp: () => 0,
    };
    activityPorts = new ActivityPorts(deps);
    deps['activities'] = () => activityPorts;
    analytics = new AnalyticsService(deps);
    deps['analytics'] = () => analytics;
  });

  afterEach(() => {});

  describe('ActivityPorts', () => {
    describe('default arguments', () => {
      let expectedDefaults;

      beforeEach(() => {
        expectedDefaults = {
          'analyticsContext': analytics.getContext().toArray(),
          'publicationId': pageConfig.getPublicationId(),
          'productId': pageConfig.getProductId(),
          '_client': 'SwG 0.0.0',
          'supportsEventManager': true,
        };
      });

      it('should accept no arguments', () => {
        expect(activityPorts.addDefaultArguments()).toEqual(expectedDefaults);
      });

      it('should fill in an empty object', () => {
        expect(activityPorts.addDefaultArguments({})).toEqual(expectedDefaults);
      });

      it('should add to an existing object', () => {
        const newArgs = {
          aVal: 1,
        };
        const expectedObject = Object.assign({}, expectedDefaults, newArgs);

        expect(activityPorts.addDefaultArguments(newArgs)).toEqual(
          expectedObject
        );
      });

      it('should not override passed values', () => {
        const newArgs = {
          productId: 55555555,
        };
        const expectedObject = Object.assign({}, expectedDefaults, newArgs);

        expect(activityPorts.addDefaultArguments(newArgs)).toEqual(
          expectedObject
        );
      });

      it('should include isPublisherRuntime when deps.isPublisher returns true', () => {
        deps['isPublisher'] = () => true;
        const expectedObject = Object.assign({}, expectedDefaults, {
          isPublisherRuntime: true,
        });

        expect(activityPorts.addDefaultArguments()).toEqual(expectedObject);
      });

      it('should not add them to open', () => {
        let passedArgs = null;
        vi.spyOn(activityPorts.activityPorts_, 'open').mockImplementation(
          (_requestId, _url, _target, args) => {
            passedArgs = args;
          }
        );
        activityPorts.open('', '', '');

        expect(passedArgs).toBeUndefined();
      });

      it('should add them to open', () => {
        let passedArgs;
        vi.spyOn(activityPorts.activityPorts_, 'open').mockImplementation(
          (_requestId, _url, _target, args) => {
            passedArgs = args;
          }
        );
        activityPorts.open('', '', '', null, {}, true);

        expect(passedArgs).toEqual(expectedDefaults);
      });

      it('should not add them to openIframe', async () => {
        // The best test I could come up with was just to ensure it passed the
        // arguments to addDefaultArguments and used the result.
        let receivedArgs = null;
        const sentArgs = {
          a: 1,
        };
        vi.spyOn(activityPorts, 'openActivityIframePort_').mockImplementation(
          (_iframe, _url, args) => {
            receivedArgs = args;
            return args;
          }
        );

        await activityPorts.openIframe(iframe, url, sentArgs);

        expect(receivedArgs).toEqual(sentArgs);
      });

      it('should add them to openIframe', async () => {
        // The best test I could come up with was just to ensure it passed the
        // arguments to addDefaultArguments and used the result.
        let receivedArgs;
        const sentArgs = {
          a: 1,
        };
        vi.spyOn(activityPorts, 'openActivityIframePort_').mockImplementation(
          (_iframe, _url, args) => {
            receivedArgs = args;
            return args;
          }
        );
        await activityPorts.openIframe(iframe, url, sentArgs, true);

        expect(receivedArgs).toEqual(
          activityPorts.addDefaultArguments(sentArgs)
        );
      });
    });

    describe('function delegation', () => {
      it('should delegate openIframe to ActivityIframePort', async () => {
        vi.spyOn(ActivityIframePort.prototype, 'connect').mockImplementation(
          () => Promise.resolve()
        );
        const port = await activityPorts.openIframe(iframe, url);

        expect(port instanceof ActivityIframePort).toBe(true);
      });

      it('should delegate open', () => {
        vi.spyOn(WebActivityPorts.prototype, 'open').mockImplementation(() => {
          return {targetWin: null};
        });
        const opener = activityPorts.open(
          'some_request_id',
          '/someUrl',
          '_top',
          {}
        );

        expect(opener.targetWin).toBeNull();
      });

      it('must delegate onResult', async () => {
        let result;
        const resultHandler = async (portDef) => {
          result = await portDef.acceptResult();
        };
        let cb;
        let requestId;
        vi.spyOn(WebActivityPorts.prototype, 'onResult').mockImplementation(
          (reqId, handler) => {
            requestId = reqId;
            cb = handler;
          }
        );
        activityPorts.onResult('result', resultHandler);
        const activityPort = new WebActivityPort();
        activityPort.acceptResult = () => {
          const result = new ActivityResult();
          result.data = 'test';
          return Promise.resolve(result);
        };
        await cb(activityPort);

        expect(requestId).toBe('result');
        expect(result.data).toBe('test');
      });

      it('must delegate onRedirectError', () => {
        let actualHandler;
        vi.spyOn(
          WebActivityPorts.prototype,
          'onRedirectError'
        ).mockImplementation((handler) => {
          actualHandler = handler;
        });

        const expectedHandler = vi.fn();
        activityPorts.onRedirectError(expectedHandler);

        expect(actualHandler).toBe(expectedHandler);
      });

      it('makes original activity ports available', () => {
        const original = activityPorts.getOriginalWebActivityPorts();
        expect(original).toBeInstanceOf(WebActivityPorts);
      });
    });

    describe('openPopupWithMessaging', () => {
      it('invokes activityPorts.openWithMessaging and returns ActivityPopupPort', async () => {
        const dummyPort = {
          onMessage: () => {},
        };
        const openWithMessagingStub = vi
          .spyOn(WebActivityPorts.prototype, 'openWithMessaging')
          .mockReturnValue(Promise.resolve(dummyPort));

        const result = await activityPorts.openPopupWithMessaging(
          'some_id',
          '/someUrl',
          '_blank',
          {foo: 'bar'},
          {width: 100}
        );

        expect(openWithMessagingStub).toHaveBeenCalledTimes(1);
        expect(openWithMessagingStub).toHaveBeenCalledWith(
          'some_id',
          '/someUrl',
          '_blank',
          {foo: 'bar'},
          {width: 100}
        );
        expect(result instanceof ActivityPopupPort).toBe(true);
      });

      it('injects default arguments if requested', async () => {
        const dummyPort = {
          onMessage: () => {},
        };
        vi.spyOn(
          WebActivityPorts.prototype,
          'openWithMessaging'
        ).mockReturnValue(Promise.resolve(dummyPort));
        const addDefaultArgsStub = vi
          .spyOn(activityPorts, 'addDefaultArguments')
          .mockReturnValue({injected: true});

        await activityPorts.openPopupWithMessaging(
          'id',
          '/url',
          '_blank',
          {},
          null,
          true
        );

        expect(addDefaultArgsStub).toHaveBeenCalledTimes(1);
        expect(
          WebActivityPorts.prototype.openWithMessaging
        ).toHaveBeenCalledWith('id', '/url', '_blank', {injected: true}, null);
      });
    });

    describe('openIframe', () => {
      it('adds sut and publicationId', async () => {
        const openActivityIframePortSpy = vi
          .spyOn(activityPorts, 'openActivityIframePort_')
          .mockImplementation(() => {});
        await activityPorts.openIframe(iframe, url, {});
        expect(openActivityIframePortSpy).toHaveBeenCalledTimes(1);
        expect(openActivityIframePortSpy).toHaveBeenCalledWith(
          iframe,
          `${url}?sut=${TOKEN}&publicationId=${publicationId}`,
          {}
        );
      });

      it('does not add sut if it does not exist', async () => {
        deps.storage = () => ({get: () => Promise.resolve(null)});
        const openActivityIframePortSpy = vi
          .spyOn(activityPorts, 'openActivityIframePort_')
          .mockImplementation(() => {});
        await activityPorts.openIframe(iframe, url, {});
        expect(openActivityIframePortSpy).toHaveBeenCalledTimes(1);
        expect(openActivityIframePortSpy).toHaveBeenCalledWith(
          iframe,
          `${url}?publicationId=${publicationId}`,
          {}
        );
      });

      it('does not add publicationId if it does not exist', async () => {
        deps.pageConfig = () => new PageConfig('', false);
        const openActivityIframePortSpy = vi
          .spyOn(activityPorts, 'openActivityIframePort_')
          .mockImplementation(() => {});
        await activityPorts.openIframe(iframe, url, {});
        expect(openActivityIframePortSpy).toHaveBeenCalledTimes(1);
        expect(openActivityIframePortSpy).toHaveBeenCalledWith(
          iframe,
          `${url}?sut=${TOKEN}`,
          {}
        );
      });

      it('does not replace or duplicate already existing sut', async () => {
        const openActivityIframePortSpy = vi
          .spyOn(activityPorts, 'openActivityIframePort_')
          .mockImplementation(() => {});
        await activityPorts.openIframe(iframe, `${url}?sut=Original`, {});
        expect(openActivityIframePortSpy).toHaveBeenCalledTimes(1);
        expect(openActivityIframePortSpy).toHaveBeenCalledWith(
          iframe,
          `${url}?sut=Original&publicationId=${publicationId}`,
          {}
        );
      });

      it('does not replace or duplicate already existing publicationId', async () => {
        const openActivityIframePortSpy = vi
          .spyOn(activityPorts, 'openActivityIframePort_')
          .mockImplementation(() => {});
        await activityPorts.openIframe(
          iframe,
          `${url}?publicationId=Original`,
          {}
        );
        expect(openActivityIframePortSpy).toHaveBeenCalledTimes(1);
        expect(openActivityIframePortSpy).toHaveBeenCalledWith(
          iframe,
          `${url}?publicationId=Original&sut=${TOKEN}`,
          {}
        );
      });
    });
  });

  describe('ActivityPopupPort', () => {
    let activityPopupPort;
    let popupPortMock;
    let handler;
    let analyticsRequest;
    let serializedRequest;

    beforeEach(() => {
      handler = null;
      popupPortMock = {
        onMessage: (cb) => {
          handler = cb;
        },
        message: vi.fn(),
        acceptResult: vi.fn().mockReturnValue('accept!'),
      };

      analyticsRequest = new AnalyticsRequest();
      analyticsRequest.setEvent(AnalyticsEvent.UNKNOWN);
      const meta = new AnalyticsEventMeta();
      meta.setConfigurationId(CONFIGURATION_ID);
      analyticsRequest.setMeta(meta);
      serializedRequest = analyticsRequest.toArray();

      vi.spyOn(popupPortMock, 'onMessage');

      activityPopupPort = new ActivityPopupPort(popupPortMock, deps);
    });

    it('attaches message listener on construct', () => {
      expect(popupPortMock.onMessage).toHaveBeenCalledTimes(1);
      expect(handler).not.toBeNull();
    });

    it('safely ignores payloads lacking a RESPONSE wrapper', () => {
      expect(() => {
        handler(undefined);
      }).not.toThrow();

      expect(() => {
        handler({payload: 'unknown'});
      }).not.toThrow();
    });

    it('throws if registering invalid listener types', () => {
      expect(() => {
        activityPopupPort.on(null, () => {});
      }).toThrow(/Invalid data type/);
    });

    it('throws if attempting duplicate callback registration', () => {
      // Constructor automatically populates AnalyticsRequest, so asking for it again triggers the duplicate block
      expect(() => {
        activityPopupPort.on(AnalyticsRequest, () => {});
      }).toThrow(/duplicate callback for AnalyticsRequest/);
    });

    it('delegates acceptResult', () => {
      const result = activityPopupPort.acceptResult();
      expect(popupPortMock.acceptResult).toHaveBeenCalledTimes(1);
      expect(result).toBe('accept!');
    });

    it('delegates execute via message', () => {
      activityPopupPort.execute(analyticsRequest);
      expect(popupPortMock.message).toHaveBeenCalledWith({
        'REQUEST': serializedRequest,
      });
    });

    it('auto registers logging and handles AnalyticsRequest onMessage', async () => {
      let event = null;
      let configurationId = null;
      vi.spyOn(deps.eventManager(), 'logEvent').mockImplementation(
        (clientEvent) => {
          event = clientEvent.eventType;
          configurationId = clientEvent.configurationId;
        }
      );

      // trigger the handler directly
      handler({
        'RESPONSE': serializedRequest,
      });

      expect(event).toBe(AnalyticsEvent.UNKNOWN);
      expect(configurationId).toBe(CONFIGURATION_ID);
    });

    it('ignores RESPONSE messages with no registered callback', () => {
      expect(() => {
        handler({'RESPONSE': ['UnregisteredMessage']});
      }).not.toThrow();
    });

    it('does not auto register AnalyticsRequest when eventManager is absent', () => {
      const noEventDeps = {
        ...deps,
        eventManager: () => null,
      };
      const port = new ActivityPopupPort(popupPortMock, noEventDeps);
      expect(() => port.on(AnalyticsRequest, () => {})).not.toThrow();
    });
  });

  describe('ActivityIframePort', () => {
    let activityIframePort;
    let connected;
    let handler;
    let analyticsRequest;
    let serializedRequest;

    beforeEach(() => {
      handler = null;
      connected = false;
      vi.spyOn(WebActivityIframePort.prototype, 'connect').mockImplementation(
        () => {
          connected = true;
          return Promise.resolve();
        }
      );
      vi.spyOn(WebActivityIframePort.prototype, 'onMessage').mockImplementation(
        (args) => {
          handler = args;
        }
      );

      analyticsRequest = new AnalyticsRequest();
      analyticsRequest.setEvent(AnalyticsEvent.UNKNOWN);
      const meta = new AnalyticsEventMeta();
      meta.setConfigurationId(CONFIGURATION_ID);
      analyticsRequest.setMeta(meta);
      serializedRequest = analyticsRequest.toArray();
      activityIframePort = new ActivityIframePort(iframe, url, deps);
    });

    it('must delegate connect, disconnect and ready', async () => {
      let ready = false;
      vi.spyOn(
        WebActivityIframePort.prototype,
        'disconnect'
      ).mockImplementation(() => {
        connected = false;
      });
      vi.spyOn(WebActivityIframePort.prototype, 'whenReady').mockImplementation(
        () => {
          ready = true;
          return Promise.resolve();
        }
      );
      await activityIframePort.connect();
      expect(connected).toBe(true);

      await activityIframePort.whenReady();
      expect(ready).toBe(true);

      activityIframePort.disconnect();
      expect(connected).toBe(false);
    });

    it('should delegate getMode and attach callback to connect', async () => {
      const value = 'Hi!';
      vi.spyOn(WebActivityIframePort.prototype, 'getMode').mockReturnValue(
        value
      );
      expect(activityIframePort.getMode()).toBe(value);

      expect(handler).toBeNull();
      await activityIframePort.connect();
      expect(handler).not.toBeNull();
    });

    it('delegates acceptResult', async () => {
      const value = 'Hi!';
      vi.spyOn(WebActivityIframePort.prototype, 'acceptResult').mockReturnValue(
        value
      );
      expect(activityIframePort.acceptResult()).toBe(value);
    });

    it('should handle resize request and delegate resized', () => {
      let resized = false;
      vi.spyOn(WebActivityIframePort.prototype, 'resized').mockImplementation(
        () => {
          resized = true;
        }
      );
      activityIframePort.resized();
      expect(resized).toBe(true);

      let handler = null;
      vi.spyOn(
        WebActivityIframePort.prototype,
        'onResizeRequest'
      ).mockImplementation((arg) => {
        handler = arg;
      });
      let num;

      expect(handler).toBeNull();
      activityIframePort.onResizeRequest((n) => {
        num = n;
      });
      expect(handler).not.toBeNull();

      handler(1);
      expect(num).toBe(1);
    });

    it('should allow registering callback after connect', async () => {
      expect(handler).toBeNull();
      await activityIframePort.connect();
      expect(handler).not.toBeNull();

      handler({'sku': 'daily'});
      await tick();
      handler({'sku': 'daily'});
    });

    it('should test new messaging APIs and auto register logging', async () => {
      let payload;
      let event = null;
      let configurationId = null;
      vi.spyOn(WebActivityIframePort.prototype, 'message').mockImplementation(
        (args) => {
          payload = args;
        }
      );
      vi.spyOn(deps.eventManager(), 'logEvent').mockImplementation(
        (clientEvent) => {
          event = clientEvent.eventType;
          configurationId = clientEvent.configurationId;
        }
      );
      activityIframePort.execute(analyticsRequest);
      expect(payload).toEqual({'REQUEST': serializedRequest});

      expect(handler).toBeNull();
      await activityIframePort.connect();
      expect(handler).not.toBeNull();

      handler({'RESPONSE': serializedRequest});
      expect(event).toBe(AnalyticsEvent.UNKNOWN);
      expect(configurationId).toBe(CONFIGURATION_ID);
    });

    it('should support on APIs and register logging', async () => {
      expect(handler).toBeNull();
      await activityIframePort.connect();
      expect(handler).not.toBeNull();

      let event;
      let configurationId = null;
      vi.spyOn(deps.eventManager(), 'logEvent').mockImplementation(
        (clientEvent) => {
          event = clientEvent.eventType;
          configurationId = clientEvent.configurationId;
        }
      );
      handler({'RESPONSE': serializedRequest});
      expect(event).toBe(AnalyticsEvent.UNKNOWN);
      expect(configurationId).toBe(CONFIGURATION_ID);
    });

    it('should complain about multiple listeners', async () => {
      await activityIframePort.connect();
      expect(() => activityIframePort.on(AnalyticsRequest, () => {})).toThrow(
        /Invalid type or duplicate callback for /
      );
    });

    it('should complain about bad request types', async () => {
      class fakeMe {}
      expect(() => activityIframePort.on(fakeMe, () => {})).toThrow(
        /Invalid data type/
      );
    });

    it('ignores RESPONSE messages with no registered callback', async () => {
      await activityIframePort.connect();
      expect(() => {
        handler({'RESPONSE': ['UnregisteredMessage']});
      }).not.toThrow();
    });

    it('does not auto register AnalyticsRequest when eventManager is absent', async () => {
      const noEventDeps = {
        ...deps,
        eventManager: () => null,
      };
      const port = new ActivityIframePort(iframe, url, noEventDeps);
      await port.connect();
      expect(() => port.on(AnalyticsRequest, () => {})).not.toThrow();
    });
  });
});
