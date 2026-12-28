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

import {
  ASSETS_BASE_URL,
  buildRelease,
  validateReleaseVersion,
} from './build-release.js';
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('build-release', () => {
  it('validates release version tags', () => {
    assert.doesNotThrow(() => validateReleaseVersion('1.0.175'));
    assert.doesNotThrow(() => validateReleaseVersion('1.0.175-rc.1'));

    for (const invalid of ['', '-1.0', '1.0..2', '1.0/175', '1.0 175']) {
      assert.throws(
        () => validateReleaseVersion(invalid),
        /Invalid --swgVersion/
      );
    }
  });

  it('builds qual and prod release artifacts with expected layout, config, sourcemaps, and trailing newlines', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swgjs-release-'));
    // Use a nested non-existent outDir to verify recursive directory creation
    // (matching `build/release` after `npm run clean`).
    const releaseOutDir = path.join(tmpDir, 'nested', 'release');
    try {
      const {qualDir, prodDir} = await buildRelease({
        version: '1.0.999',
        outDir: releaseOutDir,
      });

      const expectedQualFiles = [
        'publisher-qual.js',
        'publisher-qual.js.map',
        'publisher-qual.mjs',
        'publisher-qual.mjs.map',
        'swg-basic-qual.js',
        'swg-basic-qual.js.map',
        'swg-button-qual.css',
        'swg-gaa-qual.js',
        'swg-gaa-qual.js.map',
        'swg-mini-prompt-qual.css',
        'swg-qual.js',
        'swg-qual.js.map',
      ];
      assert.deepEqual(fs.readdirSync(qualDir).sort(), expectedQualFiles);

      const expectedProdEntries = [
        'i18n',
        'loader.svg',
        'publisher.js',
        'publisher.js.map',
        'publisher.mjs',
        'publisher.mjs.map',
        'swg-basic.js',
        'swg-basic.js.map',
        'swg-button.css',
        'swg-gaa.js',
        'swg-gaa.js.map',
        'swg-mini-prompt.css',
        'swg.js',
        'swg.js.map',
      ];
      assert.deepEqual(fs.readdirSync(prodDir).sort(), expectedProdEntries);

      const prodI18nSvgs = fs.readdirSync(path.join(prodDir, 'i18n'));
      assert.ok(prodI18nSvgs.length > 0);
      assert.ok(prodI18nSvgs.every((name) => name.endsWith('.svg')));

      // Every compiled output in both environments must end with a trailing newline.
      const compiledFiles = [
        ...expectedQualFiles.map((f) => path.join(qualDir, f)),
        ...expectedProdEntries
          .filter((f) => f !== 'i18n' && !f.endsWith('.svg'))
          .map((f) => path.join(prodDir, f)),
      ];
      for (const filePath of compiledFiles) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.ok(
          content.endsWith('\n'),
          `Expected trailing newline in ${path.relative(tmpDir, filePath)}`
        );
      }

      // Verify qual vs prod baked-in config and sourcemap sourceRoot.
      const qualSwg = fs.readFileSync(
        path.join(qualDir, 'swg-qual.js'),
        'utf8'
      );
      assert.match(qualSwg, /https:\/\/subscribe-qual\.sandbox\.google\.com/);
      assert.match(qualSwg, /1\.0\.999-qual/);
      assert.ok(qualSwg.includes(ASSETS_BASE_URL));
      assert.match(qualSwg, /\/\/# sourceMappingURL=swg-qual\.js\.map\n$/);

      const prodSwg = fs.readFileSync(path.join(prodDir, 'swg.js'), 'utf8');
      assert.match(prodSwg, /https:\/\/news\.google\.com/);
      assert.match(prodSwg, /1\.0\.999/);
      assert.ok(!prodSwg.includes('1.0.999-qual'));
      assert.match(prodSwg, /\/\/# sourceMappingURL=swg\.js\.map\n$/);

      const qualMap = JSON.parse(
        fs.readFileSync(path.join(qualDir, 'swg-qual.js.map'), 'utf8')
      );
      assert.equal(
        qualMap.sourceRoot,
        'https://raw.githubusercontent.com/subscriptions-project/swg-js/1.0.999-qual/'
      );
      assert.ok(qualMap.sources.includes('src/main.ts'));
      assert.ok(qualMap.sources.includes('src/constants.ts'));

      const prodMap = JSON.parse(
        fs.readFileSync(path.join(prodDir, 'swg.js.map'), 'utf8')
      );
      assert.equal(
        prodMap.sourceRoot,
        'https://raw.githubusercontent.com/subscriptions-project/swg-js/1.0.999/'
      );
      assert.ok(prodMap.sources.includes('src/main.ts'));
      assert.ok(prodMap.sources.includes('src/constants.ts'));

      // Every emitted sourcemap across both environments must use repo-relative
      // source paths (no leading `../` or absolute paths).
      const mapFiles = [
        ...expectedQualFiles
          .filter((f) => f.endsWith('.map'))
          .map((f) => path.join(qualDir, f)),
        ...expectedProdEntries
          .filter((f) => f.endsWith('.map'))
          .map((f) => path.join(prodDir, f)),
      ];
      for (const mapPath of mapFiles) {
        const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
        assert.ok(
          map.sources.length > 0,
          `Expected non-empty sources in ${path.relative(tmpDir, mapPath)}`
        );
        for (const source of map.sources) {
          assert.ok(
            !source.startsWith('../') && !path.isAbsolute(source),
            `Expected repo-relative source path in ${path.relative(tmpDir, mapPath)}, got "${source}"`
          );
        }
      }
    } finally {
      fs.rmSync(tmpDir, {recursive: true, force: true});
    }
  });
});
