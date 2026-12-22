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

const fs = require('node:fs');

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes HTML special characters for interpolated template values.
 *
 * @param {*} value
 * @return {string}
 */
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/**
 * Looks up a possibly dotted key from the innermost context frame outward.
 *
 * @param {!Array<*>} stack
 * @param {string} key
 * @return {*}
 */
function lookup(stack, key) {
  const parts = key.split('.');
  for (let i = stack.length - 1; i >= 0; i--) {
    const frame = stack[i];
    if (frame == null || typeof frame !== 'object' || !(parts[0] in frame)) {
      continue;
    }
    let value = frame[parts[0]];
    for (let j = 1; j < parts.length; j++) {
      if (value == null || typeof value !== 'object') {
        return undefined;
      }
      value = value[parts[j]];
    }
    return value;
  }
  return undefined;
}

/**
 * Parses a Mustache template with `<% %>` delimiters into a node tree.
 *
 * @param {string} template
 * @return {!Array<!Object>}
 */
function parseTemplate(template) {
  const root = [];
  const openSections = [{children: root}];
  const tagRegex = /<%([#/^]?)([\s\S]*?)%>/g;
  let lastIndex = 0;
  let match;

  while ((match = tagRegex.exec(template)) !== null) {
    const current = openSections[openSections.length - 1].children;
    if (match.index > lastIndex) {
      current.push({
        type: 'text',
        value: template.slice(lastIndex, match.index),
      });
    }
    const sigil = match[1];
    const key = match[2].trim();
    if (sigil === '#' || sigil === '^') {
      const section = {
        type: 'section',
        key,
        inverted: sigil === '^',
        children: [],
      };
      current.push(section);
      openSections.push(section);
    } else if (sigil === '/') {
      if (
        openSections.length === 1 ||
        openSections[openSections.length - 1].key !== key
      ) {
        throw new Error(`Unexpected closing template tag: <%/${key}%>`);
      }
      openSections.pop();
    } else {
      current.push({type: 'var', key});
    }
    lastIndex = tagRegex.lastIndex;
  }

  if (openSections.length > 1) {
    throw new Error(
      `Unclosed template section: <%#${openSections[openSections.length - 1].key}%>`
    );
  }
  if (lastIndex < template.length) {
    root.push({type: 'text', value: template.slice(lastIndex)});
  }
  return root;
}

/**
 * Renders parsed template nodes against a context stack.
 *
 * @param {!Array<!Object>} nodes
 * @param {!Array<*>} stack
 * @return {string}
 */
function renderNodes(nodes, stack) {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += node.value;
    } else if (node.type === 'var') {
      const value = lookup(stack, node.key);
      if (value != null) {
        out += escapeHtml(value);
      }
    } else if (node.type === 'section') {
      const value = lookup(stack, node.key);
      const isTruthy = Array.isArray(value) ? value.length > 0 : Boolean(value);
      if (node.inverted) {
        if (!isTruthy) {
          out += renderNodes(node.children, stack);
        }
      } else if (Array.isArray(value)) {
        for (const item of value) {
          out += renderNodes(node.children, [...stack, item]);
        }
      } else if (isTruthy) {
        const nextStack = typeof value === 'object' ? [...stack, value] : stack;
        out += renderNodes(node.children, nextStack);
      }
    }
  }
  return out;
}

/**
 * Renders a Mustache template using `<% %>` delimiters against `context`.
 *
 * @param {string} template
 * @param {!Object=} context
 * @return {string}
 */
function renderTemplate(template, context = {}) {
  return renderNodes(parseTemplate(template), [context]);
}

/**
 * Express view engine callback for `.html` templates using `<% %>` delimiters.
 *
 * @param {string} filePath
 * @param {!Object} options
 * @param {function(?Error, string=): void} callback
 */
function renderHtmlFile(filePath, options, callback) {
  fs.readFile(filePath, 'utf8', (err, template) => {
    if (err) {
      callback(err);
      return;
    }
    try {
      callback(null, renderTemplate(template, options));
    } catch (renderErr) {
      callback(renderErr);
    }
  });
}

/**
 * Parses an HTTP `Cookie` request header into a key/value map.
 *
 * @param {string|undefined} header
 * @return {!Object<string, string>}
 */
function parseCookies(header) {
  const cookies = Object.create(null);
  if (!header) {
    return cookies;
  }
  for (const pair of header.split(';')) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) {
      continue;
    }
    const key = pair.slice(0, eqIdx).trim();
    if (!key || key in cookies) {
      continue;
    }
    let val = pair.slice(eqIdx + 1).trim();
    if (val.length >= 2 && val[0] === '"' && val[val.length - 1] === '"') {
      val = val.slice(1, -1);
    }
    try {
      val = decodeURIComponent(val);
    } catch {
      // Keep raw value if percent-decoding fails.
    }
    cookies[key] = val;
  }
  return cookies;
}

/**
 * Express middleware that populates `req.cookies` from the `Cookie` header.
 *
 * @param {!Object} req
 * @param {!Object} _res
 * @param {function(): void} next
 */
function cookieParserMiddleware(req, _res, next) {
  if (!req.cookies) {
    req.cookies = parseCookies(req.headers && req.headers.cookie);
  }
  next();
}

module.exports = {
  cookieParserMiddleware,
  parseCookies,
  renderHtmlFile,
  renderTemplate,
};
