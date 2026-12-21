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
 * Ported from eslint-plugin-sort-imports-es6-autofix (MIT, by marudor /
 * Christian Schuller, adapted from ESLint's sort-imports rule):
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
 * Enforces sorted ES6 import declarations and named specifiers with autofix.
 * Matches the historical `sort-imports-es6-autofix` grouping where all named
 * imports (`import {A}` and `import {A, B}`) share the `multiple` group.
 */
module.exports = {
  meta: {
    name: 'sort-imports-es6-autofix',
  },
  rules: {
    'sort-imports-es6': {
      meta: {
        fixable: 'code',
        schema: [
          {
            type: 'object',
            properties: {
              ignoreCase: {type: 'boolean'},
              ignoreMemberSort: {type: 'boolean'},
              memberSyntaxSortOrder: {
                type: 'array',
                items: {enum: ['none', 'all', 'multiple', 'single']},
                uniqueItems: true,
                minItems: 4,
                maxItems: 4,
              },
              typeSortStrategy: {
                type: 'string',
                enum: ['mixed', 'before', 'after'],
              },
            },
            additionalProperties: false,
          },
        ],
      },
      create(context) {
        const config = context.options[0] || {};
        const ignoreCase = Boolean(config.ignoreCase);
        const ignoreMemberSort = Boolean(config.ignoreMemberSort);
        const memberSyntaxSortOrder = config.memberSyntaxSortOrder || [
          'none',
          'all',
          'multiple',
          'single',
        ];
        const typeSortStrategy = config.typeSortStrategy || 'after';
        const {sourceCode} = context;
        const allDeclarations = sourceCode.ast.body.filter(
          (n) => n.type === 'ImportDeclaration'
        );
        let previousDeclaration = null;
        let initialSource = null;

        function usedMemberSyntax(node) {
          if (node.specifiers.length === 0) {
            return 'none';
          }
          if (node.specifiers[0].type === 'ImportNamespaceSpecifier') {
            return 'all';
          }
          if (node.specifiers[0].type === 'ImportDefaultSpecifier') {
            return 'single';
          }
          return 'multiple';
        }

        function getMemberGroupIndex(node) {
          return memberSyntaxSortOrder.indexOf(usedMemberSyntax(node));
        }

        function getFirstLocalName(node) {
          const name = node.specifiers.length
            ? node.specifiers[0].local.name
            : node.source.value;
          return ignoreCase && name ? name.toLowerCase() : name;
        }

        function isTypeImport(node) {
          return node.importKind === 'type';
        }

        function isLineBetween(first, second) {
          return first.loc.end.line < second.loc.start.line - 1;
        }

        function getSortableSpecifierName(specifier) {
          return ignoreCase
            ? specifier.local.name.toLowerCase()
            : specifier.local.name;
        }

        function sortAndFixAllNodes(initial, nodes) {
          const rich = nodes.map((node) => [
            node,
            initial.substring(node.range[0], node.range[1]),
          ]);
          const betweens = nodes
            .map((node, i) =>
              i !== nodes.length - 1
                ? initial.substring(node.range[1], nodes[i + 1].range[0])
                : null
            )
            .filter((n) => n !== null);

          const fixed = rich.map((entry) => {
            const node = entry[0];
            if (!ignoreMemberSort) {
              const specifiers = node.specifiers.filter(
                (s) => s.type === 'ImportSpecifier'
              );
              const firstUnsorted = specifiers
                .map(getSortableSpecifierName)
                .findIndex((name, idx, arr) => arr[idx - 1] > name);
              if (firstUnsorted !== -1) {
                const before = initial.substring(
                  node.range[0],
                  specifiers[0].range[0]
                );
                const after = initial.substring(
                  specifiers[specifiers.length - 1].range[1],
                  node.range[1]
                );
                const between = specifiers
                  .slice()
                  .sort((a, b) =>
                    getSortableSpecifierName(a) > getSortableSpecifierName(b)
                      ? 1
                      : -1
                  )
                  .reduce((acc, specifier, idx) => {
                    const separator =
                      idx === specifiers.length - 1
                        ? ''
                        : initial.slice(
                            specifiers[idx].range[1],
                            specifiers[idx + 1].range[0]
                          );
                    return (
                      acc +
                      initial.substring(
                        specifier.range[0],
                        specifier.range[1]
                      ) +
                      separator
                    );
                  }, '');
                return [node, `${before}${between}${after}`];
              }
            }
            return entry;
          });

          const sections = fixed.reduce(
            (acc, current) => {
              const lastSection = acc[acc.length - 1];
              if (lastSection.length === 0) {
                lastSection.push(current);
              } else if (
                isLineBetween(
                  lastSection[lastSection.length - 1][0],
                  current[0]
                )
              ) {
                acc.push([current]);
              } else {
                lastSection.push(current);
              }
              return acc;
            },
            [[]]
          );

          const sorted = sections
            .map((section) =>
              section.sort((a, b) => {
                const aGroup = getMemberGroupIndex(a[0]);
                const bGroup = getMemberGroupIndex(b[0]);
                const aType = isTypeImport(a[0]);
                const bType = isTypeImport(b[0]);
                const aName = getFirstLocalName(a[0]);
                const bName = getFirstLocalName(b[0]);
                if (typeSortStrategy !== 'mixed' && aType !== bType) {
                  return (bType && typeSortStrategy === 'before') ||
                    (aType && typeSortStrategy === 'after')
                    ? 1
                    : -1;
                }
                if (aGroup !== bGroup) {
                  return bGroup < aGroup ? 1 : -1;
                }
                if (aName && bName && aName !== bName) {
                  return bName < aName ? 1 : -1;
                }
                return 0;
              })
            )
            .reduce((acc, s) => acc.concat(s), []);

          return sorted
            .map((entry) => entry[1])
            .reduce(
              (acc, current, i) =>
                `${acc}${i !== 0 ? betweens[i - 1] : ''}${current}`,
              ''
            );
        }

        function fixAll(fixer) {
          return fixer.replaceTextRange(
            [
              allDeclarations[0].range[0],
              allDeclarations[allDeclarations.length - 1].range[1],
            ],
            sortAndFixAllNodes(initialSource, allDeclarations)
          );
        }

        return {
          ImportDeclaration(node) {
            if (!initialSource) {
              initialSource = sourceCode.getText();
            }

            if (
              previousDeclaration &&
              !isLineBetween(previousDeclaration, node)
            ) {
              const curGroup = getMemberGroupIndex(node);
              const prevGroup = getMemberGroupIndex(previousDeclaration);
              const curType = isTypeImport(node);
              const prevType = isTypeImport(previousDeclaration);
              const curName = getFirstLocalName(node);
              const prevName = getFirstLocalName(previousDeclaration);

              if (typeSortStrategy !== 'mixed' && curType !== prevType) {
                if (
                  (curType && typeSortStrategy === 'before') ||
                  (prevType && typeSortStrategy === 'after')
                ) {
                  context.report({
                    node,
                    message:
                      "Expected type imports '{{typeSortStrategy}}' all other imports.",
                    data: {typeSortStrategy},
                    fix: fixAll,
                  });
                }
              } else if (curGroup !== prevGroup) {
                if (curGroup < prevGroup) {
                  context.report({
                    node,
                    message:
                      "Expected '{{syntaxA}}' syntax before '{{syntaxB}}' syntax.",
                    data: {
                      syntaxA: memberSyntaxSortOrder[curGroup],
                      syntaxB: memberSyntaxSortOrder[prevGroup],
                    },
                    fix: fixAll,
                  });
                }
              } else if (prevName && curName && curName < prevName) {
                context.report({
                  node,
                  message: 'Imports should be sorted alphabetically.',
                  fix: fixAll,
                });
              }
            }

            if (!ignoreMemberSort) {
              const specifiers = node.specifiers.filter(
                (s) => s.type === 'ImportSpecifier'
              );
              const firstUnsorted = specifiers
                .map(getSortableSpecifierName)
                .findIndex((name, idx, arr) => arr[idx - 1] > name);
              if (firstUnsorted !== -1) {
                context.report({
                  node: specifiers[firstUnsorted],
                  message:
                    "Member '{{memberName}}' of the import declaration should be sorted alphabetically.",
                  data: {memberName: specifiers[firstUnsorted].local.name},
                  fix(fixer) {
                    const hasComments = specifiers.some(
                      (s) =>
                        sourceCode.getCommentsBefore(s).length > 0 ||
                        sourceCode.getCommentsAfter(s).length > 0
                    );
                    if (hasComments) {
                      return null;
                    }
                    return fixAll(fixer);
                  },
                });
              }
            }

            previousDeclaration = node;
          },
        };
      },
    },
  },
};
