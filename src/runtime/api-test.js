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

import {DeferredAccountCreationResponse} from '../api/deferred-account-creation';
import {Entitlement, Entitlements} from '../api/entitlements';
import {PurchaseData, SubscribeResponse} from '../api/subscribe-response';
import {UserData} from '../api/user-data';

describe('Entitlements', () => {
  let ackSpy;

  beforeEach(() => {
    ackSpy = vi.fn();
  });

  it('should return properties', () => {
    const ents = new Entitlements('service1', 'RaW', [], null, ackSpy);
    expect(ents.service).toBe('service1');
    expect(ents.raw).toBe('RaW');
    expect(ents.entitlements).toEqual([]);
    expect(ents.enablesAny()).toBe(false);
  });

  it('should ack receipt', () => {
    const ents = new Entitlements('service1', 'RaW', [], null, ackSpy);
    expect(ackSpy).not.toHaveBeenCalled();
    ents.ack();
    expect(ackSpy).toHaveBeenCalledTimes(1);
    expect(ackSpy).toHaveBeenCalledWith(ents);

    const clone = ents.clone();
    expect(ackSpy).toHaveBeenCalledTimes(1);
    clone.ack();
    expect(ackSpy).toHaveBeenCalledTimes(2);
    expect(ackSpy.mock.calls[1][0]).toBe(clone);
  });

  it('should test products', () => {
    const list = [
      new Entitlement(
        'source1',
        ['product1', 'product2'],
        'token1',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId'
      ),
      new Entitlement(
        'source2',
        ['product2', 'product3'],
        'token2',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId'
      ),
    ];
    const ents = new Entitlements('service1', 'RaW', list, 'product1', ackSpy);
    expect(ents.enablesAny()).toBe(true);
    expect(ents.enablesThis()).toBe(true);
    expect(ents.enables('product1')).toBe(true);
    expect(ents.enables('product2')).toBe(true);
    expect(ents.enables('product3')).toBe(true);
    expect(ents.enables('product4')).toBe(false);
    expect(ents.getEntitlementFor('product1')).toBe(list[0]);
    expect(ents.getEntitlementFor('product2')).toBe(list[0]);
    expect(ents.getEntitlementFor('product3')).toBe(list[1]);
    expect(ents.getEntitlementFor('product4')).toBeNull();
    expect(ents.getEntitlementForThis()).toBe(list[0]);

    expect(ents.enablesAny('source1')).toBe(true);
    expect(ents.enablesAny('source2')).toBe(true);
    expect(ents.enablesAny('source3')).toBe(false); // Unknown source.
    expect(ents.enablesThis('source1')).toBe(true);
    expect(ents.enablesThis('source2')).toBe(false); // No "product1".
    expect(ents.enablesThis('source3')).toBe(false); // Unknown source.
    expect(ents.enables('product1', 'source1')).toBe(true);
    expect(ents.enables('product1', 'source2')).toBe(false); // No "product1"
    expect(ents.enables('product2', 'source1')).toBe(true);
    expect(ents.enables('product2', 'source2')).toBe(true);
    expect(ents.enables('product3', 'source1')).toBe(false); // No "product3"
    expect(ents.enables('product3', 'source2')).toBe(true);
    expect(ents.enables('product4', 'source1')).toBe(false); // No "product4".
    expect(ents.enables('product4', 'source2')).toBe(false); // No "product4".
    expect(ents.getEntitlementFor('product1', 'source1')).toBe(list[0]);
    expect(ents.getEntitlementFor('product1', 'source2')).toBeNull();
    expect(ents.getEntitlementFor('product2', 'source1')).toBe(list[0]);
    expect(ents.getEntitlementFor('product2', 'source2')).toBe(list[1]);
    expect(ents.getEntitlementFor('product3', 'source1')).toBeNull();
    expect(ents.getEntitlementFor('product3', 'source2')).toBe(list[1]);
    expect(ents.getEntitlementFor('product4', 'source1')).toBeNull();
    expect(ents.getEntitlementFor('product4', 'source2')).toBeNull();
    expect(ents.getEntitlementForThis('source1')).toBe(list[0]);
    expect(ents.getEntitlementForThis('source2')).toBeNull(); // No "product1".
    expect(ents.getEntitlementForThis('source3')).toBeNull(); // No source.

    // Change current product.
    ents.product_ = 'product2';
    expect(ents.getEntitlementForThis('source1')).toBe(list[0]);
    expect(ents.getEntitlementForThis('source2')).toBe(list[1]);

    // Just source.
    expect(ents.getEntitlementForSource('source1')).toBe(list[0]);
    expect(ents.getEntitlementForSource('source2')).toBe(list[1]);
    expect(ents.getEntitlementForSource('source3')).toBeNull(); // No source.
  });

  it('should match products by wildcard in entitlement', () => {
    const list = [
      new Entitlement(
        'source1',
        ['pub:*'],
        'token1',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId'
      ),
    ];
    const ents = new Entitlements(
      'service1',
      'RaW',
      list,
      'pub:product1',
      ackSpy
    );
    expect(ents.enablesAny()).toBe(true);
    expect(ents.enablesThis()).toBe(true);
    expect(ents.enables('pub:product1')).toBe(true);
    expect(ents.enables('pub:product2')).toBe(true);
    expect(ents.enables('product3')).toBe(false); // Empty publication.
    expect(ents.enables('otr:product4')).toBe(false); // Different publication.
    expect(ents.getEntitlementFor('pub:product1')).toBe(list[0]);
    expect(ents.getEntitlementFor('pub:product2')).toBe(list[0]);
    expect(ents.getEntitlementFor('product3')).toBeNull();
    expect(ents.getEntitlementFor('otr:product4')).toBeNull();
    expect(ents.getEntitlementForThis()).toBe(list[0]);

    expect(ents.enablesAny('source1')).toBe(true);
    expect(ents.enablesAny('source2')).toBe(false); // Unknown source.
    expect(ents.enablesThis('source1')).toBe(true);
    expect(ents.enablesThis('source2')).toBe(false); // Unknown source.
  });

  it('should match products by wildcard in product id', () => {
    const list = [
      new Entitlement(
        'source1',
        ['pub:test'],
        'token1',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId'
      ),
    ];
    const ents = new Entitlements('service1', 'RaW', list, 'pub:*', ackSpy);
    expect(ents.enablesAny()).toBe(true);
    expect(ents.enablesThis()).toBe(true);
    expect(ents.enables('pub:product1')).toBe(false);
    expect(ents.enables('pub:*')).toBe(true);
    expect(ents.enables('product3')).toBe(false); // Empty publication.
    expect(ents.enables('otr:*')).toBe(false); // Different publication.
    expect(ents.getEntitlementFor('pub:*')).toBe(list[0]);
    expect(ents.getEntitlementFor('product3')).toBeNull();
    expect(ents.getEntitlementFor('otr:product4')).toBeNull();
    expect(ents.getEntitlementForThis()).toBe(list[0]);

    expect(ents.enablesAny('source1')).toBe(true);
    expect(ents.enablesAny('source2')).toBe(false); // Unknown source.
    expect(ents.enablesThis('source1')).toBe(true);
    expect(ents.enablesThis('source2')).toBe(false); // Unknown source.
  });

  it('should clone', () => {
    const list = [
      new Entitlement(
        'source1',
        ['product1', 'product2'],
        'token1',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId1'
      ),
      new Entitlement(
        'source2',
        ['product2', 'product3'],
        'token2',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId2'
      ),
    ];
    const ents = new Entitlements('service1', 'RaW', list, 'product1', ackSpy);
    const cloned = ents.clone();
    expect(cloned.raw).toBe('RaW');
    expect(cloned.json()).toEqual({
      service: 'service1',
      entitlements: [
        {
          source: 'source1',
          products: ['product1', 'product2'],
          subscriptionToken: 'token1',
          readerId: 'readerId1',
        },
        {
          source: 'source2',
          products: ['product2', 'product3'],
          subscriptionToken: 'token2',
          readerId: 'readerId2',
        },
      ],
      isReadyToPay: false,
    });
  });

  it('should always test as false for a null product', () => {
    const list = [
      new Entitlement(
        '',
        ['product1', 'product2'],
        'token1',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId'
      ),
      new Entitlement(
        '',
        ['product2', 'product3'],
        'token2',
        /* subscriptionTokenContents= */ undefined,
        /* subscriptionTimestamp= */ null,
        'readerId'
      ),
    ];
    const ents = new Entitlements('service1', 'RaW', list, null, ackSpy);
    expect(ents.enablesAny()).toBe(true);
    expect(ents.enablesThis()).toBe(false);
  });

  describe('parseListFromJson', () => {
    it('should parse a json object with a single product', () => {
      const list = Entitlement.parseListFromJson({
        products: ['product1'],
        subscriptionToken: 'token1',
        readerId: 'readerId',
      });
      expect(list).toHaveLength(1);
      expect(list[0].json()).toEqual({
        source: '',
        products: ['product1'],
        subscriptionToken: 'token1',
        readerId: 'readerId',
      });
    });

    it('should parse a json object with multiple products', () => {
      const list = Entitlement.parseListFromJson({
        products: ['product1', 'product2'],
        subscriptionToken: 'token1',
      });
      expect(list).toHaveLength(1);
      expect(list[0].json()).toEqual({
        source: '',
        products: ['product1', 'product2'],
        subscriptionToken: 'token1',
        readerId: undefined,
      });
    });

    it('should parse a json array with multiple products', () => {
      const list = Entitlement.parseListFromJson([
        {
          products: ['product1', 'product2'],
          subscriptionToken: 'token1',
        },
        {
          products: ['product2', 'product3'],
          subscriptionToken: 'token2',
        },
      ]);
      expect(list).toHaveLength(2);
      expect(list[0].json()).toEqual({
        source: '',
        products: ['product1', 'product2'],
        subscriptionToken: 'token1',
        readerId: undefined,
      });
      expect(list[1].json()).toEqual({
        source: '',
        products: ['product2', 'product3'],
        subscriptionToken: 'token2',
        readerId: undefined,
      });
    });

    it('should parse an empty source', () => {
      const list = Entitlement.parseListFromJson({
        product: 'product1',
      });
      expect(list[0].source).toBe('');
    });

    it('should parse a non-empty source', () => {
      const list = Entitlement.parseListFromJson({
        source: 'pub1',
        product: 'product1',
      });
      expect(list[0].source).toBe('pub1');
    });
  });
});

