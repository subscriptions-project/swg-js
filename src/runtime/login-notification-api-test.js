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

import {ConfiguredRuntime} from './runtime';
import {LoginNotificationApi} from './login-notification-api';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';

describes.realWin('LoginNotificationApi', (env) => {
  let win;
  let runtime;
  let pageConfig;
  let loginNotificationApi;
  let resultResolver;
  let port;
  const productId = 'pub1:label1';
  const publicationId = 'pub1';

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig(productId);
    runtime = new ConfiguredRuntime(win, pageConfig);
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    loginNotificationApi = new LoginNotificationApi(runtime);
    resultResolver = null;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
  });

  it('should start the flow correctly', async () => {
    const triggerFlowStartedSpy = vi
      .spyOn(runtime.callbacks(), 'triggerFlowStarted')
      .mockImplementation(() => {});
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});
    resultResolver();

    const startPromise = loginNotificationApi.start();
    await loginNotificationApi.openViewPromise;
    await startPromise;

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/loginiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId,
        productId,
        userConsent: false,
      }
    );
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should handle failure', async () => {
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    port.acceptResult = () => Promise.reject(new Error('broken'));
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});

    await expect(loginNotificationApi.start()).rejects.toThrow(/broken/);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });
});
