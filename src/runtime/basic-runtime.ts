/**
 * Copyright 2020 The Subscribe with Google Authors. All Rights Reserved.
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

import * as I18N_STRINGS from '../i18n/strings';
import {ArticleExperimentFlags} from './experiment-flags';
import {AudienceActivityEventListener} from './audience-activity-listener';
import {AutoPromptManager} from './auto-prompt-manager';
import {ButtonApi, ButtonAttributeValues} from './button-api';
import {ConfiguredRuntime} from './runtime';
import {ContentType} from '../api/basic-subscriptions';
import {GisInteropManagerStates} from './gis/gis-interop-manager';
import {InlineCtaApi} from './inline-cta-api';
import {InterventionType} from '../api/intervention-type';
import {PageConfigResolver} from '../model/page-config-resolver';
import {PageConfigWriter} from '../model/page-config-writer';
import {StorageKeys} from '../utils/constants';
import {Toast} from '../ui/toast';
import {XhrFetcher} from './fetcher';
import {acceptPortResultData} from '../utils/activity-utils';
import {assert} from '../utils/log';
import {feArgs, feOrigin, feUrl} from './services';
import {msg} from '../utils/i18n';
import {processGisCredentialInternal} from './gis/gis-utils';
import {resolveDoc} from '../model/doc';
import type {ActivityPortDef} from '../components/activities';
import type {ActivityPorts} from '../components/activities';
import type {AnalyticsService} from './analytics-service';
import type {
  AutoPromptType,
  BasicSubscriptions,
  ClientOptions,
  LoginRequest,
} from '../api/basic-subscriptions';
import type {Callbacks} from './callbacks';
import type {ClientConfigManager} from './client-config-manager';
import type {ClientEventManager} from './client-event-manager';
import type {
  Config,
  GisCredentialResponse,
  OffersRequest,
  ProcessGisCredentialResult,
} from '../api/subscriptions';
import type {Deps} from './deps';
import type {DialogManager} from '../components/dialog-manager';
import type {Doc} from '../model/doc';
import type {Entitlements} from '../api/entitlements';
import type {EntitlementsManager} from './entitlements-manager';
import type {Fetcher} from './fetcher';
import type {GisInteropManager} from './gis/gis-interop-manager';
import type {JsError} from './jserror';
import type {PageConfig} from '../model/page-config';
import type {PayClient} from './pay-client';
import type {Storage} from './storage';
import type {SubscribeResponse} from '../api/subscribe-response';

const BASIC_RUNTIME_PROP = 'SWG_BASIC';
const BUTTON_ATTRIUBUTE = 'swg-standard-button';
const CHECK_ENTITLEMENTS_REQUEST_ID = 'CHECK_ENTITLEMENTS';

/**
 * Reference to the runtime, for testing.
 */
let basicRuntimeInstance: BasicRuntime;

/**
 * Returns runtime for testing if available. Throws if the runtime is not
 * initialized yet.
 */
export function getBasicRuntime(): BasicRuntime {
  assert(basicRuntimeInstance, 'not initialized yet');
  return basicRuntimeInstance;
}

/**
 * Installs runtime for SwG Basic.
 */
