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
const os = require('node:os');
const path = require('node:path');
const {cyan, green, red, yellow} = require('ansi-colors');
const {expandGlobs} = require('./helpers');
const {gitDiffNameOnlyMain} = require('../git');
const {isCiBuild} = require('../ci');
const {spawn} = require('node:child_process');

const rootDir = path.dirname(path.dirname(__dirname));
const oxlintBin = path.join(rootDir, 'node_modules', '.bin', 'oxlint');
const prettierBin = path.join(rootDir, 'node_modules', '.bin', 'prettier');

/**
 * Extracts the list of JS and TS files in this PR from the commit log.
 *
 * @return {!Array<string>}
 */
function scriptFilesChanged() {
  return gitDiffNameOnlyMain().filter((file) => {
    return (
      fs.existsSync(file) && ['.js', '.ts', '.mts'].includes(path.extname(file))
    );
  });
}

/**
 * Checks if there are lint or formatter config changes, in which case we must
 * lint all files.
 *
 * @return {boolean}
 */
function lintConfigChanged() {
  return (
    gitDiffNameOnlyMain().filter((file) => {
      return (
        path.basename(file) === '.oxlintrc.json' ||
        path.basename(file) === '.prettierrc' ||
        path.basename(file) === '.prettierignore' ||
        path.dirname(file) === 'build-system/oxlint-rules'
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
    !lintConfigChanged() &&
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
 * Runs a child process and captures its output and exit code.
 *
 * @param {string} bin
 * @param {!Array<string>} binArgs
 * @return {!Promise<{code: number, stdout: string, stderr: string}>}
 */
function runBin(bin, binArgs) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, binArgs, {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      resolve({code: code ?? 1, stdout, stderr});
    });
  });
}

/**
 * Runs Oxlint on the given files.
 *
 * @param {!Array<string>} files
 * @param {{fix: boolean, quiet: boolean}} options
 * @return {!Promise<{ok: boolean, output: string}>}
 */
async function runOxlint(files, {fix, quiet}) {
  const oxlintArgs = ['--deny-warnings'];
  if (fix) {
    oxlintArgs.push('--fix');
  }
  if (quiet) {
    oxlintArgs.push('--quiet');
  }
  oxlintArgs.push(...files);

  const result = await runBin(oxlintBin, oxlintArgs);
  const output = (result.stdout + result.stderr).trim();
  return {
    ok: result.code === 0,
    output,
  };
}

/**
 * Runs Prettier across files in parallel worker processes.
 *
 * @param {!Array<string>} files
 * @param {{fix: boolean}} options
 * @return {!Promise<{ok: boolean, output: string}>}
 */
async function runPrettier(files, {fix}) {
  const modeFlag = fix ? '--write' : '--check';
  const maxWorkers =
    files.length < 16 ? 1 : Math.min(8, Math.max(1, os.availableParallelism()));
  const chunks = Array.from({length: maxWorkers}, () => []);
  files.forEach((file, index) => {
    chunks[index % maxWorkers].push(file);
  });

  const results = await Promise.all(
    chunks
      .filter((chunk) => chunk.length > 0)
      .map((chunk) =>
        runBin(prettierBin, [modeFlag, '--log-level', 'warn', ...chunk])
      )
  );

  const failed = results.filter((result) => result.code !== 0);
  const output = failed
    .map((result) => (result.stderr || result.stdout).trim())
    .filter(Boolean)
    .join('\n');
  return {
    ok: failed.length === 0,
    output,
  };
}

/**
 * Runs Oxlint and Prettier over the configured source files.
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

  let oxlintResult;
  let prettierResult;
  if (fix) {
    // Run lint autofixes before formatting so Prettier formats the final code.
    oxlintResult = await runOxlint(files, {fix, quiet});
    prettierResult = await runPrettier(files, {fix});
  } else {
    [oxlintResult, prettierResult] = await Promise.all([
      runOxlint(files, {fix, quiet}),
      runPrettier(files, {fix}),
    ]);
  }

  if (!oxlintResult.ok && oxlintResult.output) {
    console.log(oxlintResult.output);
  }
  if (!prettierResult.ok && prettierResult.output) {
    console.log(prettierResult.output);
  }

  if (oxlintResult.ok && prettierResult.ok) {
    if (!isCiBuild()) {
      log(green('SUCCESS: ') + 'No linter warnings or errors.');
    }
    return;
  }

  log(red('ERROR: ') + 'Lint or formatting check failed.');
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

  process.exitCode = 1;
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
