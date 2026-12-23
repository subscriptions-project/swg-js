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

import {bundle} from 'lightningcss';
import {log, red} from './helpers.js';
import os from 'node:os';

// Match the JS bundle target (`target: 'ios12'` in vite-config.js).
// Lightning CSS encodes browser versions as `(major << 16) | (minor << 8) | patch`.
const TARGETS = {
  // eslint-disable-next-line google-camelcase/google-camelcase
  ios_saf: 12 << 16,
};

const decoder = new TextDecoder();

/**
 * 'Jsify' a CSS file - Bundles `@import`s, adds vendor prefixes / lowers syntax
 * for iOS 12+, minifies the file, removes comments, and appends the sourceURL
 * to the stylesheet.
 *
 * @param {string} filename css file
 * @param {?Object=} options
 * @return {!Promise<string>} that resolves with the css content after
 *    processing
 */
export async function jsifyCssAsync(filename, options = {}) {
  const {sourceMap = true} = options;
  const result = bundle({
    filename,
    minify: true,
    targets: TARGETS,
  });

  // Log warnings.
  for (const warning of result.warnings) {
    log(red(warning.message));
  }

  // Add source URLs.
  let newCss = decoder.decode(result.code);
  if (sourceMap) {
    newCss += '\n/*# sourceURL=/' + filename + '*/';
  }

  return newCss + os.EOL;
}