export function installBasicRuntime(win: Window): void {
  // Only install the SwG Basic runtime once.
  if (win[BASIC_RUNTIME_PROP] && !Array.isArray(win[BASIC_RUNTIME_PROP])) {
    return;
  }

  // Create the runtime.
  const basicRuntime = new BasicRuntime(win);

  // Create the public version of the SwG Basic runtime.
  const publicBasicRuntime = createPublicBasicRuntime(basicRuntime);

  /**
   * Executes a callback when the runtime is ready.
   */
  async function callWhenRuntimeIsReady(
    callback: (runtime: BasicSubscriptions) => void
  ): Promise<void> {
    if (!callback) {
      return;
    }

    // Wait for next event loop.
    // This helps ensure an ideal execution order for callbacks.
    await 0;

    callback(publicBasicRuntime);
  }

  // Queue up any callbacks the publication might have provided.
  const waitingCallbacks = ([] as ((api: BasicSubscriptions) => void)[]).concat(
    win[BASIC_RUNTIME_PROP]
  );
  for (const waitingCallback of waitingCallbacks) {
    callWhenRuntimeIsReady(waitingCallback);
  }

  // If any more callbacks are `push`ed to the global SwG Basic variables,
  // they'll be queued up to receive the SwG Basic runtime when it's ready.
  (win[BASIC_RUNTIME_PROP] as {}) = {
    push: callWhenRuntimeIsReady,
    getDiagnostics: () => publicBasicRuntime.getDiagnostics(),
  };

  // Set variable for testing.
  basicRuntimeInstance = basicRuntime;

  // Automatically set up buttons already on the page.
  basicRuntime.setupButtons();

  basicRuntime.setupInlineCta();
}

export class BasicRuntime implements BasicSubscriptions {
  private clientOptions_?: ClientOptions;
  private committed_ = false;
  private configuredResolver_:
    | ((
        runtime: ConfiguredBasicRuntime | Promise<ConfiguredBasicRuntime>
      ) => void)
    | null = null;
  private pageConfigWriter_: PageConfigWriter | null = null;
  private pageConfigResolver_: PageConfigResolver | null = null;
  private enableDefaultMeteringHandler_ = true;
  private publisherProvidedId_?: string;
  private gisInterop?: boolean;
  private hasCustomLoginRequestCallback_ = false;
  private configuredInstance_?: ConfiguredBasicRuntime;

  private readonly creationTimestamp_: number;
  private readonly doc_: Doc;
  private readonly config_: Config = {};
  private readonly configuredPromise_: Promise<ConfiguredBasicRuntime>;

  constructor(win: Window) {
    this.creationTimestamp_ = Date.now();

    this.doc_ = resolveDoc(win);

    this.configuredPromise_ = new Promise((resolve) => {
      this.configuredResolver_ = resolve;
    });
  }

  private configured_(commit: boolean): Promise<ConfiguredBasicRuntime> {
    this.config_.publisherProvidedId = this.publisherProvidedId_;
    this.config_.gisInterop = this.gisInterop;
    if (!this.committed_ && commit && !this.pageConfigWriter_) {
      this.committed_ = true;

      this.pageConfigResolver_ = new PageConfigResolver(this.doc_);
      this.pageConfigResolver_.resolveConfig().then(
        (pageConfig) => {
          this.pageConfigResolver_ = null;
          const configuredRuntime = new ConfiguredBasicRuntime(
            this.doc_,
            pageConfig,
            /* integr */ {
              configPromise: this.configuredPromise_.then(),
              enableDefaultMeteringHandler: this.enableDefaultMeteringHandler_,
              isBasic: true,
            },
            this.config_,
            this.clientOptions_,
            this.creationTimestamp_
          );
          this.configuredInstance_ = configuredRuntime;
          this.configuredResolver_!(configuredRuntime);
          this.configuredResolver_ = null;
        },
        (reason: Error) => {
          this.configuredResolver_!(Promise.reject(reason));
          this.configuredResolver_ = null;
        }
      );
    } else if (commit && this.pageConfigResolver_) {
      this.pageConfigResolver_.check();
    }
    return this.configuredPromise_;
  }

  private async writePageConfig_(markupValues: {
    type: string | Array<string>;
    isAccessibleForFree: boolean;
    isPartOfType: string | Array<string>;
    isPartOfProductId: string;
  }): Promise<void> {
    this.pageConfigWriter_ = new PageConfigWriter(this.doc_);
    await this.pageConfigWriter_.writeConfigWhenReady(markupValues);
    this.pageConfigWriter_ = null;
    this.configured_(true);
  }

