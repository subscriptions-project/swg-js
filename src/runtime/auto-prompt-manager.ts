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

import {AnalyticsEvent, EventOriginator} from '../proto/api_messages';
import {ArticleExperimentFlags} from './experiment-flags';
import {
  AudienceActionIframeFlow,
  isAudienceActionType,
} from './audience-action-flow';
import {AutoPromptType, ContentType} from '../api/basic-subscriptions';
import {Closability, RepeatabilityType} from '../api/action-orchestration';
import {InterventionType} from '../api/intervention-type';
import {MiniPromptApi} from './mini-prompt-api';
import {READER_VISIT_ACTION_KEY, StorageKeys} from '../utils/constants';
import {assert} from '../utils/log';
import {getFrequencyCappedOrchestration} from '../utils/frequency-capping-utils';
import {getTimestamps, isActionEligible} from '../utils/cta-utils';
import type {ActionsTimestamps} from '../utils/frequency-capping-utils';
import type {Article} from './entitlements-manager';
import type {
  AudienceActionFlow,
  AudienceActionType,
} from './audience-action-flow';
import type {ClientConfig} from '../model/client-config';
import type {ClientConfigManager} from './client-config-manager';
import type {ClientEvent} from '../api/client-event-manager-api';
import type {ClientEventManager} from './client-event-manager';
import type {ConfiguredRuntime} from './runtime';
import type {Deps} from './deps';
import type {Doc} from '../model/doc';
import type {Entitlements} from '../api/entitlements';
import type {EntitlementsManager} from './entitlements-manager';
import type {Intervention} from './intervention';
import type {InterventionOrchestration} from '../api/action-orchestration';
import type {OffersRequest} from '../api/subscriptions';
import type {PageConfig} from '../model/page-config';
import type {PromptPreference} from './intervention';
import type {Storage} from './storage';

const SECOND_IN_MILLIS = 1000;

const monetizationImpressionEvents = [
  AnalyticsEvent.IMPRESSION_SWG_CONTRIBUTION_MINI_PROMPT,
  AnalyticsEvent.IMPRESSION_SWG_SUBSCRIPTION_MINI_PROMPT,
  AnalyticsEvent.IMPRESSION_OFFERS,
  AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
];

const DISMISSAL_EVENTS_TO_ACTION_MAP = new Map([
  [
    AnalyticsEvent.ACTION_SWG_CONTRIBUTION_MINI_PROMPT_CLOSE,
    InterventionType.TYPE_CONTRIBUTION,
  ],
  [
    AnalyticsEvent.ACTION_CONTRIBUTION_OFFERS_CLOSED,
    InterventionType.TYPE_CONTRIBUTION,
  ],
  [
    AnalyticsEvent.ACTION_NEWSLETTER_OPT_IN_CLOSE,
    InterventionType.TYPE_NEWSLETTER_SIGNUP,
  ],
  [
    AnalyticsEvent.ACTION_BYOP_NEWSLETTER_OPT_IN_CLOSE,
    InterventionType.TYPE_NEWSLETTER_SIGNUP,
  ],
  [
    AnalyticsEvent.ACTION_REGWALL_OPT_IN_CLOSE,
    InterventionType.TYPE_REGISTRATION_WALL,
  ],
  [AnalyticsEvent.ACTION_SURVEY_CLOSED, InterventionType.TYPE_REWARDED_SURVEY],
  [AnalyticsEvent.ACTION_REWARDED_AD_CLOSE, InterventionType.TYPE_REWARDED_AD],
  [AnalyticsEvent.ACTION_BYO_CTA_CLOSE, InterventionType.TYPE_BYO_CTA],
  [
    AnalyticsEvent.ACTION_SWG_SUBSCRIPTION_MINI_PROMPT_CLOSE,
    InterventionType.TYPE_SUBSCRIPTION,
  ],
  [
    AnalyticsEvent.ACTION_SUBSCRIPTION_OFFERS_CLOSED,
    InterventionType.TYPE_SUBSCRIPTION,
  ],
]);