describe('PurchaseData', () => {
  let pd;

  beforeEach(() => {
    pd = new PurchaseData('RAW', 'SIG');
  });

  it('should correctly initialize', () => {
    expect(pd.raw).toBe('RAW');
    expect(pd.data).toBe('RAW');
    expect(pd.signature).toBe('SIG');
  });

  it('should clone correctly', () => {
    const clone = pd.clone();
    expect(clone).not.toBe(pd);
    expect(clone).toEqual(pd);
    expect(clone.raw).toBe('RAW');
    expect(clone.data).toBe('RAW');
    expect(clone.signature).toBe('SIG');
  });

  it('should export json', () => {
    expect(pd.json()).toEqual({
      'data': 'RAW',
      'signature': 'SIG',
    });
  });
});

describe('SubscribeResponse', () => {
  let sr, pd, ud, entitlements, complete, promise;

  beforeEach(() => {
    pd = new PurchaseData('PD_RAW', 'PD_SIG');
    ud = new UserData('ID_TOKEN', {sub: '1234'});
    entitlements = new Entitlements('service1', 'RaW', [], null, () => {});
    promise = Promise.resolve();
    complete = () => promise;
    sr = new SubscribeResponse('SR_RAW', pd, ud, entitlements, null, complete);
  });

  it('should still support absent entitlements', () => {
    // TODO(dvoytenko, #400): cleanup once entitlements is launched everywhere.
    sr = new SubscribeResponse('SR_RAW', pd, ud, null, null, complete);
    expect(sr.entitlements).toBeNull();
    expect(sr.clone().entitlements).toBeNull();
    expect(sr.json()).toEqual({
      'purchaseData': pd.json(),
      'userData': ud.json(),
      'entitlements': null,
      'productType': null,
      'oldSku': null,
      'swgUserToken': null,
    });
    expect(sr.complete()).toBe(promise);
  });

  it('should initialize correctly', () => {
    expect(sr.raw).toBe('SR_RAW');
    expect(sr.purchaseData).toBe(pd);
    expect(sr.userData).toBe(ud);
    expect(sr.entitlements).toBe(entitlements);
    expect(sr.complete()).toBe(promise);
  });

  it('should clone', () => {
    const clone = sr.clone();
    expect(clone).not.toBe(sr);
    expect(clone).toEqual(sr);
    expect(clone.raw).toBe('SR_RAW');
    expect(clone.purchaseData).toBe(pd);
    expect(clone.userData).toBe(ud);
    expect(clone.entitlements).toBe(entitlements);
    expect(clone.complete()).toBe(promise);
  });

  it('should export json', () => {
    expect(sr.json()).toEqual({
      'purchaseData': pd.json(),
      'userData': ud.json(),
      'entitlements': entitlements.json(),
      'productType': null,
      'oldSku': null,
      'swgUserToken': null,
    });
  });
});

