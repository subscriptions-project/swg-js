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
  ActivityResult,
  ActivityResultCode,
} from 'web-activities/activity-ports';
import {
  AnalyticsEvent,
  LinkSaveTokenRequest,
  LinkingInfoResponse,
} from '../proto/api_messages';
import {ConfiguredRuntime} from './runtime';
import {Dialog} from '../components/dialog';
import {GlobalDoc} from '../model/doc';
import {
  LinkCompleteFlow,
  LinkSaveFlow,
  LinkbackFlow,
} from './link-accounts-flow';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {StorageKeys} from '../utils/constants';
import {createCancelError} from '../utils/errors';
import {tick} from '../../test/tick';

describes.realWin('LinkbackFlow', (env) => {
  let win;
  let pageConfig;
  let runtime;
  let activitiesOpenSpy;
  let popupOpenedSpy;
  let triggerFlowStartSpy;
  let linkbackFlow;
  let receivedType;

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1:prod1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    activitiesOpenSpy = vi
      .spyOn(runtime.activities(), 'open')
      .mockReturnValue(undefined);
    popupOpenedSpy = vi
      .spyOn(runtime.dialogManager(), 'popupOpened')
      .mockImplementation(() => {});
    receivedType = null;
    vi.spyOn(runtime.eventManager(), 'logSwgEvent').mockImplementation(
      (type) => {
        receivedType = type;
      }
    );
    linkbackFlow = new LinkbackFlow(runtime);
    triggerFlowStartSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
  });

  it('should start correctly', () => {
    const popupWin = {};
    activitiesOpenSpy.mockReturnValue({targetWin: popupWin});
    linkbackFlow.start();
    expect(activitiesOpenSpy).toHaveBeenCalledTimes(1);
    expect(activitiesOpenSpy).toHaveBeenCalledWith(
      'swg-link',
      'https://news.google.com/swg/ui/v1/linkbackstart?_=_',
      '_blank',
      {
        '_client': 'SwG 0.0.0',
        'publicationId': 'pub1',
      },
      {}
    );
    expect(popupOpenedSpy).toHaveBeenCalledTimes(1);
    expect(popupOpenedSpy).toHaveBeenCalledWith(popupWin);
    expect(receivedType).toBe(AnalyticsEvent.IMPRESSION_LINK);
    expect(triggerFlowStartSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartSpy).toHaveBeenCalledWith('linkAccount');
  });

  it('should pass along ampReaderId param', () => {
    const popupWin = {};
    activitiesOpenSpy.mockReturnValue({targetWin: popupWin});
    linkbackFlow.start({ampReaderId: 'ari1'});
    expect(activitiesOpenSpy).toHaveBeenCalledTimes(1);
    expect(activitiesOpenSpy).toHaveBeenCalledWith(
      'swg-link',
      'https://news.google.com/swg/ui/v1/linkbackstart?_=_',
      '_blank',
      {
        '_client': 'SwG 0.0.0',
        'publicationId': 'pub1',
        'ampReaderId': 'ari1',
      },
      {}
    );
    expect(popupOpenedSpy).toHaveBeenCalledTimes(1);
    expect(popupOpenedSpy).toHaveBeenCalledWith(popupWin);
    expect(receivedType).toBe(AnalyticsEvent.IMPRESSION_LINK);
    expect(triggerFlowStartSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowStartSpy).toHaveBeenCalledWith('linkAccount');
  });

  it('should force redirect mode', () => {
    runtime.configure({windowOpenMode: 'redirect'});
    activitiesOpenSpy.mockReturnValue(undefined);
    linkbackFlow.start();
    expect(activitiesOpenSpy).toHaveBeenCalledTimes(1);
    expect(activitiesOpenSpy).toHaveBeenCalledWith(
      'swg-link',
      'https://news.google.com/swg/ui/v1/linkbackstart?_=_',
      '_top',
      {
        '_client': 'SwG 0.0.0',
        'publicationId': 'pub1',
      },
      {}
    );
    expect(popupOpenedSpy).toHaveBeenCalledTimes(1);
    expect(popupOpenedSpy).toHaveBeenCalledWith(undefined);
    expect(receivedType).toBe(AnalyticsEvent.IMPRESSION_LINK);
  });
});

