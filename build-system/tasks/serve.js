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

import {cyan, green, log, red} from './helpers.js';
import args from './args.js';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '../..');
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
 * Creates the Express dev server app with sample-pub/sample-sp routes, static
 * file serving from the repository root, and directory listings.
 *
 * @param {{baseDir?: string, jsTarget?: string}=} options
 * @return {!Promise<!Object>}
 */
export async function createDevApp({baseDir = rootDir, jsTarget} = {}) {
  process.env.NODE_ENV = process.env.NODE_ENV || 'development';
  process.env.SERVE_PUBID = publicationId;
  if (jsTarget) {
    process.env.SERVE_JS_TARGET = jsTarget;
  }

  const {default: app} = await import('../server/server-app.js');

  const server = express();
  server.use(app);
  server.use(express.static(baseDir));
  server.use(directoryListingMiddleware(baseDir));
  return server;
}

/**
 * Starts the Express dev server.
 *
 * @param {{
 *   baseDir?: string,
 *   host?: string,
 *   jsTarget?: string,
 *   port?: number,
 *   quiet?: boolean,
 * }=} options
 * @return {!Promise<!Object>}
 */
export async function serve({
  baseDir = rootDir,
  host: serveHost = host,
  jsTarget,
  port: servePort = port,
  quiet: isQuiet = quiet,
} = {}) {
  const serverApp = await createDevApp({baseDir, jsTarget});

  const httpServer = await new Promise((resolve, reject) => {
    const listener = serverApp.listen(servePort, serveHost, () => {
      resolve(listener);
    });
    listener.once('error', reject);
  });

  activeServer = httpServer;
  const address = httpServer.address();
  const boundPort =
    typeof address === 'object' && address ? address.port : servePort;
  if (!isQuiet) {
    log(green('Server started at'), cyan(`http://${serveHost}:${boundPort}/`));
  }
  return httpServer;
}

/**
 * Stops the currently running server.
 * @return {!Promise<void>}
 */
export async function stopServer() {
  if (!activeServer) {
    return;
  }
  log(green('Shutting down server'));
  const server = activeServer;
  activeServer = null;
  server.closeAllConnections?.();
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

if (import.meta.main) {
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
