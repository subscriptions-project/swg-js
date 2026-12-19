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

import {GlobalDoc} from '../model/doc';
import {Graypane} from './graypane';
import {getStyle} from '../utils/style';

const NO_ANIMATE = false;
const ANIMATE = true;

describes.realWin('Graypane', (env) => {
  let win;
  let graypane;
  let element;

  beforeEach(() => {
    win = env.win;
    graypane = new Graypane(new GlobalDoc(win), 17);
    element = graypane.getElement();
  });

  it('should assign z-index', () => {
    expect(getStyle(element, 'z-index')).toBe('17');
  });

  it('should style correctly', () => {
    expect(getStyle(element, 'display')).toBe('none');
    expect(getStyle(element, 'position')).toBe('fixed');
    expect(getStyle(element, 'top')).toBe('0px');
    expect(getStyle(element, 'left')).toBe('0px');
    expect(getStyle(element, 'right')).toBe('0px');
    expect(getStyle(element, 'bottom')).toBe('0px');
    expect(getStyle(element, 'background-color')).toBe('rgba(32, 33, 36, 0.6)');
  });

  it('should attach and destroy', () => {
    expect(element.parentNode).toBeNull();
    graypane.attach();
    expect(element.parentNode).toBe(win.document.body);

    graypane.destroy();
    expect(element.parentNode).toBeNull();
  });

  it('should show w/o animation', () => {
    graypane.attach();
    const p = graypane.show(NO_ANIMATE);
    expect(p).toBeUndefined();
    expect(getStyle(element, 'display')).toBe('block');
    expect(getStyle(element, 'opacity')).toBe('1');
  });

  it('should show w/animation', async () => {
    const timers = [];
    win.setTimeout = (cb) => timers.push(cb);
    graypane.attach();
    const p = graypane.show(ANIMATE);
    expect(getStyle(element, 'display')).toBe('block');
    expect(getStyle(element, 'opacity')).toBe('0');

    while (timers.length) {
      timers.shift()();
    }
    await p;
    expect(getStyle(element, 'opacity')).toBe('1');
  });

  it('should hide w/o animation', () => {
    graypane.attach();
    graypane.show(NO_ANIMATE);
    graypane.hide(NO_ANIMATE);
    expect(getStyle(element, 'display')).toBe('none');
  });

  it('should hide w/animation', async () => {
    const timers = [];
    win.setTimeout = (cb) => timers.push(cb);
    graypane.attach();
    graypane.show(NO_ANIMATE);
    const p = graypane.hide(ANIMATE);
    expect(p).toBeTruthy();
    expect(getStyle(element, 'display')).toBe('block');
    expect(getStyle(element, 'opacity')).toBe('1');

    while (timers.length) {
      timers.shift()();
    }
    await p;
    expect(getStyle(element, 'display')).toBe('none');
    expect(getStyle(element, 'opacity')).toBe('0');
  });

  it('communicates whether it is attached to the DOM', async () => {
    expect(graypane.isAttached()).toBe(false);
    graypane.attach();
    expect(graypane.isAttached()).toBe(true);
  });
});
