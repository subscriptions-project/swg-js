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
import {StorageKeys} from '../../utils/constants';
import {addQueryParams} from '../../utils/url';
import {createElement} from '../../utils/dom';
import {feOrigin} from '../services';
import {feUrl} from '../services';
import {setImportantStyles} from '../../utils/style';
import type {ClientEventManager} from '../client-event-manager';
import type {Doc} from '../../model/doc';
import type {EntitlementsManager} from '../entitlements-manager';
import type {PageConfig} from '../../model/page-config';
import type {Storage} from '../storage';

/**
 * The states of the GisInteropManager.
 */
export enum GisInteropManagerStates {
  WAITING_FOR_PING = 1,
  LOADING_COMMUNICATION_IFRAME = 2,
  COMMUNICATION_IFRAME_ESTABLISHED = 3,
  TOKEN_UPDATE_IN_PROGRESS = 4,
  YIELDED = 5,
}

type RrmGisMsgType =
  // Initial message from gis.js to swg.js for establishing the handshake.
  | 'RRM_GIS_PING'
  // Acknowledgement from swg.js to gis.js for establishign the handshake.
  | 'RRM_GIS_ACK'
  // Message from the secure channel to swg.js notifying it has loaded.
  | 'RRM_GIS_IFRAME_LOADED_RRM'
  // Message from the secure channel to gis.js notifying it has loaded.
  | 'RRM_GIS_IFRAME_LOADED_GIS'
  // Final two-way message from swg.js to gis.js to establish the handshake.
  | 'RRM_GIS_READY_RRM'
  // Final two-way message from gis.js to swg.js to establish the handshake.
  | 'RRM_GIS_READY_GIS'
  // Message from gis.js to swg.js with the settings needed to start a login flow.
  | 'RRM_GIS_SETTINGS'
  // Message from swg.js to gis.js yeilding control of showing the prompt.
  | 'RRM_GIS_YIELD'
  // Message from the secure channel to swg.js with the updated token.
  | 'RRM_GIS_ID_TOKEN'
  // Request for swg.js to provide the secure channel a SwgUserToken for the sync flow.
  | 'RRM_GIS_TOKEN_UPDATE_START'
  // Message from swg.js to the secure channel for the sync flow.
  | 'RRM_GIS_SWG_USER_TOKEN'
  // Message from the secure channel to swg.js with the updated token.
  | 'RRM_GIS_TOKEN_UPDATED'
  // Message from swg.js to gis.js indicating that the page can be redirected.
  | 'RRM_GIS_REDIRECT_OK'
  // Message indicating an error.
  | 'RRM_GIS_ERROR';

function isType(ev: MessageEvent, type: RrmGisMsgType): boolean {
  return ev.data.type === type;
}

function hasSessionId(ev: MessageEvent): boolean {
  return typeof ev.data.sessionId === 'string' && ev.data.sessionId.length > 0;
}

function hasSwgUserToken(ev: MessageEvent): boolean {
  return (
    typeof ev.data.swgUserToken === 'string' && ev.data.swgUserToken.length > 0
  );
}

export class GisInteropManager {
  private state = GisInteropManagerStates.WAITING_FOR_PING;
  // UUID for the connection between swg.js and gis.js. Established in initial PING from gis.js.
  private sessionId?: string;
  // The source of the GIS message.
  private gisSource: MessageEventSource | null = null;
  // The origin of the GIS message.
  private gisOrigin?: string;
  // Secure channel to pass secrets between swg.js and gis.js.
  private communicationIframe?: HTMLIFrameElement;
  // Whether the communication iframe has loaded.
  private iframeLoaded = false;
  // Whether gis.js is ready to receive messages through the communication iframe.
  private gisReady = false;
  // The updated token.
  private readonly updatedTokenPromise: Promise<string>;
  private readonly updatedTokenPromiseResolve: (value: string) => void;

  // Flag indicating if there is someone waiting for the updated token.
  private signInInProgress = false;
  private hasSessionConnection = false;
  private regwallClickPending = false;
  private completeLoginCallback:
    | ((swgUserToken: string) => Promise<boolean>)
    | null = null;
  private readonly messageHandlerBound = this.messageHandler.bind(this);
  private readonly communicationIframeEstablishedPromise: Promise<void>;
  private communicationIframeEstablishedPromiseResolve!: () => void;

