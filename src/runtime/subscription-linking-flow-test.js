/**
 * Copyright 2022 The Subscribe with Google Authors. All Rights Reserved.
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

import {ActivityIframeView} from '../ui/activity-iframe-view';
import {ConfiguredRuntime} from './runtime';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {
  SubscriptionLinkingCompleteResponse,
  SubscriptionLinkingLinkResult,
} from '../proto/api_messages';
import {SubscriptionLinkingFlow} from './subscription-linking-flow';
import {Toast} from '../ui/toast';

describes.realWin('SubscriptionLinkingFlow', (env) => {
  let win;
  let pageConfig;
  let runtime;
  let messageMap;
  let subscriptionLinkingFlow;
  let cancelCallback;
  let toastOpenStub;
  let openedToast;

  const PUBLICATION_ID = 'pub1';
  let REQUEST;
  let MULTI_REQUEST;

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig(`${PUBLICATION_ID}:prod1`);
    runtime = new ConfiguredRuntime(win, pageConfig);
    messageMap = {};
    openedToast = null;
    toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(function () {
        openedToast = this;
        return Promise.resolve();
      });
    vi.spyOn(ActivityIframeView.prototype, 'on').mockImplementation(
      (ctor, cb) => {
        const messageType = new ctor();
        const label = messageType.label();
        messageMap[label] = cb;
      }
    );
    vi.spyOn(ActivityIframeView.prototype, 'onCancel').mockImplementation(
      (cb) => {
        cancelCallback = cb;
      }
    );
    subscriptionLinkingFlow = new SubscriptionLinkingFlow(runtime);
    REQUEST = {publisherProvidedId: 'ppid'};
    MULTI_REQUEST = {
      linkTo: [
        {publicationId: PUBLICATION_ID, publisherProvidedId: 'ppid'},
        {publicationId: PUBLICATION_ID + '2', publisherProvidedId: 'ppid2'},
      ],
    };
  });

  describe('start', () => {
    it('Setup the dialog and iframe properly', async () => {
      let activityIframeView;
      let hidden;
      let dialogConfig;
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockImplementation(async (viewArg, hiddenArg, dialogConfigArg) => {
          activityIframeView = viewArg;
          hidden = hiddenArg;
          dialogConfig = dialogConfigArg;
        });

      subscriptionLinkingFlow.start(REQUEST);

      expect(activityIframeView.shouldFadeBody()).toBe(false);
      expect(hidden).toBe(false);
      expect(dialogConfig).toEqual({
        desktopConfig: {isCenterPositioned: false},
      });
      expect(openViewSpy).toHaveBeenCalledTimes(1);
    });

    it('opens /linksaveiframe in an ActivityIframeView', async () => {
      const port = new MockActivityPort();
      port.onResizeRequest = () => {};
      port.whenReady = () => Promise.resolve();
      const openIframeSpy = vi
        .spyOn(runtime.activities(), 'openIframe')
        .mockResolvedValue(port);

      subscriptionLinkingFlow.start(REQUEST);
      await subscriptionLinkingFlow.getRenderPromise();

      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
        `https://news.google.com/swg/ui/v1/linksaveiframe?_=_&subscriptionLinking=true&linkTo=${PUBLICATION_ID}%2C${REQUEST.publisherProvidedId}`,
        {publicationId: PUBLICATION_ID, _client: 'SwG 0.0.0'}
      );
    });

    it('throws an error if publisherProvidedId is missing', async () => {
      const request = {...REQUEST, publisherProvidedId: undefined};
      await expect(subscriptionLinkingFlow.start(request)).rejects.toThrow(
        'publisherProvidedId'
      );
    });
  });

  describe('startMultipleLinks', () => {
    it('opens /linksaveiframe in an ActivityIframeView', async () => {
      const port = new MockActivityPort();
      port.onResizeRequest = () => {};
      port.whenReady = () => Promise.resolve();
      const openIframeSpy = vi
        .spyOn(runtime.activities(), 'openIframe')
        .mockResolvedValue(port);

      subscriptionLinkingFlow.startMultipleLinks(MULTI_REQUEST);
      await subscriptionLinkingFlow.getRenderPromise();

      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
        `https://news.google.com/swg/ui/v1/linksaveiframe?_=_&subscriptionLinking=true&linkTo=${PUBLICATION_ID}%2C${REQUEST.publisherProvidedId}&linkTo=${PUBLICATION_ID}2%2Cppid2`,
        {publicationId: PUBLICATION_ID, _client: 'SwG 0.0.0'}
      );
    });

    it('throws an error if linkTo is missing', async () => {
      await expect(
        subscriptionLinkingFlow.startMultipleLinks({})
      ).rejects.toThrow('linkTo');
    });
  });

  describe('singular on SubscriptionLinkingCompleteResponse', () => {
    it('resolves promise with response data, closes view, and opens confirmation toast', async () => {
      let openedView;
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockImplementation(async (viewArg) => {
          openedView = viewArg;
        });
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});
      const linkResult = new SubscriptionLinkingLinkResult();
      linkResult.setSuccess(true);
      linkResult.setSwgPublicationId(PUBLICATION_ID);
      linkResult.setPublisherProvidedId('ppid');
      const response = new SubscriptionLinkingCompleteResponse();
      response.setLinkResultsList([linkResult]);
      response.setSuccess(true);
      response.setPublisherProvidedId('ppid');

      const resultPromise = subscriptionLinkingFlow.start(REQUEST);
      const handler = messageMap[response.label()];
      handler(response);

      const result = await resultPromise;
      expect(result).toEqual({
        publisherProvidedId: 'ppid',
        success: true,
      });
      expect(openViewSpy).toHaveBeenCalledTimes(1);
      expect(completeViewSpy).toHaveBeenCalledTimes(1);
      expect(completeViewSpy).toHaveBeenCalledWith(
        expect.toSatisfy((viewArg) => viewArg === openedView)
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      expect(openedToast.src_).toBe(
        'https://news.google.com/swg/ui/v1/toastiframe?_=_&flavor=subscription_linking'
      );
      expect(openedToast.args_).toEqual({});
      expect(openedToast.getElement().className).toBe(
        'swg-subscription-linking-toast'
      );
    });

    it('resolves with success=false if missing from response without closing view or opening toast', async () => {
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockResolvedValue();
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});
      const linkResult = new SubscriptionLinkingLinkResult();
      linkResult.setSwgPublicationId(PUBLICATION_ID);
      linkResult.setPublisherProvidedId('ppid');
      linkResult.setSuccess(false);
      const response = new SubscriptionLinkingCompleteResponse();
      response.setPublisherProvidedId('ppid');
      response.setLinkResultsList([linkResult]);
      response.setSuccess(false);

      const resultPromise = subscriptionLinkingFlow.start(REQUEST);
      const handler = messageMap[response.label()];
      handler(response);

      const result = await resultPromise;
      expect(result).toEqual({
        publisherProvidedId: 'ppid',
        success: false,
      });
      expect(openViewSpy).toHaveBeenCalledTimes(1);
      expect(completeViewSpy).not.toHaveBeenCalled();
      expect(toastOpenStub).not.toHaveBeenCalled();
    });

    it('throws an error when rejected', async () => {
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockRejectedValue(new Error('Dialog error'));

      await expect(subscriptionLinkingFlow.start(REQUEST)).rejects.toThrow(
        'Dialog error'
      );
      expect(openViewSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('multiple on SubscriptionLinkingCompleteResponse', () => {
    let expectedResults = [
      new SubscriptionLinkingLinkResult(),
      new SubscriptionLinkingLinkResult(),
    ];
    let expectedResponse = new SubscriptionLinkingCompleteResponse();
    beforeEach(() => {
      expectedResults = [
        new SubscriptionLinkingLinkResult(),
        new SubscriptionLinkingLinkResult(),
      ];
      expectedResults[0].setSuccess(true);
      expectedResults[0].setSwgPublicationId(PUBLICATION_ID);
      expectedResults[0].setPublisherProvidedId('ppid');
      expectedResults[1].setSuccess(true);
      expectedResults[1].setSwgPublicationId(PUBLICATION_ID + '2');
      expectedResults[1].setPublisherProvidedId('ppid2');

      expectedResponse = new SubscriptionLinkingCompleteResponse();
      expectedResponse.setLinkResultsList(expectedResults);
      expectedResponse.setSuccess(true);
      expectedResponse.setPublisherProvidedId('ppid');
    });

    it('resolves promise with response data, closes view, and opens confirmation toast', async () => {
      let openedView;
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockImplementation(async (viewArg) => {
          openedView = viewArg;
        });
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});

      const resultPromise =
        subscriptionLinkingFlow.startMultipleLinks(MULTI_REQUEST);
      const handler = messageMap[expectedResponse.label()];
      handler(expectedResponse);

      const result = await resultPromise;
      expect(result).toEqual({
        anyFailure: false,
        anySuccess: true,
        links: [
          {
            publicationId: PUBLICATION_ID,
            publisherProvidedId: 'ppid',
            success: true,
          },
          {
            publicationId: PUBLICATION_ID + '2',
            publisherProvidedId: 'ppid2',
            success: true,
          },
        ],
      });
      expect(openViewSpy).toHaveBeenCalledTimes(1);
      expect(completeViewSpy).toHaveBeenCalledTimes(1);
      expect(completeViewSpy).toHaveBeenCalledWith(
        expect.toSatisfy((viewArg) => viewArg === openedView)
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      expect(openedToast.src_).toBe(
        'https://news.google.com/swg/ui/v1/toastiframe?_=_&flavor=subscription_linking'
      );
      expect(openedToast.args_).toEqual({});
      expect(openedToast.getElement().className).toBe(
        'swg-subscription-linking-toast'
      );
    });

    it('resolves with success=false on failure without closing view or opening toast', async () => {
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockResolvedValue();
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});

      expectedResults[0].setSuccess(false);
      // This ensures it defaults null to false.
      expectedResults[1].setSuccess(null);
      expectedResponse.setLinkResultsList(expectedResults);
      expectedResponse.setSuccess(false);

      const resultPromise =
        subscriptionLinkingFlow.startMultipleLinks(MULTI_REQUEST);
      const handler = messageMap[expectedResponse.label()];
      handler(expectedResponse);

      const result = await resultPromise;
      expect(result).toEqual({
        anyFailure: true,
        anySuccess: false,
        links: [
          {
            publicationId: PUBLICATION_ID,
            publisherProvidedId: 'ppid',
            success: false,
          },
          {
            publicationId: PUBLICATION_ID + '2',
            publisherProvidedId: 'ppid2',
            success: false,
          },
        ],
      });
      expect(openViewSpy).toHaveBeenCalledTimes(1);
      expect(completeViewSpy).not.toHaveBeenCalled();
      expect(toastOpenStub).not.toHaveBeenCalled();
    });

    it('does not close view or open toast on partial success', async () => {
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockResolvedValue();
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});

      expectedResults[0].setSuccess(true);
      expectedResults[1].setSuccess(false);
      expectedResponse.setLinkResultsList(expectedResults);
      expectedResponse.setSuccess(false);

      const resultPromise =
        subscriptionLinkingFlow.startMultipleLinks(MULTI_REQUEST);
      const handler = messageMap[expectedResponse.label()];
      handler(expectedResponse);

      const result = await resultPromise;
      expect(result).toEqual({
        anyFailure: true,
        anySuccess: true,
        links: [
          {
            publicationId: PUBLICATION_ID,
            publisherProvidedId: 'ppid',
            success: true,
          },
          {
            publicationId: PUBLICATION_ID + '2',
            publisherProvidedId: 'ppid2',
            success: false,
          },
        ],
      });
      expect(openViewSpy).toHaveBeenCalledTimes(1);
      expect(completeViewSpy).not.toHaveBeenCalled();
      expect(toastOpenStub).not.toHaveBeenCalled();
    });

    it('handles no link results', async () => {
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockResolvedValue();
      expectedResponse.setLinkResultsList(null);
      expectedResponse.setSuccess(false);

      const resultPromise =
        subscriptionLinkingFlow.startMultipleLinks(MULTI_REQUEST);
      const handler = messageMap[expectedResponse.label()];
      handler(expectedResponse);

      const result = await resultPromise;
      expect(result).toEqual({
        anyFailure: true,
        anySuccess: false,
        links: [],
      });
      expect(openViewSpy).toHaveBeenCalledTimes(1);
    });

    it('throws an error when rejected', async () => {
      const openViewSpy = vi
        .spyOn(runtime.dialogManager(), 'openView')
        .mockRejectedValue(new Error('Dialog error'));

      await expect(
        subscriptionLinkingFlow.startMultipleLinks(MULTI_REQUEST)
      ).rejects.toThrow('Dialog error');
      expect(openViewSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('resolves promise with success=false when cancelled', async () => {
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockResolvedValue();

    const resultPromise =
      subscriptionLinkingFlow.startMultipleLinks(MULTI_REQUEST);

    cancelCallback();

    const result = await resultPromise;
    expect(result).toEqual({
      anySuccess: false,
      anyFailure: true,
      links: [
        {
          publicationId: PUBLICATION_ID,
          publisherProvidedId: 'ppid',
          success: false,
        },
        {
          publicationId: PUBLICATION_ID + '2',
          publisherProvidedId: 'ppid2',
          success: false,
        },
      ],
    });
    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(toastOpenStub).not.toHaveBeenCalled();
  });
});
