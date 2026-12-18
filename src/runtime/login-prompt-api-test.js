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
import {LoginPromptApi} from './login-prompt-api';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';

describes.realWin('LoginPromptApi', (env) => {
  let win;
  let runtime;
  let pageConfig;
  let loginPromptApi;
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
    loginPromptApi = new LoginPromptApi(runtime);
    resultResolver = null;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
  });

  it('should start the flow correctly', async () => {
    const triggerFlowStartedSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowStarted'
    );
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});

    resultResolver();

    const startPromise = loginPromptApi.start();
    await loginPromptApi.openViewPromise;
    await startPromise;

    expect(triggerFlowStartedSpy).toHaveBeenCalledTimes(1);
    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/loginiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId,
        productId,
        userConsent: true,
      }
    );
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should handle cancel', async () => {
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});

    port.acceptResult = () =>
      Promise.reject(new DOMException('cancel', 'AbortError'));
    await expect(loginPromptApi.start()).rejects.toThrow(/cancel/);

    expect(triggerFlowCanceledSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should handle failure', async () => {
    const triggerFlowCanceledSpy = vi.spyOn(
      runtime.callbacks(),
      'triggerFlowCanceled'
    );
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});

    port.acceptResult = () => Promise.reject(new Error('broken'));
    await expect(loginPromptApi.start()).rejects.toThrow(/broken/);

    expect(triggerFlowCanceledSpy).not.toHaveBeenCalled();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });
});