  init({
    type,
    isAccessibleForFree,
    isPartOfType,
    isPartOfProductId,
    clientOptions,
    autoPromptType,
    alwaysShow = false,
    disableDefaultMeteringHandler = false,
    publisherProvidedId,
    // GIS interop is WIP / experimental. Do not use.
    gisInterop,
  }: {
    type: string | string[];
    isAccessibleForFree?: boolean;
    isPartOfType: string | string[];
    isPartOfProductId: string;
    autoPromptType?: AutoPromptType;
    clientOptions?: ClientOptions;
    alwaysShow?: boolean;
    disableDefaultMeteringHandler?: boolean;
    publisherProvidedId?: string;
    gisInterop?: boolean;
  }): void {
    this.enableDefaultMeteringHandler_ = !disableDefaultMeteringHandler;
    this.publisherProvidedId_ = publisherProvidedId;
    this.gisInterop = gisInterop;
    const isOpenAccess = this.isOpenAccessProductId_(isPartOfProductId);

    this.writePageConfig_({
      type,
      isAccessibleForFree: isAccessibleForFree ?? isOpenAccess,
      isPartOfType,
      isPartOfProductId,
    });

    const lang = this.doc_.getRootElement().lang;
    this.clientOptions_ = Object.assign({lang}, clientOptions, {
      forceLangInIframes: !!lang || !!clientOptions?.lang,
    });

    let isClosable = isAccessibleForFree;
    // Only default isClosable to true if product is openaccess, else leave undefined.
    if (isOpenAccess) {
      isClosable ??= true;
    }
    this.setupAndShowAutoPrompt({
      autoPromptType,
      alwaysShow,
      isClosable,
      contentType: this.getContentType_(isAccessibleForFree ?? isOpenAccess),
    });

    // Register a callback for login request if a custom callback has not yet been set.
    if (!this.hasCustomLoginRequestCallback_) {
      this.setOnLoginRequest();
    }

    this.processEntitlements();
  }

  async setOnEntitlementsResponse(
    callback: (entitlementsPromise: Promise<Entitlements>) => void
  ): Promise<void> {
    const runtime = await this.configured_(false);
    runtime.setOnEntitlementsResponse(callback);
  }

  async setOnPaymentResponse(
    callback: (subscribeResponsePromise: Promise<SubscribeResponse>) => void
  ): Promise<void> {
    const runtime = await this.configured_(false);
    runtime.setOnPaymentResponse(callback);
  }

  async setOnLoginRequest(
    callback?: (loginRequest: LoginRequest) => void
  ): Promise<void> {
    if (callback) {
      this.hasCustomLoginRequestCallback_ = true;
    }
    const runtime = await this.configured_(false);
    runtime.setOnLoginRequest(callback);
  }

  async setupAndShowAutoPrompt(options: {
    autoPromptType?: AutoPromptType;
    alwaysShow?: boolean;
    isClosable?: boolean;
    contentType: ContentType;
  }): Promise<void> {
    const runtime = await this.configured_(false);
    runtime.setupAndShowAutoPrompt(options);
  }

  async dismissSwgUI(): Promise<void> {
    const runtime = await this.configured_(false);
    runtime.dismissSwgUI();
  }

  async processGisCredential(
    response: GisCredentialResponse,
    params: {gisClientId: string}
  ): Promise<ProcessGisCredentialResult> {
    const runtime = await this.configured_(false);
    return runtime.processGisCredential(response, params);
  }

  getDiagnostics(): {isGisReady: boolean} {
    if (this.configuredInstance_) {
      return this.configuredInstance_.getDiagnostics();
    }
    return {
      isGisReady: false,
    };
  }

  /**
   * Sets up all the buttons on the page with attribute
   * 'swg-standard-button:subscription' or 'swg-standard-button:contribution'.
   */
  async setupButtons(): Promise<void> {
    const runtime = await this.configured_(false);
    await runtime.setupButtons();
  }

