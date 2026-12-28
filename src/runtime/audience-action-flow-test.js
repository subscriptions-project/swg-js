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

import * as Utils from '../utils/survey-utils';
import {
  AlreadySubscribedResponse,
  AnalyticsEvent,
  CompleteAudienceActionResponse,
  EntitlementsResponse,
  EventOriginator,
  RewardedAdAlternateActionRequest,
  RewardedAdLoadAdRequest,
  RewardedAdLoadAdResponse,
  RewardedAdViewAdRequest,
  SurveyDataTransferRequest,
} from '../proto/api_messages';
import {AudienceActionIframeFlow} from './audience-action-flow';
import {AutoPromptType} from '../api/basic-subscriptions';
import {ClientEventManager} from './client-event-manager';
import {ConfiguredRuntime} from './runtime';
import {GisInteropManagerStates} from './gis/gis-interop-manager';
import {GisLoginFlow} from './gis/gis-login-flow';
import {InterventionType} from '../api/intervention-type';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {ProductType} from '../api/subscriptions';
import {PromptPreference} from './intervention';
import {StorageKeys} from '../utils/constants';
import {Toast} from '../ui/toast';
import {isAudienceActionType} from './audience-action-flow';

vi.mock('../utils/survey-utils', {spy: true});

const WINDOW_LOCATION_DOMAIN = 'https://www.test.com';
const WINDOW_INNER_HEIGHT = 424242;
const CURRENT_TIME = 1615416442000;
const EXPECTED_TIME_STRING = '1615416442000';

const TEST_OPTINCONFIGID = 'optin onResult config id';
const TEST_EMAIL = 'test email';
const TEST_DISPLAY_NAME = 'test display name';
const TEST_GIVEN_NAME = 'test given name';
const TEST_FAMILY_NAME = 'test family name';

const TEST_OPTINRESULT = {
  email: TEST_EMAIL,
  displayName: TEST_DISPLAY_NAME,
  givenName: TEST_GIVEN_NAME,
  familyName: TEST_FAMILY_NAME,
  termsAndConditionsConsent: true,
};

const TEST_OPTINONRESULT = {
  configurationId: TEST_OPTINCONFIGID,
  data: TEST_OPTINRESULT,
};

const COMPLETE_RESPONSE = `
{
  "updated": true,
  "alreadyCompleted": true,
  "swgUserToken": "xyz"
}`;

