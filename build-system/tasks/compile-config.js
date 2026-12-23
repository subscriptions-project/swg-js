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

import {cyan, green, red} from './helpers.js';
import {VERSION as internalRuntimeVersion} from './internal-version.js';
import args from './args.js';

const ASSETS = '/assets';
const FRONTEND = 'https://news.google.com';
const FRONTEND_CACHE = 'nocache';
const PAY_ENVIRONMENT = 'SANDBOX';
const PLAY_ENVIRONMENT = 'STAGING';
const ADS_SERVER = 'https://pubads.g.doubleclick.net';
const EXPERIMENTS = '';

const overrides = {};

/**
 * @param {{
 *   frontend?: string,
 *   swgVersion?: string,
 *   frontendCache?: string,
 *   assets?: string,
 *   payEnvironment?: string,
 *   playEnvironment?: string,
 *   experiments?: string,
 *   adsServer?: string,
 * }=} options
 * @return {!Object<string, string>}
 */
export function resolveConfig(options = {}) {
  const swgServerOrigin = options.frontend || args.frontend || FRONTEND;

  console.log(green('Configuration'));
  console.log(green('  --frontend ') + cyan(swgServerOrigin));
  const swgServerOriginIsValid =
    /^https?:\/\/[A-Za-z0-9.-]+\.com(:[0-9]+)?$/.test(swgServerOrigin);
  if (!swgServerOriginIsValid) {
    console.log(red('Frontend URL (--frontend) is invalid'));
    throw new Error('Frontend URL (--frontend) is invalid');
  }

  const config = {
    'FRONTEND': swgServerOrigin,
    'INTERNAL_RUNTIME_VERSION': options.swgVersion || internalRuntimeVersion,
    'FRONTEND_CACHE':
      options.frontendCache || args.frontendCache || FRONTEND_CACHE,
    'ASSETS': options.assets || args.assets || ASSETS,
    'PAY_ENVIRONMENT':
      options.payEnvironment || args.payEnvironment || PAY_ENVIRONMENT,
    'PLAY_ENVIRONMENT':
      options.playEnvironment || args.playEnvironment || PLAY_ENVIRONMENT,
    'EXPERIMENTS': options.experiments || args.experiments || EXPERIMENTS,
    'ADS_SERVER': options.adsServer || args.adsServer || ADS_SERVER,
  };
  return Object.assign(config, overrides);
}

/**
 * @param {!Object<string, string>} config
 */
export function overrideConfig(config) {
  for (const k in config) {
    overrides[k] = config[k];
  }
}
