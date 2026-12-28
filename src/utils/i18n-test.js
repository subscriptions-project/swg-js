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

import '../i18n/translation';
import {createElement} from './dom';
import {msg} from './i18n';

const LANG_MAP = {
  'en': 'English',
  'es': 'Spanish',
  'es-latn': 'Spanish Latin',
  'es-latn-other': 'Spanish Latin Other',
};

describes.realWin('i18n', (env) => {
  let doc;
  let elementNoLang;
  let elementEs;
  let elementEsLatn;

  beforeEach(() => {
    doc = env.win.document;
    elementNoLang = createElement(doc, 'button', {});
    elementEs = createElement(doc, 'button', {lang: 'es'});
    elementEsLatn = createElement(doc, 'button', {lang: 'es-latn'});
  });

  it('should to default to en', () => {
    expect(msg(LANG_MAP, null)).toBe('English');
    expect(msg(LANG_MAP, '')).toBe('English');
    expect(msg(LANG_MAP, 'pirate')).toBe('English');
    expect(msg(LANG_MAP, elementNoLang)).toBe('English');
    expect(msg(LANG_MAP, {})).toBe('English');
    expect(msg(LANG_MAP, 'en')).toBe('English');
    expect(msg(LANG_MAP, 'en-GB')).toBe('English');
  });

  it('should resolve top-level language', () => {
    expect(msg(LANG_MAP, 'es')).toBe('Spanish');
    expect(msg(LANG_MAP, elementEs)).toBe('Spanish');
    expect(msg(LANG_MAP, 'es-unknown')).toBe('Spanish');
  });

  it('should resolve second-level spec', () => {
    expect(msg(LANG_MAP, 'es-latn')).toBe('Spanish Latin');
    expect(msg(LANG_MAP, elementEsLatn)).toBe('Spanish Latin');
  });

  it('should resolve third-level spec', () => {
    expect(msg(LANG_MAP, 'es-latn-other')).toBe('Spanish Latin Other');
    expect(msg(LANG_MAP, 'es-latn-unknown')).toBe('Spanish Latin');
  });

  it('should default to document', () => {
    expect(msg(LANG_MAP, elementNoLang)).toBe('English');
    doc.documentElement.setAttribute('lang', 'es-latn');
    expect(msg(LANG_MAP, elementNoLang)).toBe('Spanish Latin');
  });

  it('should support uncommon forms', () => {
    expect(msg(LANG_MAP, 'es-Latn')).toBe('Spanish Latin');
    expect(msg(LANG_MAP, 'es-LATN')).toBe('Spanish Latin');
    expect(msg(LANG_MAP, 'ES-LATN')).toBe('Spanish Latin');
    expect(msg(LANG_MAP, 'es_latn')).toBe('Spanish Latin');
    expect(msg(LANG_MAP, 'es-Latn_other')).toBe('Spanish Latin Other');
    expect(msg(LANG_MAP, 'es-Latn_oThEr')).toBe('Spanish Latin Other');
  });
});
