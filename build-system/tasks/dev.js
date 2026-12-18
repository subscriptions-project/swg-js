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

const {serve, stopServer} = require('./serve');
const {watch} = require('./build');

/**
 * Starts Vite watch builds for SwG bundles and the Vite dev server.
 * @return {!Promise<void>}
 */
async function dev() {
  const watchers = await watch();
  await serve();

  const shutdown = async () => {
    await Promise.all([
      stopServer(),
      ...watchers.map((watcher) => watcher.close()),
    ]);
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

module.exports = {
  dev,
};

if (require.main === module) {
  dev().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
