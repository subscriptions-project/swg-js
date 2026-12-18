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

import {ErrorUtils, createCancelError, isCancelError} from './errors';
import {createAbortError} from 'web-activities/activity-ports';

describe('errors', () => {
  describe('isCancelError', () => {
    it('should return true for a cancel error', () => {
      const error = createCancelError('custom message');
      expect(isCancelError(error)).toBe(true);
    });

    it('should return true for an abort error (from web-activities)', () => {
      const error = createAbortError(self, 'cancel');
      expect(isCancelError(error)).toBe(true);
    });

    it('should return false for non-errors', () => {
      expect(isCancelError(undefined)).toBe(false);
      expect(isCancelError(null)).toBe(false);
      expect(isCancelError('')).toBe(false);
      expect(isCancelError('abc')).toBe(false);
      expect(isCancelError(0)).toBe(false);
      expect(isCancelError(1)).toBe(false);
      expect(isCancelError(true)).toBe(false);
      expect(isCancelError(false)).toBe(false);
    });

    it('should return false for a unrelated error', () => {
      expect(isCancelError(new Error())).toBe(false);
    });
  });

  describe('createCancelError', () => {
    it('creates error', () => {
      const error = createCancelError('custom message');
      expect(error.message).toBe('AbortError: custom message');
      expect(error.name).toBe('AbortError');
    });
  });

  describe('ErrorUtils', () => {
    describe('throwAsync', () => {
      it('throws error after a timeout', () => {
        // Mock `setTimeout`
        let callback;
        const setTimeout = self.setTimeout;
        self.setTimeout = (cb) => {
          callback = cb;
        };

        ErrorUtils.throwAsync(new Error('delayed error'));
        expect(callback).toThrow(/delayed/);

        // Restore `setTimeout`
        self.setTimeout = setTimeout;
      });
    });
  });
});
