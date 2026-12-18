/**
 * Copyright 2018 The Subscribe with Google Authors. All Rights Reserved.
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

const args = require('./args');
const fs = require('node:fs');
const log = require('fancy-log');
const path = require('node:path');
const {cyan, green, red} = require('ansi-colors');
const {EventEmitter} = require('node:events');

const rootDir = path.resolve(__dirname, '../..');
const host = args.host || process.env.SERVE_HOST || 'localhost';
const port = Number(
  args.port || process.env.SERVE_PORT || process.env.PORT || 8000
);
const quiet = args.quiet != undefined || process.env.SERVE_QUIET === 'true';
const publicationId =
  args.publicationId || process.env.SERVE_PUBID || 'scenic-2017.appspot.com';

let activeServer = null;

/**
 * Simple HTML directory listing middleware for browsing `/examples`, `/demos`, etc.
 * @param {string} baseDir
 * @return {function(!Object, !Object, function())}
 */
function directoryListingMiddleware(baseDir) {
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    let urlPath;
    try {
      urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      next();
      return;
    }
    const fullPath = path.resolve(baseDir, '.' + urlPath);
    if (fullPath !== baseDir && !fullPath.startsWith(baseDir + path.sep)) {
      next();
      return;
    }
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      next();
      return;
    }
    if (!stat.isDirectory()) {
      next();
      return;
    }
    const indexPath = path.join(fullPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      next();
      return;
    }
    const entries = fs
      .readdirSync(fullPath, {withFileTypes: true})
      .filter((entry) => !entry.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name));
    const baseHref = urlPath.endsWith('/') ? urlPath : urlPath + '/';
    const escapeHtml = (str) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const items = entries
      .map((entry) => {
        const suffix = entry.isDirectory() ? '/' : '';
        const name = entry.name + suffix;
        return `<li><a href="${encodeURI(baseHref + name)}">${escapeHtml(name)}</a></li>`;
      })
      .join('\n');
    const safeTitle = escapeHtml(urlPath);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(
      `<!doctype html><html><head><meta charset="utf-8"><title>Index of ${safeTitle}</title></head>` +
        `<body><h1>Index of ${safeTitle}</h1><ul>${items}</ul></body></html>`
    );
  };
}

/**
 * Starts the Vite dev server with Express sample-pub/demo middleware.
 *
 * @param {{jsTarget?: string}=} options
 * @return {!Promise<!Object>}
 */
async function startViteServer({jsTarget} = {}) {
  process.env.NODE_ENV = process.env.NODE_ENV || 'development';
  process.env.SERVE_PUBID = publicationId;
  if (jsTarget) {
    process.env.SERVE_JS_TARGET = jsTarget;
  }

  const app = require('../server/server-app');
  const {createServer} = await import('vite');

  const server = await createServer({
    configFile: false,
    root: rootDir,
    appType: 'custom',
    logLevel: quiet ? 'silent' : 'info',
    optimizeDeps: {
      noDiscovery: true,
    },
    server: {
      host,
      port,
      strictPort: true,
    },
    plugins: [
      {
        name: 'swg-dev-server',
        configureServer(viteServer) {
          viteServer.middlewares.use(app);
          return () => {
            viteServer.middlewares.use(directoryListingMiddleware(rootDir));
          };
        },
      },
    ],
  });

  await server.listen();
  activeServer = server;
  if (!quiet) {
    log(green('Server started at'), cyan(`http://${host}:${port}/`));
  }
  return server;
}

/**
 * Starts the server and returns an EventEmitter that emits `'start'` once ready
 * (preserving compatibility with test/e2e/globals.js).
 *
 * @param {{jsTarget?: string}=} options
 * @return {!EventEmitter}
 */
function startServer(options = {}) {
  const emitter = new EventEmitter();
  startViteServer(options)
    .then(() => {
      emitter.emit('start');
    })
    .catch((err) => {
      log(red('Failed to start server:'), err);
      emitter.emit('error', err);
      process.exit(1);
    });
  return emitter;
}

/**
 * Stops the currently running server.
 * @return {!Promise<void>}
 */
async function stopServer() {
  log(green('Shutting down server'));
  if (activeServer) {
    const server = activeServer;
    activeServer = null;
    await server.close();
  }
}

/**
 * Starts the dev server.
 * @return {!Promise<!Object>}
 */
function serve() {
  return startViteServer();
}

module.exports = {
  serve,
  startServer,
  stopServer,
};

if (require.main === module) {
  serve()
    .then(() => {
      const shutdown = async () => {
        await stopServer();
        process.exit(0);
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    })
    .catch((err) => {
      log(red('Failed to start server:'), err);
      process.exit(1);
    });
}