const COMPLETION_EVENTS_TO_ACTION_MAP = new Map([
  [
    AnalyticsEvent.EVENT_CONTRIBUTION_PAYMENT_COMPLETE,
    InterventionType.TYPE_CONTRIBUTION,
  ],
  [
    AnalyticsEvent.ACTION_NEWSLETTER_OPT_IN_BUTTON_CLICK,
    InterventionType.TYPE_NEWSLETTER_SIGNUP,
  ],
  [
    AnalyticsEvent.ACTION_BYOP_NEWSLETTER_OPT_IN_SUBMIT,
    InterventionType.TYPE_NEWSLETTER_SIGNUP,
  ],
  [
    AnalyticsEvent.ACTION_REGWALL_OPT_IN_BUTTON_CLICK,
    InterventionType.TYPE_REGISTRATION_WALL,
  ],
  [
    AnalyticsEvent.ACTION_SURVEY_SUBMIT_CLICK,
    InterventionType.TYPE_REWARDED_SURVEY,
  ],
  [AnalyticsEvent.ACTION_REWARDED_AD_VIEW, InterventionType.TYPE_REWARDED_AD],
  [AnalyticsEvent.ACTION_BYO_CTA_BUTTON_CLICK, InterventionType.TYPE_BYO_CTA],
  [
    AnalyticsEvent.EVENT_SUBSCRIPTION_PAYMENT_COMPLETE,
    InterventionType.TYPE_SUBSCRIPTION,
  ],
]);

const IMPRESSION_EVENTS_TO_ACTION_MAP = new Map([
  [
    AnalyticsEvent.IMPRESSION_SWG_CONTRIBUTION_MINI_PROMPT,
    InterventionType.TYPE_CONTRIBUTION,
  ],
  [
    AnalyticsEvent.IMPRESSION_CONTRIBUTION_OFFERS,
    InterventionType.TYPE_CONTRIBUTION,
  ],
  [
    AnalyticsEvent.IMPRESSION_NEWSLETTER_OPT_IN,
    InterventionType.TYPE_NEWSLETTER_SIGNUP,
  ],
  [
    AnalyticsEvent.IMPRESSION_BYOP_NEWSLETTER_OPT_IN,
    InterventionType.TYPE_NEWSLETTER_SIGNUP,
  ],
  [
    AnalyticsEvent.IMPRESSION_REGWALL_OPT_IN,
    InterventionType.TYPE_REGISTRATION_WALL,
  ],
  [AnalyticsEvent.IMPRESSION_SURVEY, InterventionType.TYPE_REWARDED_SURVEY],
  [AnalyticsEvent.IMPRESSION_REWARDED_AD, InterventionType.TYPE_REWARDED_AD],
  [AnalyticsEvent.IMPRESSION_BYO_CTA, InterventionType.TYPE_BYO_CTA],
  [
    AnalyticsEvent.IMPRESSION_SWG_SUBSCRIPTION_MINI_PROMPT,
    InterventionType.TYPE_SUBSCRIPTION,
  ],
  [AnalyticsEvent.IMPRESSION_OFFERS, InterventionType.TYPE_SUBSCRIPTION],
]);

const GENERIC_COMPLETION_EVENTS = [AnalyticsEvent.EVENT_PAYMENT_FAILED];

const ACTON_CTA_BUTTON_CLICK = [
  AnalyticsEvent.ACTION_SWG_BUTTON_SHOW_OFFERS_CLICK,
  AnalyticsEvent.ACTION_SWG_BUTTON_SHOW_CONTRIBUTIONS_CLICK,
];

const READER_VISIT_EVENTS = new Set([
  AnalyticsEvent.EVENT_NO_ENTITLEMENTS,
  AnalyticsEvent.EVENT_HAS_METERING_ENTITLEMENTS,
  AnalyticsEvent.EVENT_OFFERED_METER,
  AnalyticsEvent.EVENT_UNLOCKED_BY_METER,
  AnalyticsEvent.EVENT_UNLOCKED_FREE_PAGE,
]);

export interface ShowAutoPromptParams {
  autoPromptType?: AutoPromptType;
  alwaysShow?: boolean;
  isClosable?: boolean;
  contentType: ContentType;
}

/**
 * Manages the display of subscription/contribution prompts automatically
 * displayed to the user.
 */
export class AutoPromptManager {
  private isInDevMode_?: boolean;
  private hasStoredMiniPromptImpression_ = false;
  private hasStoredReaderVisit_ = false;
  private promptIsFromCtaButton_ = false;
  private lastAudienceActionFlow_: AudienceActionFlow | null = null;
  private configId_?: string;
  private isClosable_?: boolean;
  private isMonetizationClosable_?: boolean;
  private autoPromptType_?: AutoPromptType;
  private contentType_?: ContentType;
  private shouldRenderOnsitePreview_: boolean = false;
  private alwaysShowBlockingContributionExperiment: boolean = false;
  private multiInstanceMonetaryCtaExperiment: boolean = false;

