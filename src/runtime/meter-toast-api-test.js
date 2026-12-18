/**
 * Copyright 2020 The Subscribe with Google Authors. All Rights Reserved.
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
  ToastCloseRequest,
  ViewSubscriptionsResponse,
} from '../proto/api_messages';
import {AnalyticsEvent} from '../proto/api_messages';
import {ClientEventManager} from './client-event-manager';
import {ConfiguredRuntime} from './runtime';
import {
  IFRAME_BOX_SHADOW,
  MINIMIZED_IFRAME_SIZE,
  MeterToastApi,
} from './meter-toast-api';
import {MeterClientTypes} from '../api/metering';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {getStyle} from '../utils/style';
import {tick} from '../../test/tick';

const AUTO_PINGBACK_TIMEOUT = 10000;
const TOAST_CLOSE_REQUEST = new ToastCloseRequest();
TOAST_CLOSE_REQUEST.setClose(true);

describes.realWin('MeterToastApi', (env) => {
  let win;
  let runtime;
  let openIframeSpy;
  let triggerFlowStartedSpy;
  let logSwgEventSpy;
  let pageConfig;
  let messageMap;
  let meterToastApi;
  let port;
  let onConsumeCallbackFake;
  let mediaQueryChangedCallback;
  let isMobile;
  const productId = 'pub1:label1';
  let clientOptions;

  beforeEach(() => {
    win = env.win;
    vi.spyOn(win, 'matchMedia').mockReturnValue({
      'matches': true,
      'addListener': (callback) => {
        mediaQueryChangedCallback = callback;
      },
    });
    messageMap = {};
    pageConfig = new PageConfig(productId);
    clientOptions = {};
    runtime = new ConfiguredRuntime(
      win,
      pageConfig,
      /* integr */ undefined,
      /* config */ undefined,
      clientOptions
    );
    triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const eventManager = new ClientEventManager(Promise.resolve());
    logSwgEventSpy = vi
      .spyOn(eventManager, 'logSwgEvent')
      .mockImplementation(() => {});
    vi.spyOn(runtime, 'eventManager').mockImplementation(() => eventManager);
    meterToastApi = new MeterToastApi(runtime);
    isMobile = true;
    vi.spyOn(meterToastApi, 'isMobile_').mockReturnValue(isMobile);
    onConsumeCallbackFake = vi.fn();
    meterToastApi.setOnConsumeCallback(onConsumeCallbackFake);
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    vi.spyOn(port, 'on').mockImplementation((ctor, callback) => {
      const messageType = new ctor();
      const messageLabel = messageType.label();
      messageMap[messageLabel] = callback;
    });
    openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});
    vi.spyOn(self.console, 'error').mockImplementation(() => {});
  });

  it('should start the flow correctly without native subscribe or offers flow request', async () => {
    const iframeArgs = meterToastApi.activityPorts_.addDefaultArguments({
      isClosable: true,
      hasSubscriptionCallback: runtime
        .callbacks()
        .hasSubscribeRequestCallback(),
    });
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
      iframeArgs
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_METER_TOAST
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_OFFERED_METER
    );
    const errorMessage =
      '[swg.js]: `setOnNativeSubscribeRequest` has not been ' +
      'set before starting the metering flow, so users will not be able to ' +
      'subscribe from the metering dialog directly. Please call ' +
      '`setOnNativeSubscribeRequest` with a subscription flow callback before ' +
      'starting metering.';
    expect(self.console.warn).toHaveBeenCalledWith(errorMessage);
  });

  it('should start the flow correctly with native subscribe request', async () => {
    runtime.callbacks().setOnSubscribeRequest(() => {});
    const iframeArgs = meterToastApi.activityPorts_.addDefaultArguments({
      isClosable: true,
      hasSubscriptionCallback: runtime
        .callbacks()
        .hasSubscribeRequestCallback(),
    });
    meterToastApi = new MeterToastApi(runtime);
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
      iframeArgs
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_METER_TOAST
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_OFFERED_METER
    );
  });

  it('should start the flow correctly with offers flow request', async () => {
    runtime.callbacks().setOnOffersFlowRequest(() => {});
    const iframeArgs = meterToastApi.activityPorts_.addDefaultArguments({
      isClosable: true,
      hasSubscriptionCallback: runtime
        .callbacks()
        .hasSubscribeRequestCallback(),
    });
    meterToastApi = new MeterToastApi(runtime);
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
      iframeArgs
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_METER_TOAST
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_OFFERED_METER
    );
  });

  [
    {userAttribute: 'anonymous_user', meterType: 'UNKNOWN'},
    {userAttribute: 'known_user', meterType: 'KNOWN'},
  ].forEach(({userAttribute, meterType}) => {
    it(`should start the flow correctly with METERED_BY_GOOGLE client type with client user attribute ${userAttribute}`, async () => {
      const meterToastApiWithParams = new MeterToastApi(runtime, {
        meterClientType: MeterClientTypes.METERED_BY_GOOGLE,
        meterClientUserAttribute: userAttribute,
      });
      const iframeArgs = meterToastApi.activityPorts_.addDefaultArguments({
        isClosable: true,
        hasSubscriptionCallback: runtime
          .callbacks()
          .hasSubscribeRequestCallback(),
        meterType,
      });
      await meterToastApiWithParams.start();
      expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
        'https://news.google.com/swg/ui/v1/meteriframe?_=_&origin=about%3Asrcdoc',
        iframeArgs
      );
    });
  });

  it('should activate native subscribe request', async () => {
    const nativeStub = vi
      .spyOn(runtime.callbacks(), 'triggerSubscribeRequest')
      .mockImplementation(() => {});
    await meterToastApi.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    // Native message.
    const viewSubscriptionsResponse = new ViewSubscriptionsResponse();
    viewSubscriptionsResponse.setNative(true);
    const messageCallback = messageMap[viewSubscriptionsResponse.label()];
    messageCallback(viewSubscriptionsResponse);
    expect(nativeStub).toHaveBeenCalledTimes(1);
    expect(nativeStub).toHaveBeenCalledWith();
    // event listeners should be removed.
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await win.dispatchEvent(new Event('click'));
    expect(messageStub).not.toHaveBeenCalled();
    expect(onConsumeCallbackFake).not.toHaveBeenCalled();
  });

  it('should activate offers flow request', async () => {
    const callbackStub = vi
      .spyOn(runtime.callbacks(), 'triggerOffersFlowRequest')
      .mockImplementation(() => {});
    await meterToastApi.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const viewSubscriptionsResponse = new ViewSubscriptionsResponse();
    viewSubscriptionsResponse.setNative(false);
    const messageCallback = messageMap[viewSubscriptionsResponse.label()];
    messageCallback(viewSubscriptionsResponse);
    expect(callbackStub).toHaveBeenCalledTimes(1);
    expect(callbackStub).toHaveBeenCalledWith();
    // event listeners should be removed.
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await win.dispatchEvent(new Event('click'));
    expect(messageStub).not.toHaveBeenCalled();
    expect(onConsumeCallbackFake).not.toHaveBeenCalled();
  });

  it('should close iframe on click', async () => {
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const $body = win.document.body;
    expect($body.style.overflow).toBe('hidden');
    logSwgEventSpy.mockClear();
    await win.dispatchEvent(new Event('click'));
    // next three should have no effect
    await win.dispatchEvent(new Event('touchstart'));
    await win.dispatchEvent(new Event('mousedown'));
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_METER_TOAST_CLOSED_BY_ARTICLE_INTERACTION,
      true
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(TOAST_CLOSE_REQUEST);
    expect(onConsumeCallbackFake).toHaveBeenCalledTimes(1);
  });

  it('should close iframe on click without an onConsumeCallback set', async () => {
    meterToastApi = new MeterToastApi(runtime);
    vi.spyOn(meterToastApi, 'isMobile_').mockReturnValue(true);
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    await win.dispatchEvent(new Event('click'));
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(TOAST_CLOSE_REQUEST);
  });

  it('handles cancellation without an onConsumeCallback set', async () => {
    meterToastApi = new MeterToastApi(runtime);
    vi.spyOn(meterToastApi, 'isMobile_').mockReturnValue(true);
    port.acceptResult = () =>
      Promise.reject(new DOMException('abort', 'AbortError'));
    await meterToastApi.start();
    await tick(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
  });

  it('handles removeCloseEventListener safely on desktop before start', () => {
    meterToastApi.isMobile_.mockReturnValue(false);
    expect(() => meterToastApi.removeCloseEventListener()).not.toThrow();
  });

  it('skips mobile shadow and desktop loading width when media queries do not match', async () => {
    vi.spyOn(win, 'matchMedia').mockReturnValue({
      matches: false,
      addListener: () => {},
    });
    await meterToastApi.start();
    const dialogEl = runtime.dialogManager().getDialog().getElement();
    const loadingEl = runtime
      .dialogManager()
      .getDialog()
      .getLoadingView()
      .getElement();
    expect(getStyle(dialogEl, 'box-shadow')).not.toBe(IFRAME_BOX_SHADOW);
    expect(getStyle(loadingEl, 'width')).not.toBe(MINIMIZED_IFRAME_SIZE);
  });

  it('should not close iframe on scroll events on mobile', async () => {
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const $body = win.document.body;
    expect($body.style.overflow).toBe('hidden');
    logSwgEventSpy.mockClear();
    await win.dispatchEvent(new Event('scroll'));
    expect(logSwgEventSpy).not.toHaveBeenCalled();
    expect(messageStub).not.toHaveBeenCalled();
    expect(onConsumeCallbackFake).not.toHaveBeenCalled();
  });

  it('should close iframe on long scroll events on desktop', async () => {
    win.scrollY = 0;
    meterToastApi.isMobile_.mockRestore();
    vi.spyOn(meterToastApi, 'isMobile_').mockReturnValue(false);
    vi.spyOn(win, 'setTimeout').mockImplementation((callback, ms) => {
      if (ms != AUTO_PINGBACK_TIMEOUT) {
        callback();
      }
      return 5;
    });
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const $body = win.document.body;
    expect($body.style.overflow).toBe('');
    logSwgEventSpy.mockClear();
    await win.dispatchEvent(new Event('scroll'));
    expect(onConsumeCallbackFake).not.toHaveBeenCalled();
    win.pageYOffset = 10;
    await win.dispatchEvent(new Event('scroll'));
    expect(onConsumeCallbackFake).not.toHaveBeenCalled();
    win.pageYOffset = 500;
    await win.dispatchEvent(new Event('scroll'));
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_METER_TOAST_CLOSED_BY_ARTICLE_INTERACTION,
      true
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(TOAST_CLOSE_REQUEST);
    expect(onConsumeCallbackFake).toHaveBeenCalledTimes(1);
  });

  it('should call onConsume if port is rejected.', async () => {
    meterToastApi.isMobile_.mockRestore();
    port.acceptResult = () => Promise.reject(new Error('rejected'));
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    await tick(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(messageStub).not.toHaveBeenCalled();
    expect(onConsumeCallbackFake).toHaveBeenCalledTimes(1);
    expect(self.console.error).toHaveBeenCalledWith(
      '[swg.js]: Error occurred during meter toast handling: Error: rejected'
    );
  });

  it('should not throw on AbortError.', async () => {
    meterToastApi.isMobile_.mockRestore();
    port.acceptResult = () =>
      Promise.reject(new DOMException('abort', 'AbortError'));
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    await tick(1);
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(messageStub).not.toHaveBeenCalled();
    expect(onConsumeCallbackFake).toHaveBeenCalledTimes(1);
    expect(self.console.error).not.toHaveBeenCalled();
  });

  it('should close iframe on touchstart', async () => {
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const $body = win.document.body;
    expect($body.style.overflow).toBe('hidden');
    const toastCloseRequest = new ToastCloseRequest();
    toastCloseRequest.setClose(true);
    logSwgEventSpy.mockClear();
    await win.dispatchEvent(new Event('touchstart'));
    // next three should have no effect
    await win.dispatchEvent(new Event('scroll'));
    await win.dispatchEvent(new Event('click'));
    await win.dispatchEvent(new Event('mousedown'));
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_METER_TOAST_CLOSED_BY_ARTICLE_INTERACTION,
      true
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(toastCloseRequest);
    expect(onConsumeCallbackFake).toHaveBeenCalledTimes(1);
  });

  it('should close iframe on mousedown', async () => {
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});

    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const $body = win.document.body;
    expect($body.style.overflow).toBe('hidden');
    const toastCloseRequest = new ToastCloseRequest();
    toastCloseRequest.setClose(true);
    logSwgEventSpy.mockClear();
    await win.dispatchEvent(new Event('mousedown'));
    // next three should have no effect
    await win.dispatchEvent(new Event('scroll'));
    await win.dispatchEvent(new Event('touchstart'));
    await win.dispatchEvent(new Event('click'));
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_METER_TOAST_CLOSED_BY_ARTICLE_INTERACTION,
      true
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(toastCloseRequest);
    expect(onConsumeCallbackFake).toHaveBeenCalledTimes(1);
  });

  it('removeCloseEventListener should remove all event listeners', async () => {
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.start();
    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    meterToastApi.removeCloseEventListener();
    await win.dispatchEvent(new Event('click'));
    await win.dispatchEvent(new Event('scroll'));
    await win.dispatchEvent(new Event('touchstart'));
    await win.dispatchEvent(new Event('mousedown'));
    expect(messageStub).not.toHaveBeenCalled();
    const $body = win.document.body;
    expect($body.style.overflow).toBe('visible');
  });

  it('should update desktop UI for loading screen', async () => {
    const iframeArgs = meterToastApi.activityPorts_.addDefaultArguments({
      isClosable: true,
      hasSubscriptionCallback: runtime
        .callbacks()
        .hasSubscribeRequestCallback(),
    });
    await meterToastApi.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
      iframeArgs
    );

    const element = runtime
      .dialogManager()
      .getDialog()
      .getLoadingView()
      .getElement();
    expect(getStyle(element, 'width')).toBe(MINIMIZED_IFRAME_SIZE);
    expect(getStyle(element, 'margin')).toBe('auto');
  });

  it('should update box shadow for iframe on mobile', async () => {
    const iframeArgs = meterToastApi.activityPorts_.addDefaultArguments({
      isClosable: true,
      hasSubscriptionCallback: runtime
        .callbacks()
        .hasSubscribeRequestCallback(),
    });
    await meterToastApi.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
      iframeArgs
    );
    const element = runtime.dialogManager().getDialog().getElement();
    expect(getStyle(element, 'box-shadow')).toBe(IFRAME_BOX_SHADOW);
  });

  it('changes box-shadow when media query match changes', async () => {
    const iframeArgs = meterToastApi.activityPorts_.addDefaultArguments({
      isClosable: true,
      hasSubscriptionCallback: runtime
        .callbacks()
        .hasSubscribeRequestCallback(),
    });
    await meterToastApi.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
      iframeArgs
    );

    // Initially has box shadow.
    const element = runtime.dialogManager().getDialog().getElement();
    expect(getStyle(element, 'box-shadow')).toBe(IFRAME_BOX_SHADOW);

    // Loses box shadow if match is false.
    mediaQueryChangedCallback({matches: false});
    expect(getStyle(element, 'box-shadow')).toBe('');

    // Regains box shadow if match is true.
    mediaQueryChangedCallback({matches: true});
    expect(getStyle(element, 'box-shadow')).toBe(IFRAME_BOX_SHADOW);
  });

  [
    {
      description:
        'should open the iframe without locale set if no language or forceLangInIframes set in clientConfig',
      expectedPath:
        'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
    },
    {
      description:
        'should open the iframe without locale set if no language but forceLangInIframes enabled in clientConfig',
      forceLangInIframes: true,
      expectedPath:
        'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
    },
    {
      description:
        'should open the iframe without locale set if language set but forceLangInIframes disabled in clientConfig',
      lang: 'pt-BR',
      expectedPath:
        'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc',
    },
    {
      description:
        'should open the iframe with locale set if language set and forceLangInIframes enabled in clientConfig',
      lang: 'pt-BR',
      forceLangInIframes: true,
      expectedPath:
        'https://news.google.com/swg/ui/v1/metertoastiframe?_=_&origin=about%3Asrcdoc&hl=pt-BR',
    },
  ].forEach(({description, lang, forceLangInIframes, expectedPath}) => {
    it(description, async () => {
      clientOptions.lang = lang;
      clientOptions.forceLangInIframes = forceLangInIframes;
      const meterToast = new MeterToastApi(runtime);
      const iframeArgs = meterToast.activityPorts_.addDefaultArguments({
        isClosable: true,
        hasSubscriptionCallback: runtime
          .callbacks()
          .hasSubscribeRequestCallback(),
      });

      await meterToast.start();
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
        expectedPath,
        iframeArgs
      );
    });
  });

  it('isMobile_ works as expected', async () => {
    let window = {
      navigator: {
        userAgent: 'Inception 1.4 (iPhone; iPhone OS 4.3.1; en_US)',
      },
      addEventListener: () => {},
    };
    let run = new ConfiguredRuntime(Object.assign({}, win, window), pageConfig);
    meterToastApi = new MeterToastApi(run);
    expect(meterToastApi.isMobile_()).toBe(true);

    window = {
      navigator: {
        userAgent:
          'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:15.0) Gecko/20100101 Firefox/15.0.1',
      },
      addEventListener: () => {},
    };
    run = new ConfiguredRuntime(Object.assign({}, win, window), pageConfig);
    meterToastApi = new MeterToastApi(run);
    expect(meterToastApi.isMobile_()).toBe(false);
  });

  it('should trigger login flow for a subscriber', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});

    await meterToastApi.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    const messageCallback = messageMap['AlreadySubscribedResponse'];
    messageCallback(response);

    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: false,
    });
  });

  it('ignores AlreadySubscribedResponse when subscriberOrMember is false', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});

    await meterToastApi.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(false);
    messageMap['AlreadySubscribedResponse'](response);

    expect(loginStub).not.toHaveBeenCalled();
  });

  it('should send an empty EntitlementsResponse to show the no entitlement found toast on Activity iFrame view', async () => {
    await meterToastApi.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    await meterToastApi.showNoEntitlementFoundToast();

    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(new EntitlementsResponse());
  });
});
