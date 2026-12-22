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

/*
 * Ported from eslint-plugin-google-camelcase (MIT, by Gregg Tavares, adapted
 * from ESLint's camelcase rule):
 *
 * ESLint
 * Copyright (c) 2013 Nicholas C. Zakas. All rights reserved.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
'use strict';

/**
 * Rule to flag non-camelcased identifiers except for `opt_` / `var_args`
 * prefixes, leading/trailing underscores, and ALL_CAPS constants.
 */
function isUnderscored(name) {
  if (name === 'var_args') {
    return false;
  }
  if (name.startsWith('opt_')) {
    name = name.slice(4);
  }
  return name.includes('_') && name !== name.toUpperCase();
}

module.exports = {
  meta: {
    name: 'google-camelcase',
  },
  rules: {
    'google-camelcase': {
      create(context) {
        function report(node) {
          context.report({
            node,
            message: "Identifier '{{name}}' is not in camel case.",
            data: {name: node.name},
          });
        }

        return {
          Identifier(node) {
            const name = node.name.replace(/^_+|_+$/g, '');
            const parent = node.parent;
            const effectiveParent =
              parent.type === 'MemberExpression' ? parent.parent : parent;

            if (parent.type === 'MemberExpression') {
              if (
                parent.object.type === 'Identifier' &&
                parent.object.name === node.name &&
                isUnderscored(name)
              ) {
                report(node);
              } else if (
                effectiveParent.type === 'AssignmentExpression' &&
                isUnderscored(name) &&
                (effectiveParent.right.type !== 'MemberExpression' ||
                  (effectiveParent.left.type === 'MemberExpression' &&
                    effectiveParent.left.property.name === node.name))
              ) {
                report(node);
              }
            } else if (
              isUnderscored(name) &&
              effectiveParent.type !== 'CallExpression'
            ) {
              report(node);
            }
          },
        };
      },
    },
  },
};
