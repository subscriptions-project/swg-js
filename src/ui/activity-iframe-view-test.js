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

import {ActivityIframePort, ActivityPorts} from '../components/activities';
import {ActivityIframeView} from './activity-iframe-view';
import {ActivityResult} from 'web-activities/activity-ports';
import {Dialog} from '../components/dialog';
import {GlobalDoc} from '../model/doc';
import {SkuSelectedResponse} from '../proto/api_messages';
import {setExperimentsStringForTesting} from '../runtime/experiments';

describes.realWin('ActivityIframeView', (env) => {
  let win;
  let src;
  let activityPorts;
  let activityIframePort;
  let activityIframeView;
  let dialog;
  let deps;
  let onResizeRequestCallback;

  const activityArgs = {
    'publicationId': 'pub1',
    'requestId': 'request1-complete',
    'returnUrl': 'https://pub.com/complete',
  };

  beforeEach(() => {
    win = env.win;
    src = 'https://news.google.com/offersiframe';
    dialog = new Dialog(new GlobalDoc(win), /* titleLang */ 'en', {
      height: '100px',
    });
    deps = {
      win: () => win,
    };
    activityPorts = new ActivityPorts(deps);
    activityIframePort = new ActivityIframePort(
      dialog.getElement(),
      src,
      activityPorts
    );

    vi.spyOn(activityIframePort, 'whenReady').mockImplementation(() =>
      Promise.resolve(true)
    );

    vi.spyOn(activityPorts, 'openIframe').mockImplementation(() =>
      Promise.resolve(activityIframePort)
    );

    vi.spyOn(activityIframePort, 'onResizeRequest').mockImplementation(
      (callback) => {
        onResizeRequestCallback = callback;
        return true;
      }
    );

    activityIframeView = new ActivityIframeView(
      win,
      activityPorts,
      src,
      activityArgs,
      /* titleLang */ 'en'
    );
  });

  afterEach(() => {
    setExperimentsStringForTesting('');
  });

  describe('ActivityIframeView', () => {
    it('should have activityIframeView constructed', () => {
      const activityIframe = activityIframeView.getElement();
      expect(activityIframe.nodeType).toBe(1);
      expect(activityIframe.nodeName).toBe('IFRAME');
      expect(activityIframe.getAttribute('frameborder')).toBe('0');
      expect(activityIframe.getAttribute('title')).toBe(
        'Subscribe with Google CTA'
      );
    });

    it('returns shouldFadeBody specified in constructor', () => {
      activityIframeView = new ActivityIframeView(
        win,
        activityPorts,
        src,
        activityArgs,
        /* titleLang */ 'en',
        /* shouldFadeBody */ true
      );
      expect(activityIframeView.shouldFadeBody()).toBe(true);
    });

    it('returns hasLoadingIndicator specified in constructor', () => {
      activityIframeView = new ActivityIframeView(
        win,
        activityPorts,
        src,
        activityArgs,
        /* titleLang */ 'en',
        /* shouldFadeBody */ true,
        /* hasLoadingIndicator */ true
      );
      expect(activityIframeView.hasLoadingIndicator()).toBe(true);
    });

    it('should initialize and open an iframe', async () => {
      const openedDialog = await dialog.open();

      // The iframe should be inside DOM to call init().
      dialog.getContainer().appendChild(activityIframeView.getElement());

      const activityResponse = await activityIframeView.init(openedDialog);
      expect(activityResponse).toBe(true);
      expect(activityPorts.openIframe).toHaveBeenCalledTimes(1);

      const firstArgument = activityPorts.openIframe.mock.calls[0][0];
      expect(firstArgument.nodeName).toBe('IFRAME');
      const secondArgument = activityPorts.openIframe.mock.calls[0][1];
      expect(secondArgument).toBe(src);
      const thirdArgument = activityPorts.openIframe.mock.calls[0][2];
      expect(thirdArgument).toBe(activityArgs);

      expect(activityIframePort.onResizeRequest).toHaveBeenCalledTimes(1);
      expect(activityIframePort.whenReady).toHaveBeenCalledTimes(1);

      // Verify `onResizeRequest` is set.
      vi.spyOn(dialog, 'resizeView').mockImplementation(() => {});
      onResizeRequestCallback();
      expect(dialog.resizeView).toHaveBeenCalledTimes(1);
    });

    it('disallows scrolling within dialogs', async () => {
      const iframe = new ActivityIframeView(
        win,
        activityPorts,
        src,
        activityArgs,
        /* titleLang */ 'en'
      ).getElement();

      expect(iframe.scrolling).toBe('no');
    });

    it('calls resized method on port', async () => {
      vi.spyOn(activityIframePort, 'resized').mockImplementation(() => {});
      const onResizeSpy = vi.fn();
      activityIframeView.onResize(onResizeSpy);

      // Calling resized before init (port_ is null) still invokes callbacks.
      activityIframeView.resized();
      expect(activityIframePort.resized).not.toHaveBeenCalled();
      expect(onResizeSpy).toHaveBeenCalledTimes(1);

      await activityIframeView.init(dialog);

      activityIframeView.resized();

      expect(activityIframePort.resized).toHaveBeenCalledTimes(1);
      expect(onResizeSpy).toHaveBeenCalledTimes(2);
    });

    it('should accept port and result', async () => {
      const result = new ActivityResult('OK');
      vi.spyOn(activityIframePort, 'acceptResult').mockImplementation(() =>
        Promise.resolve(result)
      );

      await activityIframeView.init(dialog);
      expect(activityIframePort.whenReady).toHaveBeenCalledTimes(1);

      const actualPort = await activityIframeView.getPortPromise_();
      const actualResult = await activityIframeView.acceptResult();
      expect(actualPort).toBe(activityIframePort);
      expect(actualResult).toBe(result);
    });

    it('should accept port and result without dialog', async () => {
      const result = new ActivityResult('OK');
      vi.spyOn(activityIframePort, 'acceptResult').mockImplementation(() =>
        Promise.resolve(result)
      );

      await activityIframeView.init();
      expect(activityIframePort.whenReady).toHaveBeenCalledTimes(1);

      const actualPort = await activityIframeView.getPortPromise_();
      const actualResult = await activityIframeView.acceptResult();
      expect(actualPort).toBe(activityIframePort);
      expect(actualResult).toBe(result);
    });

    it('should accept port and result and verify', async () => {
      const ORIGIN = 'https://example.com';
      const VERIFIED = true;
      const SECURE = true;
      const result = new ActivityResult(
        'OK',
        'A',
        'MODE',
        ORIGIN,
        VERIFIED,
        SECURE
      );
      vi.spyOn(activityIframePort, 'acceptResult').mockImplementation(() =>
        Promise.resolve(result)
      );
      await activityIframeView.init(dialog);
      expect(activityIframePort.whenReady).toHaveBeenCalledTimes(1);

      const actualPort = await activityIframeView.getPortPromise_();
      const actualResult = await activityIframeView.acceptResultAndVerify(
        ORIGIN,
        VERIFIED,
        SECURE
      );
      expect(actualPort).toBe(activityIframePort);
      expect(actualResult).toBe(result.data);
    });

    it('should send and receive messages', async () => {
      let onCb;
      let messageLabel;
      let messageFromExecuteFake;
      let messageFromOnCallback;

      const message = new SkuSelectedResponse();
      message.setSku('sku1');

      vi.spyOn(activityIframePort, 'on').mockImplementation((Message, cb) => {
        messageLabel = Message.prototype.label();
        onCb = cb;
      });
      activityIframeView.on(SkuSelectedResponse, (message) => {
        messageFromOnCallback = message;
      });

      vi.spyOn(activityIframePort, 'execute').mockImplementation((message) => {
        messageFromExecuteFake = message;
      });
      activityIframeView.execute(message);

      await activityIframeView.init(dialog);
      await activityIframeView.getPortPromise_();
      onCb(message);
      expect(message).toBe(messageFromExecuteFake);
      expect(message).toBe(messageFromOnCallback);
      expect(messageLabel).toBe('SkuSelectedResponse');
    });

    it('should await cancel callback', async () => {
      vi.spyOn(activityIframePort, 'acceptResult').mockImplementation(() =>
        Promise.reject(new DOMException('cancel', 'AbortError'))
      );
      const cancelPromise = new Promise((resolve) => {
        activityIframeView.onCancel(resolve);
      });
      activityIframeView.init(dialog);
      await cancelPromise;
    });

    it('rethrows non-cancel errors without invoking onCancel callback', async () => {
      vi.spyOn(activityIframePort, 'acceptResult').mockImplementation(() =>
        Promise.reject(new Error('network failure'))
      );
      const cancelCb = vi.fn();
      const onCancelPromise = activityIframeView.onCancel(cancelCb);
      activityIframeView.init(dialog);
      await expect(onCancelPromise).rejects.toThrow('network failure');
      expect(cancelCb).not.toHaveBeenCalled();
    });

    it('should cache loading indicator', async () => {
      expect(activityIframeView.hasLoadingIndicator()).toBe(false);
      const activityIframeView2 = new ActivityIframeView(
        win,
        activityPorts,
        src,
        activityArgs,
        /* titleLang */ 'en',
        /* shouldFadeBody */ false,
        /* hasLoadingIndicator */ true
      );
      expect(activityIframeView2.hasLoadingIndicator()).toBe(true);
    });

    it('adopts iframe into dialog document when dialog is connected', async () => {
      const openedDialog = await dialog.open();
      const dialogDoc = openedDialog.getIframe().getDocument();

      await activityIframeView.init(openedDialog);

      expect(activityIframeView.getElement().ownerDocument).toBe(dialogDoc);
    });

    it('resizes iframe directly when initialized without a dialog', async () => {
      let resizeCb;
      vi.spyOn(activityIframePort, 'onResizeRequest').mockImplementation(
        (cb) => {
          resizeCb = cb;
        }
      );

      await activityIframeView.init();
      resizeCb(240);

      expect(activityIframeView.getElement().style.height).toBe('240px');
      expect(activityIframeView.shouldAnimateFade()).toBe(true);
    });

    it('resolves whenComplete when acceptResult resolves', async () => {
      vi.spyOn(activityIframePort, 'acceptResult').mockResolvedValue({});
      await activityIframeView.init(dialog);
      await expect(activityIframeView.whenComplete()).resolves.toBeUndefined();
    });

    it('reloads iframe src with cache-busting param if init times out', async () => {
      let timeoutCallback;
      vi.spyOn(win, 'setTimeout').mockImplementation((cb) => {
        timeoutCallback = cb;
        return 123;
      });
      const clearTimeoutSpy = vi.spyOn(win, 'clearTimeout');
      vi.spyOn(Date, 'now').mockReturnValue(99999);

      let resolveReady;
      activityIframePort.whenReady.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveReady = resolve;
          })
      );

      const initPromise = activityIframeView.init(dialog);

      // Simulate timeout firing before whenReady resolves.
      await Promise.resolve();
      expect(typeof timeoutCallback).toBe('function');
      timeoutCallback();

      expect(activityIframeView.getElement().src).toBe(
        'https://news.google.com/offersiframe?_=99999'
      );

      resolveReady(true);
      await initPromise;
      expect(clearTimeoutSpy).toHaveBeenCalledWith(123);
    });
  });
});
