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

import * as dom from './dom';
import {resolveDoc} from '../model/doc';

describes.realWin('Dom', (env) => {
  let doc;

  beforeEach(() => {
    doc = env.win.document;
  });

  describe('Dom', () => {
    it('should inject the style in the HEAD section', () => {
      const query = 'head style';
      const existingStylesCount = doc.querySelectorAll(query).length;
      const styles = 'body{padding:0;margin:0}';
      dom.injectStyleSheet(resolveDoc(doc), styles);
      const newStylesCount = doc.querySelectorAll(query).length;
      expect(newStylesCount).toBe(existingStylesCount + 1);
      const styleList = doc.querySelectorAll(query);
      const newStyle = styleList.item(styleList.length - 1);
      const newStyleContent = newStyle.textContent;
      expect(newStyleContent).toBe(styles);
      expect(newStyle.type).toBe(dom.styleType);
    });

    it('should create an element with attributes', () => {
      const attrs = {
        'frameborder': 0,
        'scrolling': 'no',
        'width': '100%',
        'height': '100%',
      };
      const element = dom.createElement(doc, 'iframe', attrs);
      expect(element.getAttribute('frameborder')).toBe(
        attrs['frameborder'].toString()
      );
      expect(element.getAttribute('scrolling')).toBe(attrs['scrolling']);
      expect(element.getAttribute('width')).toBe(attrs['width']);
      expect(element.getAttribute('height')).toBe(attrs['height']);
      expect(element.getAttribute('border')).toBe(null);
      expect(element.getAttribute('class')).toBe(null);
      expect(element.getAttribute('style')).toBe(null);
      expect(element.firstChild).toBeNull();
    });

    it('should create an element with no attributes', () => {
      const element = dom.createElement(doc, 'iframe', {});
      expect(element.getAttribute('frameborder')).toBe(null);
      expect(element.getAttribute('scrolling')).toBe(null);
      expect(element.getAttribute('border')).toBe(null);
      expect(element.firstChild).toBeNull();
    });

    it('should create an element with attributes', () => {
      const attrs = {
        'width': '100%',
        'height': '100%',
      };

      const element = dom.createElement(doc, 'div', attrs);
      expect(element.getAttribute('width')).toBe(attrs['width']);
      expect(element.getAttribute('width')).toBe(attrs['height']);
      expect(element.firstChild).toBeNull();
    });

    it('should create an element with empty text content', () => {
      const element = dom.createElement(doc, 'div', {}, '');
      expect(element.firstChild).toBeNull();
      expect(element.textContent).toBe('');
    });

    it('should create an element with text content', () => {
      const element = dom.createElement(doc, 'div', {}, 'A');
      expect(element.childNodes).toHaveLength(1);
      expect(element.textContent).toBe('A');
    });

    it('should remove all the children', () => {
      const element = dom.createElement(doc, 'div', {});
      element.textContent = 'Some text';
      const childElement1 = dom.createElement(doc, 'div', {});
      const childElement2 = dom.createElement(doc, 'div', {});
      element.appendChild(childElement1);
      element.appendChild(childElement2);

      expect(element.children.length).toBe(2);
      expect(element.firstChild).not.toBe(null);

      dom.removeChildren(element);
      expect(element.children.length).toBe(0);
      expect(element.firstChild).toBe(null);
    });
  });

  describe('removeElement', () => {
    it('should remove element', () => {
      const element = dom.createElement(doc, 'div', {});
      const childElement = dom.createElement(doc, 'div', {});
      element.appendChild(childElement);

      expect(element.children.length).toBe(1);
      expect(element.firstChild).not.toBe(null);

      dom.removeElement(childElement);
      expect(element.children.length).toBe(0);
      expect(element.firstChild).toBe(null);
    });

    it('should not throw when passed an orphaned element', () => {
      const element = dom.createElement(doc, 'div', {});
      dom.removeElement(element);
    });
  });

  describe('hasNextNodeInDocumentOrder', () => {
    it('should return true when the element has a nextSibling', () => {
      const element = doc.createElement('div');
      const parent = doc.createElement('div');
      const sibling = doc.createElement('div');
      expect(dom.hasNextNodeInDocumentOrder(element)).toBe(false);
      parent.appendChild(element);
      expect(dom.hasNextNodeInDocumentOrder(element)).toBe(false);
      parent.appendChild(sibling);
      expect(dom.hasNextNodeInDocumentOrder(element)).toBe(true);
    });

    it('should return true when element ancestor has nextSibling', () => {
      const element = doc.createElement('div');
      const parent = doc.createElement('div');
      const uncle = doc.createElement('div');
      const ancestor = doc.createElement('div');
      expect(dom.hasNextNodeInDocumentOrder(element)).toBe(false);
      ancestor.appendChild(parent);
      ancestor.appendChild(uncle);
      parent.appendChild(element);
      expect(dom.hasNextNodeInDocumentOrder(element)).toBe(true);
    });
  });
});
