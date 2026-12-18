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
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {WaitForSubscriptionLookupApi} from './wait-for-subscription-lookup-api';

describes.realWin('WaitForSubscriptionLookupApi', (env) => {
  let win;
  let runtime;
  let pageConfig;
  let waitingApi;
  let accountPromise;
  let resultResolver;
  let port;
  const productId = 'pub1:label1';
  const publicationId = 'pub1';
  const account = 'found account!';

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig(productId);
    runtime = new ConfiguredRuntime(win, pageConfig);
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    accountPromise = Promise.resolve(account);
    waitingApi = new WaitForSubscriptionLookupApi(runtime, accountPromise);
    resultResolver = null;
    const resultPromise = new Promise((resolve) => {
      resultResolver = resolve;
    });
    port.acceptResult = () => resultPromise;
  });

  it('should start the flow correctly', async () => {
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});
    const startPromise = waitingApi.start();
    await waitingApi.openViewPromise;
    await startPromise;
    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      'https://news.google.com/swg/ui/v1/waitforsubscriptionlookupiframe?_=_',
      {
        _client: 'SwG 0.0.0',
        publicationId,
        productId,
      }
    );
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should return the account on success', async () => {
    const foundAccount = await waitingApi.start();
    expect(foundAccount).toBe(account);
  });

  it('it should fail correctly', async () => {
    const noAccountFound = 'no account found';
    accountPromise = Promise.reject(noAccountFound);
    waitingApi = new WaitForSubscriptionLookupApi(runtime, accountPromise);
    resultResolver(Promise.reject(new Error(noAccountFound)));

    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});
    await expect(waitingApi.start()).rejects.toThrow(noAccountFound);
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should reject null account promise', async () => {
    waitingApi = new WaitForSubscriptionLookupApi(runtime, null);
    const completeViewSpy = vi
      .spyOn(runtime.dialogManager(), 'completeView')
      .mockImplementation(() => {});
    await expect(waitingApi.start()).rejects.toThrow(
      'No account promise provided'
    );
    expect(completeViewSpy).toHaveBeenCalledTimes(1);
  });
});