  constructor(
    private readonly doc: Doc,
    private readonly storage: Storage,
    private readonly entitlementsManager: EntitlementsManager,
    private readonly pageConfig: PageConfig,
    private readonly eventManager: ClientEventManager
  ) {
    this.doc.getWin().addEventListener('message', this.messageHandlerBound);
    this.communicationIframeEstablishedPromise = new Promise((resolve) => {
      this.communicationIframeEstablishedPromiseResolve = resolve;
    });
    let resolveUpdatedToken!: (value: string) => void;
    this.updatedTokenPromise = new Promise<string>((resolve) => {
      resolveUpdatedToken = resolve;
    });
    this.updatedTokenPromiseResolve = resolveUpdatedToken;
    this.storage.get(StorageKeys.HAS_GIS_CONNECTION, false).then((value) => {
      if (value === 'true') {
        this.hasSessionConnection = true;
      }
    });
  }

  public getState(): GisInteropManagerStates {
    return this.state;
  }

  public isConnectionExpected(): boolean {
    return (
      this.state !== GisInteropManagerStates.WAITING_FOR_PING ||
      this.hasSessionConnection
    );
  }

  public setRegwallClickPending(value: boolean) {
    this.regwallClickPending = value;
  }

  public isRegwallClickPending(): boolean {
    return this.regwallClickPending;
  }

  public setCompleteLoginCallback(
    callback: ((swgUserToken: string) => Promise<boolean>) | null
  ) {
    this.completeLoginCallback = callback;
  }

  public async triggerCompleteLogin(swgUserToken: string): Promise<boolean> {
    if (this.completeLoginCallback) {
      return await this.completeLoginCallback(swgUserToken);
    }
    return false;
  }

  public async yield() {
    if (this.state === GisInteropManagerStates.YIELDED) {
      return;
    }
    await this.communicationIframeEstablishedPromise;
    this.eventManager.logSwgEvent(AnalyticsEvent.EVENT_GIS_INTEROP_YIELD);
    this.state = GisInteropManagerStates.YIELDED;
    this.sendIframe({type: 'RRM_GIS_YIELD'});
  }

  public redirectOk() {
    this.state = GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED;
    this.signInInProgress = false;
    this.sendIframe({type: 'RRM_GIS_REDIRECT_OK'});
  }

  private messageHandler(ev: MessageEvent) {
    switch (this.state) {
      case GisInteropManagerStates.WAITING_FOR_PING:
        this.handleWaitingForPingState(ev);
        break;
      case GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME:
        this.handleLoadingCommunicationIframeState(ev);
        break;
      case GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED:
      case GisInteropManagerStates.YIELDED:
        this.handleCommunicationIframeEstablishedState(ev);
        break;
      case GisInteropManagerStates.TOKEN_UPDATE_IN_PROGRESS:
        this.handleTokenUpdateInProgressState(ev);
        break;
      /* v8 ignore start -- compile-time exhaustiveness check */
      default: {
        const exhaustive: never = this.state;
        void exhaustive;
      }
      /* v8 ignore stop */
    }
  }

  private handleWaitingForPingState(e: MessageEvent) {
    if (isType(e, 'RRM_GIS_ERROR')) {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_INTEROP_WAITING_FOR_PING_ERROR
      );
      return;
    }

    if (!isType(e, 'RRM_GIS_PING') || !hasSessionId(e)) {
      return;
    }

    this.state = GisInteropManagerStates.LOADING_COMMUNICATION_IFRAME;
    this.sessionId = e.data.sessionId;
    this.gisSource = e.source;
    this.gisOrigin = e.origin;

    this.eventManager.logSwgEvent(
      AnalyticsEvent.EVENT_GIS_INTEROP_PING_RECEIVED
    );

    this.hasSessionConnection = true;
    this.storage.set(StorageKeys.HAS_GIS_CONNECTION, 'true', false);

    this.sendGis({type: 'RRM_GIS_ACK'});

