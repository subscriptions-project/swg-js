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

const fs = require('node:fs');
const jsifyCssAsync = require('./jsify-css').jsifyCssAsync;
const pathLib = require('path');
const {endBuildStep, mkdirSync} = require('./helpers');

/**
 * Compiles CSS assets and copies SVGs into the output directory.
 *
 * @param {{outDir?: string}=} options
 * @return {!Promise<void>}
 */
async function assets(options = {}) {
  const outDir = options.outDir || 'dist';

  // Make directories.
  mkdirSync(outDir);
  mkdirSync(pathLib.join(outDir, 'i18n'));

  // Compile CSS.
  await Promise.all([
    compileCss(
      'assets/swg-button.css',
      pathLib.join(outDir, 'swg-button.css'),
      {
        sourceMap: false,
      }
    ),
    compileCss(
      'assets/swg-mini-prompt.css',
      pathLib.join(outDir, 'swg-mini-prompt.css'),
      {
        sourceMap: false,
      }
    ),
  ]);

  // Copy SVGs.
  fs.cpSync('assets/loader.svg', pathLib.join(outDir, 'loader.svg'), {
    force: true,
  });
  fs.cpSync('assets/i18n', pathLib.join(outDir, 'i18n'), {
    recursive: true,
    force: true,
  });
}

/**
 * Compile CSS and write it to the destination path.
 *
 * @param {string} srcFile Source file.
 * @param {string} outputFile Destination file.
 * @param {?Object} options
 * @return {!Promise}
 */
function compileCss(srcFile, outputFile, options) {
  options = options || {};

  const startTime = Date.now();
  return jsifyCssAsync(srcFile, options)
    .then((css) => {
      mkdirSync(pathLib.dirname(outputFile));
      fs.writeFileSync(outputFile, css);
    })
    .then(() => {
      endBuildStep('Recompiled CSS', '', startTime);
    });
}

module.exports = {
  assets,
};

if (require.main === module) {
  assets().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
