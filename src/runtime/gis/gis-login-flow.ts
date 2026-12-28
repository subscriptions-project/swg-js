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

import {
  AnalyticsEvent,
  CtaMode,
  EventParams,
  GisMode as GisModeProto,
  GisSignIn,
  LoginButtonCoordinates,
} from '../../proto/api_messages';
import {createElement} from '../../utils/dom';
import {setImportantStyles} from '../../utils/style';
import type {ActivityIframeView} from '../../ui/activity-iframe-view';
import type {ClientEventManager} from '../client-event-manager';
import type {Deps} from '../deps';
import type {Doc} from '../../model/doc';
import type {ElementCoordinates} from '../../proto/api_messages';

/**Position of the overlay inside the iframe.*/
interface ValidatedCoordinates {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  disabled: boolean;
}

/**
 * Retry delays for rendering the GIS button into an empty overlay: exponential
 * backoff starting at 250ms, doubling up to 8s. Each failed attempt makes GIS
 * log a console warning, so backoff limits warnings on pages that load GIS but
 * never call initialize().
 */
const INITIAL_RENDER_RETRY_DELAY_MS = 250;
const MAX_RENDER_RETRY_DELAY_MS = 8000;

/**
 * Maximum number of render retries. With the delays above this bounds polling
 * to ~30s (250 + 500 + 1000 + 2000 + 4000 + 8000 * 3 ms).
 */
const MAX_RENDER_RETRIES = 8;

/**
 * Manages the login flow for GIS.
 */
export class GisLoginFlow {
  private readonly overlays = new Map<string, HTMLElement>();
  private readonly positions = new Map<string, ValidatedCoordinates>();
  private rafId: number | null = null;
  private renderRetryTimeoutId: number | null = null;
  private renderRetryCount = 0;
  private disposed = false;
  private readonly resizeHandler = this.scheduleUpdate.bind(this);

  private readonly doc: Doc;
  private readonly eventManager: ClientEventManager;

  constructor(
    private readonly deps: Deps,
    private readonly activityIframeView: ActivityIframeView,
    private readonly configurationId?: string,
    private readonly ctaMode: CtaMode = CtaMode.CTA_MODE_POPUP
  ) {
    this.doc = deps.doc();
    this.eventManager = deps.eventManager();

    this.activityIframeView.on(
      LoginButtonCoordinates,
      this.handleLoginButtonCoordinates.bind(this)
    );
    this.doc.getWin().addEventListener('resize', this.resizeHandler);
    if (this.ctaMode === CtaMode.CTA_MODE_POPUP) {
      this.activityIframeView.onResize(this.resizeHandler);
    }

    this.deps
      .gisInteropManager()
      ?.setCompleteLoginCallback?.(this.completeLogin.bind(this));
  }

  /**
   * Removes all overlays.
   */
  dispose() {
    // activityIframeView has no way to unregister the coordinate and resize
    // callbacks, so they are ignored after dispose.
    this.disposed = true;
    for (const overlay of this.overlays.values()) {
      overlay.remove();
    }
    this.overlays.clear();
    this.positions.clear();
    if (this.rafId) {
      this.doc.getWin().cancelAnimationFrame(this.rafId);
    }
    this.cancelRenderRetry();
    this.doc.getWin().removeEventListener('resize', this.resizeHandler);
    this.deps.gisInteropManager()?.setCompleteLoginCallback?.(null);
  }

  private updateOverlays() {
    this.positions.forEach((p, id) => {
      const iframe = this.activityIframeView.getElement();
      const iframeBoundingBox = iframe.getBoundingClientRect();
      const win = this.doc.getWin();

      let offsetLeft: number;
      let offsetTop: number;
      if (this.ctaMode === CtaMode.CTA_MODE_INLINE) {
        offsetLeft = iframeBoundingBox.left + win./*OK*/ scrollX + p.left;
        offsetTop = iframeBoundingBox.top + win./*OK*/ scrollY + p.top;
      } else {
        const iframeHeight = iframeBoundingBox.height;
        const iframeWidth = iframeBoundingBox.width;
        const windowWidth = win./*OK*/ innerWidth;
        const windowHeight = win./*OK*/ innerHeight;

        offsetLeft = (windowWidth - iframeWidth) / 2 + p.left;
        offsetTop = windowHeight - (iframeHeight - p.top);
      }

      const overlay = this.overlays.get(id)!;
      setImportantStyles(overlay, {
        'left': `${offsetLeft}px`,
        'top': `${offsetTop}px`,
        'width': `${p.width}px`,
        'height': `${p.height}px`,
        'pointer-events': p.disabled ? 'none' : 'auto',
      });
      this.ensureButtonRendered(overlay);
    });
    this.scheduleRenderRetryIfNeeded();
  }

