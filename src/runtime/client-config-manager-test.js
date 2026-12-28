/**
 * Copyright 2021 The Subscribe with Google Authors. All Rights Reserved.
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

import {AutoPromptConfig} from '../model/auto-prompt-config';
import {ClientConfig} from '../model/client-config';
import {ClientConfigManager} from './client-config-manager';
import {ClientTheme} from '../api/subscriptions';
import {MockDeps} from '../../test/mock-deps';
import {XhrFetcher} from './fetcher';

describes.realWin('ClientConfigManager', (env) => {
  let clientConfigManager;
  let fetcher;
  let deps;
  let entitlementsManagerStub;

  beforeEach(() => {
    deps = new MockDeps();
    deps.config = () => ({});

    fetcher = new XhrFetcher(env.win);
    entitlementsManagerStub = vi
      .spyOn(deps, 'entitlementsManager')
      .mockReturnValue({
        getArticle: () => Promise.resolve(),
      });
    clientConfigManager = new ClientConfigManager(deps, 'pubId', fetcher);
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});
  });

  it('getClientConfig should return default config', async () => {
    const clientConfig = await clientConfigManager.getClientConfig();
    expect(clientConfig).toEqual(new ClientConfig({}));
  });

  it('getClientConfig should include skipAccountCreation override if specified', async () => {
    clientConfigManager = new ClientConfigManager(deps, 'pubId', fetcher, {
      skipAccountCreationScreen: true,
    });
    const clientConfig = await clientConfigManager.getClientConfig();
    expect(clientConfig).toEqual(
      new ClientConfig({
        skipAccountCreationScreen: true,
      })
    );
  });

  it('fetchClientConfig should fetch the client config', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({
        autoPromptConfig: {impressionConfig: {maxImpressions: 1}},
      });

    let clientConfig = await clientConfigManager.fetchClientConfig();
    const expectedAutoPromptConfig = new AutoPromptConfig({maxImpressions: 1});
    const expectedClientConfig = new ClientConfig({
      autoPromptConfig: expectedAutoPromptConfig,
    });
    expect(clientConfig).toEqual(expectedClientConfig);

    clientConfig = await clientConfigManager.getClientConfig();
    expect(clientConfig).toEqual(expectedClientConfig);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('fetchClientConfig should include skipAccountCreationScreen override', async () => {
    clientConfigManager = new ClientConfigManager(deps, 'pubId', fetcher, {
      skipAccountCreationScreen: true,
    });
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({
        autoPromptConfig: {impressionConfig: {maxImpressions: 1}},
      });

    let clientConfig = await clientConfigManager.fetchClientConfig();
    const expectedAutoPromptConfig = new AutoPromptConfig({maxImpressions: 1});
    const expectedClientConfig = new ClientConfig({
      autoPromptConfig: expectedAutoPromptConfig,
      skipAccountCreationScreen: true,
    });
    expect(clientConfig).toEqual(expectedClientConfig);

    clientConfig = await clientConfigManager.getClientConfig();
    expect(clientConfig).toEqual(expectedClientConfig);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('fetchClientConfig should use article from entitlementsManager if provided', async () => {
    const article = {
      clientConfig: new ClientConfig({
        autoPromptConfig: new AutoPromptConfig({maxImpressions: 1}),
      }),
    };
    entitlementsManagerStub.mockReturnValue({
      getArticle: () => Promise.resolve(article),
    });

    const clientConfig = await clientConfigManager.fetchClientConfig();

    expect(clientConfig).toEqual(article.clientConfig);
  });

  it('fetchClientConfig should wait on the readyPromise before fetching if provided', async () => {
    let sequence = 0;
    const readyPromise = Promise.resolve().then(() => sequence++);
    entitlementsManagerStub.mockReturnValue({
      getArticle: () =>
        new Promise((resolve) => {
          sequence++;
          resolve({
            clientConfig: new ClientConfig({}),
          });
        }),
    });

    await clientConfigManager.fetchClientConfig(readyPromise);

    expect(sequence, '2 sequenced promises should have been called').toBe(2);
    expect(
      await readyPromise,
      'readyPromise should have been called first'
    ).toBe(0);
  });

  it('fetchClientConfig should throw an error for undefined publication ID', async () => {
    clientConfigManager = new ClientConfigManager(deps, undefined, fetcher);
    const fetchSpy = vi.spyOn(fetcher, 'fetchCredentialedJson');

    expect(() => {
      clientConfigManager.fetchClientConfig();
    }).toThrow('fetchClientConfig requires publicationId');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('getAutoPromptConfig should return undefined if the autoPromptConfig is not present in the response', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({});

    const autoPromptConfig = await clientConfigManager.getAutoPromptConfig();
    expect(autoPromptConfig).toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);

    // Subsequent calls should reuse the cached responsePromise_.
    const cachedAutoPromptConfig =
      await clientConfigManager.getAutoPromptConfig();
    expect(cachedAutoPromptConfig).toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('getAutoPromptConfig should return AutoPromptConfig object even if part of the config is missing', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({
        autoPromptConfig: {impressionConfig: {maxImpressions: 3}},
      });

    const autoPromptConfig = await clientConfigManager.getAutoPromptConfig();
    expect(autoPromptConfig.impressionConfig.maxImpressions).toBe(3);
    expect(autoPromptConfig.clientDisplayTrigger).not.toBeUndefined();
    expect(autoPromptConfig.explicitDismissalConfig).not.toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('getAutoPromptConfig should return AutoPromptConfig object', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({
        autoPromptConfig: {
          clientDisplayTrigger: {displayDelaySeconds: 2},
          explicitDismissalConfig: {
            backOffSeconds: 3,
            maxDismissalsPerWeek: 4,
            maxDismissalsResultingHideSeconds: 5,
          },
          impressionConfig: {
            backOffSeconds: 6,
            maxImpressions: 7,
            maxImpressionsResultingHideSeconds: 8,
          },
        },
      });

    const autoPromptConfig = await clientConfigManager.getAutoPromptConfig();
    expect(autoPromptConfig.clientDisplayTrigger.displayDelaySeconds).toBe(2);
    expect(autoPromptConfig.explicitDismissalConfig.backOffSeconds).toBe(3);
    expect(autoPromptConfig.explicitDismissalConfig.maxDismissalsPerWeek).toBe(
      4
    );
    expect(
      autoPromptConfig.explicitDismissalConfig.maxDismissalsResultingHideSeconds
    ).toBe(5);
    expect(autoPromptConfig.impressionConfig.backOffSeconds).toBe(6);
    expect(autoPromptConfig.impressionConfig.maxImpressions).toBe(7);
    expect(
      autoPromptConfig.impressionConfig.maxImpressionsResultingHideSeconds
    ).toBe(8);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('getClientConfig should return a Promise with an empty config if fetchClientConfig is not called', async () => {
    const clientConfig = await clientConfigManager.getClientConfig();
    const expectedClientConfig = new ClientConfig({usePrefixedHostPath: true});
    expect(clientConfig).toEqual(expectedClientConfig);
  });

  describe('when `deps.config().paySwgVersion` override exists', () => {
    beforeEach(() => {
      // Mock `deps.config().paySwgVersion` override.
      deps.config = () => ({paySwgVersion: '123'});
    });

    it('prefers override, before fetching client config', async () => {
      const clientConfig = await clientConfigManager.getClientConfig();

      expect(clientConfig.paySwgVersion).toBe('123');
    });

    it('prefers override, after fetching client config', async () => {
      // Mock response.
      const expectedUrl =
        'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
      const fetchSpy = vi
        .spyOn(fetcher, 'fetchCredentialedJson')
        .mockResolvedValue({paySwgVersion: '999'});

      const clientConfig = await clientConfigManager.fetchClientConfig();

      expect(clientConfig.paySwgVersion).toBe('123');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
    });

    it('overrides `useUpdatedOfferFlows` to true', async () => {
      // Mock response.
      const expectedUrl =
        'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
      const fetchSpy = vi
        .spyOn(fetcher, 'fetchCredentialedJson')
        .mockResolvedValue({useUpdatedOfferFlows: false});

      const clientConfig = await clientConfigManager.fetchClientConfig();
      expect(clientConfig.useUpdatedOfferFlows).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
    });
  });

  it('should return default client options if unspecified', () => {
    const matchMediaSpy = vi
      .spyOn(self, 'matchMedia')
      .mockReturnValue({matches: false});

    expect(clientConfigManager.getLanguage()).toBe('en');
    expect(clientConfigManager.getTheme()).toBe(ClientTheme.LIGHT);
    expect(matchMediaSpy).toHaveBeenCalledTimes(1);
    expect(matchMediaSpy).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
  });

  it('should default theme to dark if the user prefers it', () => {
    const matchMediaSpy = vi
      .spyOn(self, 'matchMedia')
      .mockReturnValue({matches: true});

    expect(clientConfigManager.getTheme()).toBe(ClientTheme.DARK);

    expect(matchMediaSpy).toHaveBeenCalledTimes(1);
    expect(matchMediaSpy).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
  });

  it('should return the language set in the constructor', () => {
    const matchMediaSpy = vi
      .spyOn(self, 'matchMedia')
      .mockReturnValue({matches: false});

    clientConfigManager = new ClientConfigManager(deps, 'pubId', fetcher, {
      lang: 'fr',
    });
    expect(clientConfigManager.getLanguage()).toBe('fr');
    expect(clientConfigManager.getTheme()).toBe(ClientTheme.LIGHT);
    expect(matchMediaSpy).toHaveBeenCalledTimes(1);
    expect(matchMediaSpy).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
  });

  it('should return the theme set in the constructor', () => {
    clientConfigManager = new ClientConfigManager(deps, 'pubId', fetcher, {
      theme: ClientTheme.DARK,
    });
    expect(clientConfigManager.getTheme()).toBe(ClientTheme.DARK);
    expect(clientConfigManager.getLanguage()).toBe('en');
  });

  describe('shouldAllowScroll', () => {
    const testCases = [
      {
        description: 'allowScroll is not set',
        clientOptions: {},
        expected: false,
      },
      {
        description: 'allowScroll is set false',
        clientOptions: {
          allowScroll: false,
        },
        expected: false,
      },
      {
        description: 'allowScroll is set true',
        clientOptions: {
          allowScroll: true,
        },
        expected: true,
      },
    ];
    for (const testCase of testCases) {
      it(`shouldAllowScroll returns ${testCase.expected} when ${testCase.description}`, () => {
        clientConfigManager = new ClientConfigManager(
          deps,
          'pubId',
          fetcher,
          testCase.clientOptions
        );
        expect(clientConfigManager.shouldAllowScroll()).toBe(testCase.expected);
      });
    }
  });

  describe('shouldForceLangInIframes', () => {
    const testCases = [
      {
        description: 'forceLangInIframes=true and lang is set',
        clientOptions: {
          forceLangInIframes: true,
          lang: 'fr-CA',
        },
        expected: true,
      },
      {
        description: 'forceLangInIframes=true and lang is not set',
        clientOptions: {
          forceLangInIframes: true,
        },
        expected: false,
      },
      {
        description: 'forceLangInIframes=false and lang is set',
        clientOptions: {
          forceLangInIframes: false,
          lang: 'fr-CA',
        },
        expected: false,
      },
      {
        description: 'forceLangInIframes is not set',
        clientOptions: {
          lang: 'fr-CA',
        },
        expected: false,
      },
    ];

    for (const testCase of testCases) {
      it(`returns ${testCase.expected} when ${testCase.description}`, () => {
        clientConfigManager = new ClientConfigManager(
          deps,
          'pubId',
          fetcher,
          testCase.clientOptions
        );
        expect(clientConfigManager.shouldForceLangInIframes()).toBe(
          testCase.expected
        );
      });
    }
  });

  it('shouldEnableButton should return false if disableButton is set to be true in ClientOptions', async () => {
    clientConfigManager = new ClientConfigManager(deps, 'pubId', fetcher, {
      disableButton: true,
    });

    const shouldEnableButton = await clientConfigManager.shouldEnableButton();
    expect(shouldEnableButton).toBe(false);
  });

  it('shouldEnableButton should return true if ClientConfig has UI predicate canDisplayButton set to be true', async () => {
    clientConfigManager = new ClientConfigManager(deps, 'pubId', fetcher, {
      disableButton: false, // this will be ignored
    });

    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({
        uiPredicates: {
          canDisplayButton: true,
        },
      });

    const data = await clientConfigManager.shouldEnableButton();
    expect(data).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);

    // Subsequent calls should reuse the cached responsePromise_.
    const cachedData = await clientConfigManager.shouldEnableButton();
    expect(cachedData).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('shouldEnableButton should return undefined if ClientConfig has UI predicate canDisplayButton is not set', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({});

    const data = await clientConfigManager.shouldEnableButton();
    expect(data).toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('getClientConfig should have paySwgVersion after fetch', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({paySwgVersion: '2'});

    const clientConfig = await clientConfigManager.fetchClientConfig();
    expect(clientConfig.paySwgVersion).toBe('2');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('getClientConfig should have useUpdatedOfferFlows after fetch', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({useUpdatedOfferFlows: true});

    const clientConfig = await clientConfigManager.fetchClientConfig();
    expect(clientConfig.useUpdatedOfferFlows).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('getClientConfig should use default useUpdatedOfferFlows value after fetch if the response did not contain a useUpdatedOfferFlows value', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({useUpdatedOfferFlows: false});

    const clientConfig = await clientConfigManager.fetchClientConfig();
    expect(clientConfig.useUpdatedOfferFlows).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('getClientConfig should have uiPredicates after fetch if the response did not contain a useUpdatedOfferFlows value', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({
        uiPredicates: {
          canDisplayAutoPrompt: true,
          canDisplayButton: true,
        },
      });

    const clientConfig = await clientConfigManager.fetchClientConfig();
    expect(clientConfig.uiPredicates.canDisplayButton).toBe(true);
    expect(clientConfig.uiPredicates.canDisplayAutoPrompt).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });

  it('getClientConfig should have attributionParams', async () => {
    const expectedUrl =
      'https://news.google.com/swg/_/api/v1/publication/pubId/clientconfiguration';
    const expectedDisplayName = 'Display Name';
    const expectedAvatarUrl = 'avatar.png';
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchCredentialedJson')
      .mockResolvedValue({
        attributionParams: {
          displayName: expectedDisplayName,
          avatarUrl: expectedAvatarUrl,
        },
      });

    const clientConfig = await clientConfigManager.fetchClientConfig();
    expect(clientConfig.attributionParams.displayName).toBe(
      expectedDisplayName
    );
    expect(clientConfig.attributionParams.avatarUrl).toBe(expectedAvatarUrl);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl);
  });
});
