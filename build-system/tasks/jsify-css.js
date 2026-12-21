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
'use strict';

const autoprefixer = require('autoprefixer');
const cssnanoDecl = require('cssnano');
const fs = require('fs-extra');
const log = require('fancy-log');
const os = require('os');
const postcss = require('postcss');
const postcssImport = require('postcss-import');
const {red} = require('ansi-colors');

// Match the JS bundle target (`target: 'ios12'` in vite-config.js).
const BROWSERS = ['ios_saf >= 12'];

const cssprefixer = autoprefixer({
  overrideBrowserslist: BROWSERS,
});

// See https://cssnano.github.io/cssnano/docs/what-are-optimisations/ for the
// full list. The default preset already excludes unsafe optimizations
// (discardUnused, reduceIdents, zindex), and we disable convertValues as well.
const cssnano = cssnanoDecl({
  browserslist: {query: BROWSERS},
  disable: ['convertValues'],
});

/**
 * 'Jsify' a CSS file - Adds vendor specific css prefixes to the css file,
 * compresses the file, removes the copyright comment, and adds the sourceURL
 * to the stylesheet
 *
 * @param {string} filename css file
 * @param {?Object=} options
 * @return {!Promise<string>} that resolves with the css content after
 *    processing
 */
exports.jsifyCssAsync = async (filename, options = {}) => {
  options = Object.assign(
    {
      sourceMap: true,
    },
    options
  );
  const originalCss = fs.readFileSync(filename, 'utf8');
  const transformers = [cssprefixer, cssnano];
  const result = await postcss(transformers)
    .use(postcssImport)
    .process(originalCss.toString(), {
      'from': filename,
    });

  // Log warnings.
  for (const warning of result.warnings()) {
    log(red(warning.toString()));
  }

  // Add source URLs.
  let newCss = result.css;
  if (options.sourceMap) {
    newCss += '\n/*# sourceURL=/' + filename + '*/';
  }

  return newCss + os.EOL;
};