describes.realWin('LinkCompleteFlow', (env) => {
  let win;
  let pageConfig;
  let runtime;
  let openIframeSpy;
  let onResultSpy;
  let blockNextNotificationSpy;
  let unblockNextNotificationSpy;
  let setToastShownSpy;
  let resetSpy;
  let popupClosedSpy;
  let linkCompleteFlow;
  let triggerLinkProgressSpy, triggerLinkCompleteSpy, triggerFlowCancelSpy;
  let port;
  let logSwgEventSpy;

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1:prod1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    openIframeSpy = vi.spyOn(runtime.activities(), 'openIframe');
    onResultSpy = vi
      .spyOn(runtime.activities(), 'onResult')
      .mockImplementation(() => {});
    blockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'blockNextNotification')
      .mockImplementation(() => {});
    unblockNextNotificationSpy = vi
      .spyOn(runtime.entitlementsManager(), 'unblockNextNotification')
      .mockImplementation(() => {});
    setToastShownSpy = vi
      .spyOn(runtime.entitlementsManager(), 'setToastShown')
      .mockImplementation(() => {});
    resetSpy = vi
      .spyOn(runtime.entitlementsManager(), 'reset')
      .mockImplementation(() => {});
    popupClosedSpy = vi
      .spyOn(runtime.dialogManager(), 'popupClosed')
      .mockImplementation(() => {});
    vi.spyOn(runtime.dialogManager(), 'completeView').mockImplementation(
      () => {}
    );
    logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    linkCompleteFlow = new LinkCompleteFlow(runtime, {'index': '1'});
    triggerLinkProgressSpy = vi
      .spyOn(runtime.callbacks(), 'triggerLinkProgress')
      .mockImplementation(() => {});
    triggerLinkCompleteSpy = vi
      .spyOn(runtime.callbacks(), 'triggerLinkComplete')
      .mockImplementation(() => {});
    triggerFlowCancelSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
  });

  it('should trigger on link response', async () => {
    LinkCompleteFlow.configurePending(runtime);
    expect(onResultSpy).toHaveBeenCalledTimes(1);
    expect(onResultSpy).toHaveBeenCalledWith('swg-link', expect.any(Function));
    const handler = onResultSpy.mock.calls[0][1];
    expect(handler).toBeTruthy();
    expect(triggerLinkProgressSpy).not.toHaveBeenCalled();
    expect(triggerLinkCompleteSpy).not.toHaveBeenCalled();

    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    const activityResultData = {'index': '1'};
    const result = new ActivityResult(
      ActivityResultCode.OK,
      activityResultData,
      'IFRAME',
      'https://news.google.com',
      true,
      true
    );
    port.acceptResult = () => Promise.resolve(result);

    let startResolver;
    const startPromise = new Promise((resolve) => {
      startResolver = resolve;
    });
    let instance;
    const startStub = vi
      .spyOn(LinkCompleteFlow.prototype, 'start')
      .mockImplementation(function () {
        instance = this;
        startResolver();
      });

    handler(port);
    expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(popupClosedSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).toHaveBeenCalledWith();
    expect(triggerLinkCompleteSpy).not.toHaveBeenCalled();

    await startPromise;
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.ACTION_LINK_CONTINUE,
      true
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_LINK_ACCOUNT_SUCCESS
    );
    expect(startStub).toHaveBeenCalledWith();
    const caughtResponse = instance.response_;
    expect(caughtResponse).toBe(activityResultData);
    expect(triggerFlowCancelSpy).not.toHaveBeenCalled();
  });

  it('should trigger on cancelled link response', async () => {
    LinkCompleteFlow.configurePending(runtime);
    expect(onResultSpy).toHaveBeenCalledTimes(1);
    expect(onResultSpy).toHaveBeenCalledWith('swg-link', expect.any(Function));
    const handler = onResultSpy.mock.calls[0][1];
    expect(handler).toBeTruthy();
    expect(triggerLinkProgressSpy).not.toHaveBeenCalled();
    expect(triggerLinkCompleteSpy).not.toHaveBeenCalled();
    expect(triggerFlowCancelSpy).not.toHaveBeenCalled();

    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () =>
      Promise.reject(new DOMException('cancel', 'AbortError'));

    const startStub = vi
      .spyOn(LinkCompleteFlow.prototype, 'start')
      .mockImplementation(() => {});

    handler(port);
    expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(popupClosedSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).toHaveBeenCalledWith();
    expect(triggerLinkCompleteSpy).not.toHaveBeenCalled();

    await tick(2);

    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCancelSpy).toHaveBeenCalledTimes(1);
    expect(startStub).not.toHaveBeenCalled();
  });

  it('should trigger on (non-cancelled) failed link response', async () => {
    LinkCompleteFlow.configurePending(runtime);
    expect(onResultSpy).toHaveBeenCalledTimes(1);
    expect(onResultSpy).toHaveBeenCalledWith('swg-link', expect.any(Function));
    const handler = onResultSpy.mock.calls[0][1];
    expect(handler).toBeTruthy();
    expect(triggerLinkProgressSpy).not.toHaveBeenCalled();
    expect(triggerLinkCompleteSpy).not.toHaveBeenCalled();
    expect(triggerFlowCancelSpy).not.toHaveBeenCalled();

    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.reject(new Error());

    const startStub = vi
      .spyOn(LinkCompleteFlow.prototype, 'start')
      .mockImplementation(() => {});

    handler(port);
    expect(blockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(popupClosedSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).toHaveBeenCalledWith();
    expect(triggerLinkCompleteSpy).not.toHaveBeenCalled();

    await tick(2);

    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_LINK_CONTINUE,
      true
    );
    expect(triggerFlowCancelSpy).not.toHaveBeenCalled();
    expect(startStub).not.toHaveBeenCalled();
  });

  [
    {
      description: 'should default index to 0',
      activityResultData: null,
      expectedPath:
        'https://news.google.com/swg/u/0/ui/v1/linkconfirmiframe?_=_',
    },
    {
      description: 'should use index in response',
      activityResultData: {index: '1'},
      expectedPath:
        'https://news.google.com/swg/u/1/ui/v1/linkconfirmiframe?_=_',
    },
  ].forEach(({description, activityResultData, expectedPath}) => {
    it(description, async () => {
      linkCompleteFlow = new LinkCompleteFlow(runtime, activityResultData);
      port = new MockActivityPort();
      port.onResizeRequest = () => {};
      port.whenReady = () => Promise.resolve();

      const activityResult = new ActivityResult(
        ActivityResultCode.OK,
        {},
        'IFRAME',
        'https://news.google.com',
        true,
        true
      );
      port.acceptResult = () => Promise.resolve(activityResult);
      openIframeSpy.mockResolvedValue(port);

      await linkCompleteFlow.start();
      await linkCompleteFlow.whenComplete();

      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.toSatisfy((arg) => arg.tagName === 'IFRAME'),
        expectedPath,
        {
          '_client': 'SwG 0.0.0',
          'productId': 'pub1:prod1',
          'publicationId': 'pub1',
        }
      );
      expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.IMPRESSION_GOOGLE_UPDATED,
        true
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_GOOGLE_UPDATED,
        true
      );
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_GOOGLE_UPDATED_CLOSE,
        true
      );
    });
  });

  it('should not open linkconfirmiframe if the response came from a saveAndRefresh flow', async () => {
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockResolvedValue();
    linkCompleteFlow = new LinkCompleteFlow(runtime, {
      linked: true,
      saveAndRefresh: true,
      swgUserToken: 'test-token',
    });

    await linkCompleteFlow.start();

    expect(openIframeSpy).not.toHaveBeenCalled();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_GOOGLE_UPDATED_CLOSE,
      true
    );
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(true);
    expect(storageSetSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledWith(
      StorageKeys.USER_TOKEN,
      'test-token',
      true
    );
  });

  it('should trigger events and reset entitlements', async () => {
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    let resultResolver;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
    openIframeSpy.mockResolvedValue(port);

    await linkCompleteFlow.start();
    expect(triggerLinkCompleteSpy).not.toHaveBeenCalled();
    const result = new ActivityResult(
      ActivityResultCode.OK,
      {success: true},
      'IFRAME',
      'https://news.google.com',
      true,
      true
    );
    resultResolver(result);

    await linkCompleteFlow.whenComplete();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/u/1/ui/v1/linkconfirmiframe?_=_',
      {
        '_client': 'SwG 0.0.0',
        'productId': 'pub1:prod1',
        'publicationId': 'pub1',
      }
    );
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(true);
    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(unblockNextNotificationSpy).toHaveBeenCalledWith();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_GOOGLE_UPDATED,
      true
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.EVENT_GOOGLE_UPDATED,
      true
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_GOOGLE_UPDATED_CLOSE,
      true
    );
    expect(triggerLinkCompleteSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkCompleteSpy).toHaveBeenCalledWith();
    expect(triggerLinkProgressSpy).not.toHaveBeenCalled();
  });

  it('should reset entitlements for unsuccessful response', async () => {
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    let resultResolver;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
    openIframeSpy.mockResolvedValue(port);

    await linkCompleteFlow.start();
    const result = new ActivityResult(
      ActivityResultCode.OK,
      {},
      'IFRAME',
      'https://news.google.com',
      true,
      true
    );
    resultResolver(result);

    await linkCompleteFlow.whenComplete();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(false);
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(unblockNextNotificationSpy).toHaveBeenCalledWith();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_GOOGLE_UPDATED,
      true
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.EVENT_GOOGLE_UPDATED,
      true
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_GOOGLE_UPDATED_CLOSE,
      true
    );
    expect(triggerLinkCompleteSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).not.toHaveBeenCalled();
  });

  it('should set swgUserToken for successful response', async () => {
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockResolvedValue();
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    let resultResolver;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
    openIframeSpy.mockResolvedValue(port);

    await linkCompleteFlow.start();

    const result = new ActivityResult(
      ActivityResultCode.OK,
      {success: true, swgUserToken: 'fake user token'},
      'IFRAME',
      'https://news.google.com',
      true,
      true
    );
    resultResolver(result);

    await linkCompleteFlow.whenComplete();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledTimes(1);
    expect(setToastShownSpy).toHaveBeenCalledWith(true);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledWith(true);
    expect(unblockNextNotificationSpy).toHaveBeenCalledTimes(1);
    expect(unblockNextNotificationSpy).toHaveBeenCalledWith();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_GOOGLE_UPDATED,
      true
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.EVENT_GOOGLE_UPDATED,
      true
    );
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_GOOGLE_UPDATED_CLOSE,
      true
    );
    expect(storageSetSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledWith(
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
  });

  it('handles completion errors', async () => {
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {
        throw new Error('example error');
      });
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    let resultResolver;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
    openIframeSpy.mockResolvedValue(port);
    await linkCompleteFlow.start();
    const result = new ActivityResult(
      ActivityResultCode.OK,
      {success: true, swgUserToken: 'fake user token'},
      'IFRAME',
      'https://news.google.com',
      true,
      true
    );
    resultResolver(result);

    // Capture function that rethrows completion error.
    let rethrowCompletionErrorFn;
    win.setTimeout = (c) => {
      rethrowCompletionErrorFn = c;
    };
    linkCompleteFlow.whenComplete();
    await tick(2);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledWith(
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(rethrowCompletionErrorFn).toThrow('example error');
  });
});