  private readonly doc_: Doc;
  private readonly pageConfig_: PageConfig;
  private readonly entitlementsManager_: EntitlementsManager;
  private readonly clientConfigManager_: ClientConfigManager;
  private readonly storage_: Storage;
  private readonly miniPromptAPI_: MiniPromptApi;
  private readonly eventManager_: ClientEventManager;

  constructor(
    private readonly deps_: Deps,
    private readonly configuredRuntime_: ConfiguredRuntime
  ) {
    this.doc_ = deps_.doc();

    this.pageConfig_ = deps_.pageConfig();

    this.entitlementsManager_ = deps_.entitlementsManager();

    this.clientConfigManager_ = deps_.clientConfigManager();
    assert(
      this.clientConfigManager_,
      'AutoPromptManager requires an instance of ClientConfigManager.'
    );

    this.storage_ = deps_.storage();

    deps_
      .eventManager()
      .registerEventListener(this.handleClientEvent_.bind(this));

    this.miniPromptAPI_ = new MiniPromptApi(deps_);
    this.miniPromptAPI_.init();

    this.eventManager_ = deps_.eventManager();
  }

  /**
   * Triggers the display of the auto prompt, if preconditions are met.
   * Preconditions are as follows:
   *   - alwaysShow == true, used for demo purposes, OR
   *   - There is no active entitlement found AND
   *   - The user had not reached the maximum impressions allowed, as specified
   *     by the publisher
   * A prompt may not be displayed if the appropriate criteria are not met.
   */
  async showAutoPrompt(params: ShowAutoPromptParams): Promise<void> {
    // Reset hasStoredReaderVisit_ on new auto-prompt cycles to support soft
    // navigations in Single Page Applications (SPAs) where the manager instance
    // persists across pages.
    this.hasStoredReaderVisit_ = false;
    if (params.autoPromptType === AutoPromptType.NONE) {
      this.yeildControlToGis_();
      return;
    }

    this.contentType_ = params.contentType;

    // Manual override of display rules, mainly for demo purposes. Requires
    // contribution or subscription to be set as autoPromptType in snippet.
    if (params.alwaysShow) {
      this.isInDevMode_ = true;
      this.autoPromptType_ = this.getPromptTypeToDisplay_(
        params.autoPromptType
      );
      this.isClosable_ = this.contentType_ != ContentType.CLOSED;
      this.isMonetizationClosable_ = this.isClosable_;
      const promptFn = this.getMonetizationPromptFn_();
      promptFn();
      return;
    }

    // Fetch entitlements and the client config from the server, so that we have
    // the information we need to determine whether and which prompt should be
    // displayed.
    const [clientConfig, entitlements, article] = await Promise.all([
      this.clientConfigManager_.getClientConfig(),
      this.entitlementsManager_.getEntitlements(),
      this.entitlementsManager_.getArticle(),
    ]);

    this.setArticleExperimentFlags_(article);

    this.shouldRenderOnsitePreview_ = !!article?.previewEnabled;

    if (this.shouldRenderOnsitePreview_) {
      await this.showPreviewAutoPrompt_(article!, params);
    } else {
      await this.showAutoPrompt_(clientConfig, entitlements, article, params);
    }
  }

  /**
   * Sets experiment flags from article experiment config.
   */
  private setArticleExperimentFlags_(article: Article | null): void {
    if (!article) {
      return;
    }
    // Set experiment flags here.
    this.alwaysShowBlockingContributionExperiment =
      this.isArticleExperimentEnabled_(
        article,
        ArticleExperimentFlags.ALWAYS_SHOW_BLOCKING_CONTRIBUTION_EXPERIMENT
      );
    this.multiInstanceMonetaryCtaExperiment = this.isArticleExperimentEnabled_(
      article,
      ArticleExperimentFlags.MULTI_INSTANCE_MONETARY_CTA_EXPERIMENT
    );
  }

