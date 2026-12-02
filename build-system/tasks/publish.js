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

/**
 * @fileoverview A gulp task that uses the GitHub API to publish and tag a new
 * release based off the generated changelog.
 */

const args = require('./args');
const changelog = require('./changelog').changelog;
const fs = require('node:fs');
const githubRequest = require('./github').githubRequest;
const logger = require('fancy-log');

const {green, red} = require('ansi-colors');

/**
 * @return {!Promise}
 */
async function publish() {
  const release = await changelog();
  try {
    await publishRelease(release);
  } catch (err) {
    errHandler(err);
    throw err;
  }
}

/**
 * @param {import('./changelog').ReleaseMetadata} release
 */
async function publishRelease(release) {
  const draft = args.draft === true || args.draft === 'true';
  const created = await githubRequest({
    path: '/releases',
    method: 'POST',
    json: {
      tag_name: release.version, // eslint-disable-line
      target_commitish: process.env.GITHUB_REF_NAME || 'main', // eslint-disable-line
      name: `SwG Release ${release.version}`,
      body: release.changelog,
      prerelease: true,
      draft,
    },
  });

  const releaseUrl = created && created['html_url'];
  logger(
    green(
      `Created ${draft ? 'draft ' : ''}pre-release ${release.version}` +
        (releaseUrl ? `: ${releaseUrl}` : '')
    )
  );

  if (process.env.GITHUB_STEP_SUMMARY) {
    const summaryLines = [
      `## SwG Release \`${release.version}\``,
      '',
      `- **Tag:** \`${release.version}\``,
      `- **Status:** ${draft ? 'Draft pre-release' : 'Pre-release'}`,
    ];
    if (releaseUrl) {
      summaryLines.push(
        `- **GitHub Release:** [SwG Release ${release.version}](${releaseUrl})`
      );
    }
    summaryLines.push('', '---', '', release.changelog, '');
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryLines.join('\n'));
  }
}

function errHandler(err) {
  let msg = err;
  if (err.message) {
    msg = err.message;
  }
  logger(red(msg));
}

module.exports = {
  publish,
};
publish.description = 'Publish latest release to GitHub';