describes.realWin('AudienceActionIframeFlow', (env) => {
  let win;
  let runtime;
  let eventManager;
  let pageConfig;
  let port;
  let messageMap;
  let onCancelSpy;
  let clientOptions;
  let rewardedSlot;
  let pubadsobj;
  let eventListeners;

  beforeEach(() => {
    rewardedSlot = {
      addService: () => {},
    };
    eventListeners = {};
    pubadsobj = {
      addEventListener: (event, handler) => {
        eventListeners[event] = handler;
      },
      removeEventListener: vi.fn(),
      refresh: vi.fn(),
    };
    const googletag = {
      cmd: [],
      defineOutOfPageSlot: () => rewardedSlot,
      enums: {OutOfPageFormat: {REWARDED: 'REWARDED'}},
      pubads: () => pubadsobj,
      enableServices: () => {},
      display: () => {},
      destroySlots: vi.fn(),
      apiReady: true,
      getVersion: () => 'GOOGLETAG_VERSION',
    };
    const adsbygoogle = [];
    win = Object.assign(
      {},
      {
        location: {href: WINDOW_LOCATION_DOMAIN + '/page/1'},
        document: env.win.document,
        navigator: {
          userAgent:
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1.1 Safari/605.1.15',
        },
        gtag: () => {},
        innerHeight: WINDOW_INNER_HEIGHT,
        googletag,
        adsbygoogle,
        fetch: vi.fn(),
      }
    );
    messageMap = {};
    pageConfig = new PageConfig('pub1:label1', /**locked=*/ true);
    clientOptions = {};
    runtime = new ConfiguredRuntime(
      env.win,
      pageConfig,
      /* integr */ undefined,
      /* config */ undefined,
      clientOptions
    );
    eventManager = new ClientEventManager(Promise.resolve());
    vi.spyOn(runtime, 'eventManager').mockImplementation(() => eventManager);
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();
    port.acceptResult = () => Promise.resolve();
    vi.spyOn(port, 'on').mockImplementation((ctor, cb) => {
      const messageType = new ctor();
      const messageLabel = messageType.label();
      messageMap[messageLabel] = cb;
    });
    vi.spyOn(runtime, 'win').mockReturnValue(win);
    onCancelSpy = vi.fn();
    vi.useFakeTimers();
    vi.setSystemTime(CURRENT_TIME);
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});
  });

  [
    {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'reg_config',
      path: 'regwalliframe',
    },
    {
      action: 'TYPE_NEWSLETTER_SIGNUP',
      configurationId: 'newsletter_config',
      path: 'newsletteriframe',
    },
    {
      action: 'TYPE_REWARDED_SURVEY',
      configurationId: 'survey_config',
      path: 'surveyiframe',
    },
    {
      // undefined configurationId
      action: 'TYPE_REWARDED_SURVEY',
      path: 'surveyiframe',
    },
    {
      action: 'TYPE_BYO_CTA',
      configurationId: 'byo_cta_config',
      path: 'byoctaiframe',
    },
    {
      action: 'TYPE_REWARDED_AD',
      configurationId: 'rewarded_ad_config',
      path: 'rewardedadiframe',
    },
  ].forEach(({action, configurationId, path}) => {
    it(`opens an AudienceActionIframeFlow constructed with params for ${action}`, async () => {
      vi.spyOn(runtime.storage(), 'get').mockResolvedValue(null);
      const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
        action,
        configurationId,
        onCancel: onCancelSpy,
        autoPromptType: AutoPromptType.SUBSCRIPTION,
        calledManually: false,
      });
      const openIframeSpy = vi
        .spyOn(runtime.activities(), 'openIframe')
        .mockResolvedValue(port);

      await audienceActionFlow.start();

      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
        `https://news.google.com/swg/ui/v1/${path}?_=_&origin=${encodeURIComponent(
          WINDOW_LOCATION_DOMAIN
        )}&configurationId=${
          configurationId === undefined ? '' : configurationId
        }&isClosable=false&calledManually=false&previewEnabled=false&gisMode=GIS_MODE_DISABLED`,
        {
          _client: 'SwG 0.0.0',
          productType: ProductType.SUBSCRIPTION,
          supportsEventManager: true,
          windowHeight: WINDOW_INNER_HEIGHT,
        }
      );
      expect(onCancelSpy).not.toHaveBeenCalled();
    });
  });

  it('opens an AudienceActionIframeFlow with query param locale set to client configuration language', async () => {
    clientOptions.lang = 'pt-BR';
    clientOptions.forceLangInIframes = true;
    vi.spyOn(runtime.storage(), 'get').mockResolvedValue(null);
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      `https://news.google.com/swg/ui/v1/regwalliframe?_=_&origin=${encodeURIComponent(
        WINDOW_LOCATION_DOMAIN
      )}&configurationId=configId&isClosable=false&calledManually=false&previewEnabled=false&gisMode=GIS_MODE_DISABLED&hl=pt-BR`,
      {
        _client: 'SwG 0.0.0',
        productType: ProductType.SUBSCRIPTION,
        supportsEventManager: true,
        windowHeight: WINDOW_INNER_HEIGHT,
      }
    );
    expect(onCancelSpy).not.toHaveBeenCalled();
  });

  it('calls the onCancel when an AudienceActionIframeFlow is cancelled and one it provided', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    vi.spyOn(port, 'acceptResult').mockImplementation(() =>
      Promise.reject(new DOMException('cancel', 'AbortError'))
    );

    await audienceActionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(onCancelSpy).toHaveBeenCalledTimes(1);
  });

  it('handles a CompleteAudienceActionResponse with regwall completed and opens a custom toast', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    let toast;
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(function () {
        toast = this;
      });

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).toHaveBeenCalled();
    expect(toast).not.toBeNull();
    expect(toast.src_).toContain('flavor=custom');
    expect(decodeURIComponent(toast.src_)).toContain(
      'Created an account with xxx@gmail.com'
    );
  });

  it('handles a CompleteAudienceActionResponse with newsletter completed and opens a custom toast', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_NEWSLETTER_SIGNUP',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    let toast;
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(function () {
        toast = this;
      });

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).toHaveBeenCalled();
    expect(toast).not.toBeNull();
    expect(toast.src_).toContain('flavor=custom');
    expect(decodeURIComponent(toast.src_)).toContain(
      'Signed up with xxx@gmail.com'
    );
  });

  it('handles a CompleteAudienceActionResponse with regwall completed before and opens a basic toast', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    let toast;
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(function () {
        toast = this;
      });

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).toHaveBeenCalled();
    expect(toast).not.toBeNull();
    expect(toast.src_).toContain('flavor=basic');
  });

  it('handles a CompleteAudienceActionResponse with regwall failure and opens a failure toast', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    let toast;
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(function () {
        toast = this;
      });

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(false);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).toHaveBeenCalled();
    expect(toast).not.toBeNull();
    expect(toast.src_).toContain('flavor=custom');
    expect(decodeURI(toast.src_)).toContain(
      'Registration failed. Try registering again.'
    );
  });

  it(`handles a CompleteAudienceActionResponse with newsletter not completed and opens a custom toast indicating that the user has completed the newsletter before`, async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_NEWSLETTER_SIGNUP',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    let toast;
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(function () {
        toast = this;
      });

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).toHaveBeenCalled();
    expect(toast).not.toBeNull();
    expect(toast.src_).toContain('flavor=custom');
    expect(decodeURI(toast.src_)).toContain('You have signed up before.');
  });

  it(`handles a CompleteAudienceActionResponse with newsletter failure and opens a custom toast indicating that the sign up has failed`, async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_NEWSLETTER_SIGNUP',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    let toast;
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(function () {
        toast = this;
      });

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(false);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).toHaveBeenCalled();
    expect(toast).not.toBeNull();
    expect(toast.src_).toContain('flavor=custom');
    expect(decodeURI(toast.src_)).toContain(
      'Signup failed. Try signing up again.'
    );
  });

  it('handles a CompleteAudienceActionResponse with survey completed and does not open a custom toast', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REWARDED_SURVEY',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(() => {});

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).not.toHaveBeenCalled();
  });

  it(`handles a CompleteAudienceActionResponse with survey already completed and does not open a custom toast.`, async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REWARDED_SURVEY',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(() => {});

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).not.toHaveBeenCalled();
  });

  it(`handles a CompleteAudienceActionResponse with survey failure and does not open a custom toast.`, async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REWARDED_SURVEY',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(() => {});

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(false);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).not.toHaveBeenCalled();
  });

  it(`handles CompleteAudienceActionResponse for OptIn with onResult`, async () => {
    const onResultSpy = vi.fn().mockResolvedValue(true);
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_NEWSLETTER_SIGNUP',
      configurationId: TEST_OPTINCONFIGID,
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      onResult: onResultSpy,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});
    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(() => {});

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(false);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail(TEST_EMAIL);
    completeAudienceActionResponse.setDisplayName(TEST_DISPLAY_NAME);
    completeAudienceActionResponse.setGivenName(TEST_GIVEN_NAME);
    completeAudienceActionResponse.setFamilyName(TEST_FAMILY_NAME);
    completeAudienceActionResponse.setTermsAndConditionsConsent(true);
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).toHaveBeenCalled();
    expect(onResultSpy).toHaveBeenCalledTimes(1);
    expect(onResultSpy).toHaveBeenCalledWith(
      expect.objectContaining(TEST_OPTINONRESULT)
    );
  });

  it(`suppresses toasts`, async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_NEWSLETTER_SIGNUP',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      suppressToast: true,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    const toastOpenStub = vi
      .spyOn(Toast.prototype, 'open')
      .mockImplementation(() => {});

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(false);
    completeAudienceActionResponse.setAlreadyCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(toastOpenStub).not.toHaveBeenCalled();
  });

  it('should trigger login flow for a registered user', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    const messageCallback = messageMap['AlreadySubscribedResponse'];
    messageCallback(response);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledTimes(1);
    expect(loginStub).toHaveBeenCalledWith({
      linkRequested: false,
    });
  });

  it('should trigger login callback if provided', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const loginCallbackSpy = vi.fn();
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onSignIn: loginCallbackSpy,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(true);
    const messageCallback = messageMap['AlreadySubscribedResponse'];
    messageCallback(response);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(loginStub).not.toHaveBeenCalled();
    expect(loginCallbackSpy).toHaveBeenCalled();
  });

  it('ignores AlreadySubscribedResponse when subscriberOrMember is false and no onSignIn', async () => {
    const loginStub = vi
      .spyOn(runtime.callbacks(), 'triggerLoginRequest')
      .mockImplementation(() => {});
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    vi.spyOn(runtime.activities(), 'openIframe').mockResolvedValue(port);

    await audienceActionFlow.start();
    const response = new AlreadySubscribedResponse();
    response.setSubscriberOrMember(false);
    messageMap['AlreadySubscribedResponse'](response);

    expect(loginStub).not.toHaveBeenCalled();
  });

  it('should send an empty EntitlementsResponse to show the no entitlement found toast on Activity iFrame view', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();
    expect(openIframeSpy).toHaveBeenCalledTimes(1);

    const executeSpy = vi
      .spyOn(audienceActionFlow.activityIframeView_, 'execute')
      .mockImplementation(() => {});

    await audienceActionFlow.showNoEntitlementFoundToast();

    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(executeSpy).toHaveBeenCalledWith(new EntitlementsResponse());
  });

  it('handleSurveyDataTransferRequest called on SurveyDataTransferRequest', async () => {
    const surveyDataTransferRequest = new SurveyDataTransferRequest();
    const handleSurveyDataTransferRequestSpy = vi.mocked(
      Utils.handleSurveyDataTransferRequest
    );
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REWARDED_SURVEY',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.CONTRIBUTION,
      calledManually: false,
    });

    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    await audienceActionFlow.start();
    const messageCallback = messageMap[surveyDataTransferRequest.label()];
    messageCallback(surveyDataTransferRequest);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(handleSurveyDataTransferRequestSpy).toHaveBeenCalled();
  });

  it('opens dialog with scrolling disabled', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await audienceActionFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({shouldDisableBodyScrolling: true})
    );
  });

  it('opens dialog with closeOnBackgroundClick=false by default', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
    });
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await audienceActionFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        closeOnBackgroundClick: false,
      })
    );
  });

  it('opens dialog with closeOnBackgroundClick=false when isClosable=false', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      isClosable: false,
      calledManually: false,
    });
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await audienceActionFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        closeOnBackgroundClick: false,
      })
    );
  });

  it('opens dialog with closeOnBackgroundClick=true when isClosable=true', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      isClosable: true,
      calledManually: false,
    });
    const openViewSpy = vi
      .spyOn(runtime.dialogManager(), 'openView')
      .mockImplementation(() => {});

    await audienceActionFlow.start();

    expect(openViewSpy).toHaveBeenCalledTimes(1);
    expect(openViewSpy).toHaveBeenCalledWith(
      expect.anything(),
      false,
      expect.objectContaining({
        closeOnBackgroundClick: true,
      })
    );
  });

  it(`opens an AudienceActionIframeFlow and passes isClosable in query param`, async () => {
    vi.spyOn(runtime.storage(), 'get').mockResolvedValue(null);
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REWARDED_SURVEY',
      configurationId: undefined,
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      isClosable: true,
      calledManually: false,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      `https://news.google.com/swg/ui/v1/surveyiframe?_=_&origin=${encodeURIComponent(
        WINDOW_LOCATION_DOMAIN
      )}&configurationId=&isClosable=true&calledManually=false&previewEnabled=false&gisMode=GIS_MODE_DISABLED`,
      {
        _client: 'SwG 0.0.0',
        productType: ProductType.SUBSCRIPTION,
        supportsEventManager: true,
        windowHeight: WINDOW_INNER_HEIGHT,
      }
    );
    expect(onCancelSpy).not.toHaveBeenCalled();
  });

  it(`opens an AudienceActionIframeFlow and passes shouldRenderPreview in query param`, async () => {
    vi.spyOn(runtime.storage(), 'get').mockResolvedValue(null);
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REWARDED_SURVEY',
      configurationId: undefined,
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      isClosable: true,
      calledManually: false,
      shouldRenderPreview: true,
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      `https://news.google.com/swg/ui/v1/surveyiframe?_=_&origin=${encodeURIComponent(
        WINDOW_LOCATION_DOMAIN
      )}&configurationId=&isClosable=true&calledManually=false&previewEnabled=true&gisMode=GIS_MODE_DISABLED`,
      {
        _client: 'SwG 0.0.0',
        productType: ProductType.SUBSCRIPTION,
        supportsEventManager: true,
        windowHeight: WINDOW_INNER_HEIGHT,
      }
    );
    expect(
      audienceActionFlow.activityIframeView_.getElement().style.pointerEvents
    ).toBe('none');
    expect(onCancelSpy).not.toHaveBeenCalled();
  });

  it('passes gisMode=GIS_MODE_OVERLAY in query param for Safari with GIS', async () => {
    vi.spyOn(runtime, 'gisInteropManager').mockReturnValue({
      getState: () => GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED,
      isConnectionExpected: () => true,
      signIn: vi.fn(),
      redirectOk: vi.fn(),
    });
    vi.spyOn(runtime.storage(), 'get').mockResolvedValue(null);
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onResult: () => {},
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      `https://news.google.com/swg/ui/v1/regwalliframe?_=_&origin=${encodeURIComponent(
        WINDOW_LOCATION_DOMAIN
      )}&configurationId=configId&isClosable=false&calledManually=false&previewEnabled=false&gisMode=GIS_MODE_OVERLAY`,
      expect.anything()
    );
    expect(onCancelSpy).not.toHaveBeenCalled();
  });

  it('passes gisMode=GIS_MODE_OVERLAY in query param for Chrome with GIS', async () => {
    vi.spyOn(runtime, 'gisInteropManager').mockReturnValue({
      getState: () => GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED,
      isConnectionExpected: () => true,
      signIn: vi.fn(),
      redirectOk: vi.fn(),
    });
    win.navigator.userAgent = 'Chrome';
    vi.spyOn(runtime.storage(), 'get').mockResolvedValue(null);
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onResult: () => {},
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);

    await audienceActionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(openIframeSpy).toHaveBeenCalledWith(
      expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
      `https://news.google.com/swg/ui/v1/regwalliframe?_=_&origin=${encodeURIComponent(
        WINDOW_LOCATION_DOMAIN
      )}&configurationId=configId&isClosable=false&calledManually=false&previewEnabled=false&gisMode=GIS_MODE_OVERLAY`,
      expect.anything()
    );
    expect(onCancelSpy).not.toHaveBeenCalled();
  });

  describe('rewarded ad', () => {
    let alternateActionSpy;
    let audienceActionFlow;
    let activityIframeViewExecuteSpy;
    let storageGetSpy;
    let storageSetSpy;
    let entitlementsClearSpy;
    let entitlementsGetSpy;
    let logEventSpy;

    async function setupRewardedAds(opt) {
      const openIframeSpy = vi
        .spyOn(runtime.activities(), 'openIframe')
        .mockResolvedValue(port);
      alternateActionSpy = vi.fn();
      audienceActionFlow = new AudienceActionIframeFlow(runtime, {
        action: 'TYPE_REWARDED_AD',
        configurationId: 'configId',
        preference: opt?.adSense
          ? PromptPreference.PREFERENCE_ADSENSE_REWARDED_AD
          : undefined,
        onCancel: onCancelSpy,
        autoPromptType: AutoPromptType.SUBSCRIPTION,
        calledManually: false,
        onAlternateAction: opt?.setAlternateActionCallback
          ? alternateActionSpy
          : undefined,
      });
      activityIframeViewExecuteSpy = vi
        .spyOn(audienceActionFlow.activityIframeView_, 'execute')
        .mockImplementation(() => {});

      await audienceActionFlow.start();
      expect(openIframeSpy).toHaveBeenCalledTimes(1);
      const rewardedAdLoadAdRequest = new RewardedAdLoadAdRequest();
      rewardedAdLoadAdRequest.setAdUnit('adunit');
      const rewardedAdLoadAdRequestCallback =
        messageMap[rewardedAdLoadAdRequest.label()];
      rewardedAdLoadAdRequestCallback(rewardedAdLoadAdRequest);
    }

    function setupGranted() {
      storageGetSpy = vi
        .spyOn(runtime.storage(), 'get')
        .mockResolvedValue('abc');
      const completeResponse = new Response(null, {status: 200});
      completeResponse.text = vi
        .fn()
        .mockReturnValue(Promise.resolve(COMPLETE_RESPONSE));
      win.fetch.mockResolvedValueOnce(completeResponse);
      storageSetSpy = vi
        .spyOn(runtime.storage(), 'set')
        .mockImplementation(() => {});
      entitlementsClearSpy = vi
        .spyOn(runtime.entitlementsManager(), 'clear')
        .mockImplementation(() => {});
      entitlementsGetSpy = vi
        .spyOn(runtime.entitlementsManager(), 'getEntitlements')
        .mockImplementation(() => {});
      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});
    }

    function verifyGranted() {
      expect(win.fetch).toHaveBeenCalledWith(
        'https://news.google.com/swg/_/api/v1/publication/pub1/completeaudienceaction?sut=abc&configurationId=configId&audienceActionType=TYPE_REWARDED_AD',
        expect.anything()
      );
      expect(storageGetSpy).toHaveBeenCalledTimes(1);
      expect(storageGetSpy).toHaveBeenCalledWith(StorageKeys.USER_TOKEN, true);
      expect(storageSetSpy).toHaveBeenCalledTimes(2);
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        1,
        StorageKeys.USER_TOKEN,
        'xyz',
        true
      );
      expect(storageSetSpy).toHaveBeenNthCalledWith(
        2,
        StorageKeys.READ_TIME,
        EXPECTED_TIME_STRING,
        false
      );
      expect(entitlementsClearSpy).toHaveBeenCalledTimes(1);
      expect(entitlementsGetSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_REWARDED_AD_GRANTED,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
    }

    it('handles load and view', async () => {
      await setupRewardedAds();
      win.googletag.cmd[0]();

      const rewardedAdLoadAdResponse = new RewardedAdLoadAdResponse();
      rewardedAdLoadAdResponse.setSuccess(true);

      const readyEventArg = {
        makeRewardedVisible: vi.fn(),
      };
      eventListeners['rewardedSlotReady'](readyEventArg);
      eventListeners['slotRenderEnded']({
        slot: rewardedSlot,
        isEmpty: false,
      });

      const rewardedAdViewAdRequest = new RewardedAdViewAdRequest();
      const rewardedAdViewAdRequestCallback =
        messageMap[rewardedAdViewAdRequest.label()];
      rewardedAdViewAdRequestCallback(rewardedAdViewAdRequest);
      expect(readyEventArg.makeRewardedVisible).toHaveBeenCalled();

      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        rewardedAdLoadAdResponse
      );
    });

    it('handles granted', async () => {
      await setupRewardedAds();
      setupGranted();

      win.googletag.cmd[0]();
      await eventListeners['rewardedSlotGranted']();

      expect(win.googletag.destroySlots).toHaveBeenCalled();
      verifyGranted();
    });

    it('handles close', async () => {
      await setupRewardedAds({setAlternateActionCallback: true});
      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});

      win.googletag.cmd[0]();

      eventListeners['rewardedSlotClosed']();
      expect(alternateActionSpy).toHaveBeenCalled();
      expect(completeViewSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.ACTION_REWARDED_AD_CLOSE_AD,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it('handles rewarded ad timout', async () => {
      await setupRewardedAds();
      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});
      const rewardedAdLoadAdResponse = new RewardedAdLoadAdResponse();
      rewardedAdLoadAdResponse.setSuccess(false);

      vi.advanceTimersByTime(10000);

      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_REWARDED_AD_GPT_ERROR,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        rewardedAdLoadAdResponse
      );
    });

    it('handles rewarded no fill', async () => {
      await setupRewardedAds();
      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});
      win.googletag.cmd[0]();
      const rewardedAdLoadAdResponse = new RewardedAdLoadAdResponse();
      rewardedAdLoadAdResponse.setSuccess(false);
      eventListeners['slotRenderEnded']({
        slot: rewardedSlot,
        isEmpty: true,
      });

      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_REWARDED_AD_NOT_FILLED,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        rewardedAdLoadAdResponse
      );
    });

    it('handles missing googletag', async () => {
      win.googletag = undefined;
      const rewardedAdLoadAdResponse = new RewardedAdLoadAdResponse();
      rewardedAdLoadAdResponse.setSuccess(false);
      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});

      await setupRewardedAds({disableDefineOutOfPageSlot: true});

      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        rewardedAdLoadAdResponse
      );
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_REWARDED_AD_GPT_MISSING_ERROR,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it('handles improper page set up', async () => {
      win.googletag.defineOutOfPageSlot = () => {};

      await setupRewardedAds();

      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});

      win.googletag.cmd[0]();

      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_REWARDED_AD_PAGE_ERROR,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it('handles rewarded ad alternate action', async () => {
      await setupRewardedAds({setAlternateActionCallback: true});
      const rewardedAdAlternateActionRequest =
        new RewardedAdAlternateActionRequest();
      const rewardedAdAlternateActionRequestCallback =
        messageMap[rewardedAdAlternateActionRequest.label()];
      rewardedAdAlternateActionRequestCallback(
        rewardedAdAlternateActionRequest
      );

      expect(alternateActionSpy).toHaveBeenCalled();
    });

    it('handles adsense load and view', async () => {
      await setupRewardedAds({adSense: true});

      const rewardedAdLoadAdResponse = new RewardedAdLoadAdResponse();
      rewardedAdLoadAdResponse.setSuccess(true);

      const showSpy = vi.fn();
      win.adsbygoogle[0]['params']['google_acr']({
        show: showSpy,
      });

      const rewardedAdViewAdRequest = new RewardedAdViewAdRequest();
      const rewardedAdViewAdRequestCallback =
        messageMap[rewardedAdViewAdRequest.label()];
      rewardedAdViewAdRequestCallback(rewardedAdViewAdRequest);
      expect(showSpy).toHaveBeenCalled();

      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        rewardedAdLoadAdResponse
      );
    });

    it('handles adsense failed to load', async () => {
      win.adsbygoogle = undefined;
      const rewardedAdLoadAdResponse = new RewardedAdLoadAdResponse();
      rewardedAdLoadAdResponse.setSuccess(false);
      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});

      await setupRewardedAds({adSense: true});

      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        rewardedAdLoadAdResponse
      );
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_REWARDED_AD_ADSENSE_MISSING_ERROR,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it('handles adsense failed to fill', async () => {
      const rewardedAdLoadAdResponse = new RewardedAdLoadAdResponse();
      rewardedAdLoadAdResponse.setSuccess(false);

      await setupRewardedAds({adSense: true});

      win.adsbygoogle[0]['params']['google_acr'](undefined);

      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        rewardedAdLoadAdResponse
      );
    });

    it('handles adsense granted', async () => {
      await setupRewardedAds({adSense: true});
      setupGranted();

      let grantedCallback;
      win.adsbygoogle[0]['params']['google_acr']({
        show: (c) => (grantedCallback = c),
      });

      const rewardedAdViewAdRequest = new RewardedAdViewAdRequest();
      const rewardedAdViewAdRequestCallback =
        messageMap[rewardedAdViewAdRequest.label()];
      rewardedAdViewAdRequestCallback(rewardedAdViewAdRequest);

      await grantedCallback({
        status: 'viewed',
        reward: {type: 'foo', amount: 3},
      });

      verifyGranted();
    });

    it('handles adsense not granted', async () => {
      await setupRewardedAds({adSense: true, setAlternateActionCallback: true});
      logEventSpy = vi
        .spyOn(eventManager, 'logEvent')
        .mockImplementation(() => {});
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});

      let grantedCallback;
      win.adsbygoogle[0]['params']['google_acr']({
        show: (c) => (grantedCallback = c),
      });

      const rewardedAdViewAdRequest = new RewardedAdViewAdRequest();
      const rewardedAdViewAdRequestCallback =
        messageMap[rewardedAdViewAdRequest.label()];
      rewardedAdViewAdRequestCallback(rewardedAdViewAdRequest);

      await grantedCallback({status: 'foo', reward: undefined});

      expect(alternateActionSpy).toHaveBeenCalled();
      expect(completeViewSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.ACTION_REWARDED_AD_CLOSE_AD,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: null,
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it('sets google_adtest based on query param', async () => {
      win.location.search = '?google_adtest=on';

      await setupRewardedAds({adSense: true});

      expect(win.adsbygoogle[0]['params']['google_adtest']).toBe('on');
    });

    it('sets google_adtest to null if query param not set', async () => {
      win.location.search = '';

      await setupRewardedAds({adSense: true});

      expect(win.adsbygoogle[0]['params']['google_adtest']).toBeNull();
    });

    it('handles adsense not granted and alternate action without onAlternateAction callback', async () => {
      await setupRewardedAds({
        adSense: true,
        setAlternateActionCallback: false,
      });
      const completeViewSpy = vi
        .spyOn(runtime.dialogManager(), 'completeView')
        .mockImplementation(() => {});

      let grantedCallback;
      win.adsbygoogle[0]['params']['google_acr']({
        show: (c) => (grantedCallback = c),
      });

      const alternateRequest = new RewardedAdAlternateActionRequest();
      messageMap[alternateRequest.label()](alternateRequest);

      const viewRequest = new RewardedAdViewAdRequest();
      messageMap[viewRequest.label()](viewRequest);
      await grantedCallback({status: 'closed', reward: undefined});

      expect(alternateActionSpy).not.toHaveBeenCalled();
      expect(completeViewSpy).toHaveBeenCalledTimes(1);
    });

    it('does not update entitlements when completeaudienceaction returns updated=false', async () => {
      await setupRewardedAds({adSense: true});
      vi.spyOn(runtime.storage(), 'get').mockResolvedValue('abc');
      const completeResponse = new Response(null, {status: 200});
      completeResponse.text = vi
        .fn()
        .mockResolvedValue(')]}\'\n{"updated": false}');
      win.fetch.mockResolvedValueOnce(completeResponse);
      const updateEntitlementsSpy = vi
        .spyOn(runtime.entitlementsManager(), 'updateEntitlements')
        .mockImplementation(() => {});

      let grantedCallback;
      win.adsbygoogle[0]['params']['google_acr']({
        show: (c) => (grantedCallback = c),
      });

      const viewRequest = new RewardedAdViewAdRequest();
      messageMap[viewRequest.label()](viewRequest);
      await grantedCallback({
        status: 'viewed',
        reward: {type: 'foo', amount: 1},
      });

      expect(updateEntitlementsSpy).not.toHaveBeenCalled();
    });
  });

  it('creates GisLoginFlow when gisInteropManager is ready', async () => {
    vi.spyOn(runtime, 'gisInteropManager').mockReturnValue({
      getState: () => GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED,
      isConnectionExpected: () => true,
      signIn: vi.fn(),
      redirectOk: vi.fn(),
    });
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onResult: () => {},
    });
    expect(audienceActionFlow.gisLoginFlow).not.toBeUndefined();
  });

  it('does not create GisLoginFlow when gisInteropManager is not ready', async () => {
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onResult: () => {},
    });
    expect(audienceActionFlow.gisLoginFlow).toBeUndefined();
  });

  it('does not create GisLoginFlow when action is not TYPE_REGISTRATION_WALL', async () => {
    vi.spyOn(runtime, 'gisInteropManager').mockReturnValue({
      getState: () => GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED,
      isConnectionExpected: () => true,
      signIn: vi.fn(),
      redirectOk: vi.fn(),
    });
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_NEWSLETTER_SIGNUP',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onResult: () => {},
    });
    expect(audienceActionFlow.gisLoginFlow).toBeUndefined();
  });

  it('disposes GisLoginFlow on complete', async () => {
    vi.spyOn(runtime, 'gisInteropManager').mockReturnValue({
      getState: () => GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED,
      isConnectionExpected: () => true,
      signIn: vi.fn(),
      redirectOk: vi.fn(),
    });
    const gisLoginFlowDisposeSpy = vi.spyOn(GisLoginFlow.prototype, 'dispose');
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onResult: () => {},
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    const clearSpy = vi
      .spyOn(runtime.entitlementsManager(), 'clear')
      .mockImplementation(() => {});
    const getEntitlementsSpy = vi
      .spyOn(runtime.entitlementsManager(), 'getEntitlements')
      .mockImplementation(() => {});
    const storageSetSpy = vi
      .spyOn(runtime.storage(), 'set')
      .mockImplementation(() => {});

    vi.spyOn(Toast.prototype, 'open').mockImplementation(() => {});

    await audienceActionFlow.start();
    const completeAudienceActionResponse = new CompleteAudienceActionResponse();
    completeAudienceActionResponse.setActionCompleted(true);
    completeAudienceActionResponse.setSwgUserToken('fake user token');
    completeAudienceActionResponse.setUserEmail('xxx@gmail.com');
    const messageCallback = messageMap[completeAudienceActionResponse.label()];
    await messageCallback(completeAudienceActionResponse);

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(getEntitlementsSpy).toHaveBeenCalledTimes(1);
    expect(storageSetSpy).toHaveBeenCalledTimes(2);
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      1,
      StorageKeys.USER_TOKEN,
      'fake user token',
      true
    );
    expect(storageSetSpy).toHaveBeenNthCalledWith(
      2,
      StorageKeys.READ_TIME,
      EXPECTED_TIME_STRING,
      false
    );
    expect(gisLoginFlowDisposeSpy).toHaveBeenCalledTimes(1);
  });

  it('disposes GisLoginFlow on cancel', async () => {
    vi.spyOn(runtime, 'gisInteropManager').mockReturnValue({
      getState: () => GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED,
      isConnectionExpected: () => true,
      signIn: vi.fn(),
      redirectOk: vi.fn(),
    });
    const gisLoginFlowDisposeSpy = vi.spyOn(GisLoginFlow.prototype, 'dispose');
    const audienceActionFlow = new AudienceActionIframeFlow(runtime, {
      action: 'TYPE_REGISTRATION_WALL',
      configurationId: 'configId',
      onCancel: onCancelSpy,
      autoPromptType: AutoPromptType.SUBSCRIPTION,
      calledManually: false,
      onResult: () => {},
    });
    const openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    vi.spyOn(port, 'acceptResult').mockImplementation(() =>
      Promise.reject(new DOMException('cancel', 'AbortError'))
    );

    await audienceActionFlow.start();

    expect(openIframeSpy).toHaveBeenCalledTimes(1);
    expect(onCancelSpy).toHaveBeenCalledTimes(1);
    expect(gisLoginFlowDisposeSpy).toHaveBeenCalledTimes(1);
  });

  it('isAudienceActionType returns correct value for InterventionType', () => {
    expect(isAudienceActionType(InterventionType.TYPE_SUBSCRIPTION)).toBe(
      false
    );
    expect(isAudienceActionType(InterventionType.TYPE_CONTRIBUTION)).toBe(
      false
    );
    expect(isAudienceActionType(InterventionType.TYPE_BYO_CTA)).toBe(true);
    expect(isAudienceActionType(InterventionType.TYPE_NEWSLETTER_SIGNUP)).toBe(
      true
    );
    expect(isAudienceActionType(InterventionType.TYPE_REGISTRATION_WALL)).toBe(
      true
    );
    expect(isAudienceActionType(InterventionType.TYPE_REWARDED_AD)).toBe(true);
    expect(isAudienceActionType(InterventionType.TYPE_REWARDED_SURVEY)).toBe(
      true
    );
  });
});