  /**
   * Displays the appropriate auto prompt for onsite preview.
   */
  private async showPreviewAutoPrompt_(
    article: Article,
    params: ShowAutoPromptParams
  ): Promise<void> {
    const actions = article.audienceActions?.actions;
    if (!actions || actions.length === 0) {
      return;
    }
    // Article response is honored over code snippet in case of conflict, such
    // as when publisher changes revenue model but does not update snippet.
    this.autoPromptType_ = this.getAutoPromptType_(
      article.audienceActions?.actions,
      params.autoPromptType
    )!;

    // For FCA - default to the contentType.
    // TODO(b/364344782): Determine closability for Phase 2+.
    this.isClosable_ = this.contentType_ != ContentType.CLOSED;
    this.isMonetizationClosable_ = this.isClosable_;

    const previewAction = actions[0];

    const promptFn = this.getAutoPromptFunction_(previewAction);

    // Directly invoke preview prompt at first, we can add delay later on if needed.
    promptFn();
    return;
  }

  /**
   * Displays the appropriate auto prompt, depending on the fetched prompt
   * configuration, entitlement state, and options specified in params.
   */
  private async showAutoPrompt_(
    clientConfig: ClientConfig,
    entitlements: Entitlements,
    article: Article | null,
    params: ShowAutoPromptParams
  ): Promise<void> {
    this.isInDevMode_ = false;
    if (!article) {
      this.yeildControlToGis_();
      return;
    }

    if (!clientConfig.uiPredicates?.canDisplayAutoPrompt) {
      this.yeildControlToGis_();
      return;
    }

    const hasValidEntitlements = entitlements.enablesThis();
    if (hasValidEntitlements) {
      this.yeildControlToGis_();
      return;
    }

    // Article response is honored over code snippet in case of conflict, such
    // as when publisher changes revenue model but does not update snippet.
    this.autoPromptType_ = this.getAutoPromptType_(
      article.audienceActions?.actions,
      params.autoPromptType
    )!;

    // TODO(justinchou): refactor so that getting potentialAction is atomic with no
    // side effects like setting dismissibility.
    let potentialAction;
    if (article.actionOrchestration) {
      const nextOrchestration = await this.getInterventionOrchestration_(
        clientConfig,
        article
      );
      if (nextOrchestration) {
        this.isClosable_ = this.isOrchestrationClosable(nextOrchestration);
        potentialAction = article.audienceActions?.actions?.find(
          (action) => action.configurationId === nextOrchestration.configId
        );
      }
      if (this.isContribution_() || this.isSubscription_()) {
        this.isMonetizationClosable_ = this.isClosable_;
        const monetizationIntervention =
          article.actionOrchestration.interventionFunnel?.interventions?.find(
            (intervention) =>
              intervention.type === InterventionType.TYPE_SUBSCRIPTION ||
              intervention.type === InterventionType.TYPE_CONTRIBUTION
          );
        if (monetizationIntervention) {
          this.isMonetizationClosable_ = this.isOrchestrationClosable(
            monetizationIntervention
          );
        }
      }
    } else {
      // Unexpected state where actionOrchestration is not defined.
      // For closed content, show subsription if it is eligible.
      if (this.contentType_ === ContentType.CLOSED) {
        const subscriptionAction = article.audienceActions?.actions?.find(
          (action) => action.type === InterventionType.TYPE_SUBSCRIPTION
        );
        if (subscriptionAction) {
          this.isClosable_ = false;
          this.isMonetizationClosable_ = false;
          potentialAction = {
            type: subscriptionAction.type,
            configurationId: subscriptionAction.configurationId,
          };
        }
      }
    }

    this.promptIsFromCtaButton_ = false;
    this.configId_ = potentialAction?.configurationId;

    const promptFn = potentialAction
      ? this.getAutoPromptFunction_(potentialAction)
      : undefined;

    if (!promptFn) {
      this.yeildControlToGis_();
      return;
    }

    // Add display delay to dismissible prompts.
    const displayDelayMs = this.isClosable_
      ? (clientConfig?.autoPromptConfig?.clientDisplayTrigger
          ?.displayDelaySeconds || 0) * SECOND_IN_MILLIS
      : 0;

    if (displayDelayMs > 0) {
      this.deps_.win().setTimeout(promptFn, displayDelayMs);
    } else {
      promptFn();
    }
    return;
  }

  private isOrchestrationClosable(orchestration: InterventionOrchestration) {
    switch (orchestration?.closability) {
      case Closability.BLOCKING:
        return false;
      case Closability.DISMISSIBLE:
        return true;
      default:
        return this.contentType_ != ContentType.CLOSED;
    }
  }

  private isSubscription_(): boolean {
    return (
      this.autoPromptType_ === AutoPromptType.SUBSCRIPTION ||
      this.autoPromptType_ === AutoPromptType.SUBSCRIPTION_LARGE
    );
  }

