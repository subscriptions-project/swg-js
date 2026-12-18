/**
 * Copyright 2024 The Subscribe with Google Authors. All Rights Reserved.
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

import {AddPreferredSourceFlow} from './add-preferred-source-flow';
import {
  AddPreferredSourceResponse,
  AddPreferredSourceStatus,
} from '../proto/api_messages';
import {ClientConfigManager} from './client-config-manager';
import {ConfiguredRuntime} from './runtime';
import {PageConfig} from '../model/page-config';

describes.realWin('AddPreferredSourceFlow', (env) => {
  let win;
  let runtime;
  let clientConfigManager;
  let flow;

  beforeEach(() => {
    win = env.win;
    runtime = new ConfiguredRuntime(win, new PageConfig('pub1:label1', true));
    clientConfigManager = new ClientConfigManager(runtime);
    vi.spyOn(runtime, 'clientConfigManager').mockReturnValue(
      clientConfigManager
    );
    flow = new AddPreferredSourceFlow(runtime);
  });

  it('starts flow in popup window with default language and source URL without registering duplicate onResult', async () => {
    const encodedSource = encodeURIComponent(win.location.href);
    const onResultSpy = vi.spyOn(runtime.activities(), 'onResult');
    const openPopupSpy = vi
      .spyOn(runtime.activities(), 'openPopupWithMessaging')
      .mockResolvedValue();

    await flow.start();

    expect(onResultSpy).not.toHaveBeenCalled();
    expect(openPopupSpy).toHaveBeenCalledTimes(1);
    expect(openPopupSpy).toHaveBeenCalledWith(
      'addPreferredSource',
      expect.toSatisfy(
        (url) =>
          url.includes('/addpreferredsource') &&
          url.includes('hl=en') &&
          url.includes(`source=${encodedSource}`)
      ),
      '_blank',
      expect.objectContaining({source: win.location.href}),
      expect.any(Object)
    );
  });

  it('prefers explicit options.language over clientConfigManager', async () => {
    const customFlow = new AddPreferredSourceFlow(runtime, {language: 'de'});
    const onResultSpy = vi.spyOn(runtime.activities(), 'onResult');
    const openPopupSpy = vi
      .spyOn(runtime.activities(), 'openPopupWithMessaging')
      .mockResolvedValue();

    await customFlow.start();

    expect(onResultSpy).not.toHaveBeenCalled();
    expect(openPopupSpy).toHaveBeenCalledTimes(1);
    expect(openPopupSpy).toHaveBeenCalledWith(
      'addPreferredSource',
      expect.toSatisfy((url) => url.includes('hl=de')),
      '_blank',
      expect.any(Object),
      expect.any(Object)
    );
  });

  it('passes custom language from clientConfigManager', async () => {
    vi.spyOn(clientConfigManager, 'getLanguage').mockReturnValue('fr-FR');
    const onResultSpy = vi.spyOn(runtime.activities(), 'onResult');
    const openPopupSpy = vi
      .spyOn(runtime.activities(), 'openPopupWithMessaging')
      .mockResolvedValue();

    await flow.start();

    expect(onResultSpy).not.toHaveBeenCalled();
    expect(openPopupSpy).toHaveBeenCalledTimes(1);
    expect(openPopupSpy).toHaveBeenCalledWith(
      'addPreferredSource',
      expect.toSatisfy((url) => url.includes('hl=fr-FR')),
      '_blank',
      expect.any(Object),
      expect.any(Object)
    );
  });

  describe('configurePending', () => {
    let onResultCallback;
    let onResponse;
    let port;

    beforeEach(() => {
      onResponse = vi.fn();
      port = {
        acceptResult: () =>
          Promise.resolve({
            data: [
              'AddPreferredSourceResponse',
              AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
              'TestSite',
            ],
            origin: 'https://news.google.com',
            originVerified: true,
            secureChannel: true,
          }),
      };
      const onResultSpy = vi
        .spyOn(runtime.activities(), 'onResult')
        .mockImplementation((_requestId, callback) => {
          onResultCallback = callback;
        });

      AddPreferredSourceFlow.configurePending(runtime, onResponse);

      expect(onResultSpy).toHaveBeenCalledTimes(1);
      expect(onResultSpy).toHaveBeenCalledWith(
        'addPreferredSource',
        expect.any(Function)
      );
    });

    it('delivers parsed AddPreferredSourceResponse from verified popup port', async () => {
      await onResultCallback(port);

      const expected = new AddPreferredSourceResponse([
        'AddPreferredSourceResponse',
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
        'TestSite',
      ]);
      expect(onResponse).toHaveBeenCalledTimes(1);
      expect(onResponse).toHaveBeenCalledWith(expected);
    });

    it('delivers parsed AddPreferredSourceResponse from verified redirect port', async () => {
      port.acceptResult = () =>
        Promise.resolve({
          data: [
            'AddPreferredSourceResponse',
            AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED,
            'TestSite',
          ],
          origin: 'https://news.google.com',
          originVerified: true,
          secureChannel: false,
        });

      await onResultCallback(port);

      const expected = new AddPreferredSourceResponse([
        'AddPreferredSourceResponse',
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED,
        'TestSite',
      ]);
      expect(onResponse).toHaveBeenCalledTimes(1);
      expect(onResponse).toHaveBeenCalledWith(expected);
    });

    it('ignores result when originVerified is false', async () => {
      port.acceptResult = () =>
        Promise.resolve({
          data: [
            'AddPreferredSourceResponse',
            AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
            'Spoof',
          ],
          origin: 'https://news.google.com',
          originVerified: false,
          secureChannel: false,
        });

      await onResultCallback(port);

      expect(onResponse).not.toHaveBeenCalled();
    });

    it('ignores result when data is null or non-array', async () => {
      port.acceptResult = () =>
        Promise.resolve({
          data: null,
          origin: 'https://news.google.com',
          originVerified: true,
          secureChannel: false,
        });

      await onResultCallback(port);

      expect(onResponse).not.toHaveBeenCalled();
    });

    it('ignores result when acceptResult rejects on cancellation', async () => {
      port.acceptResult = () =>
        Promise.reject(new DOMException('AbortError', 'AbortError'));

      await onResultCallback(port);

      expect(onResponse).not.toHaveBeenCalled();
    });
  });
});
