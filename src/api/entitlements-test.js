/**
 * Copyright 2019 The Subscribe with Google Authors. All Rights Reserved.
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

import {Entitlement, Entitlements} from './entitlements';

describes.realWin('Entitlements', () => {
  const CURRENT_PRODUCT = 'testpub:product_id';

  let entitlement;
  let entitlements;

  beforeEach(() => {
    entitlement = Entitlement.parseFromJson(null);
    entitlements = new Entitlements('service1', 'RaW', [], null, null);
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
  });

  describe('enables', () => {
    it('handles falsy `product` param', () => {
      expect(entitlement.enables(null)).toBe(false);
    });
  });

  function createEntitlements(entitlements) {
    return new Entitlements(
      'service1',
      'RaW',
      entitlements,
      CURRENT_PRODUCT,
      null
    );
  }

  describe('enablesThisWithCacheableEntitlements', () => {
    it('returns false when no entitlement is found for current product', () => {
      entitlements = createEntitlements([]);
      expect(entitlements.enablesThisWithCacheableEntitlements()).toBe(false);
    });

    it('returns false for entitlement with a metering source', () => {
      entitlements = createEntitlements([
        new Entitlement('google:metering', [CURRENT_PRODUCT], 'token'),
      ]);
      expect(entitlements.enablesThisWithCacheableEntitlements()).toBe(false);
    });

    it('returns true for entitlement with a non-metering source', () => {
      entitlements = createEntitlements([
        new Entitlement('google', [CURRENT_PRODUCT], 'token'),
      ]);
      expect(entitlements.enablesThisWithCacheableEntitlements()).toBe(true);
    });

    it('returns false for entitlement with a 3p dev mode token', () => {
      entitlements = createEntitlements([
        new Entitlement('pub1', [CURRENT_PRODUCT], 'GOOGLE_DEV_MODE_TOKEN'),
      ]);
      expect(entitlements.enablesThisWithCacheableEntitlements()).toBe(false);
    });

    it('returns false for entitlement with a 1p dev mode token', () => {
      entitlements = createEntitlements([
        new Entitlement(
          'google',
          [CURRENT_PRODUCT],
          '{"autoRenewing":false,"orderId":"GOOGLE_DEV_MODE_ORDER",' +
            '"packageName":"GOOGLE_DEV_MODE_PACKAGE",' +
            '"productId":"GOOGLE_DEV_MODE_PRODUCT",' +
            '"purchaseTime":1641340800000,"purchaseState":0,' +
            '"developerPayload":"","purchaseToken":"{}"}'
        ),
      ]);
      expect(entitlements.enablesThisWithCacheableEntitlements()).toBe(false);
    });
  });

  describe('enablesThisWithGoogleDevMode', () => {
    it('returns false when no entitlement is found for current product', () => {
      entitlements = createEntitlements([]);
      expect(entitlements.enablesThisWithGoogleDevMode()).toBe(false);
    });

    it('returns true for entitlement with a 3p dev mode token', () => {
      entitlements = createEntitlements([
        new Entitlement('pub1', [CURRENT_PRODUCT], 'GOOGLE_DEV_MODE_TOKEN'),
      ]);
      expect(entitlements.enablesThisWithGoogleDevMode()).toBe(true);
    });

    it('returns true for entitlement with a 1p dev mode token', () => {
      entitlements = createEntitlements([
        new Entitlement(
          'google',
          [CURRENT_PRODUCT],
          '{"autoRenewing":false,"orderId":"GOOGLE_DEV_MODE_ORDER",' +
            '"packageName":"GOOGLE_DEV_MODE_PACKAGE",' +
            '"productId":"GOOGLE_DEV_MODE_PRODUCT",' +
            '"purchaseTime":1641340800000,"purchaseState":0,' +
            '"developerPayload":"","purchaseToken":"{}"}'
        ),
      ]);
      expect(entitlements.enablesThisWithGoogleDevMode()).toBe(true);
    });
  });

  describe('getEntitlementFor', () => {
    it('warns users if their article needs to define a product ID', () => {
      entitlements.getEntitlementFor(null, null);
      expect(self.console.warn).toHaveBeenCalledWith('SwG needs this article to define a product ID (e.g. example.com:premium). Articles can define a product ID using JSON+LD. SwG can check entitlements after this article defines a product ID.');
    });
  });

  describe('consume', () => {
    it('executes consume handler', () => {
      const consumeHandlerSpy = vi.fn();
      const entitlements = new Entitlements(
        '',
        '',
        [],
        '',
        null,
        consumeHandlerSpy
      );

      expect(consumeHandlerSpy).not.toHaveBeenCalled();
      entitlements.consume();
      expect(consumeHandlerSpy).toHaveBeenCalledTimes(1);
    });
  });
});
