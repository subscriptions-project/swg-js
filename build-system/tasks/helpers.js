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
const path = require('node:path');
const {isCiBuild} = require('../ci');
const {parseArgs, styleText} = require('node:util');

const blue = (text) => styleText('blue', String(text));
const cyan = (text) => styleText('cyan', String(text));
const gray = (text) => styleText('gray', String(text));
const green = (text) => styleText('green', String(text));
const red = (text) => styleText('red', String(text));
const yellow = (text) => styleText('yellow', String(text));

/**
 * Logs a message prefixed with an `[HH:MM:SS]` timestamp.
 *
 * @param {...*} args
 */
function log(...args) {
  const now = new Date();
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
  console.log(`[${gray(time)}]`, ...args);
}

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
 * @param {string=} cwd
 * @return {!Array<string>}
 */
function expandGlobs(globs, cwd = '.') {
  const positive = [];
  const exclude = [];
  for (const pattern of globs) {
    if (pattern.startsWith('!')) {
      const negated = pattern.slice(1);
      exclude.push(negated);
      // Also exclude the directory itself so `fs.globSync` prunes subtrees
      // like `node_modules/` instead of traversing them.
      if (/\/\*\*\/\*(\.\*)?$/.test(negated)) {
        exclude.push(negated.replace(/\/\*\*\/\*(\.\*)?$/, ''));
      }
    } else {
      positive.push(pattern);
    }
  }
  const files = new Set();
  for (const entry of fs.globSync(positive, {
    cwd,
    exclude,
    withFileTypes: true,
  })) {
    if (entry.isFile()) {
      const rel = path.relative(cwd, path.join(entry.parentPath, entry.name));
      files.add(rel.split(path.sep).join('/'));
    }
  }
  return Array.from(files).sort();
}

/**
 * Creates directory in sync manner.
 *
 * @param {string} dirPath
 */
function mkdirSync(dirPath) {
  try {
    fs.mkdirSync(dirPath);
  } catch (e) {
    if (e.code != 'EEXIST') {
      throw e;
    }
  }
}

/**
 * Parses CLI flags using Node's built-in `util.parseArgs`, supporting flags
 * before and after a `--` divider as well as repeated options.
 *
 * @param {!Array<string>} argv
 * @return {!Object<string, *>}
 */
function parseCliArgs(argv) {
  const {tokens} = parseArgs({
    args: argv.filter((arg) => arg !== '--'),
    strict: false,
    allowPositionals: true,
    tokens: true,
  });
  const parsed = Object.create(null);
  parsed._ = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.kind === 'positional') {
      parsed._.push(token.value);
      continue;
    }
    if (token.kind !== 'option') {
      continue;
    }
    let value = token.value;
    if (value === undefined) {
      if (i + 1 < tokens.length && tokens[i + 1].kind === 'positional') {
        value = tokens[++i].value;
      } else {
        value = true;
      }
    }
    if (token.name in parsed) {
      parsed[token.name] = Array.isArray(parsed[token.name])
        ? [...parsed[token.name], value]
        : [parsed[token.name], value];
    } else {
      parsed[token.name] = value;
    }
  }
  return parsed;
}

module.exports = {
  blue,
  cyan,
  endBuildStep,
  expandGlobs,
  green,
  log,
  mkdirSync,
  parseCliArgs,
  red,
  yellow,
};