describe('UserData', () => {
  let userData;

  beforeEach(() => {
    userData = new UserData('ID_TOKEN', {
      'sub': 'id1',
      'email': 'id1@email.org',
      'email_verified': true,
      'name': 'Id One',
      'picture': 'https://example.org/avatar/test',
      'given_name': 'Id',
      'family_name': 'One',
    });
  });

  it('should correctly initialize', () => {
    expect(userData.idToken).toBe('ID_TOKEN');
    expect(userData.id).toBe('id1');
    expect(userData.email).toBe('id1@email.org');
    expect(userData.emailVerified).toBe(true);
    expect(userData.name).toBe('Id One');
    expect(userData.givenName).toBe('Id');
    expect(userData.familyName).toBe('One');
    expect(userData.pictureUrl).toBe('https://example.org/avatar/test');
  });

  it('should clone correctly', () => {
    const clone = userData.clone();
    expect(clone).not.toBe(userData);
    expect(clone).toEqual(userData);
    expect(clone.idToken).toBe('ID_TOKEN');
    expect(clone.id).toBe('id1');
    expect(clone.email).toBe('id1@email.org');
    expect(userData.emailVerified).toBe(true);
    expect(clone.name).toBe('Id One');
    expect(clone.givenName).toBe('Id');
    expect(clone.familyName).toBe('One');
    expect(clone.pictureUrl).toBe('https://example.org/avatar/test');
  });

  it('should export json', () => {
    expect(userData.json()).toEqual({
      'id': 'id1',
      'email': 'id1@email.org',
      'emailVerified': true,
      'name': 'Id One',
      'givenName': 'Id',
      'familyName': 'One',
      'pictureUrl': 'https://example.org/avatar/test',
    });
  });
});