  /**
   * Sets up all the inline CTA on the page with attribute
   * 'rrm-inline-cta'.
   */
  async setupInlineCta(): Promise<void> {
    const runtime = await this.configured_(false);
    runtime.setupInlineCta();
  }

  /** Process result from checkentitlements view */
  async processEntitlements(): Promise<void> {
    const runtime = await this.configured_(false);
    runtime.processEntitlements();
  }

  /**
   * Checks whether productId is 'openaccess'.
   */
  isOpenAccessProductId_(productId: string): boolean {
    return productId.endsWith(':openaccess');
  }

  /**
   * Returns ContentType Enum string from isLocked page config status.
   */
  getContentType_(isOpenAccess: boolean): ContentType {
    return isOpenAccess ? ContentType.OPEN : ContentType.CLOSED;
  }
}

export class ConfiguredBasicRuntime implements Deps, BasicSubscriptions {
  private audienceActivityEventListener_?: AudienceActivityEventListener;

  private readonly doc_: Doc;
  private readonly win_: Window;
  private readonly fetcher_: Fetcher;
  private readonly configuredClassicRuntime_: ConfiguredRuntime;
  private readonly autoPromptManager_: AutoPromptManager;
  private readonly buttonApi_: ButtonApi;
  private readonly inlineCtaApi_: InlineCtaApi;

  constructor(
    winOrDoc: Window | Document | Doc,
    pageConfig: PageConfig,
    integr: {
      fetcher?: Fetcher;
      configPromise?: Promise<void>;
      enableDefaultMeteringHandler?: boolean;
      enableGoogleAnalytics?: boolean;
      isBasic?: boolean;
    } = {},
    config?: Config,
    clientOptions?: ClientOptions,
    private readonly creationTimestamp_ = 0
  ) {
    this.doc_ = resolveDoc(winOrDoc);

    this.win_ = this.doc_.getWin();

    integr.configPromise ||= Promise.resolve();
    integr.fetcher = integr.fetcher || new XhrFetcher(this.win_);
    integr.enableGoogleAnalytics = true;

    this.fetcher_ = integr.fetcher;

    this.configuredClassicRuntime_ = new ConfiguredRuntime(
      winOrDoc,
      pageConfig,
      integr,
      config,
      clientOptions,
      creationTimestamp_
    );

    // Do not show toast in swgz.
    this.entitlementsManager().blockNextToast();

    // Enable Google metering in basic runtime by default;
    if (pageConfig.isLocked()) {
      this.entitlementsManager().enableMeteredByGoogle();
    }

    // Handle clicks on the Metering Toast's "Subscribe" button.
    this.setOnOffersFlowRequest_(() => {
      // Close the current dialog to allow a new one with potentially different configurations
      // to take over the screen.
      this.dismissSwgUI();
      this.configuredClassicRuntime_.showOffers({isClosable: true});
    });

    // Fetches entitlements.
    this.configuredClassicRuntime_.start();

    // Fetch the client config.
    const entitlementsPromise =
      this.configuredClassicRuntime_.getEntitlements();
    entitlementsPromise.catch(() => {});
    this.configuredClassicRuntime_
      .clientConfigManager()
      .fetchClientConfig(
        // Wait on the entitlements to resolve before accessing the clientConfig
        entitlementsPromise
      )
      ?.catch(() => {});

    // Start listening to Audience Activity events.
    this.audienceActivityEventListener_ = new AudienceActivityEventListener(
      this,
      this.fetcher_
    );
    this.audienceActivityEventListener_.start();

    this.autoPromptManager_ = new AutoPromptManager(
      this,
      this.configuredClassicRuntime_
    );

    this.inlineCtaApi_ = new InlineCtaApi(this);

    this.buttonApi_ = new ButtonApi(
      this.doc_,
      Promise.resolve(this.configuredClassicRuntime_)
    );
    this.buttonApi_.init(); // Injects swg-button stylesheet.
  }

