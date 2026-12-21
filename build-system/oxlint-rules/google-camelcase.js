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
