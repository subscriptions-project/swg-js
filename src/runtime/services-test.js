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

import {
  CACHE_KEYS,
  MODES,
  cacheParam,
  feUrl,
  getSwgMode,
  serviceUrl,
} from './services';

describe('services', () => {
  beforeEach(() => {
    self.location.hash = '';
  });

  describe('runtime mode', () => {
    it('should return default values', () => {
      expect(getSwgMode()).toEqual(MODES.default);
    });

    it('should override with swg.mode=prod', () => {
      self.location.hash = 'swg.mode=prod';
      expect(getSwgMode()).toEqual(MODES.prod);
    });

    it('should override with swg.mode=paytest', () => {
      self.location.hash = 'swg.mode=paytest';
      expect(getSwgMode()).toEqual(MODES.paytest);
    });

    it('should override with swg.mode=qual', () => {
      self.location.hash = 'swg.mode=qual';
      expect(getSwgMode()).toEqual(MODES.qual);
    });

    it('should override with swg.mode=autopush', () => {
      self.location.hash = 'swg.mode=autopush';
      expect(getSwgMode()).toEqual(MODES.autopush);
    });
  });

  describe('cache', () => {
    const now = 1520624744987;

    beforeEach(() => {
      vi.spyOn(Date, 'now').mockImplementation(() => now);
    });

    it('should only allow simple keys', () => {
      for (const k in CACHE_KEYS) {
        expect(k).toMatch(/^[a-z]+[0-9]*$/);
      }
    });

    it('should resolve nocache', () => {
      expect(cacheParam('nocache')).toBe('1520624744987');
    });

    it('should resolve hr1', () => {
      expect(cacheParam('hr1')).toBe('422395');
    });

    it('should resolve hr12', () => {
      expect(cacheParam('hr12')).toBe('35199');
    });

    it('should resolve zero', () => {
      expect(cacheParam('zero')).toBe('_');
    });

    it('should resolve unknown value', () => {
      expect(cacheParam('unknown')).toBe('1520624744987');
    });
  });

  describe('feUrl', () => {
    it('should insert prefix properly', () => {
      expect(feUrl('/iframe', {}, 'u/1')).toBe(
        'https://news.google.com/swg/u/1/ui/v1/iframe?_=_'
      );
    });

    it('should include experiments if setup on the current page', () => {
      self.location.hash = '#swg.experiments=foo,bar,-foobar';
      expect(feUrl('/iframe?testParam=test', {}, 'u/1')).toBe(
        'https://news.google.com/swg/u/1/ui/v1/iframe?testParam=test&_=_&e=foo%2Cbar%2C-foobar'
      );
    });

    it('optionally adds a jsmode param', () => {
      self.location.hash = '#swg.boqjsmode=abc';
      expect(feUrl('/iframe?testParam=test', {}, 'u/1')).toBe(
        'https://news.google.com/swg/u/1/ui/v1/iframe?testParam=test&_=_&jsmode=abc'
      );
    });
  });

  describe('serviceUrl', () => {
    it('should include url provided correctly', () => {
      expect(serviceUrl('/some/apicall')).toBe(
        'https://news.google.com/swg/_/api/v1/some/apicall'
      );
    });

    it('should include experiments if setup on the current page', () => {
      self.location.hash = '#swg.experiments=foo,bar,-foobar';
      expect(serviceUrl('/some/apicall')).toBe(
        'https://news.google.com/swg/_/api/v1/some/apicall?e=foo%2Cbar%2C-foobar'
      );
    });
  });
});