  private scheduleUpdate() {
    if (this.disposed) {
      return;
    }
    if (this.rafId) {
      this.doc.getWin().cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.rafId = this.doc.getWin().requestAnimationFrame(() => {
      this.rafId = null;
      this.updateOverlays();
    });
  }

  private handleLoginButtonCoordinates(message: LoginButtonCoordinates) {
    if (this.disposed) {
      return;
    }
    message.getLoginButtonCoordinatesList()?.forEach((position) => {
      const p = this.validatedPosition(position);
      if (!p) {
        return;
      }
      if (!this.positions.has(p.id)) {
        this.createOverlay(p.id);
      }
      this.positions.set(p.id, p);
    });
    this.scheduleUpdate();
  }

  private validatedPosition(
    position: ElementCoordinates
  ): ValidatedCoordinates | null {
    const id = position.getId();
    const left = position.getLeft();
    const top = position.getTop();
    const width = position.getWidth();
    const height = position.getHeight();
    const disabled = !!position.getDisabled();

    if (
      id === null ||
      left === null ||
      top === null ||
      width === null ||
      height === null
    ) {
      return null;
    }
    return {id, left, top, width, height, disabled};
  }

  private createOverlay(key: string) {
    const overlay = createElement(this.doc.getRootNode(), 'div', {});
    setImportantStyles(overlay, {
      // The popup iframe is position: fixed and updateOverlays() computes
      // viewport-relative coordinates for it, so its overlay must also be fixed
      // to stay aligned when the page is scrolled. The inline iframe scrolls
      // with the page, so its overlay uses document coordinates.
      'position':
        this.ctaMode === CtaMode.CTA_MODE_INLINE ? 'absolute' : 'fixed',
      'overflow': 'hidden',
      'opacity': '0.001',
      'background-color': 'transparent',
      'z-index': '2147483647',
      'pointer-events': 'auto',
      'cursor': 'pointer',
    });
    this.overlays.set(key, overlay);
    this.doc.getBody()?.appendChild(overlay);
    return overlay;
  }

  /**
   * Renders the GIS button into the overlay if it is still empty. GIS ignores
   * renderButton() calls made before google.accounts.id.initialize(), which
   * publishers may call after swg-basic.js has already created the overlay.
   */
  private ensureButtonRendered(overlay: HTMLElement) {
    if (!overlay.firstElementChild) {
      this.renderButton(overlay);
    }
  }

  private hasEmptyOverlay(): boolean {
    for (const overlay of this.overlays.values()) {
      if (!overlay.firstElementChild) {
        return true;
      }
    }
    return false;
  }

  /**
   * Polls (bounded, with exponential backoff) until every overlay contains a
   * rendered GIS button, so the overlay becomes clickable once GIS is
   * initialized even if no further coordinate or resize updates arrive.
   */
  private scheduleRenderRetryIfNeeded() {
    if (
      this.renderRetryTimeoutId !== null ||
      this.renderRetryCount >= MAX_RENDER_RETRIES ||
      !this.hasEmptyOverlay()
    ) {
      return;
    }
    const delay = Math.min(
      INITIAL_RENDER_RETRY_DELAY_MS * 2 ** this.renderRetryCount,
      MAX_RENDER_RETRY_DELAY_MS
    );
    this.renderRetryTimeoutId = this.doc.getWin().setTimeout(() => {
      this.renderRetryTimeoutId = null;
      this.renderRetryCount++;
      for (const overlay of this.overlays.values()) {
        this.ensureButtonRendered(overlay);
      }
      this.scheduleRenderRetryIfNeeded();
    }, delay);
  }

  private cancelRenderRetry() {
    if (this.renderRetryTimeoutId !== null) {
      this.doc.getWin().clearTimeout(this.renderRetryTimeoutId);
      this.renderRetryTimeoutId = null;
    }
  }

  private renderButton(overlay: HTMLElement) {
    this.doc.getWin().google?.accounts?.id?.renderButton(overlay, {
      'type': 'standard',
      'theme': 'outline',
      'text': 'continue_with',
      'logo_alignment': 'left',
      'width': 190,
      'click_listener': this.overlayClick.bind(this),
    });
  }

  private overlayClick() {
    const eventParams = new EventParams();
    eventParams.setGisMode(GisModeProto.GIS_MODE_OVERLAY);
    eventParams.setCtaMode(this.ctaMode);
    this.eventManager.logSwgEvent(
      AnalyticsEvent.ACTION_REGWALL_OPT_IN_BUTTON_CLICK,
      /* isFromUserAction= */ true,
      eventParams,
      /* eventTime= */ undefined,
      this.configurationId
    );
    this.deps
      .gisInteropManager()
      ?.setCompleteLoginCallback?.(this.completeLogin.bind(this));
    this.deps.gisInteropManager()?.setRegwallClickPending?.(true);
  }

  private async completeLogin(swgUserToken: string): Promise<boolean> {
    try {
      const gisSignIn = new GisSignIn();
      gisSignIn.setSwgUserToken(swgUserToken);
      await this.activityIframeView.execute(gisSignIn);
      return true;
    } catch {
      this.eventManager.logSwgEvent(
        AnalyticsEvent.EVENT_GIS_LOGIN_ERROR,
        /* isFromUserAction= */ false,
        /* eventParams= */ null,
        /* eventTime= */ undefined,
        this.configurationId
      );
      return false;
    }
  }
}
