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

const args = require('./args');
const {execOrDie} = require('../exec');

/**
 * Run unit tests via Vitest.
 */
async function unit() {
  const cmd = ['npx', 'vitest'];
  if (!args.watch && !args.w) {
    cmd.push('run');
  }
  if (args.coverage) {
    cmd.push('--coverage');
  }
  if (args.testnames || args.verbose || args.v) {
    cmd.push('--reporter=verbose');
  }
  if (args.grep) {
    cmd.push('-t', JSON.stringify(String(args.grep)));
  }
  if (args.files) {
    const files = String(args.files)
      .split(',')
      .map((file) => file.trim())
      .filter(Boolean);
    cmd.push(...files);
  }
  execOrDie(cmd.join(' '));
}

module.exports = {
  unit,
};
unit.description = 'Runs unit tests via Vitest';
unit.flags = {
  'coverage': '  Run tests in code coverage mode',
  'verbose': '  With verbose test output',
  'testnames': '  Lists the name of each test being run',
  'w': '  Watches for changes in files, runs corresponding test(s)',
  'grep': '  Runs tests that match the pattern',
  'files': '  Runs tests for specific files',
};
