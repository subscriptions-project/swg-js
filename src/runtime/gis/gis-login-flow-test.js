/**
 * Copyright 2026 The Subscribe with Google Authors. All Rights Reserved.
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

import {ActivityIframeView} from '../../ui/activity-iframe-view';
import {ActivityPorts} from '../../components/activities';
import {
  AnalyticsEvent,
  CtaMode,
  ElementCoordinates,
  GisMode as GisModeProto,
  GisSignIn,
  LoginButtonCoordinates,
} from '../../proto/api_messages';
import {GisLoginFlow} from './gis-login-flow';
import {getStyle} from '../../utils/style';

describes.realWin('GisLoginFlow', (env) => {
  let doc;
  let win;
  let activityIframeView;
  let gisLoginFlow;
  let messageMap;
  let message;
  let cancelAnimationFrameSpy;
  let onResizeCallback;
  let eventManagerMock;
  let gisInteropManagerMock;
  let depsMock;

  beforeEach(() => {
    const coordinates = new ElementCoordinates();

    coordinates.setId('1');
    coordinates.setLeft(10);
    coordinates.setTop(10);
    coordinates.setWidth(100);
    coordinates.setHeight(30);

    message = new LoginButtonCoordinates();
    message.setLoginButtonCoordinatesList([coordinates]);

    messageMap = {};

    win = env.win;
    vi.spyOn(win, 'addEventListener');
    vi.spyOn(win, 'removeEventListener');
    vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      cb();
      return 1;
    });
    cancelAnimationFrameSpy = vi.spyOn(win, 'cancelAnimationFrame');
    vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
    vi.spyOn(win, 'setTimeout').mockImplementation((...args) =>
      window.setTimeout(...args)
    );
    vi.spyOn(win, 'clearTimeout').mockImplementation((...args) =>
      window.clearTimeout(...args)
    );
    win.google = {
      accounts: {
        id: {
          prompt: vi.fn(),
          initialize: (config) => {
            config.callback({credential: 'fakeIdToken'});
          },
          renderButton: vi.fn(),
        },
      },
    };

    doc = {
      getWin: () => win,
      getRootNode: () => win.document,
      getBody: () => win.document.body,
      getHead: () => win.document.head,
    };

    const el = win.document.createElement('iframe');
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
      width: 500,
      height: 500,
      left: 0,
      top: 0,
      right: 500,
      bottom: 500,
    });

    activityIframeView = new ActivityIframeView(
      win,
      new ActivityPorts({
        win: () => win,
      }),
      'https://example.com/src',
      {},
      'en'
    );
    vi.spyOn(activityIframeView, 'getElement').mockReturnValue(el);
    vi.spyOn(activityIframeView, 'execute').mockReturnValue(Promise.resolve());
    vi.spyOn(activityIframeView, 'on').mockImplementation((ctor, cb) => {
      const messageType = new ctor();
      const messageLabel = messageType.label();
      messageMap[messageLabel] = cb;
    });
    vi.spyOn(activityIframeView, 'onResize').mockImplementation((cb) => {
      onResizeCallback = cb;
    });

    eventManagerMock = {
      logEvent: vi.fn(),
      logSwgEvent: vi.fn(),
    };

    gisInteropManagerMock = {
      setCompleteLoginCallback: vi.fn(),
      setRegwallClickPending: vi.fn(),
    };

    depsMock = {
      doc: () => doc,
      eventManager: () => eventManagerMock,
      gisInteropManager: () => gisInteropManagerMock,
    };

    gisLoginFlow = new GisLoginFlow(depsMock, activityIframeView);
  });

  afterEach(() => {
    gisLoginFlow?.dispose();
    delete self.google;
  });

  describe('GisModeOverlay', () => {
    it('registers completeLogin callback on construction and cleans up on dispose', () => {
      expect(
        gisInteropManagerMock.setCompleteLoginCallback
      ).toHaveBeenCalledWith(expect.any(Function));

      gisLoginFlow.dispose();
      expect(
        gisInteropManagerMock.setCompleteLoginCallback
      ).toHaveBeenCalledWith(null);
    });

    it('listens for resize events from both window and activityIframeView', () => {
      expect(win.addEventListener).toHaveBeenCalledWith(
        'resize',
        expect.any(Function)
      );
      expect(activityIframeView.onResize).toHaveBeenCalled();

      // Verify callback triggers a frame request
      onResizeCallback();
      expect(win.requestAnimationFrame).toHaveBeenCalled();
    });

    it('creates an overlay bounds on message and styles it appropriately', () => {
      win.innerWidth = 1000;
      win.innerHeight = 1000;

      messageMap[message.label()](message);

      const overlays = win.document.body.querySelectorAll('div');
      expect(overlays.length).toBe(1);
      // iframe is 500x500. Inner window is 1000x1000.
      // offsetLeft = (1000 - 500) / 2 + 10 = 250 + 10 = 260
      // offsetTop = 1000 - (500 - 10) = 1000 - 490 = 510
      expect(getStyle(overlays[0], 'left')).toBe('260px');
      expect(getStyle(overlays[0], 'top')).toBe('510px');
      expect(getStyle(overlays[0], 'width')).toBe('100px');
      expect(getStyle(overlays[0], 'height')).toBe('30px');
      expect(getStyle(overlays[0], 'overflow')).toBe('hidden');
      expect(getStyle(overlays[0], 'pointer-events')).toBe('auto');

      expect(win.google.accounts.id.renderButton).toHaveBeenCalledWith(
        overlays[0],
        {
          'type': 'standard',
          'theme': 'outline',
          'text': 'continue_with',
          'logo_alignment': 'left',
          'width': 190,
          'click_listener': expect.any(Function),
        }
      );
    });

    it('sets pointer-events to none when coordinate is disabled', () => {
      const disabledCoords = new ElementCoordinates();
      disabledCoords.setId('1');
      disabledCoords.setLeft(10);
      disabledCoords.setTop(10);
      disabledCoords.setWidth(100);
      disabledCoords.setHeight(30);
      disabledCoords.setDisabled(true);

      const disabledMessage = new LoginButtonCoordinates();
      disabledMessage.setLoginButtonCoordinatesList([disabledCoords]);

      messageMap[disabledMessage.label()](disabledMessage);

      const overlays = win.document.body.querySelectorAll('div');
      expect(overlays.length).toBe(1);
      expect(getStyle(overlays[0], 'pointer-events')).toBe('none');
    });

    it('updates pointer-events from none to auto when coordinate is re-enabled', () => {
      const disabledCoords = new ElementCoordinates();
      disabledCoords.setId('1');
      disabledCoords.setLeft(10);
      disabledCoords.setTop(10);
      disabledCoords.setWidth(100);
      disabledCoords.setHeight(30);
      disabledCoords.setDisabled(true);

      const disabledMessage = new LoginButtonCoordinates();
      disabledMessage.setLoginButtonCoordinatesList([disabledCoords]);
      messageMap[disabledMessage.label()](disabledMessage);

      const overlays = win.document.body.querySelectorAll('div');
      expect(overlays.length).toBe(1);
      expect(getStyle(overlays[0], 'pointer-events')).toBe('none');

      const enabledCoords = new ElementCoordinates();
      enabledCoords.setId('1');
      enabledCoords.setLeft(10);
      enabledCoords.setTop(10);
      enabledCoords.setWidth(100);
      enabledCoords.setHeight(30);
      enabledCoords.setDisabled(false);

      const enabledMessage = new LoginButtonCoordinates();
      enabledMessage.setLoginButtonCoordinatesList([enabledCoords]);
      messageMap[enabledMessage.label()](enabledMessage);

      expect(getStyle(overlays[0], 'pointer-events')).toBe('auto');
    });

    it('ignores invalid coordinate payload', () => {
      const invalidMessage = new LoginButtonCoordinates();
      invalidMessage.setLoginButtonCoordinatesList([new ElementCoordinates()]);

      messageMap[invalidMessage.label()](invalidMessage);

      const overlays = win.document.body.querySelectorAll('div');
      expect(overlays.length).toBe(0);
    });

    it('logs event and marks click pending when renderButton click_listener is invoked', async () => {
      messageMap[message.label()](message);

      const renderButtonArgs =
        win.google.accounts.id.renderButton.mock.calls[0];
      const clickListener = renderButtonArgs[1].click_listener;

      gisInteropManagerMock.setCompleteLoginCallback.mockClear();
      clickListener();

      expect(activityIframeView.execute).not.toHaveBeenCalled();
      expect(
        gisInteropManagerMock.setCompleteLoginCallback
      ).toHaveBeenCalledWith(expect.any(Function));
      expect(gisInteropManagerMock.setRegwallClickPending).toHaveBeenCalledWith(
        true
      );

      expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_REGWALL_OPT_IN_BUTTON_CLICK,
        true,
        expect.toSatisfy((eventParams) => {
          return (
            eventParams.getGisMode() === GisModeProto.GIS_MODE_OVERLAY &&
            eventParams.getCtaMode() === CtaMode.CTA_MODE_POPUP
          );
        }),
        undefined,
        undefined
      );
    });

    it('positions overlay relative to iframe bounding rect and scroll offset for inline CTA', () => {
      gisLoginFlow.dispose();
      const el = activityIframeView.getElement();
      el.getBoundingClientRect.mockReturnValue({
        width: 500,
        height: 400,
        left: 80,
        top: 300,
        right: 580,
        bottom: 700,
      });
      win.scrollX = 20;
      win.scrollY = 150;
      activityIframeView.onResize.mockClear();

      gisLoginFlow = new GisLoginFlow(
        depsMock,
        activityIframeView,
        'inline-config-id',
        CtaMode.CTA_MODE_INLINE
      );

      expect(activityIframeView.onResize).not.toHaveBeenCalled();

      messageMap[message.label()](message);

      const overlays = win.document.body.querySelectorAll('div');
      expect(overlays.length).toBe(1);
      // offsetLeft = 80 + 20 + 10 = 110
      // offsetTop = 300 + 150 + 10 = 460
      expect(getStyle(overlays[0], 'left')).toBe('110px');
      expect(getStyle(overlays[0], 'top')).toBe('460px');

      const renderButtonArgs =
        win.google.accounts.id.renderButton.mock.calls.at(-1);
      const clickListener = renderButtonArgs[1].click_listener;
      clickListener();

      expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_REGWALL_OPT_IN_BUTTON_CLICK,
        true,
        expect.toSatisfy((eventParams) => {
          return (
            eventParams.getGisMode() === GisModeProto.GIS_MODE_OVERLAY &&
            eventParams.getCtaMode() === CtaMode.CTA_MODE_INLINE
          );
        }),
        undefined,
        'inline-config-id'
      );
    });

    it('handles completeLogin callback successfully', async () => {
      const callback =
        gisInteropManagerMock.setCompleteLoginCallback.mock.calls[0][0];
      const result = await callback('test-token');

      expect(result).toBe(true);
      expect(activityIframeView.execute).toHaveBeenCalledWith(
        expect.toSatisfy(
          (msg) =>
            msg instanceof GisSignIn && msg.getSwgUserToken() === 'test-token'
        )
      );
    });

    it('handles completeLogin callback failure and logs error with configurationId', async () => {
      gisLoginFlow.dispose();
      gisLoginFlow = new GisLoginFlow(
        depsMock,
        activityIframeView,
        'config123'
      );
      activityIframeView.execute.mockRejectedValue(new Error('Execute error'));
      const callback =
        gisInteropManagerMock.setCompleteLoginCallback.mock.calls.at(-1)[0];
      const result = await callback('test-token');

      expect(result).toBe(false);
      expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_GIS_LOGIN_ERROR,
        false,
        null,
        undefined,
        'config123'
      );
    });

    describe('renderButton retries', () => {
      let gisInitialized;

      function createMessage(ids) {
        const msg = new LoginButtonCoordinates();
        msg.setLoginButtonCoordinatesList(
          ids.map((id) => {
            const coords = new ElementCoordinates();
            coords.setId(id);
            coords.setLeft(10);
            coords.setTop(10);
            coords.setWidth(100);
            coords.setHeight(30);
            return coords;
          })
        );
        return msg;
      }

      beforeEach(() => {
        gisInitialized = false;
        vi.spyOn(win, 'setTimeout');
        // Mimics GIS: renderButton is a no-op until initialize() is called,
        // after which it renders a child into the parent.
        win.google.accounts.id.renderButton = vi.fn((parent) => {
          if (gisInitialized) {
            parent.textContent = '';
            parent.appendChild(win.document.createElement('div'));
          }
        });
      });

      it('renders the button once and does not retry when GIS is initialized', () => {
        gisInitialized = true;

        messageMap[message.label()](message);

        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(1);
        expect(win.setTimeout).not.toHaveBeenCalled();
      });

      it('renders the button after the overlay is attached and styled', () => {
        win.google.accounts.id.renderButton = vi.fn((parent) => {
          expect(parent.parentNode).toBe(win.document.body);
          expect(getStyle(parent, 'width')).toBe('100px');
          expect(getStyle(parent, 'height')).toBe('30px');
        });

        messageMap[message.label()](message);

        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(1);
      });

      it('retries with exponential backoff until GIS is initialized and then stops', () => {
        messageMap[message.label()](message);
        const overlay = win.document.body.querySelector('div');
        expect(overlay.firstElementChild).toBeNull();
        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(1);
        expect(win.setTimeout).toHaveBeenCalledTimes(1);
        expect(win.setTimeout).toHaveBeenCalledWith(expect.any(Function), 250);

        vi.advanceTimersByTime(249);
        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(1);
        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(2);
        expect(win.setTimeout.mock.calls.at(-1)[1]).toBe(500);

        gisInitialized = true;
        vi.advanceTimersByTime(500);

        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(3);
        expect(win.google.accounts.id.renderButton.mock.calls.at(-1)[0]).toBe(
          overlay
        );
        expect(overlay.firstElementChild).not.toBeNull();
        expect(win.setTimeout).toHaveBeenCalledTimes(2);
      });

      it('caps the backoff delay and stops after the maximum number of retries', () => {
        messageMap[message.label()](message);

        vi.advanceTimersByTime(60000);

        expect(win.setTimeout.mock.calls.map((call) => call[1])).toEqual([
          250, 500, 1000, 2000, 4000, 8000, 8000, 8000,
        ]);
        // 1 initial attempt + 8 retries.
        expect(win.google.accounts.id.renderButton.mock.calls.length).toBe(9);
      });

      it('retries renderButton on later coordinate updates while the overlay is empty', () => {
        messageMap[message.label()](message);
        const overlay = win.document.body.querySelector('div');
        expect(overlay.firstElementChild).toBeNull();

        gisInitialized = true;
        messageMap[message.label()](message);

        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(2);
        expect(overlay.firstElementChild).not.toBeNull();

        // Once rendered, further updates do not re-render the button.
        messageMap[message.label()](message);
        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(2);
      });

      it('retries renderButton on resize while the overlay is empty', () => {
        messageMap[message.label()](message);
        const overlay = win.document.body.querySelector('div');

        gisInitialized = true;
        onResizeCallback();

        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(2);
        expect(overlay.firstElementChild).not.toBeNull();
      });

      it('keeps polling for an empty overlay without re-rendering a rendered one', () => {
        gisInitialized = true;
        messageMap[message.label()](createMessage(['1']));
        const overlay1 = win.document.body.querySelector('div');
        expect(overlay1.firstElementChild).not.toBeNull();

        gisInitialized = false;
        messageMap[message.label()](createMessage(['1', '2']));
        const overlay2 = win.document.body.querySelectorAll(':scope > div')[1];
        expect(overlay2.firstElementChild).toBeNull();

        vi.advanceTimersByTime(250);
        gisInitialized = true;
        vi.advanceTimersByTime(500);

        expect(overlay2.firstElementChild).not.toBeNull();
        const renderedParents =
          win.google.accounts.id.renderButton.mock.calls.map((call) => call[0]);
        expect(renderedParents.filter((el) => el === overlay1).length).toBe(1);
        expect(renderedParents.filter((el) => el === overlay2).length).toBe(3);
      });

      it('cancels a pending retry on dispose', () => {
        messageMap[message.label()](message);
        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(1);

        gisLoginFlow.dispose();
        gisLoginFlow = null;
        vi.advanceTimersByTime(60000);

        expect(win.google.accounts.id.renderButton).toHaveBeenCalledTimes(1);
      });

      it('does not schedule another poll while one is pending', () => {
        messageMap[message.label()](message);
        messageMap[message.label()](message);

        expect(win.setTimeout).toHaveBeenCalledTimes(1);
      });
    });

    it('ignores coordinate and resize callbacks after dispose', () => {
      messageMap[message.label()](message);
      expect(win.document.body.querySelectorAll('div').length).toBe(1);
      gisLoginFlow.dispose();
      expect(win.document.body.querySelectorAll('div').length).toBe(0);
      win.google.accounts.id.renderButton.mockClear();
      win.requestAnimationFrame.mockClear();

      const newIdCoordinates = new ElementCoordinates();
      newIdCoordinates.setId('2');
      newIdCoordinates.setLeft(10);
      newIdCoordinates.setTop(10);
      newIdCoordinates.setWidth(100);
      newIdCoordinates.setHeight(30);
      const lateMessage = new LoginButtonCoordinates();
      lateMessage.setLoginButtonCoordinatesList([
        message.getLoginButtonCoordinatesList()[0],
        newIdCoordinates,
      ]);

      expect(() => messageMap[message.label()](lateMessage)).not.toThrow();
      expect(() => onResizeCallback()).not.toThrow();
      vi.advanceTimersByTime(60000);

      expect(win.document.body.querySelectorAll('div').length).toBe(0);
      expect(win.requestAnimationFrame).not.toHaveBeenCalled();
      expect(win.google.accounts.id.renderButton).not.toHaveBeenCalled();
      gisLoginFlow = null;
    });

    it('uses fixed positioning with viewport coordinates for popup CTA on a scrolled page', () => {
      win.innerWidth = 1000;
      win.innerHeight = 1000;
      win.scrollX = 40;
      win.scrollY = 2000;

      messageMap[message.label()](message);

      const overlays = win.document.body.querySelectorAll('div');
      expect(overlays.length).toBe(1);
      expect(getStyle(overlays[0], 'position')).toBe('fixed');
      // Viewport-relative, independent of scroll offsets.
      // offsetLeft = (1000 - 500) / 2 + 10 = 260
      // offsetTop = 1000 - (500 - 10) = 510
      expect(getStyle(overlays[0], 'left')).toBe('260px');
      expect(getStyle(overlays[0], 'top')).toBe('510px');
    });

    it('uses absolute positioning for inline CTA', () => {
      gisLoginFlow.dispose();
      gisLoginFlow = new GisLoginFlow(
        depsMock,
        activityIframeView,
        /* configurationId= */ undefined,
        CtaMode.CTA_MODE_INLINE
      );

      messageMap[message.label()](message);

      const overlays = win.document.body.querySelectorAll('div');
      expect(overlays.length).toBe(1);
      expect(getStyle(overlays[0], 'position')).toBe('absolute');
    });

    it('cancels existing requestAnimationFrame on scheduleUpdate', () => {
      messageMap[message.label()](message);
      expect(cancelAnimationFrameSpy).not.toHaveBeenCalled();

      messageMap[message.label()](message);
      expect(cancelAnimationFrameSpy).toHaveBeenCalled();
    });
  });
});