  private isContribution_(): boolean {
    return (
      this.autoPromptType_ === AutoPromptType.CONTRIBUTION ||
      this.autoPromptType_ === AutoPromptType.CONTRIBUTION_LARGE
    );
  }

  private isMonetizationAction_(actionType: InterventionType): boolean {
    return (
      actionType === InterventionType.TYPE_SUBSCRIPTION ||
      actionType === InterventionType.TYPE_CONTRIBUTION
    );
  }

  /**
   * Determines what Monetization prompt type should be shown. Determined by
   * the first AutoPromptType passed in from Article Actions. Only enables the
   * mini prompt if the autoPromptType mini prompt snippet is present.
   */
  private getAutoPromptType_(
    actions: Intervention[] = [],
    autoPromptType?: AutoPromptType
  ): AutoPromptType | undefined {
    const potentialAction = actions.find(
      (action) =>
        action.type === InterventionType.TYPE_CONTRIBUTION ||
        action.type === InterventionType.TYPE_SUBSCRIPTION
    );

    // No article actions match contribution or subscription.
    if (!potentialAction) {
      return undefined;
    }

    const snippetAction =
      potentialAction.type === InterventionType.TYPE_CONTRIBUTION
        ? // Allow autoPromptType to enable miniprompt.
          autoPromptType === AutoPromptType.CONTRIBUTION
          ? AutoPromptType.CONTRIBUTION
          : AutoPromptType.CONTRIBUTION_LARGE
        : autoPromptType === AutoPromptType.SUBSCRIPTION
          ? AutoPromptType.SUBSCRIPTION
          : AutoPromptType.SUBSCRIPTION_LARGE;

    return this.getPromptTypeToDisplay_(snippetAction);
  }

  private async getInterventionOrchestration_(
    clientConfig: ClientConfig,
    article: Article
  ): Promise<InterventionOrchestration | void> {
    const eligibleActions = article.audienceActions?.actions;
    const funnel = article.actionOrchestration?.interventionFunnel;
    if (!eligibleActions?.length || !funnel || !funnel.interventions?.length) {
      return;
    }
    let interventionOrchestration = funnel.interventions;

    // Complete client-side eligibility checks for actions.
    const actionsTimestamps = await getTimestamps(this.deps_);
    const eligibleActionIds = new Set(
      eligibleActions
        .filter((action) =>
          isActionEligible(action, this.deps_, actionsTimestamps!)
        )
        .map((action) => action.configurationId)
    );
    if (eligibleActionIds.size === 0) {
      return;
    }

    // Filter the funnel of interventions by eligibility.
    const numberOfCompletionsMap = new Map(
      article
        .audienceActions!.actions!.filter(
          (action) => !!action.numberOfCompletions
        )
        .map((action) => [action.configurationId!, action.numberOfCompletions!])
    );
    interventionOrchestration = interventionOrchestration.filter(
      (intervention) =>
        this.checkOrchestrationEligibility_(
          intervention,
          eligibleActionIds,
          numberOfCompletionsMap,
          clientConfig
        )
    );
    if (interventionOrchestration.length === 0) {
      return;
    }

    if (this.contentType_ === ContentType.CLOSED) {
      return interventionOrchestration[0];
    }

    return getFrequencyCappedOrchestration(
      this.eventManager_,
      interventionOrchestration,
      actionsTimestamps,
      funnel,
      clientConfig.autoPromptConfig?.frequencyCapConfig
    );
  }

  /**
   * Returns a function to show the appropriate monetization prompt,
   * or undefined if the type of prompt cannot be determined.
   */
  private getLargeMonetizationPromptFn_(
    shouldAnimateFade: boolean = true,
    configurationId?: string
  ): (() => void) | undefined {
    const options: OffersRequest = {
      isClosable: !!this.isMonetizationClosable_,
      shouldAnimateFade,
    };
    if (this.multiInstanceMonetaryCtaExperiment && configurationId) {
      options.configurationId = configurationId;
    }
    if (this.isSubscription_()) {
      return () => {
        this.configuredRuntime_.showOffers(options);
      };
    } else if (this.isContribution_()) {
      return () => {
        this.configuredRuntime_.showContributionOptions(options);
      };
    }
    return undefined;
  }

