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
const nodeTest = require('node:test');
const path = require('node:path');
const {
  cookieParserMiddleware,
  parseCookies,
  renderHtmlFile,
  renderTemplate,
} = require('./server-utils');

nodeTest.describe('server-utils', () => {
  nodeTest.describe('renderTemplate', () => {
    nodeTest.it('interpolates values, dotted paths, and escapes HTML', () => {
      const out = renderTemplate(
        '<h1><% article.title %></h1><p><% missing %>|<% count %>|<% flag %></p>',
        {
          article: {title: `<script>"A & 'B'"</script>`},
          count: 0,
          flag: false,
        }
      );
      assert.equal(
        out,
        '<h1>&lt;script&gt;&quot;A &amp; &#39;B&#39;&quot;&lt;/script&gt;</h1><p>|0|false</p>'
      );
    });

    nodeTest.it(
      'renders nested sections, arrays, parent-scope lookup, and null-prototype frames',
      () => {
        const user = Object.create(null);
        user.id = 'metered@gmail.com';
        user.metering = Object.assign(Object.create(null), {quotaLeft: 2});

        const out = renderTemplate(
          '<%#users%>[<% id %>:<%#metering%><% quotaLeft %><%/metering%>?<% testParams %>]<%/users%><%^empty%>!empty<%/empty%>',
          {
            users: [user, {id: 'sub@gmail.com'}],
            testParams: 'test=1',
            empty: [],
          }
        );
        assert.equal(
          out,
          '[metered@gmail.com:2?test=1][sub@gmail.com:?test=1]!empty'
        );
      }
    );

    nodeTest.it('throws on mismatched or unclosed section tags', () => {
      assert.throws(
        () => renderTemplate('<%#a%>hi<%/b%>', {}),
        /Unexpected closing template tag/
      );
      assert.throws(
        () => renderTemplate('<%#a%>hi', {}),
        /Unclosed template section/
      );
    });

    nodeTest.it(
      'renderHtmlFile renders real sample-pub list view',
      async () => {
        const viewPath = path.resolve(
          __dirname,
          '../../examples/sample-pub/views/list.html'
        );
        const html = await new Promise((resolve, reject) => {
          renderHtmlFile(
            viewPath,
            {
              articles: [
                {
                  id: 1,
                  title: 'Hiking Spots',
                  author: 'Jane',
                  date: 'Sep 24',
                  hero: 'hero/1.jpeg',
                },
              ],
              testParams: 'test=1',
            },
            (err, rendered) => (err ? reject(err) : resolve(rendered))
          );
        });
        assert.ok(html.includes('href="./1?test=1"'));
        assert.ok(html.includes('<h3>Hiking Spots</h3>'));
        assert.ok(!html.includes('<%'));
      }
    );
  });

  nodeTest.describe('parseCookies', () => {
    nodeTest.it(
      'parses multiple, quoted, base64, and URL-encoded cookies',
      () => {
        const cookies = parseCookies(
          'script=local_min; SCENIC_AUTH=ZW5jcnlwdGVk%3D%3D; quoted="a=b"; script=ignored'
        );
        assert.equal(cookies.script, 'local_min');
        assert.equal(cookies.SCENIC_AUTH, 'ZW5jcnlwdGVk==');
        assert.equal(cookies.quoted, 'a=b');
      }
    );

    nodeTest.it('handles missing or malformed cookies gracefully', () => {
      assert.deepEqual(Object.keys(parseCookies(undefined)), []);
      const cookies = parseCookies('noequals; bad=%E0%A4%A');
      assert.equal(cookies.bad, '%E0%A4%A');
    });

    nodeTest.it('cookieParserMiddleware populates req.cookies', () => {
      const req = {headers: {cookie: 'test-auth-header=1'}};
      let calledNext = false;
      cookieParserMiddleware(req, {}, () => {
        calledNext = true;
      });
      assert.equal(calledNext, true);
      assert.equal(req.cookies['test-auth-header'], '1');
    });
  });
});
