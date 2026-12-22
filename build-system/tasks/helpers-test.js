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
const config = require('../config');
const fs = require('node:fs');
const nodeTest = require('node:test');
const os = require('node:os');
const path = require('node:path');
const {
  blue,
  cyan,
  expandGlobs,
  green,
  log,
  parseCliArgs,
  red,
  yellow,
} = require('./helpers');

nodeTest.describe('helpers', () => {
  nodeTest.it(
    'expandGlobs expands positive and negated patterns into sorted files',
    (t) => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swg-globs-'));
      t.after(() => fs.rmSync(tmpDir, {recursive: true, force: true}));

      fs.mkdirSync(path.join(tmpDir, 'src', 'sub'), {recursive: true});
      fs.mkdirSync(path.join(tmpDir, 'dist'), {recursive: true});
      fs.writeFileSync(path.join(tmpDir, 'src', 'b.js'), '');
      fs.writeFileSync(path.join(tmpDir, 'src', 'a.ts'), '');
      fs.writeFileSync(path.join(tmpDir, 'src', 'sub', 'c.extern.js'), '');
      fs.writeFileSync(path.join(tmpDir, 'dist', 'bundle.js'), '');

      const files = expandGlobs(
        ['**/*.{js,ts}', '!**/*.extern.js', '!dist/**/*.*'],
        tmpDir
      );
      assert.deepEqual(files, ['src/a.ts', 'src/b.js']);
    }
  );

  nodeTest.it('expandGlobs matches repository config globs', () => {
    const lintFiles = expandGlobs(config.lintGlobs);
    assert.ok(lintFiles.includes('src/main.ts'));
    assert.ok(lintFiles.includes('build-system/tasks/helpers.js'));
    assert.ok(!lintFiles.some((file) => file.startsWith('node_modules/')));
    assert.ok(!lintFiles.some((file) => file.startsWith('dist/')));

    const jsonFiles = expandGlobs(config.jsonGlobs);
    assert.ok(jsonFiles.includes('package.json'));
    assert.ok(!jsonFiles.some((file) => file.startsWith('node_modules/')));
  });

  nodeTest.it('style helpers format text without throwing', () => {
    for (const fn of [blue, cyan, green, red, yellow]) {
      const styled = fn('hello');
      assert.ok(styled.includes('hello'));
    }
  });

  nodeTest.it('log prefixes output with an [HH:MM:SS] timestamp', (t) => {
    const calls = [];
    const origLog = console.log;
    console.log = (...args) => calls.push(args);
    t.after(() => {
      console.log = origLog;
    });

    log('Compiled', 'test.js');
    assert.equal(calls.length, 1);
    assert.match(calls[0][0], /^\[.*\d{2}:\d{2}:\d{2}.*\]$/);
    assert.equal(calls[0][1], 'Compiled');
    assert.equal(calls[0][2], 'test.js');
  });

  nodeTest.it(
    'parseCliArgs parses boolean, value, repeated, and post-divider flags',
    () => {
      const parsed = parseCliArgs([
        '--minified',
        '--target=basic',
        '--target',
        'classic',
        '-w',
        '--',
        '--swgVersion=1.2.3',
        '--files=src/a.ts,src/b.ts',
      ]);
      assert.equal(parsed.minified, true);
      assert.deepEqual(parsed.target, ['basic', 'classic']);
      assert.equal(parsed.w, true);
      assert.equal(parsed.swgVersion, '1.2.3');
      assert.equal(parsed.files, 'src/a.ts,src/b.ts');
    }
  );
});
