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

const fs = require('fs-extra');
const log = require('fancy-log');

const {globSync} = require('glob');
const {green, cyan} = require('ansi-colors');
const {isCiBuild} = require('../ci');

/**
 * Stops the timer for the given build step and prints the execution time,
 * unless we are on CI.
 * @param {string} stepName Name of the action, like 'Compiled' or 'Minified'
 * @param {string} targetName Name of the target, like a filename or path
 * @param {DOMHighResTimeStamp} startTime Start time of build step
 */
function endBuildStep(stepName, targetName, startTime) {
  const endTime = Date.now();
  const executionTime = new Date(endTime - startTime);
  const secs = executionTime.getSeconds();
  const ms = executionTime.getMilliseconds().toString();
  let timeString = '(';
  if (secs === 0) {
    timeString += ms + ' ms)';
  } else {
    timeString += secs + '.' + ms + ' s)';
  }
  if (!isCiBuild()) {
    log(stepName, cyan(targetName), green(timeString));
  }
}

/**
 * Expands an array of positive and negated (`!pattern`) globs into sorted
 * relative file paths.
 *
 * @param {!Array<string>} globs
 * @return {!Array<string>}
 */
function expandGlobs(globs) {
  const positive = [];
  const ignore = [];
  for (const pattern of globs) {
    if (pattern.startsWith('!')) {
      ignore.push(pattern.slice(1));
    } else {
      positive.push(pattern);
    }
  }
  return globSync(positive, {ignore, nodir: true}).sort();
}

/**
 * Creates directory in sync manner.
 *
 * @param {string} path
 */
function mkdirSync(path) {
  try {
    fs.mkdirSync(path);
  } catch (e) {
    if (e.code != 'EEXIST') {
      throw e;
    }
  }
}

module.exports = {
  endBuildStep,
  expandGlobs,
  mkdirSync,
};