  /** Getter for the ConfiguredRuntime, exposed for testing. */
  configuredClassicRuntime() {
    return this.configuredClassicRuntime_;
  }

  creationTimestamp(): number {
    return this.creationTimestamp_;
  }

  gisInteropManager(): GisInteropManager | undefined {
    return this.configuredClassicRuntime_.gisInteropManager();
  }

  doc(): Doc {
    return this.doc_;
  }

  win(): Window {
    return this.win_;
  }

  config(): Config {
    return this.configuredClassicRuntime_.config();
  }

  pageConfig(): PageConfig {
    return this.configuredClassicRuntime_.pageConfig();
  }

  activities(): ActivityPorts {
    return this.configuredClassicRuntime_.activities();
  }

  payClient(): PayClient {
    return this.configuredClassicRuntime_.payClient();
  }

  dialogManager(): DialogManager {
    return this.configuredClassicRuntime_.dialogManager();
  }

  entitlementsManager(): EntitlementsManager {
    return this.configuredClassicRuntime_.entitlementsManager();
  }

  callbacks(): Callbacks {
    return this.configuredClassicRuntime_.callbacks();
  }

  storage(): Storage {
    return this.configuredClassicRuntime_.storage();
  }

  analytics(): AnalyticsService {
    return this.configuredClassicRuntime_.analytics();
  }

  jserror(): JsError {
    return this.configuredClassicRuntime_.jserror();
  }

  eventManager(): ClientEventManager {
    return this.configuredClassicRuntime_.eventManager();
  }

  clientConfigManager(): ClientConfigManager {
    return this.configuredClassicRuntime_.clientConfigManager();
  }

  init(): void {
    // Implemented by the 'BasicRuntime' class.
  }

  setOnEntitlementsResponse(
    callback: (entitlementsPromise: Promise<Entitlements>) => void
  ): void {
    this.configuredClassicRuntime_.setOnEntitlementsResponse(callback);
  }

  setOnPaymentResponse(
    callback: (subscribeResponsePromise: Promise<SubscribeResponse>) => void
  ): void {
    this.configuredClassicRuntime_.setOnPaymentResponse(callback);
  }

  setOnLoginRequest(callback?: (loginRequest: LoginRequest) => void): void {
    if (callback) {
      this.configuredClassicRuntime_.setOnLoginRequest(callback);
      return;
    }

    this.setupDefaultLoginRequestCallback_();
  }

  /**
   * Sets up the default login request behavior, which triggers the RRM
   * entitlement check flow on "Already a subscriber?" button click.
   * This default callback is used as a fallback if a custom callback
   * has not already been provided via setOnLoginRequest(callback).
   */
  private setupDefaultLoginRequestCallback_(): void {
    this.configuredClassicRuntime_.setOnLoginRequest(() => {
      const publicationId = this.pageConfig().getPublicationId();
      const args = feArgs({
        'publicationId': publicationId,
      });

      this.activities().open(
        CHECK_ENTITLEMENTS_REQUEST_ID,
        feUrl('/checkentitlements', {
          'publicationId': publicationId,
        }),
        '_blank',
        args,
        {'width': 600, 'height': 600}
      );
    });
  }

  /** Process result from checkentitlements view */
  processEntitlements(): void {
    this.activities().onResult(
      CHECK_ENTITLEMENTS_REQUEST_ID,
      this.entitlementsResponseHandler.bind(this)
    );
  }

