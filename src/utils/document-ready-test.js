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
  isDocumentReady,
  onDocumentReady,
  whenDocumentReady,
} from './document-ready';
import {tick} from '../../test/tick';

describe('documentReady', () => {
  let testDoc;
  let eventListeners;

  beforeEach(() => {
    eventListeners = {
      readystatechange: [],
    };

    testDoc = {
      readyState: 'loading',
      addEventListener: (eventType, handler) => {
        eventListeners[eventType].push(handler);
      },
      removeEventListener: (eventType, handler) => {
        eventListeners[eventType] = eventListeners[eventType].filter(
          (fn) => fn !== handler
        );
      },
    };
  });

  /** Calls listeners of the `readystatechange` event. */
  function callListeners() {
    for (const listener of eventListeners['readystatechange']) {
      listener();
    }
  }

  /** Counts listeners of the `readystatechange` event. */
  function countListeners() {
    return eventListeners['readystatechange'].length;
  }

  it('should interpret readyState correctly', () => {
    expect(isDocumentReady(testDoc)).toBe(false);

    testDoc.readyState = 'uninitialized';
    expect(isDocumentReady(testDoc)).toBe(false);

    testDoc.readyState = 'interactive';
    expect(isDocumentReady(testDoc)).toBe(true);

    testDoc.readyState = 'complete';
    expect(isDocumentReady(testDoc)).toBe(true);
  });

  it('should call callback immediately when ready', () => {
    testDoc.readyState = 'complete';
    const callback = vi.fn();
    onDocumentReady(testDoc, callback);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0]).toEqual([testDoc]);
  });

  it('should wait to call callback until ready', () => {
    testDoc.readyState = 'loading';
    const callback = vi.fn();
    onDocumentReady(testDoc, callback);
    expect(callback).not.toHaveBeenCalled();
    expect(countListeners()).toBe(1);

    // Complete
    testDoc.readyState = 'complete';
    callListeners();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0]).toEqual([testDoc]);
    expect(countListeners()).toBe(0);
  });

  it('should wait to call callback for several loading events', () => {
    testDoc.readyState = 'loading';
    const callback = vi.fn();
    onDocumentReady(testDoc, callback);
    expect(callback).not.toHaveBeenCalled();
    expect(countListeners()).toBe(1);

    // Still loading
    callListeners();
    expect(callback).not.toHaveBeenCalled();
    expect(countListeners()).toBe(1);

    // Complete
    testDoc.readyState = 'complete';
    callListeners();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0]).toEqual([testDoc]);
    expect(countListeners()).toBe(0);
  });

  describe('whenDocumentReady', () => {
    it('should call callback immediately when ready', async () => {
      testDoc.readyState = 'complete';
      const spy = vi.fn();
      const spy2 = vi.fn();
      const spy3 = vi.fn();

      whenDocumentReady(testDoc).then(spy).then(spy2);

      whenDocumentReady(testDoc).then(spy3);

      expect(spy).not.toHaveBeenCalled();
      expect(spy2).not.toHaveBeenCalled();
      expect(spy3).not.toHaveBeenCalled();

      await tick();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0]).toEqual([testDoc]);
      expect(spy2).toHaveBeenCalledTimes(1);
      expect(spy3).toHaveBeenCalledTimes(1);
    });

    it('should not call callback', async () => {
      const spy = vi.fn();
      whenDocumentReady(testDoc).then(spy);
      expect(spy).not.toHaveBeenCalled();

      await tick(99);
      expect(spy).not.toHaveBeenCalled();
    });

    it('should wait to call callback until ready', async () => {
      testDoc.readyState = 'loading';
      const callback = vi.fn();
      whenDocumentReady(testDoc).then(callback);

      await tick(99);
      expect(callback).not.toHaveBeenCalled();
      expect(countListeners()).toBe(1);

      // Complete
      testDoc.readyState = 'complete';
      callListeners();

      await tick();
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback.mock.calls[0]).toEqual([testDoc]);
      expect(countListeners()).toBe(0);
    });
  });
});
