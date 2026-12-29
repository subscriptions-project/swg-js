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
import {GisInteropManagerStates} from './gis-interop-manager';
import {
  GisMode,
  getGisMode,
  mixRrmGisTokens,
  processGisCredentialInternal,
} from './gis-utils';
import {InterventionType} from '../../api/intervention-type';
import {XhrFetcher} from '../fetcher';

describe('gis-utils', () => {
  describe('getGisMode', () => {
    let gisInteropManagerReady;
    let gisInteropManagerNotReady;

    beforeEach(() => {
      gisInteropManagerReady = {
        getState: () =>
          GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED,
        isConnectionExpected: () => true,
      };
      gisInteropManagerNotReady = {
        getState: () => GisInteropManagerStates.WAITING_FOR_PING,
        isConnectionExpected: () => false,
      };
    });

    it('returns GisModeDisabled when gisInteropManager is not ready', () => {
      expect(
        getGisMode(
          InterventionType.TYPE_REGISTRATION_WALL,
          gisInteropManagerNotReady
        )
      ).toBe(GisMode.GisModeDisabled);
    });

    it('returns GisModeDisabled when action is not TYPE_REGISTRATION_WALL', () => {
      expect(
        getGisMode(
          InterventionType.TYPE_NEWSLETTER_SIGNUP,
          gisInteropManagerReady
        )
      ).toBe(GisMode.GisModeDisabled);
    });

    it('returns GisModeOverlay when action is TYPE_REGISTRATION_WALL and gisInteropManager is ready', () => {
      expect(
        getGisMode(
          InterventionType.TYPE_REGISTRATION_WALL,
          gisInteropManagerReady
        )
      ).toBe(GisMode.GisModeOverlay);
    });

    it('returns GisModeOverlay when gisInterop parameter is true, even if gisInteropManager is not ready', () => {
      expect(
        getGisMode(
          InterventionType.TYPE_REGISTRATION_WALL,
          gisInteropManagerNotReady,
          true
        )
      ).toBe(GisMode.GisModeOverlay);
    });

    it('returns GisModeOverlay when gisInteropManager.isConnectionExpected() is true', () => {
      const managerWithExpectedConnection = {
        getState: () => GisInteropManagerStates.WAITING_FOR_PING,
        isConnectionExpected: () => true,
      };
      expect(
        getGisMode(
          InterventionType.TYPE_REGISTRATION_WALL,
          managerWithExpectedConnection
        )
      ).toBe(GisMode.GisModeOverlay);
    });
  });

  describe('mixRrmGisTokens', () => {
    let deps;
    let storageMock;
    let entitlementsManagerMock;
    let sendPostStub;

    beforeEach(() => {
      storageMock = {
        get: vi.fn().mockResolvedValue('fakeSwgUserToken'),
        set: vi.fn().mockResolvedValue(),
      };
      entitlementsManagerMock = {
        updateEntitlements: vi.fn().mockResolvedValue(),
      };
      deps = {
        win: () => globalThis,
        pageConfig: () => ({
          getPublicationId: () => 'pub1',
        }),
        storage: () => storageMock,
        entitlementsManager: () => entitlementsManagerMock,
      };

      sendPostStub = vi
        .spyOn(XhrFetcher.prototype, 'sendPost')
        .mockResolvedValue({
          swgUserToken: 'newSwgUserToken',
        });
    });

    it('constructs URL correctly and calls sendPost', async () => {
      const params = {
        idToken: 'fakeIdToken',
        gisClientId: 'fakeClientId',
        gisOrigin: 'fakeGisOrigin',
      };

      await mixRrmGisTokens(deps, params);

      expect(sendPostStub).toHaveBeenCalledTimes(1);
      const [url, message] = sendPostStub.mock.calls[0];

      expect(url).toContain('/publication/pub1/mixrrmgistokens');
      expect(url).toContain('sut=fakeSwgUserToken');
      expect(url).toContain('id_token=fakeIdToken');
      expect(url).toContain('gis_client_id=fakeClientId');
      expect(url).toContain('gis_origin=fakeGisOrigin');
      expect(url).toContain('rrm_origin=');

      expect(message.toArray()).toEqual([]);
      expect(message.label()).toBe('MixRrmGisTokens');
    });

    it('returns the response without updating entitlements', async () => {
      const params = {
        idToken: 'fakeIdToken',
        gisClientId: 'fakeClientId',
      };

      const response = await mixRrmGisTokens(deps, params);

      expect(response.swgUserToken).toBe('newSwgUserToken');
      expect(entitlementsManagerMock.updateEntitlements).not.toHaveBeenCalled();
    });

    it('omits sut query param when no swgUserToken is stored', async () => {
      storageMock.get.mockResolvedValue(null);
      const params = {
        idToken: 'fakeIdToken',
        gisClientId: 'fakeClientId',
      };

      await mixRrmGisTokens(deps, params);

      expect(sendPostStub).toHaveBeenCalledTimes(1);
      const [url] = sendPostStub.mock.calls[0];
      expect(url).not.toContain('sut=');
      expect(url).toContain('id_token=fakeIdToken');
    });
  });

  describe('processGisCredentialInternal', () => {
    let deps;
    let managerMock;
    let dialogMock;
    let loadingViewMock;
    let containerMock;
    let entitlementsManagerMock;
    let sendPostStub;

    beforeEach(() => {
      managerMock = {
        isRegwallClickPending: vi.fn().mockReturnValue(false),
        setRegwallClickPending: vi.fn(),
        triggerCompleteLogin: vi.fn().mockResolvedValue(false),
      };

      loadingViewMock = {
        show: vi.fn(),
        hide: vi.fn(),
      };

      containerMock = {
        style: {
          setProperty: vi.fn(),
        },
      };

      entitlementsManagerMock = {
        updateEntitlements: vi.fn().mockResolvedValue(),
      };

      dialogMock = {
        getLoadingView: vi.fn().mockReturnValue(loadingViewMock),
        getContainer: vi.fn().mockReturnValue(containerMock),
      };

      deps = {
        win: () => globalThis,
        pageConfig: () => ({
          getPublicationId: () => 'pub1',
        }),
        storage: () => ({
          get: vi.fn().mockResolvedValue('fakeSwgUserToken'),
          set: vi.fn().mockResolvedValue(),
        }),
        entitlementsManager: () => entitlementsManagerMock,
        gisInteropManager: vi.fn().mockReturnValue(managerMock),
        dialogManager: vi.fn().mockReturnValue({
          getDialog: vi.fn().mockReturnValue(dialogMock),
        }),
      };

      sendPostStub = vi
        .spyOn(XhrFetcher.prototype, 'sendPost')
        .mockResolvedValue({
          swgUserToken: 'newSwgUserToken',
        });
    });

    it('handles Regwall flow successfully', async () => {
      managerMock.isRegwallClickPending.mockReturnValue(true);
      managerMock.triggerCompleteLogin.mockResolvedValue(true);

      const response = {credential: 'fakeIdToken'};
      const params = {gisClientId: 'fakeClientId'};

      const result = await processGisCredentialInternal(deps, response, params);

      expect(result).toEqual({fromRrm: true});
      expect(loadingViewMock.show).toHaveBeenCalledTimes(1);
      expect(containerMock.style.setProperty).toHaveBeenCalledWith(
        'display',
        'none',
        'important'
      );
      expect(managerMock.setRegwallClickPending).toHaveBeenCalledWith(false);
      expect(managerMock.triggerCompleteLogin).toHaveBeenCalledWith(
        'newSwgUserToken'
      );
      // Should NOT hide loading view because keepLoading should be true
      expect(loadingViewMock.hide).not.toHaveBeenCalled();
      // The regwall refreshes entitlements after it completes the login.
      expect(entitlementsManagerMock.updateEntitlements).not.toHaveBeenCalled();
    });

    it('handles Regwall flow failure in triggerCompleteLogin', async () => {
      managerMock.isRegwallClickPending.mockReturnValue(true);
      managerMock.triggerCompleteLogin.mockResolvedValue(false); // Failed to handle

      const response = {credential: 'fakeIdToken'};
      const params = {gisClientId: 'fakeClientId'};

      const result = await processGisCredentialInternal(deps, response, params);

      expect(result).toEqual({fromRrm: false});
      expect(loadingViewMock.show).toHaveBeenCalledTimes(1);
      expect(managerMock.setRegwallClickPending).toHaveBeenCalledWith(false);
      expect(entitlementsManagerMock.updateEntitlements).toHaveBeenCalledTimes(
        1
      );
      expect(entitlementsManagerMock.updateEntitlements).toHaveBeenCalledWith(
        'newSwgUserToken'
      );
      // Should hide loading view because keepLoading should be false
      expect(loadingViewMock.hide).toHaveBeenCalledTimes(1);
      expect(containerMock.style.setProperty).toHaveBeenCalledWith(
        'display',
        'block',
        'important'
      );
    });

    it('handles Regwall flow when no swgUserToken is returned', async () => {
      managerMock.isRegwallClickPending.mockReturnValue(true);
      sendPostStub.mockResolvedValue({});

      const response = {credential: 'fakeIdToken'};
      const params = {gisClientId: 'fakeClientId'};

      const result = await processGisCredentialInternal(deps, response, params);

      expect(result).toEqual({fromRrm: false});
      expect(loadingViewMock.show).toHaveBeenCalledTimes(1);
      expect(managerMock.setRegwallClickPending).toHaveBeenCalledWith(false);
      expect(managerMock.triggerCompleteLogin).not.toHaveBeenCalled();
      expect(entitlementsManagerMock.updateEntitlements).not.toHaveBeenCalled();
      expect(loadingViewMock.hide).toHaveBeenCalledTimes(1);
    });

    it('handles Non-Regwall flow', async () => {
      managerMock.isRegwallClickPending.mockReturnValue(false);

      const response = {credential: 'fakeIdToken'};
      const params = {gisClientId: 'fakeClientId'};

      const result = await processGisCredentialInternal(deps, response, params);

      expect(result).toEqual({fromRrm: false});
      expect(loadingViewMock.show).not.toHaveBeenCalled();
      expect(containerMock.style.setProperty).not.toHaveBeenCalled();
      expect(managerMock.setRegwallClickPending).not.toHaveBeenCalled();
      expect(managerMock.triggerCompleteLogin).not.toHaveBeenCalled();
      expect(entitlementsManagerMock.updateEntitlements).toHaveBeenCalledTimes(
        1
      );
      expect(entitlementsManagerMock.updateEntitlements).toHaveBeenCalledWith(
        'newSwgUserToken'
      );
      // Should NOT manipulate loading view
      expect(loadingViewMock.hide).not.toHaveBeenCalled();
    });

    it('cleans up UI on error', async () => {
      managerMock.isRegwallClickPending.mockReturnValue(true);
      sendPostStub.mockRejectedValue(new Error('Network error'));

      const response = {credential: 'fakeIdToken'};
      const params = {gisClientId: 'fakeClientId'};

      await expect(
        processGisCredentialInternal(deps, response, params)
      ).rejects.toThrow('Network error');

      // Should hide loading view and restore container
      expect(loadingViewMock.hide).toHaveBeenCalledTimes(1);
      expect(containerMock.style.setProperty).toHaveBeenCalledWith(
        'display',
        'block',
        'important'
      );
    });
  });
});
