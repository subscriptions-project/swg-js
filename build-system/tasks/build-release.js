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

import {createViteBuildConfig} from './vite-config.js';
import {endBuildStep, log} from './helpers.js';
import {jsifyCssAsync} from './jsify-css.js';
import {resolveConfig} from './compile-config.js';
import {build as viteBuild} from 'vite';
import args from './args.js';
import fs from 'node:fs';
import path from 'node:path';

export const ASSETS_BASE_URL = 'https://news.google.com/swg/js/v1';

/**
 * Release environments compiled for each Swgjs release tag.
 */
export const RELEASE_ENVIRONMENTS = {
  qual: {
    suffix: '-qual',
    frontend: 'https://subscribe-qual.sandbox.google.com',
    payEnvironment: 'SANDBOX',
    playEnvironment: 'STAGING',
    includeSvgs: false,
  },
  prod: {
    suffix: '',
    frontend: 'https://news.google.com',
    payEnvironment: 'PRODUCTION',
    playEnvironment: 'PROD',
    includeSvgs: true,
  },
};

const VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Validates that a release version string is safe for filenames and URLs.
 * @param {string} version
 */
export function validateReleaseVersion(version) {
  if (!version || !VERSION_PATTERN.test(version) || version.includes('..')) {
    throw new Error(
      `Invalid --swgVersion "${version}". Expected a version tag like "1.0.175".`
    );
  }
}

/**
 * Builds and stages all release bundles and assets for a single environment
 * (`qual` or `prod`) into `<outDir>/<envName>`.
 *
 * @param {{
 *   envName: 'qual' | 'prod',
 *   version: string,
 *   outDir: string,
 * }} options
 * @return {!Promise<string>} Path to the staged environment directory.
 */
export async function buildReleaseEnvironment({envName, version, outDir}) {
  validateReleaseVersion(version);
  const envSpec = RELEASE_ENVIRONMENTS[envName];
  if (!envSpec) {
    throw new Error(
      `Unknown release environment "${envName}". Expected one of: ${Object.keys(RELEASE_ENVIRONMENTS).join(', ')}`
    );
  }

  const {suffix, frontend, payEnvironment, playEnvironment, includeSvgs} =
    envSpec;
  const swgVersion = `${version}${suffix}`;
  const envOutDir = path.join(outDir, envName);

  fs.rmSync(envOutDir, {recursive: true, force: true});
  fs.mkdirSync(envOutDir, {recursive: true});

  log(`Building ${envName} release (${swgVersion}) into ${envOutDir}...`);

  const config = resolveConfig({
    swgVersion,
    frontend,
    assets: ASSETS_BASE_URL,
    frontendCache: 'nocache',
    payEnvironment,
    playEnvironment,
  });

  const targets = [
    {target: 'basic', outputName: `swg-basic${suffix}.js`},
    {target: 'classic', outputName: `swg${suffix}.js`},
    {target: 'gaa', outputName: `swg-gaa${suffix}.js`},
    {target: 'publisher', outputName: `publisher${suffix}.js`},
    {target: 'publisherEsm', outputName: `publisher${suffix}.mjs`},
  ];

  await Promise.all(
    targets.map(async ({target, outputName}) => {
      const startTime = Date.now();
      const viteConfig = createViteBuildConfig({
        target,
        unminified: false,
        logLevel: 'warn',
        config,
        outputName,
        outDir: envOutDir,
      });
      await viteBuild(viteConfig);
      endBuildStep('Compiled', `${envName}/${outputName}`, startTime);
    })
  );

  // Compile CSS assets with environment suffix.
  const cssAssets = [
    {src: 'assets/swg-button.css', dest: `swg-button${suffix}.css`},
    {src: 'assets/swg-mini-prompt.css', dest: `swg-mini-prompt${suffix}.css`},
  ];
  await Promise.all(
    cssAssets.map(async ({src, dest}) => {
      const startTime = Date.now();
      const css = await jsifyCssAsync(src, {sourceMap: false});
      fs.writeFileSync(path.join(envOutDir, dest), css);
      endBuildStep('Compiled CSS', `${envName}/${dest}`, startTime);
    })
  );

  // Stage SVG assets for prod only (matches release layout).
  if (includeSvgs) {
    fs.cpSync('assets/loader.svg', path.join(envOutDir, 'loader.svg'), {
      force: true,
    });
    fs.cpSync('assets/i18n', path.join(envOutDir, 'i18n'), {
      recursive: true,
      force: true,
    });
  }

  return envOutDir;
}

/**
 * Builds both `qual` and `prod` release directories for a given version tag.
 *
 * @param {{
 *   version?: string,
 *   outDir?: string,
 * }=} options
 * @return {!Promise<{qualDir: string, prodDir: string}>}
 */
export async function buildRelease(options = {}) {
  const version = String(options.version || args.swgVersion || '');
  const outDir = String(options.outDir || args.outDir || 'build/release');

  validateReleaseVersion(version);

  const qualDir = await buildReleaseEnvironment({
    envName: 'qual',
    version,
    outDir,
  });
  const prodDir = await buildReleaseEnvironment({
    envName: 'prod',
    version,
    outDir,
  });

  return {qualDir, prodDir};
}

if (import.meta.main) {
  buildRelease().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