describes.realWin('LinkSaveFlow', (env) => {
  let win;
  let runtime;
  let openIframeSpy;
  let completeViewSpy;
  let logSwgEventSpy;
  let pageConfig;
  let linkSaveFlow;
  let port;
  let resultResolver;
  let triggerFlowStartSpy;
  let triggerFlowCanceledSpy;
  let triggerLinkProgressSpy;
  let messageMap;
  let defaultArguments;

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1:label1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    defaultArguments = runtime
      .activities()
      .addDefaultArguments({isClosable: true});
    completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});
    logSwgEventSpy = vi
      .spyOn(runtime.eventManager(), 'logSwgEvent')
      .mockImplementation(() => {});
    triggerFlowStartSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    triggerFlowCanceledSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowCanceled')
      .mockImplementation(() => {});
    triggerLinkProgressSpy = vi
      .spyOn(runtime.callbacks(), 'triggerLinkProgress')
      .mockImplementation(() => {});
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    messageMap = {};
    vi.spyOn(port, 'on').mockImplementation((ctor, cb) => {
      const messageType = new ctor();
      const label = messageType.label();
      messageMap[label] = cb;
    });
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
    port.whenReady = () => Promise.resolve();
    openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
  });

  it('should have constructed valid LinkSaveFlow', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    linkSaveFlow.start();
    await linkSaveFlow.openPromise;

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/linksaveiframe?_=_',
      defaultArguments
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('should open dialog in hidden mode', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    const dialog = new Dialog(new GlobalDoc(win));
    const openDialogSpy = vi
      .spyOn(runtime.dialogManager(), 'openDialog')
      .mockReturnValue(dialog.open());
    linkSaveFlow.start();
    await linkSaveFlow.openPromise;

    expect(openDialogSpy).toHaveBeenCalledTimes(1);
    expect(openDialogSpy).toHaveBeenCalledWith(/* hidden */ true, {});
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('should return false when linking not accepted', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    const result = new ActivityResult(
      ActivityResultCode.OK,
      {'linked': false},
      'IFRAME',
      'https://news.google.com',
      true,
      true
    );
    resultResolver(result);

    const flowResult = await linkSaveFlow.start();
    expect(flowResult).toBe(false);
    expect(triggerFlowStartSpy).not.toHaveBeenCalled();
    expect(triggerFlowCanceledSpy).toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_SAVE_SUBSCR_TO_GOOGLE_CANCEL,
      true
    );
  });

  it('should return false if cancel error occurs', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    port.acceptResult = () =>
      Promise.reject(createCancelError('linking failed'));

    const result = await linkSaveFlow.start();
    expect(result).toBe(false);
    expect(triggerFlowStartSpy).not.toHaveBeenCalled();
    expect(triggerFlowCanceledSpy).toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ACTION_SAVE_SUBSCR_TO_GOOGLE_CANCEL,
      true
    );
  });

  it('rethrows non-cancel errors', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    port.acceptResult = () => Promise.reject(new Error('linking failed'));

    await expect(linkSaveFlow.start()).rejects.toThrow('linking failed');
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('should test linking success', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    const result = new ActivityResult(
      ActivityResultCode.OK,
      {'index': 1, 'linked': true},
      'IFRAME',
      'https://news.google.com',
      true,
      true
    );
    resultResolver(result);
    vi.spyOn(LinkCompleteFlow.prototype, 'start').mockResolvedValue();
    vi.spyOn(LinkCompleteFlow.prototype, 'whenComplete').mockResolvedValue();

    const flowResult = await linkSaveFlow.start();
    expect(flowResult).toBe(true);
    expect(triggerLinkProgressSpy).toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_SAVE_SUBSCRIPTION_SUCCESS
    );
  });

  it('should fail if both token and authCode are present', async () => {
    const reqPromise = Promise.resolve({token: 'test', authCode: 'test'});
    const dialog = new Dialog(new GlobalDoc(win));
    const openDialogSpy = vi
      .spyOn(runtime.dialogManager(), 'openDialog')
      .mockReturnValue(dialog.open());
    linkSaveFlow = new LinkSaveFlow(runtime, () => reqPromise);
    linkSaveFlow.start();

    await linkSaveFlow.openPromise;
    const response = new LinkingInfoResponse();
    response.setRequested(true);
    const cb = messageMap[response.label()];
    cb(response);

    await expect(linkSaveFlow.getRequestPromise()).rejects.toThrow(
      /Both authCode and token are available/
    );
    expect(openDialogSpy).toHaveBeenCalledTimes(1);
    expect(openDialogSpy).toHaveBeenCalledWith(/* hidden */ true, {});
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('should fail if neither token nor authCode is present', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    linkSaveFlow.start();

    await linkSaveFlow.openPromise;
    const response = new LinkingInfoResponse();
    response.setRequested(true);
    const cb = messageMap[response.label()];
    cb(response);

    await expect(linkSaveFlow.getRequestPromise()).rejects.toThrow(
      /Neither token or authCode is available/
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('should respond with subscription request with token', async () => {
    const saveToken = new LinkSaveTokenRequest();
    saveToken.setToken('test');
    const reqPromise = new Promise((resolve) => {
      resolve({token: 'test'});
    });
    linkSaveFlow = new LinkSaveFlow(runtime, () => reqPromise);
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    linkSaveFlow.start();

    await linkSaveFlow.openPromise;
    const response = new LinkingInfoResponse();
    response.setRequested(true);
    const cb = messageMap[response.label()];
    cb(response);

    await linkSaveFlow.getRequestPromise();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(saveToken);
  });

  it('should respond with subscription request with authCode', async () => {
    const saveToken = new LinkSaveTokenRequest();
    saveToken.setAuthCode('testCode');
    const reqPromise = new Promise((resolve) => {
      resolve({authCode: 'testCode'});
    });
    linkSaveFlow = new LinkSaveFlow(runtime, () => reqPromise);
    const messageStub = vi.spyOn(port, 'execute').mockImplementation(() => {});
    linkSaveFlow.start();

    await linkSaveFlow.openPromise;
    const response = new LinkingInfoResponse();
    response.setRequested(true);
    const cb = messageMap[response.label()];
    cb(response);

    await linkSaveFlow.getRequestPromise();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(messageStub).toHaveBeenCalledTimes(1);
    expect(messageStub).toHaveBeenCalledWith(saveToken);
  });

  it('closes dialog when callback returns rejected promise', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => Promise.reject('no token'));
    linkSaveFlow.start();

    await linkSaveFlow.openPromise;
    const response = new LinkingInfoResponse();
    response.setRequested(true);
    const cb = messageMap[response.label()];
    cb(response);

    await expect(linkSaveFlow.getRequestPromise()).rejects.toThrow(/no token/);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('closes dialog when callback throws synchronous error', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {
      throw new Error('callback failed');
    });
    linkSaveFlow.start();

    await linkSaveFlow.openPromise;
    const response = new LinkingInfoResponse();
    response.setRequested(true);
    const cb = messageMap[response.label()];
    cb(response);

    await expect(linkSaveFlow.getRequestPromise()).rejects.toThrow(
      /callback failed/
    );
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('bails if save is not requested', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {
      throw new Error('callback failed');
    });
    linkSaveFlow.start();

    await linkSaveFlow.openPromise;
    const response = new LinkingInfoResponse();
    response.setRequested(false);
    const cb = messageMap[response.label()];
    cb(response);
    await linkSaveFlow.getRequestPromise();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).not.toHaveBeenCalled();
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
  });

  it('should test link complete flow start', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    vi.spyOn(LinkCompleteFlow.prototype, 'start').mockResolvedValue();
    vi.spyOn(LinkCompleteFlow.prototype, 'whenComplete').mockResolvedValue();
    const startPromise = linkSaveFlow.start();
    linkSaveFlow.openPromise.then(() => {
      const result = new ActivityResult(
        ActivityResultCode.OK,
        {
          'index': 1,
          'linked': true,
        },
        'IFRAME',
        'https://news.google.com',
        true,
        true
      );
      resultResolver(result);
    });

    const result = await startPromise;
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/linksaveiframe?_=_',
      defaultArguments
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(2);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_SAVE_SUBSCRIPTION_SUCCESS
    );
    expect(triggerFlowStartSpy).toHaveBeenCalledTimes(1);
    expect(triggerLinkProgressSpy).toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('should test link complete flow start failure', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    vi.spyOn(LinkCompleteFlow.prototype, 'start').mockRejectedValue(
      createCancelError('unable to open iframe')
    );
    const startPromise = linkSaveFlow.start();
    linkSaveFlow.openPromise.then(() => {
      const result = new ActivityResult(
        ActivityResultCode.OK,
        {
          'index': 1,
          'linked': true,
        },
        'IFRAME',
        'https://news.google.com',
        true,
        true
      );
      resultResolver(result);
    });

    const result = await startPromise;
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/linksaveiframe?_=_',
      defaultArguments
    );
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_SAVE_SUBSCRIPTION_SUCCESS
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      3,
      AnalyticsEvent.ACTION_SAVE_SUBSCR_TO_GOOGLE_CANCEL,
      true
    );
    expect(completeViewSpy).toHaveBeenCalledTimes(2);
    expect(triggerFlowStartSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalled();
    expect(result).toBe(false);
  });

  it('should test link complete flow completion failure', async () => {
    linkSaveFlow = new LinkSaveFlow(runtime, () => {});
    vi.spyOn(LinkCompleteFlow.prototype, 'start').mockResolvedValue();
    vi.spyOn(LinkCompleteFlow.prototype, 'whenComplete').mockRejectedValue(
      createCancelError('unable to open iframe')
    );
    const startPromise = linkSaveFlow.start();
    linkSaveFlow.openPromise.then(() => {
      const result = new ActivityResult(
        ActivityResultCode.OK,
        {
          'index': 1,
          'linked': true,
        },
        'IFRAME',
        'https://news.google.com',
        true,
        true
      );
      resultResolver(result);
    });

    const result = await startPromise;
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/linksaveiframe?_=_',
      defaultArguments
    );
    // Saving subscription succeeded, but showing the confirmation iframe failed.
    expect(logSwgEventSpy).toHaveBeenCalledTimes(3);
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.IMPRESSION_SAVE_SUBSCR_TO_GOOGLE
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.EVENT_SAVE_SUBSCRIPTION_SUCCESS
    );
    expect(logSwgEventSpy).toHaveBeenNthCalledWith(
      3,
      AnalyticsEvent.ACTION_SAVE_SUBSCR_TO_GOOGLE_CANCEL,
      true
    );
    expect(completeViewSpy).toHaveBeenCalledTimes(2);
    expect(triggerFlowStartSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).toHaveBeenCalled();
    expect(result).toBe(false);
  });
});
