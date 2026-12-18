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

import {JsError} from './jserror';
import {parseQueryString, parseUrl} from '../utils/url';
import {resolveDoc} from '../model/doc';

describes.realWin('JsError', (env) => {
  let doc;
  let jsError;
  let elements;

  beforeEach(() => {
    doc = env.win.document;
    jsError = new JsError(resolveDoc(doc));
    elements = [];
    vi.spyOn(doc, 'createElement').mockImplementation((name) => {
      const element = {name};
      elements.push(element);
      return element;
    });
  });

  it('should report an error', async () => {
    const error = new Error('broken');

    await jsError.error(error);
    expect(elements).toHaveLength(1);
    expect(elements[0].name).toBe('img');
    const src = parseUrl(elements[0].src);
    const params = parseQueryString(src.search);
    expect(src.origin).toBe('https://news.google.com');
    expect(src.pathname).toBe('/swg/_/SubscribewithgoogleClientUi/jserror');
    expect(params['script']).toBe('https://news.google.com/swg/js/v1/swg.js');
    expect(params['error']).toBe('Error: broken');
    expect(params['trace']).toMatch(/jserror-test\.js/);
    expect(error.reported).toBe(true);
  });

  it('should ignore an already reported error', async () => {
    const error = new Error('broken');
    error.reported = true;

    await jsError.error(error);
    expect(elements).toHaveLength(0);
  });

  it('should concatenate all args', async () => {
    const error = new Error('broken');

    await jsError.error('A', error, 'B');
    expect(elements).toHaveLength(1);
    expect(elements[0].name).toBe('img');
    const src = parseUrl(elements[0].src);
    const params = parseQueryString(src.search);
    expect(src.origin).toBe('https://news.google.com');
    expect(src.pathname).toBe('/swg/_/SubscribewithgoogleClientUi/jserror');
    expect(params['script']).toBe('https://news.google.com/swg/js/v1/swg.js');
    expect(params['error']).toBe('Error: A B: broken');
    expect(params['trace']).toMatch(/jserror-test\.js/);
  });

  it('should create an error if one not provided', async () => {
    await jsError.error('A', 'B');
    expect(elements).toHaveLength(1);
    expect(elements[0].name).toBe('img');
    const src = parseUrl(elements[0].src);
    const params = parseQueryString(src.search);
    expect(src.origin).toBe('https://news.google.com');
    expect(src.pathname).toBe('/swg/_/SubscribewithgoogleClientUi/jserror');
    expect(params['script']).toBe('https://news.google.com/swg/js/v1/swg.js');
    expect(params['error']).toBe('Error: A B');
    expect(params['trace']).toMatch(/jserror-test\.js/);
  });

  it('should handle DOMExceptions', async () => {
    const error = new DOMException('whateva');

    await jsError.error(error);
    expect(elements).toHaveLength(1);
    expect(elements[0].name).toBe('img');
    const src = parseUrl(elements[0].src);
    const params = parseQueryString(src.search);
    expect(src.origin).toBe('https://news.google.com');
    expect(src.pathname).toBe('/swg/_/SubscribewithgoogleClientUi/jserror');
    expect(params['script']).toBe('https://news.google.com/swg/js/v1/swg.js');
    expect(params['error']).toBe('Error: whateva');
  });
});