  private getAudienceActionPromptFn_(
    action: AudienceActionType,
    configurationId: string,
    preference?: PromptPreference
  ): () => void {
    return () => {
      const audienceActionFlow = new AudienceActionIframeFlow(this.deps_, {
        action,
        configurationId,
        preference,
        autoPromptType: this.autoPromptType_,
        isClosable: this.isClosable_,
        calledManually: false,
        shouldRenderPreview: !!this.shouldRenderOnsitePreview_,
        onAlternateAction: this.getLargeMonetizationPromptFn_(
          /* shouldAnimateFade */ false,
          configurationId
        ),
      });
      this.setLastAudienceActionFlow(audienceActionFlow);
      audienceActionFlow.start();
    };
  }

  setLastAudienceActionFlow(flow: AudienceActionFlow): void {
    this.lastAudienceActionFlow_ = flow;
  }

  getLastAudienceActionFlow(): AudienceActionFlow | null {
    return this.lastAudienceActionFlow_;
  }

  /**
   * Shows the prompt based on the type specified.
   */
  private getMonetizationPromptFn_(): () => void {
    const displayLargePromptFn = this.getLargeMonetizationPromptFn_(
      /* shouldAnimateFade */ true,
      this.configId_
    );
    return () => {
      if (
        this.autoPromptType_ === AutoPromptType.SUBSCRIPTION ||
        this.autoPromptType_ === AutoPromptType.CONTRIBUTION
      ) {
        this.miniPromptAPI_.create({
          autoPromptType: this.autoPromptType_,
          clickCallback: displayLargePromptFn,
        });
      } else if (
        (this.autoPromptType_ === AutoPromptType.SUBSCRIPTION_LARGE ||
          this.autoPromptType_ === AutoPromptType.CONTRIBUTION_LARGE) &&
        displayLargePromptFn
      ) {
        displayLargePromptFn();
      }
    };
  }

  /**
   * Returns which type of prompt to display based on the type specified and
   * the viewport width. If the desktop is wider than 480px, then the large
   * prompt type will be substituted for the miniprompt. The original
   * promptType will be returned as-is in all other cases.
   */
  private getPromptTypeToDisplay_(
    promptType?: AutoPromptType
  ): AutoPromptType | undefined {
    const isWideDesktop = this.getInnerWidth_() > 480;
    if (isWideDesktop) {
      if (promptType === AutoPromptType.SUBSCRIPTION) {
        this.logDisableMinipromptEvent_(promptType);
        return AutoPromptType.SUBSCRIPTION_LARGE;
      }
      if (promptType === AutoPromptType.CONTRIBUTION) {
        this.logDisableMinipromptEvent_(promptType);
        return AutoPromptType.CONTRIBUTION_LARGE;
      }
    }

    return promptType;
  }

  /**
   * Logs the disable miniprompt event.
   */
  private logDisableMinipromptEvent_(
    overriddenPromptType?: AutoPromptType
  ): void {
    this.eventManager_.logEvent({
      eventType: AnalyticsEvent.EVENT_DISABLE_MINIPROMPT_DESKTOP,
      eventOriginator: EventOriginator.SWG_CLIENT,
      isFromUserAction: false,
      additionalParameters: {
        publicationid: this.pageConfig_.getPublicationId(),
        promptType: overriddenPromptType,
      },
    });
  }

  /**
   * Listens for relevant prompt impression events, dismissal events, and completed
   * action events, and logs them to local storage for use in determining whether
   * to display the prompt in the future.
   */
  private async handleClientEvent_(event: ClientEvent): Promise<void> {
    if (!event.eventType) {
      return;
    }

    // ** Frequency Capping Events **
    if (ACTON_CTA_BUTTON_CLICK.find((e) => e === event.eventType)) {
      this.promptIsFromCtaButton_ = true;
    }
    await this.handleFrequencyCappingLocalStorage_(event.eventType);
  }

