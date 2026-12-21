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

const GITHUB_BASE = 'https://api.github.com/repos/subscriptions-project/swg-js';

/**
 * @param {!{path: string, qs?: Object, json?: Object, method?: string}} req
 * @return {!Promise<*>}
 */
exports.githubRequest = async (req) => {
  const url = new URL(GITHUB_BASE + req.path);
  if (req.qs) {
    for (const [key, value] of Object.entries(req.qs)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const token = process.env.GITHUB_ACCESS_TOKEN || process.env.GITHUB_TOKEN;
  const headers = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'swg-changelog-task',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const fetchOptions = {
    method: req.method || 'GET',
    headers,
  };
  if (req.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(req.json);
  }

  const res = await fetch(url, fetchOptions);
  const text = await res.text();

  if (!res.ok) {
    let errorBody = text;
    try {
      errorBody = JSON.parse(text);
    } catch {
      // Keep raw response text if error body is not JSON.
    }
    throw new Error(
      `Failed calling ${url.pathname}${url.search}\nError: ${
        res.status
      }\n${JSON.stringify(errorBody, null, 2)}`
    );
  }

  return text ? JSON.parse(text) : undefined;
};