describe('DeferredAccountCreationResponse', () => {
  let ents, dacr, pd, pd2, ud, complete, promise;

  beforeEach(() => {
    ents = new Entitlements(
      'service1',
      'RaW',
      [new Entitlement('source1', ['product1', 'product2'], 'token1')],
      'product1',
      () => {}
    );
    pd = new PurchaseData('PD_RAW', 'PD_SIG');
    pd2 = new PurchaseData('PD_RAW2', 'PD_SIG2');
    ud = new UserData('ID_TOKEN', {sub: '1234'});
    promise = Promise.resolve();
    complete = () => promise;
    dacr = new DeferredAccountCreationResponse(ents, ud, [pd, pd2], complete);
  });

  it('should initialize correctly', () => {
    expect(dacr.entitlements).toBe(ents);
    expect(dacr.userData).toBe(ud);
    expect(dacr.purchaseDataList).toEqual([pd, pd2]);
    expect(dacr.purchaseData).toBe(pd);
    expect(dacr.complete()).toBe(promise);
  });

  it('should clone', () => {
    const clone = dacr.clone();
    expect(clone).not.toBe(dacr);
    expect(clone).toEqual(dacr);
    expect(clone.entitlements).toBe(ents);
    expect(clone.purchaseDataList).toEqual([pd, pd2]);
    expect(clone.purchaseData).toBe(pd);
    expect(clone.userData).toBe(ud);
    expect(clone.complete()).toBe(promise);
  });

  it('should export json', () => {
    expect(dacr.json()).toEqual({
      'entitlements': ents.json(),
      'userData': ud.json(),
      'purchaseDataList': [pd.json(), pd2.json()],
      'purchaseData': pd.json(),
    });
  });
});
