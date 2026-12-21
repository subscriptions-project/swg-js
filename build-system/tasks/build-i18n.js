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

/** @fileoverview Compiles XLB files into a single TypeScript file with translations. */

// Note: This guide describes how to change i18n strings in Swgjs: go/swg-showcase-i18n

const fs = require('node:fs/promises');
const path = require('node:path');

const HTML_SAFE_ENTITIES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
};

/**
 * Extracts an attribute value from an XML start-tag attribute string.
 *
 * @param {string} attrs
 * @param {string} name
 * @return {?string}
 */
function getAttr(attrs, name) {
  const match = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    'i'
  ).exec(attrs);
  return match ? (match[1] ?? match[2]) : null;
}

/**
 * Decodes XML quote and numeric character entities while preserving
 * HTML-escaped `&`, `<`, and `>` (matching Cheerio's `$msg.html()` output).
 *
 * @param {string} text
 * @return {string}
 */
function decodeXmlMessage(text) {
  const decodeCodePoint = (codePoint) => {
    const ch = String.fromCodePoint(codePoint);
    return HTML_SAFE_ENTITIES[ch] ?? ch;
  };
  return text
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, dec) => decodeCodePoint(Number.parseInt(dec, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      decodeCodePoint(Number.parseInt(hex, 16))
    );
}

/**
 * Parses an XLB XML string into its locale and message map.
 *
 * @param {string} xml
 * @return {{locale: string, messages: !Object<string, string>}}
 */
function parseXlb(xml) {
  const stripped = xml.replace(/<!--[\s\S]*?-->/g, '');
  const bundleMatch = /<localizationbundle\b([^>]*)>/i.exec(stripped);
  const rawLocale = bundleMatch ? getAttr(bundleMatch[1], 'locale') : null;
  if (!rawLocale) {
    throw new Error('Missing <localizationbundle locale="..."> attribute.');
  }

  let locale = rawLocale.toLocaleLowerCase();
  // US English is the default `'en'`; other regional English locales (e.g.
  // `en-GB`) keep their own key.
  if (locale === 'en-us') {
    locale = 'en';
  }

  const messages = {};
  const msgPattern = /<msg\b([^>]*)>([\s\S]*?)<\/msg>/gi;
  let match;
  while ((match = msgPattern.exec(stripped)) !== null) {
    const name = getAttr(match[1], 'name');
    if (name) {
      messages[name] = decodeXmlMessage(match[2]);
    }
  }

  return {locale, messages};
}

/**
 * Compiles `.xlb` files from `xlbDir` into `outputFile`.
 *
 * @param {{xlbDir?: string, outputFile?: string}=} options
 * @return {!Promise<void>}
 */
async function buildI18nStrings(options = {}) {
  const xlbDir =
    options.xlbDir || path.join(__dirname, '..', '..', 'assets/i18n/strings');
  const outputFile =
    options.outputFile ||
    path.join(__dirname, '..', '..', 'src/i18n/strings.ts');

  const files = await fs.readdir(xlbDir);
  const xlbFiles = files.filter((name) => /\.xlb$/.test(name)).sort();
  const localesPerMessage = {};
  for (const xlbFile of xlbFiles) {
    const xml = await fs.readFile(path.join(xlbDir, xlbFile), 'utf8');
    const {locale, messages} = parseXlb(xml);
    for (const [name, value] of Object.entries(messages)) {
      if (!localesPerMessage[name]) {
        localesPerMessage[name] = {};
      }
      localesPerMessage[name][locale] = value;
    }
  }
  const messagesMissingEn = [];
  for (const [name, translations] of Object.entries(localesPerMessage)) {
    if (!('en' in translations)) {
      messagesMissingEn.push(name);
      continue;
    }
    // Regional English only needs an entry where it differs from `'en'`;
    // `msg()` falls back from e.g. `en-gb` to `en`.
    for (const locale of Object.keys(translations)) {
      if (
        locale.startsWith('en-') &&
        translations[locale] === translations.en
      ) {
        delete translations[locale];
      }
    }
  }
  if (messagesMissingEn.length) {
    throw new Error(
      `Missing 'en' (locale="en-US") translation for: ${messagesMissingEn.join(', ')}`
    );
  }
  const exports = Object.entries(localesPerMessage)
    .map(
      ([name, translations]) =>
        `export const ${name} = ${JSON.stringify(translations, null, 2)};`
    )
    .join('\n\n');
  const js = `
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

// NOTE: Please don't edit this file directly!
//   This guide describes how to change i18n strings in Swgjs: go/swg-showcase-i18n

${exports}
`;
  await fs.writeFile(outputFile, js);
}

module.exports = {
  buildI18nStrings,
  parseXlb,
};

if (require.main === module) {
  buildI18nStrings().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
