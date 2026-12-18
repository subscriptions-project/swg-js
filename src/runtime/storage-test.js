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

import {PageConfig} from '../model/page-config';
import {Storage, pruneTimestamps} from './storage';
import {StorageKeysWithoutPublicationIdSuffix} from '../utils/constants';

class WebStorageStub {
  getItem(unusedKey) {}
  setItem(unusedKey, unusedValue) {}
  removeItem(unusedKey) {}
}

describes.realWin('Storage', (env) => {
  let win;
  let sessionStorage;
  let localStorage;
  let storage;
  let pageConfig;
  const productId = 'pubId:label1';

  beforeEach(() => {
    win = env.win;
    sessionStorage = new WebStorageStub();
    vi.spyOn(sessionStorage, 'getItem');
    vi.spyOn(sessionStorage, 'setItem');
    vi.spyOn(sessionStorage, 'removeItem');
    Object.defineProperty(win, 'sessionStorage', {value: sessionStorage});
    localStorage = new WebStorageStub();
    vi.spyOn(localStorage, 'getItem');
    vi.spyOn(localStorage, 'setItem');
    vi.spyOn(localStorage, 'removeItem');
    Object.defineProperty(win, 'localStorage', {value: localStorage});
    pageConfig = new PageConfig(productId);

    storage = new Storage(win, pageConfig);
  });

  describe('Session storage', () => {
    afterEach(() => {
      expect(localStorage.getItem).not.toHaveBeenCalled();
      expect(localStorage.setItem).not.toHaveBeenCalled();
      expect(localStorage.removeItem).not.toHaveBeenCalled();
    });

    describe('if not available', () => {
      it('get should return null', async () => {
        Object.defineProperty(win, 'sessionStorage', {value: null});
        expect(await storage.get('baseKey')).toBeNull();
        expect(sessionStorage.getItem).not.toHaveBeenCalled();
      });

      it('set should store the value in the instance variable', async () => {
        Object.defineProperty(win, 'sessionStorage', {value: null});
        await storage.set('baseKey', 'one');

        expect(await storage.get('baseKey')).toBe('one');
        expect(sessionStorage.getItem).not.toHaveBeenCalled();
        expect(sessionStorage.setItem).not.toHaveBeenCalled();
      });

      it('remove should remove the value from the instance variable', async () => {
        Object.defineProperty(win, 'sessionStorage', {value: null});
        await storage.set('baseKey', 'one');
        await storage.remove('baseKey');

        expect(await storage.get('baseKey')).toBeNull();
        expect(sessionStorage.getItem).not.toHaveBeenCalled();
        expect(sessionStorage.removeItem).not.toHaveBeenCalled();
      });
    });

    describe('get', () => {
      it('should return fresh value from old key fallback', async () => {
        sessionStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce('one');

        expect(await storage.get('baseKey')).toBe('one');
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return null value if not in the storage', async () => {
        sessionStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce(null);

        expect(await storage.get('baseKey')).toBeNull();
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return cached value from old key fallback', async () => {
        sessionStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce('one');

        expect(await storage.get('baseKey')).toBe('one');
        expect(await storage.get('baseKey')).toBe('one');
        // Only executed once per key.
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return null value if storage fails', async () => {
        sessionStorage.getItem
          .mockReturnValueOnce(null)
          .mockImplementationOnce(() => {
            throw new Error('intentional');
          });

        expect(await storage.get('baseKey')).toBeNull();
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return value using new key', async () => {
        sessionStorage.getItem.mockReturnValueOnce('originalValue_newKey');

        expect(await storage.get('baseKey')).toBe('originalValue_newKey');
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId'
        );
      });

      it('should return cached value from new key', async () => {
        sessionStorage.getItem.mockReturnValueOnce('originalValue_newKey');

        expect(await storage.get('baseKey')).toBe('originalValue_newKey');
        expect(await storage.get('baseKey')).toBe('originalValue_newKey');
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId'
        );
      });
    });

    describe('set', () => {
      it('should set a value using new key and remove old key', async () => {
        await storage.set('baseKey', 'one');

        expect(await storage.get('baseKey')).toBe('one');
        expect(sessionStorage.getItem).not.toHaveBeenCalled();
        expect(sessionStorage.removeItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.removeItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey'
        );
        expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );
      });

      it('should set a value with failing storage', async () => {
        sessionStorage.setItem.mockImplementationOnce(() => {
          throw new Error('intentional');
        });
        await storage.set('baseKey', 'one');

        expect(await storage.get('baseKey')).toBe('one');
        expect(sessionStorage.removeItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.removeItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey'
        );
        expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );
      });
    });

    describe('remove', () => {
      it('should remove a value using new key', async () => {
        await storage.set('baseKey', 'one');
        expect(sessionStorage.removeItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.removeItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey'
        );
        expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );

        await storage.remove('baseKey');
        expect(sessionStorage.removeItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.removeItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey:pubId'
        );

        sessionStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce(null);
        expect(await storage.get('baseKey')).toBeNull();
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should remove a value with failing storage', async () => {
        await storage.set('baseKey', 'one');
        sessionStorage.removeItem.mockImplementationOnce(() => {
          throw new Error('intentional');
        });
        await storage.remove('baseKey');

        sessionStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce(null);
        expect(await storage.get('baseKey')).toBeNull();
        expect(sessionStorage.removeItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.removeItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey'
        );
        expect(sessionStorage.removeItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
        expect(sessionStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );
        expect(sessionStorage.getItem).toHaveBeenCalledTimes(2);
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(sessionStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });
    });

    it('should use old key if the baseKey belongs to StorageKeysWithoutPublicationIdSuffix', async () => {
      sessionStorage.getItem.mockReturnValueOnce(null);

      expect(
        await storage.get(StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES)
      ).toBeNull();
      expect(sessionStorage.getItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem).toHaveBeenCalledWith(
        `subscribe.google.com:${StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES}`
      );

      await storage.set(
        StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES,
        'tax'
      );
      expect(sessionStorage.removeItem).not.toHaveBeenCalled();
      expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.setItem).toHaveBeenCalledWith(
        `subscribe.google.com:${StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES}`,
        'tax'
      );
    });
  });

  describe('Local storage', () => {
    afterEach(() => {
      expect(sessionStorage.getItem).not.toHaveBeenCalled();
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
      expect(sessionStorage.removeItem).not.toHaveBeenCalled();
    });

    describe('if not available', () => {
      it('get should return null', async () => {
        Object.defineProperty(win, 'localStorage', {value: null});
        expect(
          await storage.get('baseKey', /* useLocalStorage */ true)
        ).toBeNull();
        expect(localStorage.getItem).not.toHaveBeenCalled();
      });

      it('set should store the value in the instance variable', async () => {
        Object.defineProperty(win, 'localStorage', {value: null});
        await storage.set('baseKey', 'one', /* useLocalStorage */ true);

        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'one'
        );
        expect(localStorage.getItem).not.toHaveBeenCalled();
        expect(localStorage.setItem).not.toHaveBeenCalled();
      });

      it('remove should remove the value from the instance variable', async () => {
        Object.defineProperty(win, 'localStorage', {value: null});
        await storage.set('baseKey', 'one', /* useLocalStorage */ true);
        await storage.remove('baseKey', /* useLocalStorage */ true);

        expect(
          await storage.get('baseKey', /* useLocalStorage */ true)
        ).toBeNull();
        expect(localStorage.getItem).not.toHaveBeenCalled();
        expect(localStorage.removeItem).not.toHaveBeenCalled();
      });
    });

    describe('get', () => {
      it('should return fresh value from old key fallback', async () => {
        localStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce('one');

        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'one'
        );
        expect(localStorage.getItem).toHaveBeenCalledTimes(2);
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return null value if not in the storage', async () => {
        localStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce(null);

        expect(
          await storage.get('baseKey', /* useLocalStorage */ true)
        ).toBeNull();
        expect(localStorage.getItem).toHaveBeenCalledTimes(2);
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return cached value from old key fallback', async () => {
        localStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce('one');

        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'one'
        );
        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'one'
        );
        // Only executed once per key.
        expect(localStorage.getItem).toHaveBeenCalledTimes(2);
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return null value if storage fails', async () => {
        localStorage.getItem
          .mockReturnValueOnce(null)
          .mockImplementationOnce(() => {
            throw new Error('intentional');
          });

        expect(
          await storage.get('baseKey', /* useLocalStorage */ true)
        ).toBeNull();
        expect(localStorage.getItem).toHaveBeenCalledTimes(2);
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should return value using new key', async () => {
        localStorage.getItem.mockReturnValueOnce('originalValue_newKey');

        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'originalValue_newKey'
        );
        expect(localStorage.getItem).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId'
        );
      });

      it('should return cached value from new key', async () => {
        localStorage.getItem.mockReturnValueOnce('originalValue_newKey');

        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'originalValue_newKey'
        );
        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'originalValue_newKey'
        );
        expect(localStorage.getItem).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId'
        );
      });
    });

    describe('set', () => {
      it('should set a value using new key and remove old key', async () => {
        await storage.set('baseKey', 'one', /* useLocalStorage */ true);

        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'one'
        );
        expect(localStorage.getItem).not.toHaveBeenCalled();
        expect(localStorage.removeItem).toHaveBeenCalledTimes(1);
        expect(localStorage.removeItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey'
        );
        expect(localStorage.setItem).toHaveBeenCalledTimes(1);
        expect(localStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );
      });

      it('should set a value with failing storage', async () => {
        localStorage.setItem.mockImplementationOnce(() => {
          throw new Error('intentional');
        });
        await storage.set('baseKey', 'one', /* useLocalStorage */ true);

        expect(await storage.get('baseKey', /* useLocalStorage */ true)).toBe(
          'one'
        );
        expect(localStorage.removeItem).toHaveBeenCalledTimes(1);
        expect(localStorage.removeItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey'
        );
        expect(localStorage.setItem).toHaveBeenCalledTimes(1);
        expect(localStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );
      });
    });

    describe('remove', () => {
      it('should remove a value using new key', async () => {
        await storage.set('baseKey', 'one', /* useLocalStorage */ true);
        expect(localStorage.removeItem).toHaveBeenCalledTimes(1);
        expect(localStorage.removeItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey'
        );
        expect(localStorage.setItem).toHaveBeenCalledTimes(1);
        expect(localStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );

        await storage.remove('baseKey', /* useLocalStorage */ true);
        expect(localStorage.removeItem).toHaveBeenCalledTimes(2);
        expect(localStorage.removeItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey:pubId'
        );

        localStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce(null);
        expect(
          await storage.get('baseKey', /* useLocalStorage */ true)
        ).toBeNull();
        expect(localStorage.getItem).toHaveBeenCalledTimes(2);
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });

      it('should remove a value with failing storage', async () => {
        await storage.set('baseKey', 'one', /* useLocalStorage */ true);
        localStorage.removeItem.mockImplementationOnce(() => {
          throw new Error('intentional');
        });
        await storage.remove('baseKey', /* useLocalStorage */ true);

        localStorage.getItem
          .mockReturnValueOnce(null)
          .mockReturnValueOnce(null);
        expect(
          await storage.get('baseKey', /* useLocalStorage */ true)
        ).toBeNull();
        expect(localStorage.removeItem).toHaveBeenCalledTimes(2);
        expect(localStorage.removeItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey'
        );
        expect(localStorage.removeItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(localStorage.setItem).toHaveBeenCalledTimes(1);
        expect(localStorage.setItem).toHaveBeenCalledWith(
          'subscribe.google.com:baseKey:pubId',
          'one'
        );
        expect(localStorage.getItem).toHaveBeenCalledTimes(2);
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          1,
          'subscribe.google.com:baseKey:pubId'
        );
        expect(localStorage.getItem).toHaveBeenNthCalledWith(
          2,
          'subscribe.google.com:baseKey'
        );
      });
    });

    it('should use old key if the baseKey belongs to StorageKeysWithoutPublicationIdSuffix', async () => {
      localStorage.getItem.mockReturnValueOnce(null);

      expect(
        await storage.get(
          StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES,
          /* useLocalStorage */ true
        )
      ).toBeNull();
      expect(localStorage.getItem).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem).toHaveBeenCalledWith(
        `subscribe.google.com:${StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES}`
      );

      await storage.set(
        StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES,
        'tax',
        /* useLocalStorage */ true
      );
      expect(localStorage.removeItem).not.toHaveBeenCalled();
      expect(localStorage.setItem).toHaveBeenCalledTimes(1);
      expect(localStorage.setItem).toHaveBeenCalledWith(
        `subscribe.google.com:${StorageKeysWithoutPublicationIdSuffix.PPS_TAXONOMIES}`,
        'tax'
      );
    });
  });

  describe('pruneTimestamps', () => {
    const NOW = 1234567;
    const ONE_WEEK = 604800000;

    beforeEach(() => {
      vi.spyOn(Date, 'now').mockReturnValue(NOW);
    });

    it('should prune timestamps older than two weeks', async () => {
      const result = pruneTimestamps([
        NOW - ONE_WEEK * 5,
        NOW - ONE_WEEK * 4.5,
        NOW - ONE_WEEK * 4,
        NOW - ONE_WEEK * 3.5,
        NOW - ONE_WEEK * 3,
        NOW - ONE_WEEK * 2.5,
        // Everything above this line should be pruned.
        NOW - ONE_WEEK * 2,
        NOW - ONE_WEEK * 1.5,
        NOW - ONE_WEEK,
        NOW,
      ]);

      expect(result).toEqual([
        NOW - ONE_WEEK * 2,
        NOW - ONE_WEEK * 1.5,
        NOW - ONE_WEEK,
        NOW,
      ]);
    });
  });
});
