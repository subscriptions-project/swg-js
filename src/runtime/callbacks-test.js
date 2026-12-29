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

import {ActivityIframeView} from '../ui/activity-iframe-view';
import {Callbacks} from './callbacks';
import {tick} from '../../test/tick';

describe('Callbacks', () => {
  let callbacks;

  beforeEach(() => {
    callbacks = new Callbacks();
  });

  it('should schedule and trigger callback', async () => {
    const spy1 = vi.fn();
    const spy2 = vi.fn();
    callbacks.setCallback_(1, spy1);
    callbacks.setCallback_(2, spy2);
    expect(spy1).not.toHaveBeenCalled();
    expect(spy2).not.toHaveBeenCalled();

    await tick();
    expect(spy1).not.toHaveBeenCalled();
    expect(spy2).not.toHaveBeenCalled();
    expect(callbacks.trigger_(1, 'one')).toBe(true);

    await tick();
    expect(spy1).toHaveBeenCalledTimes(1);
    expect(spy1).toHaveBeenCalledWith('one');
    expect(spy2).not.toHaveBeenCalled();
    expect(callbacks.trigger_(2, 'two')).toBe(true);

    await tick();
    expect(spy1).toHaveBeenCalledTimes(1);
    expect(spy1).toHaveBeenCalledWith('one');
    expect(spy2).toHaveBeenCalledTimes(1);
    expect(spy2).toHaveBeenCalledWith('two');
  });

  it('should trigger first can callback later', async () => {
    const spy1 = vi.fn();
    const spy2 = vi.fn();
    expect(callbacks.trigger_(1, 'one')).toBe(false);
    expect(callbacks.trigger_(2, 'two')).toBe(false);
    callbacks.setCallback_(1, spy1);
    callbacks.setCallback_(2, spy2);
    expect(spy1).not.toHaveBeenCalled();
    expect(spy2).not.toHaveBeenCalled();

    await tick();
    expect(spy1).toHaveBeenCalledTimes(1);
    expect(spy1).toHaveBeenCalledWith('one');
    expect(spy2).toHaveBeenCalledTimes(1);
    expect(spy2).toHaveBeenCalledWith('two');
  });

  it('should trigger and execute linkProgress', async () => {
    const spy = vi.fn();
    callbacks.setOnLinkProgress(spy);
    expect(callbacks.triggerLinkProgress()).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(true);
  });

  it('should trigger and execute linkComplete', async () => {
    const spy = vi.fn();
    callbacks.setOnLinkComplete(spy);
    expect(callbacks.hasLinkCompletePending()).toBe(false);
    expect(callbacks.triggerLinkComplete()).toBe(true);
    expect(callbacks.hasLinkCompletePending()).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(true);
    expect(callbacks.hasLinkCompletePending()).toBe(false);
  });

  it('should trigger and execute loginRequest', async () => {
    const spy = vi.fn();
    callbacks.setOnLoginRequest(spy);
    expect(callbacks.triggerLoginRequest({linkRequested: true})).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({linkRequested: true});
  });

  it('triggers and executes payConfirmOpened', async () => {
    const spy = vi.fn();
    callbacks.setOnPayConfirmOpened(spy);

    const activityIframeView = new ActivityIframeView(self, null, 'src', {});
    expect(callbacks.triggerPayConfirmOpened(activityIframeView)).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(activityIframeView);
  });

  it('should trigger and execute subscribeRequest', async () => {
    const spy = vi.fn();
    expect(callbacks.hasSubscribeRequestCallback()).toBe(false);
    callbacks.setOnSubscribeRequest(spy);
    expect(callbacks.hasSubscribeRequestCallback()).toBe(true);
    expect(callbacks.triggerSubscribeRequest()).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(true);
    expect(callbacks.hasSubscribeRequestCallback()).toBe(true);
  });

  it('should trigger and execute offersFlowRequest', async () => {
    const spy = vi.fn();
    expect(callbacks.hasOffersFlowRequestCallback()).toBe(false);
    callbacks.setOnOffersFlowRequest(spy);
    expect(callbacks.hasOffersFlowRequestCallback()).toBe(true);
    expect(callbacks.triggerOffersFlowRequest()).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(true);
    expect(callbacks.hasOffersFlowRequestCallback()).toBe(true);
  });

  describe('warnings', () => {
    let warnFn;

    beforeEach(() => {
      warnFn = vi.spyOn(self.console, 'warn');
    });

    function getLastWarningMessage() {
      const calls = warnFn.mock.calls;
      const lastCall = calls[calls.length - 1];
      return lastCall[0];
    }

    it('warns setOnSubscribeResponse is deprecated', () => {
      callbacks.setOnSubscribeResponse();
      const warningMessage = getLastWarningMessage();
      expect(warningMessage).toContain('This method has been deprecated');
    });

    it('warns setOnContributionResponse is deprecated', () => {
      callbacks.setOnContributionResponse();
      const warningMessage = getLastWarningMessage();
      expect(warningMessage).toContain('This method has been deprecated');
    });

    it('warns about multiple callbacks for the same response', () => {
      // Set two callbacks.
      for (let i = 0; i < 2; i++) {
        callbacks.setOnContributionResponse(() => {});
      }

      const warningMessage = getLastWarningMessage();
      expect(warningMessage).toContain(
        'You have registered multiple callbacks for the same response'
      );
    });
  });

  describe('paymentResponse triggering', () => {
    let spy;
    let resolver;
    let failer;
    let paymentResponsePromise;

    beforeEach(() => {
      spy = vi.fn();
      paymentResponsePromise = new Promise((resolve, fail) => {
        resolver = resolve;
        failer = fail;
      });
      callbacks.setOnLinkComplete(spy); // Make sure there's no ID conflict.
      callbacks.setOnPaymentResponse(spy);
      expect(callbacks.hasLinkCompletePending()).toBe(false);
      expect(callbacks.hasPaymentResponsePending()).toBe(false);
      expect(callbacks.triggerPaymentResponse(paymentResponsePromise)).toBe(
        true
      );
      // Should wait for the passed promise to resolve.
      expect(callbacks.hasPaymentResponsePending()).toBe(false);
    });

    it('should work with a response', async () => {
      await resolver({
        clone: () => {},
      });
      // Now its pending until the next tick
      expect(callbacks.hasPaymentResponsePending()).toBe(true);
      await callbacks.paymentResponsePromise_;
      // Now everything should execute
      expect(spy).toHaveBeenCalledTimes(1);
      expect(callbacks.hasPaymentResponsePending()).toBe(false);
    });

    it('should not throw user canceled errors', async () => {
      await failer({name: 'AbortError'});
      await callbacks.paymentResponsePromise_;
      await tick();
      // Now everything should execute
      expect(spy).not.toHaveBeenCalled();
      expect(callbacks.hasPaymentResponsePending()).toBe(false);
    });

    it('should throw other errors', async () => {
      await failer({name: 'OtherError'});
      let receivedReason = null;
      await callbacks.paymentResponsePromise_.catch((reason) => {
        receivedReason = reason;
      });
      await tick();
      // Now everything should execute
      expect(spy).not.toHaveBeenCalled();
      expect(receivedReason).toEqual({name: 'OtherError'});
      expect(callbacks.hasPaymentResponsePending()).toBe(false);
    });
  });

  it('should trigger and execute entitlementsResponse', async () => {
    const spy = vi.fn();
    const p = Promise.resolve({clone: () => {}});
    callbacks.setOnLinkComplete(spy); // Make sure there's no ID conflict.
    callbacks.setOnEntitlementsResponse(spy);
    expect(callbacks.triggerEntitlementsResponse(p)).toBe(true);
    expect(callbacks.hasLinkCompletePending()).toBe(false);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('should trigger and execute flowStarted', async () => {
    const spy = vi.fn();
    callbacks.setOnFlowCanceled(spy); // Make sure there's no ID conflict.
    callbacks.setOnFlowStarted(spy);
    expect(callbacks.triggerFlowStarted('flow1')).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({flow: 'flow1', data: {}});
  });

  it('should trigger and execute flowStarted with data', async () => {
    const spy = vi.fn();
    callbacks.setOnFlowStarted(spy);
    callbacks.triggerFlowStarted('flow1', {a: 1});

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({flow: 'flow1', data: {a: 1}});
  });

  it('should trigger and execute flowCanceled', async () => {
    const spy = vi.fn();
    callbacks.setOnFlowStarted(spy); // Make sure there's no ID conflict.
    callbacks.setOnFlowCanceled(spy);
    expect(callbacks.triggerFlowCanceled('flow1')).toBe(true);

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({flow: 'flow1', data: {}});
  });

  it('should trigger and execute flowCanceled with data', async () => {
    const spy = vi.fn();
    callbacks.setOnFlowCanceled(spy);
    callbacks.triggerFlowCanceled('flow1', {a: 1});

    await tick();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({flow: 'flow1', data: {a: 1}});
  });
});
