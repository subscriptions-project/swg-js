/**
 * Copyright 2022 The Subscribe with Google Authors. All Rights Reserved.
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
import {AnalyticsEvent} from '../proto/api_messages';
import {SubscriptionLinkingCompleteResponse} from '../proto/api_messages';
import {Toast} from '../ui/toast';
import {feArgs, feUrl} from './services';
import type {ActivityPorts} from '../components/activities';
import type {Deps} from './deps';
import type {DialogManager} from '../components/dialog-manager';
import type {
  LinkSubscriptionRequest,
  LinkSubscriptionResult,
  LinkSubscriptionsRequest,
  LinkSubscriptionsResult,
  SubscriptionLinkRequest,
  SubscriptionLinkResult,
} from '../api/subscriptions';
import type {PageConfig} from '../model/page-config';

export class SubscriptionLinkingFlow {
  private readonly activityPorts_: ActivityPorts;
  private readonly win_: Window;
  private readonly pageConfig_: PageConfig;
  private readonly dialogManager_: DialogManager;
  private activityIframeView_: ActivityIframeView | null = null;
  private completionResolver_!: (result: LinkSubscriptionsResult) => void;
  private renderPromise_?: Promise<void>;

  constructor(private readonly deps_: Deps) {
    this.activityPorts_ = deps_.activities();

    this.win_ = deps_.win();

    this.pageConfig_ = deps_.pageConfig();

    this.dialogManager_ = deps_.dialogManager();
  }

  getRenderPromise() {
    return this.renderPromise_;
  }

  /**
   * Starts the subscription linking flow.
   */
  async startMultipleLinks(
    request: LinkSubscriptionsRequest
  ): Promise<LinkSubscriptionsResult> {
    const {linkTo} = request;
    if (!linkTo || linkTo.length === 0) {
      throw new Error('Missing required field: linkTo');
    }
    const publicationId = this.pageConfig_.getPublicationId();
    const linkToStr = linkTo
      .map((link) =>
        encodeURIComponent(`${link.publicationId},${link.publisherProvidedId}`)
      )
      .join('&linkTo=');
    const args = feArgs({publicationId});
    const url =
      feUrl('/linksaveiframe', {
        subscriptionLinking: 'true',
      }) + `&linkTo=${linkToStr}`;
    this.activityIframeView_ = new ActivityIframeView(
      this.win_,
      this.activityPorts_,
      url,
      args,
      /* titleLang */ this.deps_.clientConfigManager().getLanguage(),
      /* shouldFadeBody= */ false
    );

    this.activityIframeView_.onCancel(() => this.onCancel(linkTo));
    this.activityIframeView_.on(
      SubscriptionLinkingCompleteResponse,
      this.onResponse.bind(this)
    );

    const completionPromise = new Promise<LinkSubscriptionsResult>(
      (resolve) => (this.completionResolver_ = resolve)
    );

    try {
      this.deps_
        .eventManager()
        .logSwgEvent(AnalyticsEvent.IMPRESSION_SUBSCRIPTION_LINKING_LOADING);

      const config = {desktopConfig: {isCenterPositioned: false}};
      this.renderPromise_ = this.dialogManager_.openView(
        this.activityIframeView_,
        /* hidden= */ false,
        config
      );
      await this.renderPromise_;

      this.deps_
        .eventManager()
        .logSwgEvent(AnalyticsEvent.IMPRESSION_SUBSCRIPTION_LINKING_COMPLETE);
      return completionPromise;
    } catch (e) {
      this.deps_
        .eventManager()
        .logSwgEvent(AnalyticsEvent.IMPRESSION_SUBSCRIPTION_LINKING_ERROR);
      throw e;
    }
  }

  onResponse(response: SubscriptionLinkingCompleteResponse) {
    const completionStatus = response.getSuccess()
      ? AnalyticsEvent.EVENT_SUBSCRIPTION_LINKING_SUCCESS
      : AnalyticsEvent.EVENT_SUBSCRIPTION_LINKING_FAILED;

    this.deps_.eventManager().logSwgEvent(completionStatus);
    if (response.getSuccess()) {
      this.dialogManager_.completeView(this.activityIframeView_);
      new Toast(
        this.deps_,
        feUrl('/toastiframe', {
          flavor: 'subscription_linking',
        }),
        {},
        'swg-subscription-linking-toast'
      ).open();
    }
    const linkResults = response.getLinkResultsList() || [];
    this.completionResolver_({
      anyFailure: !response.getSuccess(),
      anySuccess:
        linkResults.filter((result) => result.getSuccess()).length > 0,
      links: linkResults.map((link) => {
        const val: SubscriptionLinkResult = {
          publicationId: link.getSwgPublicationId(),
          publisherProvidedId: link.getPublisherProvidedId(),
          success: !!link.getSuccess(),
        };
        return val;
      }),
    });
  }

  onCancel(linkTo: SubscriptionLinkRequest[]) {
    const completionStatus = AnalyticsEvent.ACTION_SUBSCRIPTION_LINKING_CLOSE;

    this.deps_.eventManager().logSwgEvent(completionStatus, true);

    this.completionResolver_({
      anyFailure: true,
      anySuccess: false,
      links: linkTo.map((link) => {
        return {
          publicationId: link.publicationId,
          publisherProvidedId: link.publisherProvidedId,
          success: false,
        };
      }),
    });
  }

  /**
   * Starts the subscription linking flow.
   */
  async start(
    request: LinkSubscriptionRequest
  ): Promise<LinkSubscriptionResult> {
    const {publisherProvidedId} = request;
    if (!publisherProvidedId) {
      throw new Error('Missing required field: publisherProvidedId');
    }
    const publicationId = this.pageConfig_.getPublicationId();
    const multiRequest = {linkTo: [{publicationId, publisherProvidedId}]};
    return this.startMultipleLinks(multiRequest).then((result) => {
      return {publisherProvidedId, success: !result.anyFailure};
    });
  }
}
