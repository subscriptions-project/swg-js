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

import {AnalyticsContext} from '../proto/api_messages';
import {ErrorUtils} from '../utils/errors';
import {XhrFetcher} from './fetcher';
import {serializeProtoMessageForUrl} from '../utils/url';
import {serviceUrl} from './services';

const CONTEXT = new AnalyticsContext([
  'AnalyticsContext',
  'embed',
  'tx',
  'refer',
  'utmS',
  'utmC',
  'utmM',
  'sku',
  true,
  [],
  'version',
  'baseUrl',
]);

describes.realWin('XhrFetcher', (env) => {
  let fetcher;
  let win;
  let fetchInit;
  let fetchUrl;

  beforeEach(() => {
    win = env.win;
    fetchInit = null;
    fetchUrl = null;
    vi.spyOn(win, 'fetch').mockImplementation((url, init) => {
      fetchInit = init;
      fetchUrl = url;
      return Promise.resolve({text: () => Promise.resolve('{}')});
    });
    fetcher = new XhrFetcher(win);
  });

  describe('Beacon', () => {
    it('should send beacon', () => {
      let receivedUrl = null;
      let receivedBody = null;
      vi.spyOn(navigator, 'sendBeacon').mockImplementation((url, body) => {
        receivedUrl = url;
        receivedBody = body;
      });

      const sentUrl = serviceUrl('clientlogs');
      fetcher.sendBeacon(sentUrl, CONTEXT);

      const expectedBlob = new Blob(
        ['f.req=' + serializeProtoMessageForUrl(CONTEXT)],
        {type: 'application/x-www-form-urlencoded;charset=UTF-8'}
      );
      expect(receivedBody).toEqual(expectedBlob);
      expect(receivedUrl).toBe(sentUrl);
    });
  });

  describe('Fetch', () => {
    let sentInit;
    const sentUrl = 'url?f.req=' + encodeURIComponent(JSON.stringify({}));

    afterEach(() => {
      expect(fetchUrl).toBe(sentUrl);
      expect(fetchInit).toEqual(sentInit);
    });

    it('should pass through to fetch', () => {
      sentInit = {};
      fetcher.fetch(sentUrl, sentInit);
    });

    it('should fetch credentialed JSON', async () => {
      sentInit = {
        method: 'GET',
        headers: {'Accept': 'text/plain, application/json'},
        credentials: 'include',
      };
      await fetcher.fetchCredentialedJson(sentUrl);
    });

    it('should fetch credentialed JSON with safety prefix', async () => {
      vi.restoreAllMocks();
      vi.spyOn(win, 'fetch').mockImplementation((url, init) => {
        fetchInit = init;
        fetchUrl = url;
        return Promise.resolve({
          text: () => Promise.resolve(")]}'\n{}"),
        });
      });
      sentInit = {
        method: 'GET',
        headers: {'Accept': 'text/plain, application/json'},
        credentials: 'include',
      };
      const response = await fetcher.fetchCredentialedJson(sentUrl);
      expect(response).toEqual({});
    });

    it('should post json', async () => {
      vi.restoreAllMocks();
      vi.spyOn(win, 'fetch').mockImplementation((url, init) => {
        fetchInit = init;
        fetchUrl = url;
        return Promise.resolve({
          text: () => Promise.resolve(")]}'\n{}"),
        });
      });
      sentInit = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        credentials: 'include',
        body: 'f.req=' + serializeProtoMessageForUrl(CONTEXT),
      };
      const response = await fetcher.sendPost(sentUrl, CONTEXT);
      expect(response).toEqual({});
    });

    it('suggests devs look at Publisher Center setup when a fetch fails', async () => {
      // Make `fetch` method fail.
      const errorMessage = 'Woops';
      vi.restoreAllMocks();
      vi.spyOn(win, 'fetch').mockImplementation(() =>
        Promise.reject(errorMessage)
      );

      // Pass the `afterEach` expectations.
      sentInit = null;
      fetchUrl = sentUrl;

      // Verify original error message is augmented with a mention of Publisher Center.
      const fetchPromise = fetcher.fetch(sentUrl, CONTEXT);
      await expect(fetchPromise).rejects.toThrow('Publisher Center');
      await expect(fetchPromise).rejects.toThrow(errorMessage);
    });

    it("should throw error if post json's response cannot be parsed", async () => {
      vi.restoreAllMocks();
      const throwAsyncStub = vi
        .spyOn(ErrorUtils, 'throwAsync')
        .mockImplementation(() => {});
      vi.spyOn(win, 'fetch').mockImplementation((url, init) => {
        fetchInit = init;
        fetchUrl = url;
        return Promise.resolve({
          text: () => Promise.resolve(")]}'\n{{}"),
        });
      });
      sentInit = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        credentials: 'include',
        body: 'f.req=' + serializeProtoMessageForUrl(CONTEXT),
      };
      const response = await fetcher.sendPost(sentUrl, CONTEXT);
      expect(throwAsyncStub.mock.calls.length).toBe(1);
      expect(response).toEqual({});
    });
  });
});
