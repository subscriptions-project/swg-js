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

import {serve, stopServer} from './serve.js';
import assert from 'node:assert/strict';
import nodeTest from 'node:test';

nodeTest.describe('serve', () => {
  let baseUrl;

  nodeTest.before(async () => {
    const server = await serve({host: '127.0.0.1', port: 0, quiet: true});
    const {port} = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  nodeTest.after(async () => {
    await stopServer();
  });

  nodeTest.it(
    'serves static HTML demo pages under /demos/public/',
    async () => {
      const res = await fetch(`${baseUrl}/demos/public/index.html`);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /text\/html/i);
      const body = await res.text();
      assert.ok(body.includes('<title>Swgjs Demos</title>'));

      const dirRes = await fetch(`${baseUrl}/demos/public/`);
      assert.equal(dirRes.status, 200);
      assert.match(dirRes.headers.get('content-type') || '', /text\/html/i);
      assert.ok((await dirRes.text()).includes('<title>Swgjs Demos</title>'));
    }
  );

  nodeTest.it('serves static CSS with text/css content type', async () => {
    const res = await fetch(`${baseUrl}/demos/public/demos.css`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/css/i);
    const body = await res.text();
    assert.ok(body.includes('box-sizing: border-box;'));
    assert.ok(!body.includes('/@vite/client'));
  });

  nodeTest.it(
    'serves HTML directory listings when no index.html exists',
    async () => {
      const res = await fetch(`${baseUrl}/demos/`);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /text\/html/i);
      const body = await res.text();
      assert.ok(body.includes('Index of /demos/'));
      assert.ok(body.includes('href="/demos/public/"'));
    }
  );

  nodeTest.it(
    'keeps Express app routes for / and /examples/sample-pub/',
    async () => {
      const rootRes = await fetch(`${baseUrl}/`, {redirect: 'manual'});
      assert.equal(rootRes.status, 302);
      assert.equal(rootRes.headers.get('location'), '/examples/sample-pub/');

      const sampleRes = await fetch(`${baseUrl}/examples/sample-pub/`);
      assert.equal(sampleRes.status, 200);
      assert.match(sampleRes.headers.get('content-type') || '', /text\/html/i);
      assert.ok((await sampleRes.text()).includes('The Scenic'));
    }
  );
});
