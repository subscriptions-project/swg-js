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

import {FriendlyIframe} from './friendly-iframe';
import {getStyle, setImportantStyles} from '../utils/style';

/** @const {!Object<string, string|number} */
const importantStyles = {
  'min-height': '50px',
  'opacity': 1,
  'border': 'none',
  'display': 'block',
  'background-color': 'rgb(255, 255, 255)',
  'font-family': 'Google sans, sans-serif',
  'position': 'fixed',
  'bottom': '0px',
  'z-index': '2147483647',
  'box-shadow': 'gray 0px 3px, gray 0px 0px 22px',
  'box-sizing': 'border-box',
};

describes.realWin('FriendlyIframe', (env) => {
  let doc;
  let friendlyIframe;

  beforeEach(() => {
    doc = env.win.document;
    friendlyIframe = new FriendlyIframe(doc, {
      'class': 'swg-dialog',
      'title': 'Subscribe with Google CTA',
    });
  });

  describe('friendlyIframe', () => {
    it('should have created a friendly iframe instance', async () => {
      expect(friendlyIframe.isConnected()).toBe(false);
      doc.body.appendChild(friendlyIframe.getElement());
      await friendlyIframe.whenReady();

      const iframe = friendlyIframe.getElement();
      const iframeDocument = friendlyIframe.getDocument();
      const iframeBody = friendlyIframe.getBody();

      expect(iframe.getAttribute('src')).toBe('about:blank');
      expect(iframe.getAttribute('class')).toBe('swg-dialog');
      expect(iframe.getAttribute('title')).toBe('Subscribe with Google CTA');
      expect(iframeDocument.nodeType).toBe(9);
      expect(iframeDocument.nodeName).toBe('#document');
      expect(iframeBody.nodeType).toBe(1);
      expect(iframeBody.parentElement.nodeName).toBe('HTML');
      expect(iframeBody.nodeName).toBe('BODY');
      expect(friendlyIframe.isConnected()).toBe(true);

      setImportantStyles(iframe, importantStyles);

      expect(getStyle(iframe, 'opacity')).toBe('1');
      expect(getStyle(iframe, 'display')).toBe('block');
      expect(getStyle(iframe, 'background-color')).toBe('rgb(255, 255, 255)');
      expect(getStyle(iframe, 'position')).toBe('fixed');
      expect(getStyle(iframe, 'bottom')).toBe('0px');
    });

    it('throws if doc is missing', () => {
      expect(() => friendlyIframe.getDocument()).toThrow('not loaded');
    });

    it('knows if iframe connected to doc', () => {
      expect(friendlyIframe.isConnected()).toBe(false);
      doc.body.appendChild(friendlyIframe.getElement());
      expect(friendlyIframe.isConnected()).toBe(true);
    });
  });
});