  /**
   * Executes required local storage gets and sets for Frequency Capping flow.
   * Events of prompts for paygated content do not count toward frequency cap.
   * Maintains hasStoredMiniPromptImpression_ so as not to store multiple
   * impression timestamps for mini/normal contribution prompt.
   */
  private async handleFrequencyCappingLocalStorage_(
    analyticsEvent: AnalyticsEvent
  ): Promise<void> {
    if (READER_VISIT_EVENTS.has(analyticsEvent)) {
      if (this.hasStoredReaderVisit_) {
        return;
      }
      this.hasStoredReaderVisit_ = true;
      await this.storeReaderVisit();
      return;
    }

    // For FCA, do not log frequency capping event for closed contentType. Blocking
    // interventions on Open content will still log impression & completion timestamps
    // (but not dismissal).
    if (this.contentType_ === ContentType.CLOSED) {
      return;
    }

    if (
      !(
        IMPRESSION_EVENTS_TO_ACTION_MAP.has(analyticsEvent) ||
        DISMISSAL_EVENTS_TO_ACTION_MAP.has(analyticsEvent) ||
        COMPLETION_EVENTS_TO_ACTION_MAP.has(analyticsEvent) ||
        GENERIC_COMPLETION_EVENTS.find((e) => e === analyticsEvent)
      )
    ) {
      return;
    }

    if (
      !this.promptIsFromCtaButton_ &&
      monetizationImpressionEvents.includes(analyticsEvent)
    ) {
      if (this.hasStoredMiniPromptImpression_) {
        return;
      }
      this.hasStoredMiniPromptImpression_ = true;
    }

    this.storeEvent(analyticsEvent);
  }

  async setTimestamps(timestamps: ActionsTimestamps) {
    const json = JSON.stringify(timestamps);
    this.storage_.set(StorageKeys.TIMESTAMPS, json, /* useLocalStorage */ true);
  }

  async storeReaderVisit(): Promise<void> {
    if (await this.storage_.get(StorageKeys.READER_VISIT_LOGGED, false)) {
      return;
    }
    const timestamps = await getTimestamps(this.deps_);
    const actionTimestamps = timestamps[READER_VISIT_ACTION_KEY] || {
      impressions: [],
      dismissals: [],
      completions: [],
    };
    actionTimestamps.impressions.push(Date.now());
    timestamps[READER_VISIT_ACTION_KEY] = actionTimestamps;
    await this.setTimestamps(timestamps);
    await this.storage_.set(StorageKeys.READER_VISIT_LOGGED, '1', false);
  }

  async storeImpression(action: string): Promise<void> {
    const timestamps = await getTimestamps(this.deps_);
    const actionTimestamps = timestamps[action] || {
      impressions: [],
      dismissals: [],
      completions: [],
    };
    actionTimestamps.impressions.push(Date.now());
    timestamps[action] = actionTimestamps;
    // FCA Phase 1: Dual write frequency capping events keyed by configid
    // TODO(justinchou): Add error handling and logging for absent configId
    if (!this.isInDemoMode_() && this.configId_) {
      const configTimestamps = timestamps[this.configId_] || {
        impressions: [],
        dismissals: [],
        completions: [],
      };
      configTimestamps.impressions.push(Date.now());
      timestamps[this.configId_] = configTimestamps;
    }
    this.setTimestamps(timestamps);
  }

  async storeDismissal(action: string): Promise<void> {
    const timestamps = await getTimestamps(this.deps_);
    const actionTimestamps = timestamps[action] || {
      impressions: [],
      dismissals: [],
      completions: [],
    };
    actionTimestamps.dismissals.push(Date.now());
    timestamps[action] = actionTimestamps;
    // FCA Phase 1: Dual write frequency capping events keyed by configid
    // TODO(justinchou): Add error handling and logging for absent configId
    if (!this.isInDemoMode_() && this.configId_) {
      const configTimestamps = timestamps[this.configId_] || {
        impressions: [],
        dismissals: [],
        completions: [],
      };
      configTimestamps.dismissals.push(Date.now());
      timestamps[this.configId_] = configTimestamps;
    }
    this.setTimestamps(timestamps);
  }

  async storeCompletion(action: string): Promise<void> {
    const timestamps = await getTimestamps(this.deps_);
    const actionTimestamps = timestamps[action] || {
      impressions: [],
      dismissals: [],
      completions: [],
    };
    actionTimestamps.completions.push(Date.now());
    timestamps[action] = actionTimestamps;
    // FCA Phase 1: Dual write frequency capping events keyed by configid
    // TODO(justinchou): Add error handling and logging for absent configId
    if (!this.isInDemoMode_() && this.configId_) {
      const configTimestamps = timestamps[this.configId_] || {
        impressions: [],
        dismissals: [],
        completions: [],
      };
      configTimestamps.completions.push(Date.now());
      timestamps[this.configId_] = configTimestamps;
    }
    this.setTimestamps(timestamps);
  }