  /**
   * Handler function to process EntitlementsResponse.
   */
  async entitlementsResponseHandler(port: ActivityPortDef): Promise<void> {
    const response = (await acceptPortResultData(
      port,
      feOrigin(),
      /* requireOriginVerified */ true,
      /* requireSecureChannel */ false
    )) as {jwt?: string; usertoken?: string};

    const jwt = response['jwt'];
    if (jwt) {
      // If entitlements are returned, close the prompt
      this.configuredClassicRuntime_.closeDialog();

      // Also save the entitlements and user token
      this.entitlementsManager().pushNextEntitlements(jwt);
      const userToken = response['usertoken'];
      if (userToken) {
        this.storage().set(StorageKeys.USER_TOKEN, userToken, true);
      }

      // Show 'Signed in as abc@gmail.com' toast on the pub page.
      new Toast(
        this,
        feUrl('/toastiframe', {
          flavor: 'basic',
        })
      ).open();
    } else {
      // If no entitlements are returned, subscription/contribution offers or audience
      // action iframe will show a toast with label "no subscription/contribution found"
      const lastOffersFlow = this.configuredClassicRuntime_.getLastOffersFlow();
      if (lastOffersFlow) {
        lastOffersFlow.showNoEntitlementFoundToast();
        return;
      }

      const lastContributionsFlow =
        this.configuredClassicRuntime_.getLastContributionsFlow();
      if (lastContributionsFlow) {
        lastContributionsFlow.showNoEntitlementFoundToast();
        return;
      }

      const lastMeterFlow = this.entitlementsManager().getLastMeterToast();
      if (lastMeterFlow) {
        lastMeterFlow.showNoEntitlementFoundToast();
        return;
      }

      const lastAudienceActionFlow =
        this.autoPromptManager_.getLastAudienceActionFlow();
      if (lastAudienceActionFlow) {
        lastAudienceActionFlow.showNoEntitlementFoundToast();
        return;
      }

      // Fallback in case there is no active flow. This occurs when the entitlment check
      // runs as a redirect.
      const language = this.clientConfigManager().getLanguage();
      const customText = msg(I18N_STRINGS.NO_MEMBERSHIP_FOUND, language);
      new Toast(
        this,
        feUrl('/toastiframe', {
          flavor: 'custom',
          customText,
        })
      ).open();
    }
  }

  setupAndShowAutoPrompt(options: {
    autoPromptType?: AutoPromptType;
    alwaysShow?: boolean;
    isClosable?: boolean;
    contentType: ContentType;
  }): Promise<void> {
    return this.autoPromptManager_.showAutoPrompt(options);
  }

  /** Dismiss displayed SwG UI */
  dismissSwgUI(): void {
    this.dialogManager().completeAll();
  }

  async processGisCredential(
    response: GisCredentialResponse,
    params: {gisClientId: string}
  ): Promise<ProcessGisCredentialResult> {
    if (!response.credential) {
      return {fromRrm: false};
    }
    return processGisCredentialInternal(this, response, params);
  }

  getDiagnostics(): {isGisReady: boolean} {
    const manager = this.gisInteropManager();
    return {
      isGisReady:
        !!manager &&
        manager.getState() !== GisInteropManagerStates.WAITING_FOR_PING,
    };
  }

