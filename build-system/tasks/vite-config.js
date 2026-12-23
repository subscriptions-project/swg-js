/**
 * Copyright 2022 The Subscribe with Google Authors. All Rights Reserved.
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

import {resolveConfig} from './compile-config.js';
import {visualizer} from 'rollup-plugin-visualizer';
import args from './args.js';
import fs from 'node:fs';
import path from 'node:path';
import replace from '@rollup/plugin-replace';

export const BUILDS = {
  basic: {
    devOutput: 'basic-subscriptions.max.js',
    output: 'basic-subscriptions.js',
    input: './src/basic-main.ts',
  },
  classic: {
    devOutput: 'subscriptions.max.js',
    output: 'subscriptions.js',
    input: './src/main.ts',
  },
  gaa: {
    devOutput: 'subscriptions-gaa.max.js',
    output: 'subscriptions-gaa.js',
    input: './src/gaa-main.ts',
  },
  publisher: {
    devOutput: 'publisher.max.js',
    output: 'publisher.js',
    input: './src/publisher-main.ts',
  },
  publisherEsm: {
    devOutput: 'publisher.max.mjs',
    output: 'publisher.mjs',
    input: './src/publisher-esm-main.ts',
    format: 'es',
  },
};

/**
 * Creates a Vite configuration for building a single SwG target bundle.
 *
 * @param {{
 *   target?: string,
 *   unminified?: boolean,
 *   watch?: boolean,
 *   config?: !Object<string, string>,
 *   outputName?: string,
 *   outDir?: string,
 *   logLevel?: string,
 * }=} options
 * @return {!Object}
 */
export function createViteBuildConfig(options = {}) {
  const target = options.target || 'classic';
  const buildSpec = BUILDS[target];
  if (!buildSpec) {
    throw new Error(
      `Unknown build target "${target}". Expected one of: ${Object.keys(BUILDS).join(', ')}`
    );
  }

  const unminified = Boolean(options.unminified);
  const config = options.config || resolveConfig();

  const replacementValues = Object.entries(config).reduce(
    (obj, [key, value]) => {
      obj[key] = `const ${key} = '${value}' ??`;
      return obj;
    },
    {}
  );

  const plugins = [
    replace({
      delimiters: ['const ', ' = '],
      include: ['./src/constants.ts'],
      preventAssignment: false,
      values: replacementValues,
    }),
  ];

  if (!unminified) {
    // Point sourcemaps to a Swgjs release on GitHub and ensure emitted
    // bundles end with a trailing newline (Rolldown omits one after
    // `//# sourceMappingURL=`).
    plugins.push({
      name: 'finalize-minified-output',
      apply: 'build',
      writeBundle(outputConfig, bundle) {
        const outputDir = outputConfig.dir || '';
        for (const filename of Object.keys(bundle)) {
          const filePath = path.join(outputDir, filename);
          if (filename.endsWith('.map')) {
            const sourcemap = JSON.parse(fs.readFileSync(filePath, 'utf8'));

            // Point to a Swgjs release on GitHub.
            sourcemap.sourceRoot = `https://raw.githubusercontent.com/subscriptions-project/swg-js/${config.INTERNAL_RUNTIME_VERSION}/`;

            // Normalize source paths relative to the repo root regardless of outDir depth.
            const repoRoot = process.cwd();
            sourcemap.sources = sourcemap.sources.map((source) => {
              if (
                !source ||
                source.startsWith('\0') ||
                /^[a-z]+:\/\//i.test(source)
              ) {
                return source;
              }
              return path
                .relative(repoRoot, path.resolve(outputDir, source))
                .replace(/\\/g, '/');
            });

            fs.writeFileSync(filePath, JSON.stringify(sourcemap) + '\n');
          } else if (filename.endsWith('.js') || filename.endsWith('.mjs')) {
            const content = fs.readFileSync(filePath, 'utf8');
            if (!content.endsWith('\n')) {
              fs.writeFileSync(filePath, content + '\n');
            }
          }
        }
      },
    });
  }

  if (args.visualize) {
    // Visualize bundle to see which modules are taking up space.
    plugins.push(
      visualizer({
        filename: './build/rollup-visualization.html',
      })
    );
  }

  const isEsm = buildSpec.format === 'es';
  const outputName =
    options.outputName || (unminified ? buildSpec.devOutput : buildSpec.output);
  const output = isEsm
    ? {
        format: 'es',
        entryFileNames: outputName,
      }
    : {
        format: 'iife',
        entryFileNames: outputName,
        // Wrap generated code in outer function to avoid leaking into global scope.
        // b/293444391.
        banner: '(() => { ',
        footer: '\n})();',
      };

  const buildConfig = {
    emptyOutDir: false,
    target: 'ios12',
    sourcemap: true,
    minify: unminified ? false : 'terser',
    rolldownOptions: {
      input: buildSpec.input,
      preserveEntrySignatures: isEsm ? 'allow-extension' : undefined,
      output,
    },
  };

  if (options.outDir) {
    buildConfig.outDir = options.outDir;
  }

  if (!unminified) {
    buildConfig.terserOptions = {
      // eslint-disable-next-line google-camelcase/google-camelcase
      mangle: {properties: {keep_quoted: true, regex: '_$'}},

      // Disables converting computed properties ({['hello']: 5}) into regular prop ({ hello: 5}).
      // This was an assumption baked into closure.
      compress: {
        // eslint-disable-next-line google-camelcase/google-camelcase
        computed_props: false,

        // Settled on this count by incrementing number until there was no more
        // effect on minification quality.
        passes: 3,
      },
    };
  }

  if (options.watch) {
    buildConfig.watch = {};
  }

  return {
    configFile: false,
    clearScreen: false,
    logLevel: options.logLevel || (options.watch ? 'warn' : 'info'),
    plugins,
    build: buildConfig,
  };
}
