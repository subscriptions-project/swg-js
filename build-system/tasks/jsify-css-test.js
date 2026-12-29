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

import {assets} from './assets.js';
import {getBaselineCssTargets, jsifyCssAsync} from './jsify-css.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodeTest from 'node:test';
import os from 'node:os';
import path from 'node:path';

nodeTest.describe('jsify-css', () => {
  nodeTest.it(
    'resolves Baseline Widely Available targets from Vite',
    async () => {
      const targets = await getBaselineCssTargets();
      assert.ok(targets.chrome > 0);
      assert.ok(targets.firefox > 0);
      assert.ok(targets.safari > 0);
      assert.ok(targets.ios_saf > 0);
    }
  );

  nodeTest.it(
    'minifies swg-button.css without sourceURL when disabled',
    async () => {
      const css = await jsifyCssAsync('assets/swg-button.css', {
        sourceMap: false,
      });

      assert.ok(css.endsWith(os.EOL));
      assert.ok(!css.includes('Copyright'));
      assert.ok(!css.includes('sourceURL'));
      assert.ok(
        css.includes('.swg-button,.swg-button-light,.swg-button-dark{')
      );
      assert.ok(css.includes('data:image/svg+xml;charset=UTF-8,'));
      assert.ok(css.includes('box-shadow:0 1px 2px'));
    }
  );

  nodeTest.it(
    'targets Baseline Widely Available and appends sourceURL by default',
    async () => {
      const css = await jsifyCssAsync('assets/swg-mini-prompt.css');

      assert.ok(
        css.endsWith('\n/*# sourceURL=/assets/swg-mini-prompt.css*/' + os.EOL)
      );
      assert.ok(!css.includes('Copyright'));
      // z-index values stay intact.
      assert.ok(css.includes('z-index:1111'));
      // Baseline Widely Available supports logical margin properties and range
      // media queries natively without expanding to physical fallbacks.
      assert.ok(css.includes('margin:0;'));
      assert.ok(css.includes('margin-block:.67em'));
      assert.ok(css.includes('margin-inline:0'));
    }
  );

  nodeTest.it(
    'inlines @import rules and minifies CSS for Baseline Widely Available',
    async (t) => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swg-jsify-css-'));
      t.after(() => fs.rmSync(tmpDir, {recursive: true, force: true}));

      fs.writeFileSync(
        path.join(tmpDir, 'part.css'),
        '.part { padding: 0px; margin-block-start: 1px; }\n'
      );
      const entryFile = path.join(tmpDir, 'main.css');
      fs.writeFileSync(
        entryFile,
        '@import "./part.css";\n.main { color: #ffffff; }\n'
      );

      const css = await jsifyCssAsync(entryFile, {sourceMap: false});
      assert.equal(
        css,
        '.part{margin-block-start:1px;padding:0}.main{color:#fff}' + os.EOL
      );
    }
  );
});

nodeTest.describe('assets task', () => {
  nodeTest.it(
    'compiles CSS assets and copies SVGs into the output directory',
    async (t) => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swg-assets-'));
      t.after(() => fs.rmSync(tmpDir, {recursive: true, force: true}));
      const outDir = path.join(tmpDir, 'dist');

      await assets({outDir});

      for (const file of [
        'swg-button.css',
        'swg-mini-prompt.css',
        'loader.svg',
        path.join('i18n', 'b-en-lt.svg'),
      ]) {
        const filePath = path.join(outDir, file);
        assert.ok(fs.existsSync(filePath), `Expected ${file} to exist`);
        assert.ok(
          fs.statSync(filePath).size > 0,
          `Expected ${file} to be non-empty`
        );
      }

      const buttonCss = fs.readFileSync(
        path.join(outDir, 'swg-button.css'),
        'utf8'
      );
      const miniPromptCss = fs.readFileSync(
        path.join(outDir, 'swg-mini-prompt.css'),
        'utf8'
      );
      assert.ok(!buttonCss.includes('sourceURL'));
      assert.ok(!miniPromptCss.includes('sourceURL'));
      assert.ok(miniPromptCss.includes('margin-block:.67em'));
    }
  );
});