  /**
   * Sets up all the buttons on the page with attribute
   * 'swg-standard-button:subscription' or 'swg-standard-button:contribution'.
   * Prompts are dismissible as they are triggered by user clicks (b/281122183).
   */
  async setupButtons(): Promise<void> {
    const enable = await this.clientConfigManager().shouldEnableButton();
    const article = await this.entitlementsManager().getArticle();
    const isLocked = this.pageConfig().isLocked();

    const flags = await this.entitlementsManager().getExperimentConfigFlags();
    const isMultiInstanceMonetaryCtaEnabled = flags.includes(
      ArticleExperimentFlags.MULTI_INSTANCE_MONETARY_CTA_EXPERIMENT
    );

    let subscriptionConfigId: string | undefined;
    let contributionConfigId: string | undefined;

    if (isMultiInstanceMonetaryCtaEnabled && article) {
      const interventions =
        article.actionOrchestration?.interventionFunnel?.interventions;
      const audienceActions = article.audienceActions?.actions;

      contributionConfigId = interventions?.find(
        (intervention) =>
          intervention.type === InterventionType.TYPE_CONTRIBUTION
      )?.configId;

      if (isLocked) {
        // Closed Content - Get subscription from funnel
        subscriptionConfigId = interventions?.find(
          (intervention) =>
            intervention.type === InterventionType.TYPE_SUBSCRIPTION
        )?.configId;
      } else {
        // Open Content - Get subscription from audienceActions
        const audienceSubscriptionActions = audienceActions?.filter(
          (action) => action.type === InterventionType.TYPE_SUBSCRIPTION
        );

        if (audienceSubscriptionActions?.length === 1) {
          subscriptionConfigId = audienceSubscriptionActions[0].configurationId;
        } else {
          const funnelSubscriptionIds = interventions
            ? interventions
                .filter((i) => i.type === InterventionType.TYPE_SUBSCRIPTION)
                .map((i) => i.configId)
            : [];

          // If multiple subscription actions exist, find one with a configurationId that is not in the open content funnel
          // (which is the subscription action in closed content funnel)
          subscriptionConfigId = audienceSubscriptionActions?.find(
            (action) =>
              action.configurationId &&
              !funnelSubscriptionIds.includes(action.configurationId)
          )?.configurationId;
        }
      }
    }

    this.buttonApi_.attachButtonsWithAttribute(
      BUTTON_ATTRIUBUTE,
      [ButtonAttributeValues.SUBSCRIPTION, ButtonAttributeValues.CONTRIBUTION],
      {
        theme: this.clientConfigManager().getTheme(),
        lang: this.clientConfigManager().getLanguage(),
        enable: !!enable,
      },
      {
        [ButtonAttributeValues.SUBSCRIPTION]: () => {
          const options: OffersRequest = {isClosable: true};
          if (isMultiInstanceMonetaryCtaEnabled && subscriptionConfigId) {
            options.configurationId = subscriptionConfigId;
          }
          this.configuredClassicRuntime_.showOffers(options);
        },
        [ButtonAttributeValues.CONTRIBUTION]: () => {
          const options: OffersRequest = {isClosable: true};
          if (isMultiInstanceMonetaryCtaEnabled && contributionConfigId) {
            options.configurationId = contributionConfigId;
          }
          this.configuredClassicRuntime_.showContributionOptions(options);
        },
      }
    );
  }

  /**
   * Renders all the inline CTAs on the page with attribute
   * 'rrm-inline-cta'. Needs a timeout to make sure the page
   * is loaded with the right inline elements.
   */
  async setupInlineCta(): Promise<void> {
    this.win().setTimeout(() => {
      this.inlineCtaApi_.attachInlineCtasWithAttribute();
    }, 2000);
  }

  /**
   * Sets the callback when the offers flow is requested.
   */
  private setOnOffersFlowRequest_(callback: () => void): void {
    this.callbacks().setOnOffersFlowRequest(callback);
  }
}

/**
 * Creates and returns the public facing BasicSubscription object.
 */
function createPublicBasicRuntime(
  basicRuntime: BasicRuntime
): BasicSubscriptions {
  return {
    init: basicRuntime.init.bind(basicRuntime),
    setOnEntitlementsResponse:
      basicRuntime.setOnEntitlementsResponse.bind(basicRuntime),
    setOnPaymentResponse: basicRuntime.setOnPaymentResponse.bind(basicRuntime),
    setOnLoginRequest: basicRuntime.setOnLoginRequest.bind(basicRuntime),
    setupAndShowAutoPrompt:
      basicRuntime.setupAndShowAutoPrompt.bind(basicRuntime),
    dismissSwgUI: basicRuntime.dismissSwgUI.bind(basicRuntime),
    processGisCredential: basicRuntime.processGisCredential.bind(basicRuntime),
    getDiagnostics: basicRuntime.getDiagnostics.bind(basicRuntime),
  };
}
