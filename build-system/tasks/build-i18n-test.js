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
const {buildI18nStrings, parseXlb} = require('./build-i18n');

nodeTest.describe('build-i18n', () => {
  nodeTest.it('parses XLB XML, strips comments, and decodes entities', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<localizationbundle locale="en-US">
  <!-- <msg name="IGNORED">commented out</msg> -->
  <msg id="1" name="GREETING" desc="d">Hello &apos;world&apos; &quot;hi&quot; &#39;x&#39; &amp; &lt;b&gt;ok&lt;/b&gt;</msg>
  <msg name='MULTILINE'>Line 1
Line 2</msg>
  <msg name="INLINE"><b>bold</b></msg>
</localizationbundle>`;

    const result = parseXlb(xml);
    assert.equal(result.locale, 'en');
    assert.deepEqual(result.messages, {
      GREETING: "Hello 'world' \"hi\" 'x' &amp; &lt;b&gt;ok&lt;/b&gt;",
      MULTILINE: 'Line 1\nLine 2',
      INLINE: '<b>bold</b>',
    });
  });

  nodeTest.it(
    'throws if localizationbundle locale attribute is missing',
    () => {
      assert.throws(
        () => parseXlb('<localizationbundle></localizationbundle>'),
        /Missing <localizationbundle locale="\.\.\."> attribute\./
      );
    }
  );

  nodeTest.it(
    'compiles XLB files, maps en-US to en, and deduplicates regional English',
    async (t) => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swg-i18n-'));
      t.after(() => fs.rmSync(tmpDir, {recursive: true, force: true}));

      fs.writeFileSync(
        path.join(tmpDir, 'en-US.xlb'),
        `<localizationbundle locale="en-US">
          <msg name="COLOR">Favorite color</msg>
          <msg name="SAME">Hello</msg>
        </localizationbundle>`
      );
      fs.writeFileSync(
        path.join(tmpDir, 'en-GB.xlb'),
        `<localizationbundle locale="en-GB">
          <msg name="COLOR">Favourite colour</msg>
          <msg name="SAME">Hello</msg>
        </localizationbundle>`
      );
      fs.writeFileSync(
        path.join(tmpDir, 'fr.xlb'),
        `<localizationbundle locale="fr">
          <msg name="COLOR">Couleur préférée</msg>
          <msg name="SAME">Bonjour</msg>
        </localizationbundle>`
      );

      const outputFile = path.join(tmpDir, 'strings.ts');
      await buildI18nStrings({xlbDir: tmpDir, outputFile});

      const out = fs.readFileSync(outputFile, 'utf8');
      assert.ok(out.includes('export const COLOR = {'));
      assert.ok(out.includes('"en": "Favorite color"'));
      assert.ok(out.includes('"en-gb": "Favourite colour"'));
      assert.ok(out.includes('"fr": "Couleur préférée"'));
      assert.ok(out.includes('export const SAME = {'));
      // en-GB matches en for SAME and should be deduplicated.
      const sameBlock = out.slice(out.indexOf('export const SAME = {'));
      assert.ok(!sameBlock.includes('"en-gb"'));
      assert.ok(sameBlock.includes('"en": "Hello"'));
      assert.ok(sameBlock.includes('"fr": "Bonjour"'));
    }
  );

  nodeTest.it('throws when en-US translation is missing', async (t) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swg-i18n-missing-'));
    t.after(() => fs.rmSync(tmpDir, {recursive: true, force: true}));

    fs.writeFileSync(
      path.join(tmpDir, 'fr.xlb'),
      '<localizationbundle locale="fr"><msg name="ONLY_FR">Bonjour</msg></localizationbundle>'
    );

    await assert.rejects(
      () =>
        buildI18nStrings({
          xlbDir: tmpDir,
          outputFile: path.join(tmpDir, 'strings.ts'),
        }),
      /Missing 'en' \(locale="en-US"\) translation for: ONLY_FR/
    );
  });
});
