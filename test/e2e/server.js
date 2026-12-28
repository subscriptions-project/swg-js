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

import express from 'express';
import path from 'node:path';

// Default to minified local bundles built by Vite (`dist/*.js`) before loading
// server-app, which reads SERVE_JS_TARGET at module import time.
process.env.SERVE_JS_TARGET = process.env.SERVE_JS_TARGET || 'local_min';

const {default: app} = await import('../../build-system/server/server-app.js');

const server = express();
server.use(app);
server.use(express.static(path.resolve(import.meta.dirname, '../..')));

const host = process.env.SERVE_HOST || 'localhost';
const port = Number(process.env.SERVE_PORT || 8000);
server.listen(port, host);
