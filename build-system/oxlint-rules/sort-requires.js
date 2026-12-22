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
 * Ported from eslint-plugin-sort-requires (MIT):
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2016 Kenneth Chung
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

module.exports = {
  meta: {
    name: 'sort-requires',
  },
  rules: {
    'sort-requires': {
      meta: {
        fixable: 'code',
      },
      create(context) {
        const {sourceCode} = context;
        const hasRequire = /require\(/;
        const groups = [];
        let previousNode;

        function last(arr) {
          return arr[arr.length - 1];
        }

        function isSorted(arr) {
          return arr.every(
            (value, idx) =>
              idx === 0 || arr[idx - 1].toLowerCase() <= value.toLowerCase()
          );
        }

        function shouldStartNewGroup(node, prev) {
          if (!prev) {
            return true;
          }
          if (node.parent !== prev.parent) {
            return true;
          }
          const lineOfNode = sourceCode.getFirstToken(node).loc.start.line;
          const lineOfPrev = sourceCode.getLastToken(prev).loc.start.line;
          return lineOfNode - lineOfPrev !== 1;
        }

        function check(group) {
          const texts = group.map((decl) => sourceCode.getText(decl));
          if (!isSorted(texts)) {
            texts.sort((a, b) => {
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              return aLower < bLower ? -1 : aLower > bLower ? 1 : 0;
            });
            context.report({
              loc: {start: group[0].loc.start, end: last(group).loc.end},
              message: 'This group of requires is not sorted',
              fix: (fixer) =>
                fixer.replaceTextRange(
                  [group[0].range[0], last(group).range[1]],
                  texts.join('\n')
                ),
            });
          }
        }

        return {
          VariableDeclaration(node) {
            if (!hasRequire.test(sourceCode.getText(node))) {
              return;
            }
            if (shouldStartNewGroup(node, previousNode)) {
              groups.push([node]);
            } else {
              last(groups).push(node);
            }
            previousNode = node;
          },
          'Program:exit': function () {
            groups.forEach(check);
          },
        };
      },
    },
  },
};
