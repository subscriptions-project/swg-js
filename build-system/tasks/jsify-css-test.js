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

const assert = require('node:assert/strict');
const fs = require('node:fs');
const nodeTest = require('node:test');
const os = require('node:os');
const path = require('node:path');
const {assets} = require('./assets');
const {jsifyCssAsync} = require('./jsify-css');

nodeTest.describe('jsify-css', () => {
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
        css.includes('.swg-button,.swg-button-dark,.swg-button-light{')
      );
      assert.ok(css.includes('data:image/svg+xml;charset=UTF-8,'));
      // convertValues stays disabled so 0px values are preserved.
      assert.ok(css.includes('box-shadow:0px 1px 2px'));
    }
  );

  nodeTest.it(
    'preserves iOS 12 compatibility and appends sourceURL by default',
    async () => {
      const css = await jsifyCssAsync('assets/swg-mini-prompt.css');

      assert.ok(
        css.endsWith('\n/*# sourceURL=/assets/swg-mini-prompt.css*/' + os.EOL)
      );
      assert.ok(!css.includes('Copyright'));
      // zindex optimization stays off.
      assert.ok(css.includes('z-index:1111'));
      // Logical margin shorthands require iOS 14.5+; keep margin:0 fallback,
      // -webkit- prefixes, and individual longhands for iOS 12.
      assert.ok(css.includes('margin:0;'));
      assert.ok(css.includes('-webkit-margin-before:0.67em'));
      assert.ok(css.includes('margin-block-start:0.67em'));
      assert.ok(css.includes('margin-inline-start:0px'));
      assert.ok(!css.includes('margin-block:'));
      assert.ok(!css.includes('margin-inline:'));
    }
  );

  nodeTest.it('inlines @import rules via postcss-import', async (t) => {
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
      '.part{padding:0px;-webkit-margin-before:1px;margin-block-start:1px}.main{color:#fff}' +
        os.EOL
    );
  });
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
      assert.ok(!miniPromptCss.includes('margin-block:'));
    }
  );
});
