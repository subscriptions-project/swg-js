/**
 * Copyright 2026 The Subscribe with Google Authors. All Rights Reserved.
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

import {AnalyticsEvent} from '../../proto/api_messages';
import {
  GisInteropManager,
  GisInteropManagerStates,
} from './gis-interop-manager';
import {GlobalDoc} from '../../model/doc';
import {StorageKeys} from '../../utils/constants';

describes.realWin('GisInteropManager', (env) => {
  let win;
  let doc;
  let manager;
  let mockGisFrame;
  let storageMock;
  let entitlementsManagerMock;
  let pageConfigMock;
  let eventManagerMock;
  let postMessageSpy;
  let signInSpy;

  beforeEach(() => {
    win = env.win;
    doc = new GlobalDoc(win);
    storageMock = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn(),
      remove: vi.fn(),
    };
    entitlementsManagerMock = {
      updateEntitlements: vi.fn(),
    };
    pageConfigMock = {
      getPublicationId: vi.fn().mockReturnValue('test-pub-id'),
    };
    eventManagerMock = {
      logEvent: vi.fn(),
      logSwgEvent: vi.fn(),
    };
    manager = new GisInteropManager(
      doc,
      storageMock,
      entitlementsManagerMock,
      pageConfigMock,
      eventManagerMock
    );
    mockGisFrame = doc.getRootNode().createElement('iframe');
    doc.getBody().appendChild(mockGisFrame);
    postMessageSpy = vi.spyOn(mockGisFrame.contentWindow, 'postMessage');
    signInSpy = vi.fn();
    win.google = {
      accounts: {
        id: {
          signIn: signInSpy,
        },
      },
    };
  });

  afterEach(() => {
    if (mockGisFrame && mockGisFrame.parentNode) {
      mockGisFrame.parentNode.removeChild(mockGisFrame);
    }
  });

  function dispatchMessage({source, data = {}}) {
    win.dispatchEvent(
      new MessageEvent('message', {
        data: {sessionId: 'test-session-id', ...data},
        source,
        origin: 'https://example.com',
      })
    );
  }

  async function dispatchFromGisIframe(data) {
    dispatchMessage({
      source: mockGisFrame.contentWindow,
      data,
    });
    await Promise.resolve();
  }

  function getCommunicationIframe() {
    const iframes = doc.getBody().querySelectorAll('iframe');
    return Array.from(iframes).find((f) => f !== mockGisFrame);
  }

  async function dispatchFromCommunicationIframe(data) {
    dispatchMessage({
      source: getCommunicationIframe().contentWindow,
      data,
    });
    await Promise.resolve();
  }

  describe('in WAITING_FOR_PING state', () => {
    it('should be in WAITING_FOR_PING state initially', () => {
      expect(manager.getState()).toBe(GisInteropManagerStates.WAITING_FOR_PING);
    });

    it('should ignore yield() call', () => {
      manager.yield();

      expect(manager.getState()).toBe(GisInteropManagerStates.WAITING_FOR_PING);
    });

    it('should ignore non-PING messages', async () => {
      await dispatchFromGisIframe({type: 'RANDOM_MESSAGE'});
      expect(manager.getState()).toBe(GisInteropManagerStates.WAITING_FOR_PING);
    });

    it('should ignore PING without sessionId', async () => {
      await dispatchFromGisIframe({type: 'RRM_GIS_PING', sessionId: null});

      expect(manager.getState()).toBe(GisInteropManagerStates.WAITING_FOR_PING);
    });

    it('should log error when RRM_GIS_ERROR received in WAITING_FOR_PING', async () => {
      await dispatchFromGisIframe({type: 'RRM_GIS_ERROR'});

      expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_GIS_INTEROP_WAITING_FOR_PING_ERROR
      );
    });

    it('should transition to LOADING_COMMUNICATION_IFRAME on valid PING', async () => {
      await dispatchFromGisIframe({
        type: 'RRM_GIS_PING',
      });

      expect(manager.getState()).toBe(
        GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME
      );

      expect(postMessageSpy).toHaveBeenCalledWith(
        {
          type: 'RRM_GIS_ACK',
          sessionId: 'test-session-id',
        },
        {
          targetOrigin: 'https://example.com',
        }
      );

      expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_GIS_INTEROP_PING_RECEIVED
      );

      const communicationIframe = getCommunicationIframe();
      expect(communicationIframe).toBeTruthy();
      expect(communicationIframe.getAttribute('src')).toContain(
        '/rrmgisinterop'
      );
      expect(communicationIframe.getAttribute('src')).toContain(
        'sessionId=test-session-id'
      );
    });
  });

  describe('in LOADING_COMMUNICATION_IFRAME state', () => {
    beforeEach(async () => {
      await dispatchFromGisIframe({
        type: 'RRM_GIS_PING',
      });

      const communicationIframe = getCommunicationIframe();
      expect(communicationIframe).toBeTruthy();

      expect(manager.getState()).toBe(
        GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME
      );
    });

    it('should log error when RRM_GIS_ERROR received', async () => {
      await dispatchFromCommunicationIframe({type: 'RRM_GIS_ERROR'});

      expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_GIS_INTEROP_LOADING_IFRAME_ERROR
      );
    });

    it('should ignore messages with wrong sessionId', async () => {
      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_READY',
        sessionId: 'wrong-session-id',
      });

      expect(manager.getState()).toBe(
        GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME
      );
    });

    it('should ignore IFRAME_LOADED from wrong source', async () => {
      await dispatchFromGisIframe({
        type: 'RRM_GIS_IFRAME_LOADED_RRM',
      });

      expect(manager.getState()).toBe(
        GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME
      );

      expect(postMessageSpy).not.toHaveBeenCalledWith({
        type: 'RRM_GIS_READY',
      });
    });

    it('should transition to COMMUNICATION_IFRAME_ESTABLISHED (Scenario 1: IFRAME_LOADED then READY)', async () => {
      await dispatchFromGisIframe({
        type: 'RRM_GIS_IFRAME_LOADED_RRM',
      });

      expect(postMessageSpy).toHaveBeenCalledTimes(2);
      expect(postMessageSpy).toHaveBeenCalledWith(
        {
          type: 'RRM_GIS_READY_RRM',
          sessionId: 'test-session-id',
        },
        {
          targetOrigin: 'https://example.com',
        }
      );

      expect(manager.getState()).toBe(
        GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME
      );

      await dispatchFromGisIframe({
        type: 'RRM_GIS_READY_GIS',
      });

      expect(manager.getState()).toBe(
        GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED
      );
    });

    it('should transition to COMMUNICATION_IFRAME_ESTABLISHED (Scenario 2: READY then IFRAME_LOADED)', async () => {
      await dispatchFromGisIframe({
        type: 'RRM_GIS_READY_GIS',
      });

      expect(manager.getState()).toBe(
        GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME
      );

      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_IFRAME_LOADED_RRM',
      });

      expect(postMessageSpy).toHaveBeenCalledTimes(2);
      expect(postMessageSpy).toHaveBeenCalledWith(
        {
          type: 'RRM_GIS_READY_RRM',
          sessionId: 'test-session-id',
        },
        {
          targetOrigin: 'https://example.com',
        }
      );

      expect(manager.getState()).toBe(
        GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED
      );
    });

    it('should ignore unrecognized message types while loading iframe', async () => {
      await dispatchFromGisIframe({type: 'RRM_GIS_PING'});

      expect(manager.getState()).toBe(
        GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME
      );
    });
  });

  describe('in COMMUNICATION_IFRAME_ESTABLISHED state', async () => {
    let communicationIframe;
    let communicationIframePostMessageSpy;

    beforeEach(async () => {
      await dispatchFromGisIframe({
        type: 'RRM_GIS_PING',
      });

      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_IFRAME_LOADED_RRM',
      });

      await dispatchFromGisIframe({
        type: 'RRM_GIS_READY_GIS',
      });

      communicationIframe = getCommunicationIframe();

      expect(communicationIframe).toBeTruthy();

      communicationIframePostMessageSpy = vi.spyOn(
        communicationIframe.contentWindow,
        'postMessage'
      );
    });

    it('should log error when RRM_GIS_ERROR received', async () => {
      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_ERROR',
      });

      expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EVENT_GIS_INTEROP_OPERATION_ERROR
      );
    });

    it('should ignore messages with wrong sessionId', async () => {
      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_TOKEN_UPDATE_START',
        sessionId: 'wrong-session-id',
      });

      expect(communicationIframePostMessageSpy).not.toHaveBeenCalled();
    });

    it('should ignore messages from wrong source', async () => {
      await dispatchFromGisIframe({
        type: 'RRM_GIS_TOKEN_UPDATE_START',
      });

      expect(communicationIframePostMessageSpy).not.toHaveBeenCalled();
    });

    it('should ignore unrecognized message types when established', async () => {
      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_PING',
      });

      expect(communicationIframePostMessageSpy).not.toHaveBeenCalled();
      expect(manager.getState()).toBe(
        GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED
      );
    });

    describe('in YIELDED state', () => {
      beforeEach(async () => {
        await manager.yield();

        expect(manager.getState()).toBe(GisInteropManagerStates.YIELDED);
      });

      it('should notify iframe', () => {
        expect(communicationIframePostMessageSpy).toHaveBeenCalledWith(
          {
            type: 'RRM_GIS_YIELD',
            sessionId: 'test-session-id',
          },
          {
            targetOrigin: 'https://news.google.com',
          }
        );
      });

      it('should ignore further calls to yield()', async () => {
        expect(communicationIframePostMessageSpy).toHaveBeenCalledTimes(1);
        await manager.yield();
        expect(communicationIframePostMessageSpy).toHaveBeenCalledTimes(1);
      });

      it('should handle messages', async () => {
        entitlementsManagerMock.updateEntitlements.mockResolvedValue();

        await dispatchFromCommunicationIframe({
          type: 'RRM_GIS_TOKEN_UPDATE_START',
        });

        await dispatchFromCommunicationIframe({
          type: 'RRM_GIS_TOKEN_UPDATED',
          swgUserToken: 'new-user-token',
        });
        expect(entitlementsManagerMock.updateEntitlements).toHaveBeenCalledWith(
          'new-user-token'
        );
        expect(communicationIframePostMessageSpy).toHaveBeenCalledWith(
          {
            type: 'RRM_GIS_REDIRECT_OK',
            sessionId: 'test-session-id',
          },
          {
            targetOrigin: 'https://news.google.com',
          }
        );
      });
    });

    describe('in TOKEN_UPDATE_IN_PROGRESS state', () => {
      beforeEach(async () => {
        storageMock.get.mockImplementation((key, useLocalStorage) =>
          key === StorageKeys.USER_TOKEN && useLocalStorage
            ? Promise.resolve('test-user-token')
            : Promise.resolve(null)
        );
        await dispatchFromCommunicationIframe({
          type: 'RRM_GIS_TOKEN_UPDATE_START',
        });
      });

      it('should handle RRM_GIS_TOKEN_UPDATE_START', async () => {
        expect(manager.getState()).toBe(
          GisInteropManagerStates.TOKEN_UPDATE_IN_PROGRESS
        );
        expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_GIS_INTEROP_TOKEN_UPDATE_START
        );
        expect(communicationIframePostMessageSpy).toHaveBeenCalledWith(
          {
            type: 'RRM_GIS_SWG_USER_TOKEN',
            swgUserToken: 'test-user-token',
            sessionId: 'test-session-id',
            gisOrigin: 'https://example.com',
            publicationId: 'test-pub-id',
          },
          {
            targetOrigin: 'https://news.google.com',
          }
        );
      });

      it('should handle RRM_GIS_TOKEN_UPDATED', async () => {
        entitlementsManagerMock.updateEntitlements.mockResolvedValue();

        await dispatchFromCommunicationIframe({
          type: 'RRM_GIS_TOKEN_UPDATED',
          swgUserToken: 'new-user-token',
        });

        expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_GIS_INTEROP_TOKEN_UPDATED
        );
        expect(entitlementsManagerMock.updateEntitlements).toHaveBeenCalledWith(
          'new-user-token'
        );
        expect(communicationIframePostMessageSpy).toHaveBeenCalledWith(
          {
            type: 'RRM_GIS_REDIRECT_OK',
            sessionId: 'test-session-id',
          },
          {
            targetOrigin: 'https://news.google.com',
          }
        );
      });

      it('should log error when RRM_GIS_ERROR received during token update', async () => {
        await dispatchFromCommunicationIframe({type: 'RRM_GIS_ERROR'});

        expect(eventManagerMock.logSwgEvent).toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_GIS_INTEROP_TOKEN_UPDATE_ERROR
        );
      });

      it('should ignore RRM_GIS_TOKEN_UPDATED with wrong sessionId', async () => {
        await dispatchFromCommunicationIframe({
          type: 'RRM_GIS_TOKEN_UPDATED',
          sessionId: 'wrong-session-id',
          swgUserToken: 'new-user-token',
        });

        expect(eventManagerMock.logSwgEvent).not.toHaveBeenCalledWith(
          AnalyticsEvent.EVENT_GIS_INTEROP_TOKEN_UPDATED
        );
        expect(
          entitlementsManagerMock.updateEntitlements
        ).not.toHaveBeenCalled();
        expect(manager.getState()).toBe(
          GisInteropManagerStates.TOKEN_UPDATE_IN_PROGRESS
        );
      });

      it('should ignore RRM_GIS_TOKEN_UPDATED without swgUserToken', async () => {
        await dispatchFromCommunicationIframe({
          type: 'RRM_GIS_TOKEN_UPDATED',
        });

        expect(
          entitlementsManagerMock.updateEntitlements
        ).not.toHaveBeenCalled();
        expect(manager.getState()).toBe(
          GisInteropManagerStates.TOKEN_UPDATE_IN_PROGRESS
        );
      });
    });

    it('should send RRM_GIS_REDIRECT_OK', () => {
      manager.redirectOk();

      expect(manager.getState()).toBe(
        GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED
      );
      expect(communicationIframePostMessageSpy).toHaveBeenCalledWith(
        {
          type: 'RRM_GIS_REDIRECT_OK',
          sessionId: 'test-session-id',
        },
        {
          targetOrigin: 'https://news.google.com',
        }
      );
    });

    it('should call google.accounts.id.signIn and return promise', async () => {
      const tokenPromise = manager.signIn();
      await Promise.resolve(); // trigger microtasks

      expect(win.google.accounts.id.signIn).toHaveBeenCalled();

      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_TOKEN_UPDATE_START',
      });

      await dispatchFromCommunicationIframe({
        type: 'RRM_GIS_TOKEN_UPDATED',
        swgUserToken: 'new-user-token',
      });

      const token = await tokenPromise;
      expect(token).toBe('new-user-token');
    });
  });

  describe('isConnectionExpected', () => {
    it('returns false initially', () => {
      expect(manager.isConnectionExpected()).toBe(false);
    });

    it('returns true after receiving valid PING and persists to storage', async () => {
      await dispatchFromGisIframe({type: 'RRM_GIS_PING'});
      expect(manager.isConnectionExpected()).toBe(true);
      expect(storageMock.set).toHaveBeenCalledWith(
        StorageKeys.HAS_GIS_CONNECTION,
        'true',
        false
      );
    });

    it('returns true when storage resolves true initially', async () => {
      const storageWithConnection = {
        get: vi.fn().mockResolvedValue('true'),
      };
      const newManager = new GisInteropManager(
        doc,
        storageWithConnection,
        entitlementsManagerMock,
        pageConfigMock,
        eventManagerMock
      );
      await Promise.resolve(); // let constructor storage promise resolve
      expect(newManager.isConnectionExpected()).toBe(true);
    });
  });

  describe('regwallClickPending', () => {
    it('defaults to false and updates via setter', () => {
      expect(manager.isRegwallClickPending()).toBe(false);
      manager.setRegwallClickPending(true);
      expect(manager.isRegwallClickPending()).toBe(true);
      manager.setRegwallClickPending(false);
      expect(manager.isRegwallClickPending()).toBe(false);
    });
  });

  describe('completeLoginCallback', () => {
    it('returns false when no callback is registered', async () => {
      const result = await manager.triggerCompleteLogin('test-token');
      expect(result).toBe(false);
    });

    it('invokes callback when registered', async () => {
      const callback = vi.fn().mockResolvedValue(true);
      manager.setCompleteLoginCallback(callback);

      const result = await manager.triggerCompleteLogin('test-token');
      expect(result).toBe(true);
      expect(callback).toHaveBeenCalledWith('test-token');
    });
  });
});
