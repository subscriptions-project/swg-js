/**
 * Copyright 2017 The Subscribe with Google Authors. All Rights Reserved.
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

import {getStyle} from './style';
import {transition} from './animation';

describe('transition', () => {
  let doc;
  let el;

  beforeEach(() => {
    vi.useFakeTimers();
    doc = self.document;
    el = doc.createElement('div');
    doc.body.appendChild(el);
  });

  afterEach(() => {
    doc.body.removeChild(el);
  });

  it('should set transition', async () => {
    const promise = transition(
      el,
      {
        transform: 'translateY(11px)',
      },
      100,
      'ease-in'
    );
    vi.advanceTimersByTime(1);
    expect(getStyle(el, 'transform')).toBe('translateY(11px)');
    const transitionStyle = getStyle(el, 'transition');
    expect(transitionStyle.includes('transform 100ms ease-in')).toBe(true);
    expect(transitionStyle.includes('opacity 100ms ease-in')).toBe(true);
    vi.advanceTimersByTime(100);

    await promise;
    expect(getStyle(el, 'transition')).toBe('');
  });

  it('returns early when element document has no defaultView', async () => {
    const detachedDoc = document.implementation.createHTMLDocument('');
    const detachedEl = detachedDoc.createElement('div');
    expect(detachedEl.ownerDocument.defaultView).toBeNull();

    await transition(
      detachedEl,
      {transform: 'translateY(11px)'},
      100,
      'ease-in'
    );
    expect(detachedEl.style.transform).toBe('');
    expect(detachedEl.style.transition).toBe('');
  });
});
