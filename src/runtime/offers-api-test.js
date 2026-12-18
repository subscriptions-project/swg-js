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

import {OffersApi} from './offers-api';
import {PageConfig} from '../model/page-config';
import {XhrFetcher} from './fetcher';

describes.realWin('OffersApi', (env) => {
  let offersApi;
  let pageConfig;
  let fetcher;

  beforeEach(() => {
    pageConfig = new PageConfig('pub1:label1');
    fetcher = new XhrFetcher(env.win);
    offersApi = new OffersApi(pageConfig, fetcher);
  });

  it('should fetch with default product', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pub1/offers?label=pub1%3Alabel1';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({offers: [{skuId: '1'}, {skuId: '2'}]});

    const offers = await offersApi.getOffers();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
    expect(offers).toEqual([{skuId: '1'}, {skuId: '2'}]);
  });

  it('should fetch with a different product', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pub1/offers?label=pub1%3Alabel2';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({offers: [{skuId: '1'}, {skuId: '2'}]});

    const offers = await offersApi.getOffers('pub1:label2');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
    expect(offers).toEqual([{skuId: '1'}, {skuId: '2'}]);
  });

  it('should fetch empty response', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pub1/offers?label=pub1%3Alabel1';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({});

    const offers = await offersApi.getOffers();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
    expect(offers).toEqual([]);
  });

  it('rejects falsy offers', () => {
    const fetchSpy = vi.spyOn(fetcher, 'fetchCredentialedJson');

    expect(() => offersApi.getOffers(false)).toThrow(
      'getOffers requires productId in config or arguments'
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
