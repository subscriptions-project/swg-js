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

import type {ActivityPorts} from '../components/activities';
import type {AnalyticsService} from './analytics-service';
import type {Callbacks} from './callbacks';
import type {ClientConfigManager} from './client-config-manager';
import type {ClientEventManager} from './client-event-manager';
import type {Config} from '../api/subscriptions';
import type {DialogManager} from '../components/dialog-manager';
import type {Doc} from '../model/doc';
import type {EntitlementsManager} from './entitlements-manager';
import type {GisInteropManager} from './gis/gis-interop-manager';
import type {JsError} from './jserror';
import type {PageConfig} from '../model/page-config';
import type {PayClient} from './pay-client';
import type {Storage} from './storage';

export interface Deps {
  doc(): Doc;

  win(): Window;

  config(): Config;

  pageConfig(): PageConfig;

  activities(): ActivityPorts;

  payClient(): PayClient;

  dialogManager(): DialogManager;

  entitlementsManager(): EntitlementsManager;

  callbacks(): Callbacks;

  storage(): Storage;

  analytics(): AnalyticsService;

  jserror(): JsError;

  eventManager(): ClientEventManager;

  clientConfigManager(): ClientConfigManager;

  creationTimestamp(): number;

  gisInteropManager(): GisInteropManager | undefined;

  isPublisher?(): boolean;
}