  async storeEvent(event: AnalyticsEvent): Promise<void> {
    let action;
    if (IMPRESSION_EVENTS_TO_ACTION_MAP.has(event)) {
      // b/333536312: Only store impression if prompt was not triggered via cta
      // click.
      if (!this.promptIsFromCtaButton_) {
        action = IMPRESSION_EVENTS_TO_ACTION_MAP.get(event);
        this.storeImpression(action!);
      }
    } else if (DISMISSAL_EVENTS_TO_ACTION_MAP.has(event)) {
      action = DISMISSAL_EVENTS_TO_ACTION_MAP.get(event);
      this.storeDismissal(action!);
    } else if (COMPLETION_EVENTS_TO_ACTION_MAP.has(event)) {
      action = COMPLETION_EVENTS_TO_ACTION_MAP.get(event);
      this.storeCompletion(action!);
    } else if (GENERIC_COMPLETION_EVENTS.includes(event)) {
      if (this.isContribution_()) {
        this.storeCompletion(InterventionType.TYPE_CONTRIBUTION);
      }
      if (this.isSubscription_()) {
        this.storeCompletion(InterventionType.TYPE_SUBSCRIPTION);
      }
      // TODO(justinchou@) handle failure modes for event EVENT_PAYMENT_FAILED
    }
  }

  private getInnerWidth_(): number {
    return this.doc_.getWin()./* OK */ innerWidth;
  }

  /**
   * Returns whether the client is executing a demo workflow, not shown to
   * readers. Example: Via Onsite Preview or params.alwaysShow override.
   * For FCA Phase 1+, this will be used to check when to set Frequency Capping
   * event timestamps.
   */
  private isInDemoMode_(): boolean {
    return this.isInDevMode_ || this.shouldRenderOnsitePreview_;
  }

  /**
   * Checks Intervention eligibility, used to filter interventions in a given
   * funnel.
   */
  private checkOrchestrationEligibility_(
    orchestration: InterventionOrchestration,
    eligibleActionIds: Set<string | undefined>,
    numberOfCompletionsMap: Map<string, number>,
    clientConfig: ClientConfig
  ): boolean {
    const {repeatability, closability, configId} = orchestration;
    if (!eligibleActionIds.has(configId)) {
      return false;
    }

    if (repeatability?.type !== RepeatabilityType.INFINITE) {
      const maximumNumberOfCompletions =
        RepeatabilityType.FINITE === repeatability?.type
          ? repeatability.count || 1
          : 1;
      let numberOfCompletions;
      if (!numberOfCompletionsMap.has(configId)) {
        if (RepeatabilityType.FINITE === repeatability?.type) {
          this.eventManager_.logSwgEvent(
            AnalyticsEvent.EVENT_COMPLETION_COUNT_FOR_REPEATABLE_ACTION_MISSING_ERROR
          );
        }
        numberOfCompletions = 0;
      } else {
        numberOfCompletions = numberOfCompletionsMap.get(configId)!;
      }
      if (numberOfCompletions! >= maximumNumberOfCompletions) {
        return false;
      }
    }

    // Prevent readers from seeing dismissible CTAs they can't interact with.
    // When experiment "alwaysShowBlockingContributionExperiment" is enabled,
    // dismissibility is defined by the closability only. When the experiment is
    // disabled, dismissibility is a function of content type and closability.
    const readerCannotPurchase =
      !!clientConfig?.uiPredicates?.purchaseUnavailableRegion &&
      this.isMonetizationAction_(orchestration.type);
    const isClosable = closability === Closability.DISMISSIBLE;
    const isClosedContent = this.contentType_ === ContentType.CLOSED;
    const isDismissible = this.alwaysShowBlockingContributionExperiment
      ? isClosable
      : isClosable || !isClosedContent;

    if (isDismissible && readerCannotPurchase) {
      return false;
    }

    return true;
  }

  private getAutoPromptFunction_(action: Intervention) {
    return isAudienceActionType(action.type) && action.configurationId
      ? this.getAudienceActionPromptFn_(
          action.type,
          action.configurationId,
          action.preference
        )
      : this.getMonetizationPromptFn_();
  }

  /**
   * Checks if provided ExperimentFlag is enabled within article experiment
   * config.
   */
  private isArticleExperimentEnabled_(
    article: Article,
    experimentFlag: string
  ): boolean {
    const articleExpFlags =
      this.entitlementsManager_.parseArticleExperimentConfigFlags(article);
    return articleExpFlags.includes(experimentFlag);
  }

  private yeildControlToGis_() {
    this.deps_.gisInteropManager()?.yield();
  }
}
