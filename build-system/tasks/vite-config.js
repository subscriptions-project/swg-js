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
'use strict';

const args = require('./args');
const fs = require('node:fs');
const path = require('node:path');
const {resolveConfig} = require('./compile-config');

const BUILDS = {
  basic: {
    devOutput: 'basic-subscriptions.max.js',
    output: () => args.minifiedBasicName || 'basic-subscriptions.js',
    input: './src/basic-main.ts',
  },
  classic: {
    devOutput: 'subscriptions.max.js',
    output: () => args.minifiedName || 'subscriptions.js',
    input: './src/main.ts',
  },
  gaa: {
    devOutput: 'subscriptions-gaa.max.js',
    output: () => args.minifiedGaaName || 'subscriptions-gaa.js',
    input: './src/gaa-main.ts',
  },
  publisher: {
    devOutput: 'publisher.max.js',
    output: () => args.minifiedPublisherName || 'publisher.js',
    input: './src/publisher-main.ts',
    esm: true,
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
 * }=} options
 * @return {!Promise<!Object>}
 */
async function createViteBuildConfig(options = {}) {
  const [{default: commonjs}, {default: replace}, {visualizer}] =
    await Promise.all([
      import('@rollup/plugin-commonjs'),
      import('@rollup/plugin-replace'),
      import('rollup-plugin-visualizer'),
    ]);

  const target = options.target || args.target || 'classic';
  const buildSpec = BUILDS[target];
  if (!buildSpec) {
    throw new Error(
      `Unknown build target "${target}". Expected one of: ${Object.keys(BUILDS).join(', ')}`
    );
  }

  const unminified =
    options.unminified !== undefined
      ? options.unminified
      : Boolean(args.unminified);
  const config = options.config || resolveConfig();

  const replacementValues = Object.entries(config).reduce(
    (obj, [key, value]) => {
      obj[key] = `const ${key} = '${value}' ??`;
      return obj;
    },
    {}
  );

  const plugins = [
    commonjs({
      transformMixedEsModules: true,
    }),
    replace({
      delimiters: ['const ', ' = '],
      include: ['./src/constants.ts'],
      preventAssignment: false,
      values: replacementValues,
    }),
    // Wrap generated code in outer function to avoid leaking into global scope.
    // b/293444391.
    {
      name: 'add-outer-iife',
      apply: 'build',
      generateBundle(bundleOptions, bundle) {
        if (bundleOptions.format !== 'iife') {
          return;
        }
        const chunks = Object.values(bundle).filter(
          (entry) => entry.type === 'chunk' && entry.code
        );
        for (const chunk of chunks) {
          chunk.code = `(() => { ${chunk.code} })();\n`;
        }
      },
    },
  ];

  const emitEsm = Boolean(buildSpec.esm && !unminified);
  if (emitEsm) {
    plugins.push(
      replace({
        delimiters: ['', ''],
        include: ['./src/constants.ts'],
        preventAssignment: false,
        values: {
          'export const IS_ESM_BUILD = false;':
            'export const IS_ESM_BUILD = __IS_ESM_BUILD__;',
        },
      })
    );
  }

  if (!unminified) {
    // Point sourcemaps to a Swgjs release on GitHub.
    plugins.push({
      name: 'fix-sourcemaps',
      apply: 'build',
      writeBundle(outputConfig, bundle) {
        const outputDir = outputConfig.dir || '';
        const filenames = Object.keys(bundle).filter((filename) =>
          filename.endsWith('.map')
        );
        for (const filename of filenames) {
          const filePath = path.join(outputDir, filename);
          const sourcemap = JSON.parse(fs.readFileSync(filePath, 'utf8'));

          // Point to a Swgjs release on GitHub.
          sourcemap.sourceRoot = `https://raw.githubusercontent.com/subscriptions-project/swg-js/${config.INTERNAL_RUNTIME_VERSION}/`;

          // Fix relative paths.
          sourcemap.sources = sourcemap.sources.map((source) =>
            source.replace(/^\.\.\/src\//, 'src/')
          );

          fs.writeFileSync(filePath, JSON.stringify(sourcemap) + '\n');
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

  const createEsmOutputPlugin = (isEsm) => {
    const replacePlugin = replace({
      delimiters: ['', ''],
      preventAssignment: false,
      values: {__IS_ESM_BUILD__: String(isEsm)},
    });
    return {
      name: 'replace-esm-flag',
      renderChunk: replacePlugin.renderChunk,
    };
  };

  const outputName = unminified ? buildSpec.devOutput : buildSpec.output();
  const outputs = [
    {
      format: 'iife',
      entryFileNames: outputName,
      plugins: emitEsm ? [createEsmOutputPlugin(false)] : [],
    },
  ];
  if (emitEsm) {
    outputs.push({
      format: 'es',
      entryFileNames: outputName.replace(/\.js$/, '.mjs'),
      plugins: [createEsmOutputPlugin(true)],
    });
  }

  const buildConfig = {
    emptyOutDir: false,
    target: 'ios12',
    sourcemap: true,
    minify: unminified ? false : 'terser',
    rollupOptions: {
      input: buildSpec.input,
      preserveEntrySignatures: emitEsm ? 'allow-extension' : undefined,
      output: outputs,
    },
  };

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

module.exports = {
  BUILDS,
  createViteBuildConfig,
};
