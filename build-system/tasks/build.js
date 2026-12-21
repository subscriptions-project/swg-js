/**
 * Copyright 2026 The Subscribe with Google Authors. All Rights Reserved.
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
const log = require('fancy-log');
const {BUILDS, createViteBuildConfig} = require('./vite-config');
const {cyan, green, red} = require('ansi-colors');
const {endBuildStep} = require('./helpers');
const {resolveConfig} = require('./compile-config');

/**
 * Resolves the list of targets to build from CLI flags (or all targets).
 * @return {!Array<string>}
 */
function getTargets() {
  if (!args.target) {
    return Object.keys(BUILDS);
  }
  return Array.isArray(args.target) ? args.target : [args.target];
}

/**
 * Expands targets into concrete `(target, format, spec)` build entries.
 * @return {!Array<{target: string, format: 'iife' | 'es', spec: !Object}>}
 */
function getBuildEntries() {
  const entries = [];
  for (const target of getTargets()) {
    const buildSpec = BUILDS[target];
    if (!buildSpec) {
      throw new Error(
        `Unknown build target "${target}". Expected one of: ${Object.keys(BUILDS).join(', ')}`
      );
    }
    entries.push({target, format: 'iife', spec: buildSpec});
    if (buildSpec.esm) {
      entries.push({target, format: 'es', spec: buildSpec.esm});
    }
  }
  return entries;
}

/**
 * Builds SwG bundles with Vite. Defaults to unminified development bundles
 * (`dist/*.max.js`); pass `--minified` for production minified bundles.
 *
 * @param {{watch?: boolean, minified?: boolean}=} options
 * @return {!Promise<!Array<!Object>|undefined>}
 */
async function build(options = {}) {
  const {build: viteBuild} = await import('vite');
  const watchMode = Boolean(options.watch || args.watch || args.w);
  const minified = Boolean(options.minified || args.minified);
  const entries = getBuildEntries();
  const config = resolveConfig();

  if (!watchMode) {
    await Promise.all(
      entries.map(async ({target, format, spec}) => {
        const startTime = Date.now();
        const viteConfig = await createViteBuildConfig({
          target,
          format,
          unminified: !minified,
          logLevel: 'warn',
          config,
        });
        await viteBuild(viteConfig);
        const output = minified ? spec.output() : spec.devOutput;
        endBuildStep('Compiled', output, startTime);
      })
    );
    return undefined;
  }

  const watchers = await Promise.all(
    entries.map(async ({target, format, spec}) => {
      const viteConfig = await createViteBuildConfig({
        target,
        format,
        unminified: !minified,
        watch: true,
        config,
      });
      const output = minified ? spec.output() : spec.devOutput;

      const watcher = await viteBuild(viteConfig);
      await new Promise((resolve, reject) => {
        let initialDone = false;
        watcher.on('event', (event) => {
          if (event.code === 'BUNDLE_END') {
            if (event.result) {
              event.result.close();
            }
            log('Compiled', cyan(output), green(`(${event.duration} ms)`));
            if (!initialDone) {
              initialDone = true;
              resolve();
            }
          } else if (event.code === 'ERROR') {
            log(red(`Error compiling ${output}:`), event.error);
            if (!initialDone) {
              initialDone = true;
              reject(event.error);
            }
          }
        });
      });
      return watcher;
    })
  );

  return watchers;
}

/**
 * Watches source files and rebuilds SwG bundles with Vite.
 * @return {!Promise<!Array<!Object>>}
 */
function watch() {
  return build({watch: true});
}

module.exports = {
  build,
  watch,
};

if (require.main === module) {
  build()
    .then((watchers) => {
      if (watchers) {
        const shutdown = async () => {
          await Promise.all(watchers.map((watcher) => watcher.close()));
          process.exit(0);
        };
        process.once('SIGINT', shutdown);
        process.once('SIGTERM', shutdown);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
