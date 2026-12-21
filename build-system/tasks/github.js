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

const GITHUB_ACCESS_TOKEN =
  process.env.GITHUB_ACCESS_TOKEN || process.env.GITHUB_TOKEN;
const GITHUB_BASE = 'https://api.github.com/repos/subscriptions-project/swg-js';

/**
 * @param {!{path: string, qs?: Object, json?: Object, method?: string}} req
 */
exports.githubRequest = async (req) => {
  const url = new URL(GITHUB_BASE + req.path);
  if (req.qs) {
    url.search = new URLSearchParams(req.qs).toString();
  }
  const res = await fetch(url, {
    headers: {
      'Accept': 'application/vnd.github.v3+json',
      ...(GITHUB_ACCESS_TOKEN && {
        'Authorization': `Bearer ${GITHUB_ACCESS_TOKEN}`,
      }),
      'User-Agent': 'swg-changelog-task',
      ...(req.json && {'Content-Type': 'application/json'}),
    },
    body: req.json ? JSON.stringify(req.json) : undefined,
    method: req.method || 'GET',
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(
      `Failed calling ${url.pathname}${url.search}\nError: ${
        res.status
      }\n${JSON.stringify(body, null, 2)}`
    );
  }
  return body;
};