    const src = addQueryParams(feUrl('/rrmgisinterop'), {
      'sessionId': this.sessionId!,
      'role': 'RRM',
    });

    this.communicationIframe = createElement(this.doc.getRootNode(), 'iframe', {
      'src': src,
      'tabindex': '-1',
      'aria-hidden': 'true',
    }) as HTMLIFrameElement;

    setImportantStyles(this.communicationIframe, {
      'width': '0',
      'height': '0',
      'border': 'none',
      'position': 'absolute',
      'visibility': 'hidden',
    });

    this.doc.getBody()?.appendChild(this.communicationIframe);
  }

  private handleLoadingCommunicationIframeState(e: MessageEvent) {
    if (isType(e, 'RRM_GIS_ERROR')) {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_INTEROP_LOADING_IFRAME_ERROR
      );
      return;
    }

    if (this.invalidSessionId(e)) {
      return;
    }

    if (isType(e, 'RRM_GIS_IFRAME_LOADED_RRM')) {
      this.sendGis({type: 'RRM_GIS_READY_RRM'});
      this.iframeLoaded = true;
    } else if (isType(e, 'RRM_GIS_READY_GIS')) {
      this.gisReady = true;
    }

    if (this.iframeLoaded && this.gisReady) {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_INTEROP_HANDSHAKE_ESTABLISHED
      );
      this.state = GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED;
      this.communicationIframeEstablishedPromiseResolve();
    }
  }

  private async handleCommunicationIframeEstablishedState(e: MessageEvent) {
    if (isType(e, 'RRM_GIS_ERROR')) {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_INTEROP_OPERATION_ERROR
      );
      return;
    }

    if (this.invalidSessionId(e) || !this.fromIframe(e)) {
      return;
    }

    if (isType(e, 'RRM_GIS_TOKEN_UPDATE_START')) {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_INTEROP_TOKEN_UPDATE_START
      );
      this.state = GisInteropManagerStates.TOKEN_UPDATE_IN_PROGRESS;
      const swgUserToken = await this.storage.get(StorageKeys.USER_TOKEN, true);
      this.sendIframe({
        type: 'RRM_GIS_SWG_USER_TOKEN',
        swgUserToken,
        publicationId: this.pageConfig.getPublicationId(),
        gisOrigin: this.gisOrigin,
      });
    }
  }

  private async handleTokenUpdateInProgressState(e: MessageEvent) {
    if (isType(e, 'RRM_GIS_ERROR')) {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_INTEROP_TOKEN_UPDATE_ERROR
      );
      return;
    }

    if (this.invalidSessionId(e) || !this.fromIframe(e)) {
      return;
    }

    if (isType(e, 'RRM_GIS_TOKEN_UPDATED') && hasSwgUserToken(e)) {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_INTEROP_TOKEN_UPDATED
      );
      this.updatedTokenPromiseResolve(e.data.swgUserToken);
      if (!this.signInInProgress) {
        await this.entitlementsManager.updateEntitlements(e.data.swgUserToken);
        this.state = GisInteropManagerStates.COMMUNICATION_IFRAME_ESTABLISHED;
        this.sendIframe({type: 'RRM_GIS_REDIRECT_OK'});
      }
    }
  }

  private sendGis(msg: Record<string, unknown>) {
    this.gisSource?.postMessage(
      {
        ...msg,
        sessionId: this.sessionId,
      },
      {
        targetOrigin: this.gisOrigin,
      }
    );
  }

  private sendIframe(msg: Record<string, unknown>) {
    this.communicationIframe?.contentWindow?.postMessage(
      {
        ...msg,
        sessionId: this.sessionId,
      },
      {
        targetOrigin: feOrigin(),
      }
    );
  }

  private fromIframe(ev: MessageEvent): boolean {
    return ev.source === this.communicationIframe?.contentWindow;
  }

  private invalidSessionId(ev: MessageEvent): boolean {
    return !hasSessionId(ev) || ev.data.sessionId !== this.sessionId;
  }

  public async signIn(): Promise<string> {
    await this.communicationIframeEstablishedPromise;
    this.signInInProgress = true;
    // @ts-ignore
    this.doc.getWin().google.accounts.id.signIn();
    return this.updatedTokenPromise;
  }
}
