/**
 * Copyright 2019 The Subscribe with Google Authors. All Rights Reserved.
 * Copyright 2015 The AMP HTML Authors. All Rights Reserved.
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
const config = require('../config');
const fs = require('node:fs');
const log = require('fancy-log');
const path = require('node:path');
const {cyan, green, red, yellow} = require('ansi-colors');
const {ESLint} = require('eslint');
const {expandGlobs} = require('./helpers');
const {gitDiffNameOnlyMain} = require('../git');
const {isCiBuild} = require('../ci');

const rootDir = path.dirname(path.dirname(__dirname));

/**
 * Extracts the list of JS and TS files in this PR from the commit log.
 *
 * @return {!Array<string>}
 */
function scriptFilesChanged() {
  return gitDiffNameOnlyMain().filter((file) => {
    return fs.existsSync(file) && ['.js', '.ts'].includes(path.extname(file));
  });
}

/**
 * Checks if there are eslint rule changes, in which case we must lint all
 * files.
 *
 * @return {boolean}
 */
function eslintRulesChanged() {
  return (
    gitDiffNameOnlyMain().filter((file) => {
      return (
        path.basename(file).includes('eslint.config.mjs') ||
        path.dirname(file) === 'build-system/eslint-rules'
      );
    }).length > 0
  );
}

/**
 * Resolves the list of files to lint based on CLI arguments.
 *
 * @return {!Array<string>}
 */
function getFilesToLint() {
  if (args.files) {
    const files = String(args.files)
      .split(',')
      .map((file) => file.trim())
      .filter(Boolean);
    if (!isCiBuild()) {
      log(green('INFO: ') + 'Running lint on the following files:');
      for (const file of files) {
        log(cyan(file));
      }
    }
    return files;
  }

  if (
    !eslintRulesChanged() &&
    (process.env.LOCAL_PR_CHECK || args.local_changes)
  ) {
    const scriptFiles = scriptFilesChanged();
    if (scriptFiles.length === 0) {
      log(green('INFO: ') + 'No JS or TS files in this PR');
      return [];
    }
    const allowedSet = new Set(expandGlobs(config.lintGlobs));
    const files = scriptFiles.filter((file) => allowedSet.has(file));
    if (!isCiBuild()) {
      log(green('INFO: ') + 'Running lint on the following files:');
      for (const file of files) {
        log(cyan(file));
      }
    }
    return files;
  }

  return expandGlobs(config.lintGlobs);
}

/**
 * Runs ESLint over the configured source files.
 * @return {!Promise<void>}
 */
async function lint() {
  const fix = Boolean(args.fix);
  const quiet = Boolean(args.quiet);
  const files = getFilesToLint();
  if (files.length === 0) {
    return;
  }

  if (!isCiBuild()) {
    log(green('Starting linter...'));
  }

  const eslint = new ESLint({fix, concurrency: 'auto'});
  const results = await eslint.lintFiles(files);

  if (fix) {
    await ESLint.outputFixes(results);
  }

  const displayResults = quiet ? ESLint.getErrorResults(results) : results;
  const formatter = await eslint.loadFormatter('stylish');
  const formatted = formatter.format(displayResults);
  if (formatted.trim()) {
    console.log(formatted);
  }

  const fixedFiles = [];
  let errorCount = 0;
  let warningCount = 0;
  for (const result of results) {
    errorCount += result.errorCount;
    warningCount += result.warningCount;
    if (fix && result.output !== undefined) {
      const relativePath = path.relative(rootDir, result.filePath);
      const status =
        result.errorCount === 0
          ? green('Fixed: ')
          : yellow('Partially fixed: ');
      fixedFiles.push(status + cyan(relativePath));
    }
  }

  if (fix && fixedFiles.length > 0) {
    log(green('INFO: ') + 'Summary of fixes:');
    for (const line of fixedFiles) {
      log(line);
    }
  }

  if (errorCount === 0 && (warningCount === 0 || quiet)) {
    if (!isCiBuild()) {
      log(green('SUCCESS: ') + 'No linter warnings or errors.');
    }
    return;
  }

  const prefix = errorCount === 0 ? yellow('WARNING: ') : red('ERROR: ');
  log(
    prefix +
      'Found ' +
      errorCount +
      ' error(s) and ' +
      warningCount +
      ' warning(s).'
  );
  if (!fix) {
    log(
      yellow('NOTE 1:'),
      'You may be able to automatically fix some of these warnings / errors by running',
      cyan('npm run lint -- --local_changes --fix'),
      'from your local branch.'
    );
    log(
      yellow('NOTE 2:'),
      'Since this is a destructive operation (that edits your files in-place), make sure you commit before running the command.'
    );
  }

  if (errorCount > 0) {
    process.exitCode = 1;
  }
}

module.exports = {
  lint,
};

if (require.main === module) {
  lint().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
