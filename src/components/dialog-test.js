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

import {ArticleExperimentFlags} from '../runtime/experiment-flags';
import {CloseWindowRequest} from '../proto/api_messages';
import {Dialog} from './dialog';
import {GlobalDoc} from '../model/doc';
import {View} from './view';
import {getStyle} from '../utils/style';
import {setExperimentsStringForTesting} from '../runtime/experiments';

const NO_ANIMATE = false;
const ANIMATE = true;
const HIDDEN = true;

describes.realWin('Dialog', (env) => {
  let win;
  let doc;
  let dialog;
  let globalDoc;
  let graypaneStubs;
  let view;
  let element;
  let lastMessage;
  const documentHeight = 100;

  beforeEach(() => {
    lastMessage = null;
    win = env.win;
    doc = env.win.document;
    globalDoc = new GlobalDoc(win);

    element = doc.createElement('div');
    view = {
      getElement: () => element,
      init: (dialog) => Promise.resolve(dialog),
      resized: () => {},
      shouldFadeBody: () => true,
      shouldAnimateFade: () => true,
      execute: (msg) => (lastMessage = msg),
    };

    vi.spyOn(self, 'requestAnimationFrame').mockImplementation((callback) => {
      callback();
    });
  });

  /** Updates `setTimeout` to immediately call its callback. */
  function immediate() {
    win.setTimeout = (callback) => callback();
  }

  describe('dialog', () => {
    beforeEach(() => {
      dialog = new Dialog(globalDoc, 'en', {height: `${documentHeight}px`});
      graypaneStubs = {
        attach: vi
          .spyOn(dialog.graypane_, 'attach')
          .mockImplementation(() => {}),
        show: vi.spyOn(dialog.graypane_, 'show').mockImplementation(() => {}),
        hide: vi.spyOn(dialog.graypane_, 'hide').mockImplementation(() => {}),
        destroy: vi
          .spyOn(dialog.graypane_, 'destroy')
          .mockImplementation(() => {}),
      };
    });

    it('should have created a friendly iframe instance', async () => {
      const iframe = dialog.getElement();
      expect(iframe.nodeType).toBe(1);
      expect(iframe.nodeName).toBe('IFRAME');

      expect(getStyle(iframe, 'opacity')).toBe('1');
      expect(getStyle(iframe, 'bottom')).toBe('0px');
      expect(getStyle(iframe, 'display')).toBe('block');
    });

    it('should have created fade background with animation', async () => {
      expect(graypaneStubs.attach).not.toHaveBeenCalled();
      const openedDialog = await dialog.open(NO_ANIMATE);
      expect(graypaneStubs.attach).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).not.toHaveBeenCalled();

      await openedDialog.openView(view);
      expect(graypaneStubs.show).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).toHaveBeenCalledWith(ANIMATE);
      expect(graypaneStubs.attach).toHaveBeenCalledTimes(1);
      expect(dialog.graypane_.fadeBackground_.style.zIndex).toBe('2147483646');
    });

    it('should have created fade background with no animation', async () => {
      view.shouldAnimateFade = () => false;

      expect(graypaneStubs.attach).not.toHaveBeenCalled();
      const openedDialog = await dialog.open(NO_ANIMATE);
      expect(graypaneStubs.attach).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).not.toHaveBeenCalled();

      await openedDialog.openView(view);
      expect(graypaneStubs.show).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).toHaveBeenCalledWith(NO_ANIMATE);
      expect(graypaneStubs.attach).toHaveBeenCalledTimes(1);
      expect(dialog.graypane_.fadeBackground_.style.zIndex).toBe('2147483646');
    });

    it('should open dialog with animation', async () => {
      immediate();
      await dialog.open();
      await dialog.animating_;

      expect(getStyle(dialog.getElement(), 'transform')).toBe(
        'translateY(0px)'
      );
      expect(graypaneStubs.attach).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).not.toHaveBeenCalled();
    });

    it('should open dialog as hidden', async () => {
      immediate();
      await dialog.open(HIDDEN);

      expect(getStyle(dialog.getElement(), 'visibility')).toBe('hidden');
      expect(getStyle(dialog.getElement(), 'opacity')).toBe('0');
      await dialog.animating_;
      expect(graypaneStubs.attach).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).not.toHaveBeenCalled();
    });

    it('should build the view', async () => {
      const openedDialog = await dialog.open();
      await openedDialog.openView(view);
      expect(win.getComputedStyle(element)['opacity']).toBe('1');
      expect(win.getComputedStyle(element)['max-height']).toBe('100%');
      expect(win.getComputedStyle(element)['max-width']).toBe('100%');
      expect(win.getComputedStyle(element)['min-height']).toBe('100%');
      expect(win.getComputedStyle(element)['min-width']).toBe('100%');
      expect(win.getComputedStyle(element)['height']).toMatch(/px$/g);
      expect(win.getComputedStyle(element)['width']).toMatch(/px$/g);
      expect(graypaneStubs.show).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).toHaveBeenCalledWith(ANIMATE);
    });

    it('should hide the graypane when the next view does not fade the body', async () => {
      view.hasLoadingIndicator = () => false;
      const openedDialog = await dialog.open();
      await openedDialog.openView(view);
      expect(graypaneStubs.show).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.hide).not.toHaveBeenCalled();

      const nonFadingView = {
        ...view,
        getElement: () => doc.createElement('div'),
        shouldFadeBody: () => false,
        hasLoadingIndicator: () => false,
      };
      await openedDialog.openView(nonFadingView);

      expect(graypaneStubs.show).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.hide).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.hide).toHaveBeenCalledWith(ANIMATE);
    });

    it('should not hide the graypane if the previous view did not fade the body', async () => {
      const nonFadingView = {
        ...view,
        shouldFadeBody: () => false,
        hasLoadingIndicator: () => false,
      };
      const openedDialog = await dialog.open();
      await openedDialog.openView(nonFadingView);
      await openedDialog.openView({
        ...nonFadingView,
        getElement: () => doc.createElement('div'),
      });

      expect(graypaneStubs.show).not.toHaveBeenCalled();
      expect(graypaneStubs.hide).not.toHaveBeenCalled();
    });

    it('should build the view and show hidden iframe', async () => {
      const openedDialog = await dialog.open(HIDDEN);
      await openedDialog.openView(view);
      expect(win.getComputedStyle(element)['visibility']).toBe('visible');
      expect(win.getComputedStyle(element)['opacity']).toBe('1');
      expect(win.getComputedStyle(element)['max-height']).toBe('100%');
      expect(win.getComputedStyle(element)['max-width']).toBe('100%');
      expect(win.getComputedStyle(element)['min-height']).toBe('100%');
      expect(win.getComputedStyle(element)['min-width']).toBe('100%');
      expect(win.getComputedStyle(element)['height']).toMatch(/px$/g);
      expect(win.getComputedStyle(element)['width']).toMatch(/px$/g);
      expect(graypaneStubs.show).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.show).toHaveBeenCalledWith(ANIMATE);
    });

    it('should resize the element', async () => {
      const openedDialog = await dialog.open();
      await openedDialog.openView(view);
      const expectedDialogHeight = 99;
      await openedDialog.resizeView(view, expectedDialogHeight, NO_ANIMATE);
      // TODO(dparikh): When animation is implemented, need to wait for
      // resized() call.
      const measuredDialogHeight =
        // Round the measured height to allow for subpixel differences
        // between browsers & environments.
        Math.round(
          parseFloat(win.getComputedStyle(dialog.getElement())['height'])
        ) + 'px';
      expect(measuredDialogHeight).toBe(`${expectedDialogHeight}px`);

      // Check if correct document padding was added.
      expect(win.document.documentElement.style.paddingBottom).toBe(
        `${expectedDialogHeight + 20}px`
      );
    });

    it('should return null if passed wrong view', async () => {
      const wrongView = {};
      expect(await dialog.resizeView(wrongView)).toBeNull();
    });

    it('resizes the element to expand with an animation', async () => {
      const newHeight = 110;

      immediate();
      await dialog.open();
      await dialog.openView(view);

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      await dialog.resizeView(view, newHeight, ANIMATE);

      expect(setStylePropertySpy).toHaveBeenCalledTimes(5);
      // Verify intermediate translate value was set.
      expect(setStylePropertySpy).toHaveBeenCalledWith(
        'transform',
        'translateY(10px)',
        'important'
      );
      expect(getStyle(dialog.getElement(), 'transform')).toBe(
        'translateY(0px)'
      );
      expect(getStyle(dialog.getElement(), 'height')).toBe(`${newHeight}px`);
      // Check if correct document padding was added.
      expect(win.document.documentElement.style.paddingBottom).toBe(
        `${newHeight + 20}px`
      );
    });

    it('resizes the element to collapse with animation', async () => {
      const newHeight = 90;

      immediate();
      await dialog.open();
      await dialog.openView(view);

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      await dialog.resizeView(view, newHeight, ANIMATE);

      expect(setStylePropertySpy).toHaveBeenCalledTimes(5);
      // Verify intermediate translate value was set.
      expect(setStylePropertySpy).toHaveBeenCalledWith(
        'transform',
        'translateY(10px)',
        'important'
      );
      expect(getStyle(dialog.getElement(), 'transform')).toBe(
        'translateY(0px)'
      );
      expect(getStyle(dialog.getElement(), 'height')).toBe(`${newHeight}px`);
      // Check if correct document padding was added.
      expect(win.document.documentElement.style.paddingBottom).toBe(
        `${newHeight + 20}px`
      );
    });

    it('cancels stale expansion animations', async () => {
      const newHeight1 = 111;
      const newHeight2 = 112;

      immediate();
      await dialog.open();
      await dialog.openView(view);

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      dialog.resizeView(view, newHeight1, ANIMATE);
      await dialog.resizeView(view, newHeight2, ANIMATE);

      expect(setStylePropertySpy).toHaveBeenCalledTimes(5);
      expect(getStyle(dialog.getElement(), 'height')).toBe(`${newHeight2}px`);
    });

    it('cancels stale collapse animations', async () => {
      const newHeight1 = 90;
      const newHeight2 = 89;

      immediate();
      await dialog.open();
      await dialog.openView(view);

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      dialog.resizeView(view, newHeight1, ANIMATE);
      await dialog.resizeView(view, newHeight2, ANIMATE);

      expect(setStylePropertySpy).toHaveBeenCalledTimes(5);
      expect(getStyle(dialog.getElement(), 'height')).toBe(`${newHeight2}px`);
    });

    it('should open the dialog', async () => {
      const openedDialog = await dialog.open();
      expect(openedDialog.getContainer().tagName).toBe('SWG-CONTAINER');

      // Should have top level friendly iframe created.
      const iframe = openedDialog.getElement();
      expect(iframe.getAttribute('src')).toBe('about:blank');
      expect(iframe.nodeName).toBe('IFRAME');

      // Should have document loaded.
      const iframeDoc = openedDialog.getIframe().getDocument();
      expect(iframeDoc.nodeType).toBe(9);
      expect(iframeDoc.nodeName).toBe('#document');

      // Should have container created.
      const container = openedDialog.getContainer();
      expect(container.nodeType).toBe(1);
      expect(container.nodeName).toBe('SWG-CONTAINER');
    });

    it('focuses the iframe contents after dialog is opened', async () => {
      immediate();
      await dialog.open();
      expect(doc.activeElement).toBe(dialog.getElement());
    });

    it('should throw if container is missing', async () => {
      expect(() => dialog.getContainer()).toThrow('not opened yet');
    });

    it('should remove the dialog', async () => {
      const openedDialog = await dialog.open();
      expect(openedDialog.getContainer().tagName).toBe('SWG-CONTAINER');

      // Should have top level friendly iframe created.
      const iframe = openedDialog.getElement();
      expect(iframe.getAttribute('src')).toBe('about:blank');
      expect(iframe.nodeName).toBe('IFRAME');
      expect(doc.querySelector('iframe')).toBe(iframe);
      expect(openedDialog.getIframe().isConnected()).toBe(true);

      // Remove the element from the dom.
      await dialog.close(NO_ANIMATE);

      expect(doc.querySelector('iframe')).toBeNull();
      expect(openedDialog.getIframe().isConnected()).toBe(false);

      // Check if document padding was removed.
      expect(win.document.documentElement.style.paddingBottom).toBe('');
      expect(graypaneStubs.destroy).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.hide).not.toHaveBeenCalled();
    });

    it('should remove the dialog with animation', async () => {
      immediate();

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      await dialog.open();
      await dialog.close(ANIMATE);

      expect(win.document.documentElement.contains(dialog.getElement())).toBe(
        false
      );
      // Check if document padding was removed.
      expect(win.document.documentElement.style.paddingBottom).toBe('');
      expect(graypaneStubs.destroy).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.hide).toHaveBeenCalledTimes(1);
      expect(graypaneStubs.hide).toHaveBeenCalledWith(ANIMATE);

      expect(setStylePropertySpy).toHaveBeenCalledWith(
        'transform',
        'translateY(100%)',
        'important'
      );
    });

    it('throws if iframe already connected', async () => {
      immediate();
      vi.spyOn(dialog.iframe_, 'isConnected').mockReturnValue(true);
      await expect(dialog.open()).rejects.toThrow('already opened');
    });

    it('should have Loading view element added', async () => {
      const openedDialog = await dialog.open();
      const iframeDoc = openedDialog.getIframe().getDocument();
      const loadingView = iframeDoc.querySelector('swg-loading');
      expect(loadingView.nodeName).toBe('SWG-LOADING');

      expect(loadingView.children.length).toBe(1);
    });

    it('omits centered-on-desktop on LoadingView by default', async () => {
      const openedDialog = await dialog.open();
      const loadingContainer = openedDialog
        .getIframe()
        .getDocument()
        .querySelector('swg-loading-container');
      expect(loadingContainer.classList.contains('centered-on-desktop')).toBe(
        false
      );
    });

    it('should display loading view', async () => {
      const openedDialog = await dialog.open();
      const iframeDoc = openedDialog.getIframe().getDocument();
      const loadingContainer = iframeDoc.querySelector('swg-loading-container');

      let styleDuringInit;
      view.init = () => {
        styleDuringInit = loadingContainer.getAttribute('style');
        return Promise.resolve(dialog);
      };
      view.hasLoadingIndicator = () => true;

      await openedDialog.openView(view);
      expect(styleDuringInit).toBe('');
      expect(loadingContainer.getAttribute('style')).toBe(
        'display: none !important;'
      );
    });

    it('should not display loading view if previous view did', async () => {
      const openedDialog = await dialog.open();
      view.hasLoadingIndicator = () => {
        return true;
      };
      await openedDialog.openView(view);
      const view2 = {
        getElement: () => element,
        resized: () => {},
        shouldFadeBody: () => true,
        shouldAnimateFade: () => false,
      };
      let styleDuringInit;
      view2.init = () => {
        styleDuringInit = openedDialog
          .getIframe()
          .getDocument()
          .querySelector('swg-loading-container')
          .getAttribute('style');
        return Promise.resolve(dialog);
      };

      await openedDialog.openView(view2);
      expect(styleDuringInit).toBe('display: none !important;');
    });

    describe('fade background experiment disabled', () => {
      beforeEach(() => {
        setExperimentsStringForTesting('');
      });

      it('should not suppress click events or close window when true', async () => {
        let wasClicked = false;
        const clickFun = function () {
          wasClicked = true;
        };
        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: true, shouldDisableBodyScrolling: true}
        );
        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);
        doc.body.addEventListener('click', clickFun);
        // This class is added when the screen is opened.
        expect(
          doc.documentElement.classList.contains('swg-disable-scroll')
        ).toBe(true);

        el.click();

        expect(
          doc.documentElement.classList.contains('swg-disable-scroll')
        ).toBe(true);
        expect(wasClicked).toBe(true);
      });

      it('should not suppress click events or close window when false', async () => {
        let wasClicked = false;
        const clickFun = function () {
          wasClicked = true;
        };
        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: false, shouldDisableBodyScrolling: true}
        );
        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);
        doc.body.addEventListener('click', clickFun);
        // This class is added when the screen is opened.
        expect(
          doc.documentElement.classList.contains('swg-disable-scroll')
        ).toBe(true);

        el.click();

        expect(
          doc.documentElement.classList.contains('swg-disable-scroll')
        ).toBe(true);
        expect(wasClicked).toBe(true);
      });
    });

    describe('fade background experiment enabled', () => {
      beforeEach(() => {
        setExperimentsStringForTesting(
          ArticleExperimentFlags.BACKGROUND_CLICK_BEHAVIOR_EXPERIMENT
        );
      });

      it('should not suppress click events by default', async () => {
        let wasClicked = false;
        const clickFun = function () {
          wasClicked = true;
        };
        dialog = new Dialog(
          globalDoc,
          'en',
          undefined,
          undefined,
          undefined,
          Promise.resolve(true)
        );
        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);
        doc.body.addEventListener('click', clickFun);
        el.click();

        expect(wasClicked).toBe(true);
      });

      it('should suppress event bubbling if not closable', async () => {
        let wasClicked = false;
        const clickFun = function () {
          wasClicked = true;
        };
        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: false},
          Promise.resolve(true)
        );
        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);
        doc.body.addEventListener('click', clickFun);
        el.click();

        expect(wasClicked).toBe(false);
      });

      it('should suppress event bubbling if closable', async () => {
        let wasClicked = false;
        const clickFun = function () {
          wasClicked = true;
        };
        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: true},
          Promise.resolve(true)
        );
        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);
        doc.body.addEventListener('click', clickFun);
        el.click();

        expect(wasClicked).toBe(false);
      });

      it('respects not closable', async () => {
        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: false, shouldDisableBodyScrolling: true},
          Promise.resolve(true)
        );
        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);
        // This class is added when the screen is opened.
        expect(lastMessage).toBe(null);

        el.click();

        expect(lastMessage).toBe(null);
      });

      it('respects closable', async () => {
        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: true, shouldDisableBodyScrolling: true},
          Promise.resolve(true)
        );

        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);

        expect(lastMessage).toBe(null);

        await el.click();

        //swg-js is expected to post a message of CloseWindowRequest to activity
        //port.  Boq listens for the message and then clicks the close button so
        //it can handle logging.
        expect(lastMessage).toEqual(new CloseWindowRequest());
      });

      it('respects closable with domain', async () => {
        element.src = 'http://www.test.com';
        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: true, shouldDisableBodyScrolling: true},
          Promise.resolve(true)
        );

        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(view);

        expect(lastMessage).toBe(null);

        await el.click();

        //swg-js is expected to post a message of CloseWindowRequest to activity
        //port.  Boq listens for the message and then clicks the close button so
        //it can handle logging.
        expect(lastMessage).toEqual(new CloseWindowRequest());

        element.src = null;
      });

      it('does not throw when clicking graypane on a view without execute', async () => {
        class SimpleView extends View {
          getElement() {
            return element;
          }
          init(d) {
            return Promise.resolve(d);
          }
          whenComplete() {
            return Promise.resolve();
          }
          shouldFadeBody() {
            return true;
          }
          hasLoadingIndicator() {
            return false;
          }
          shouldAnimateFade() {
            return true;
          }
        }
        const simpleView = new SimpleView();
        simpleView.resized();

        dialog = new Dialog(
          globalDoc,
          'en',
          {},
          {},
          {closeOnBackgroundClick: true},
          Promise.resolve(true)
        );
        const el = dialog.graypane_.getElement();
        const openedDialog = await dialog.open(NO_ANIMATE);
        await openedDialog.openView(simpleView);

        expect(() => el.click()).not.toThrow();
        expect(lastMessage).toBeNull();
      });
    });

    describe('body scrolling disabled', () => {
      describe('openView', () => {
        it('adds swg-disable-scroll class if config specifies scrolling should be disabled', async () => {
          dialog = new Dialog(
            globalDoc,
            /* titleLang */ 'en',
            /* importantStyles */ {},
            /* styles */ {},
            {shouldDisableBodyScrolling: true}
          );
          await dialog.open();
          view.shouldDisableBodyScrolling = () => true;
          await dialog.openView(view);
          expect(
            doc.documentElement.classList.contains('swg-disable-scroll')
          ).toBe(true);
        });

        it('does not add swg-disable-scroll otherwise', async () => {
          dialog = new Dialog(
            globalDoc,
            /* titleLang */ 'en',
            /* importantStyles */ {},
            /* styles */ {},
            {shouldDisableBodyScrolling: false}
          );
          await dialog.open();
          view.shouldDisableBodyScrolling = () => false;
          await dialog.openView(view);
          expect(
            doc.documentElement.classList.contains('swg-disable-scroll')
          ).toBe(false);
        });
      });

      describe('close', () => {
        it('removes swg-disable-scroll class', async () => {
          immediate();
          dialog = new Dialog(
            globalDoc,
            /* titleLang */ 'en',
            /* importantStyles */ {},
            /* styles */ {},
            {shouldDisableBodyScrolling: true}
          );
          await dialog.open();
          view.shouldDisableBodyScrolling = () => true;
          await dialog.openView(view);
          expect(
            doc.documentElement.classList.contains('swg-disable-scroll')
          ).toBe(true);
          await dialog.close();
          expect(
            doc.documentElement.classList.contains('swg-disable-scroll')
          ).toBe(false);
        });
      });
    });
  });

  describe('dialog with maxAllowedHeightRatio', () => {
    const MAX_ALLOWED_HEIGHT_RATIO = 0.5;

    beforeEach(() => {
      dialog = new Dialog(
        globalDoc,
        /* titleLang */ 'en',
        {height: `${documentHeight}px`},
        /* styles */ {},
        {maxAllowedHeightRatio: MAX_ALLOWED_HEIGHT_RATIO}
      );
    });

    it('resizes based on the maxAllowedHeightRatio', async () => {
      const openedDialog = await dialog.open();
      await openedDialog.openView(view);

      const viewportHeight = globalDoc.getWin().innerHeight;
      // Resize view to a height that is larger than the viewport height.
      await openedDialog.resizeView(view, viewportHeight * 2, NO_ANIMATE);

      const measuredDialogHeight =
        // Round the measured height to allow for subpixel differences
        // between browsers & environments.
        Math.round(
          parseFloat(win.getComputedStyle(dialog.getElement())['height'])
        ) + 'px';
      const expectedDialogHeight = viewportHeight * MAX_ALLOWED_HEIGHT_RATIO;
      expect(measuredDialogHeight).toBe(`${expectedDialogHeight}px`);
    });
  });

  describe('dialog with supportsWideScreen=true', () => {
    beforeEach(() => {
      dialog = new Dialog(
        globalDoc,
        /* titleLang */ 'en',
        {height: `${documentHeight}px`},
        /* styles */ {},
        {desktopConfig: {supportsWideScreen: true}}
      );
    });

    it('creates iframe with swg-wide-dialog class', async () => {
      const iframe = dialog.getElement();
      expect(iframe.classList.contains('swg-dialog')).toBe(true);
      expect(iframe.classList.contains('swg-wide-dialog')).toBe(true);
    });
  });

  describe('dialog with iframeCssClassOverride', () => {
    const iframeCssClassOverride = 'iframe-css-class';

    beforeEach(() => {
      dialog = new Dialog(
        globalDoc,
        /* titleLang */ 'en',
        {height: `${documentHeight}px`},
        /* styles */ {},
        {iframeCssClassOverride}
      );
    });

    it('creates iframe with the iframe css class override', async () => {
      const iframe = dialog.getElement();
      expect(iframe.classList.contains(iframeCssClassOverride)).toBe(true);
      expect(iframe.classList.contains('swg-dialog')).toBe(false);
    });
  });

  /** @param {!HTMLIFrameElement} iframe */
  function expectPositionBottom(iframe) {
    expect(getStyle(iframe, 'top')).toBe('auto');
    expect(getStyle(iframe, 'bottom')).toBe('0px');
    expect(getStyle(iframe, 'transform')).toBe('translateY(0px)');
  }

  /** @param {!HTMLIFrameElement} iframe */
  function expectPositionCenter(iframe) {
    expect(getStyle(iframe, 'top')).toBe('50%');
    expect(getStyle(iframe, 'bottom')).toBe('0px');
    expect(getStyle(iframe, 'transform')).toBe('translateY(-50%)');
  }

  describe('dialog with isCenterPositioned=true on non-desktop', () => {
    let matchMedia;

    beforeEach(() => {
      matchMedia = new FakeMediaMatcher(/* matches */ false);
      vi.spyOn(win, 'matchMedia').mockReturnValue(matchMedia);

      dialog = new Dialog(
        globalDoc,
        /* titleLang */ 'en',
        {height: `${documentHeight}px`},
        /* styles */ {},
        {desktopConfig: {isCenterPositioned: true}}
      );
    });

    it('is positioned at the bottom after open', async () => {
      immediate();
      await dialog.open();
      await dialog.animating_;

      expectPositionBottom(dialog.getElement());
    });

    it('repositions to center after window resizes to match mediaQuery', async () => {
      immediate();
      await dialog.open();
      await dialog.animating_;
      expect(matchMedia.hasListeners()).toBe(true);

      matchMedia.toggleMatches();
      matchMedia.triggerListeners();

      expectPositionCenter(dialog.getElement());
    });

    it('removes matchMedia listener on close', async () => {
      immediate();
      await dialog.open();
      await dialog.animating_;
      await dialog.close(false);

      expect(matchMedia.hasListeners()).toBe(false);
    });

    it('does not add centered-on-desktop class to the LoadingView', async () => {
      immediate();
      const openedDialog = await dialog.open();
      const loadingContainer = openedDialog
        .getIframe()
        .getDocument()
        .querySelector('swg-loading-container');
      expect(loadingContainer.classList.contains('centered-on-desktop')).toBe(
        false
      );
    });

    it('adds padding-bottom to document root on resize', async () => {
      immediate();
      await dialog.open();
      await dialog.openView(view);

      const newHeight = 110;
      await dialog.resizeView(view, newHeight, ANIMATE);

      expect(win.document.documentElement.style.paddingBottom).toBe(
        `${newHeight + 20}px`
      );
    });
  });

  describe('dialog with isCenterPositioned=true on desktop', () => {
    let matchMedia;

    beforeEach(() => {
      matchMedia = new FakeMediaMatcher(/* matches */ true);
      vi.spyOn(win, 'matchMedia').mockReturnValue(matchMedia);

      dialog = new Dialog(
        globalDoc,
        /* titleLang */ 'en',
        {height: `${documentHeight}px`},
        /* styles */ {},
        {desktopConfig: {isCenterPositioned: true}}
      );
      immediate();
    });

    it('is vertically centered after open', async () => {
      await dialog.open();
      await dialog.animating_;

      expectPositionCenter(dialog.getElement());
    });

    it('repositions to bottom after window resizes to no longer match mediaQuery', async () => {
      await dialog.open();
      await dialog.animating_;
      expect(matchMedia.hasListeners()).toBe(true);

      matchMedia.toggleMatches();
      matchMedia.triggerListeners();

      expectPositionBottom(dialog.getElement());
    });

    it('removes matchMedia listener on close', async () => {
      await dialog.open();
      await dialog.animating_;
      await dialog.close(false);

      expect(matchMedia.hasListeners()).toBe(false);
    });

    it('adds centered-on-desktop class to the LoadingView', async () => {
      const openedDialog = await dialog.open();
      const loadingContainer = openedDialog
        .getIframe()
        .getDocument()
        .querySelector('swg-loading-container');
      expect(loadingContainer.classList.contains('centered-on-desktop')).toBe(
        true
      );
    });

    it('stays vertically centered during expand animation', async () => {
      await dialog.open();
      await dialog.openView(view);

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      await dialog.resizeView(view, 110, ANIMATE);

      // Verify intermediate translateY for bottom dialog is not set.
      expect(setStylePropertySpy).not.toHaveBeenCalledWith(
        'transform',
        'translateY(10px)',
        'important'
      );
    });

    it('stays vertically centered after expand animation', async () => {
      const newHeight = 110;
      await dialog.open();
      await dialog.openView(view);
      await dialog.resizeView(view, newHeight, ANIMATE);

      const iframe = dialog.getElement();
      expectPositionCenter(iframe);
      expect(getStyle(iframe, 'height')).toBe(`${newHeight}px`);
    });

    it('stays vertically centered during collapse animation', async () => {
      await dialog.open();
      await dialog.openView(view);

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      await dialog.resizeView(view, 90, ANIMATE);

      // Verify intermediate translateY for bottom dialog is not set.
      expect(setStylePropertySpy).not.toHaveBeenCalledWith(
        'transform',
        'translateY(10px)',
        'important'
      );
    });

    it('stays vertically centered after collapse animation', async () => {
      const newHeight = 90;
      await dialog.open();
      await dialog.openView(view);
      await dialog.resizeView(view, newHeight, ANIMATE);

      const iframe = dialog.getElement();
      expectPositionCenter(iframe);
      expect(getStyle(iframe, 'height')).toBe(`${newHeight}px`);
    });

    it('does not add padding-bottom to document root on resize', async () => {
      await dialog.open();
      await dialog.openView(view);

      const newHeight = 110;
      await dialog.resizeView(view, newHeight, ANIMATE);

      expect(win.document.documentElement.style.paddingBottom).toBe('');
    });

    it('closes the dialog with a fade out animation', async () => {
      immediate();

      const setStylePropertySpy = vi.spyOn(
        dialog.getElement().style,
        'setProperty'
      );

      await dialog.open();
      await dialog.close(ANIMATE);

      expect(setStylePropertySpy).toHaveBeenCalledWith(
        'opacity',
        '0',
        'important'
      );
    });
  });
});

/** Fake implementation for MediaQueryList. */
class FakeMediaMatcher {
  /** @param {boolean} matches */
  constructor(matches) {
    this.matches = matches;
    this.listeners_ = new Set();
  }

  /** @param {!Function} listener */
  addListener(listener) {
    this.listeners_.add(listener);
  }

  /** @param {!Function} listener */
  removeListener(listener) {
    this.listeners_.delete(listener);
  }

  /** @return {boolean} */
  hasListeners() {
    return !!this.listeners_.size;
  }

  triggerListeners() {
    for (const listener of this.listeners_) {
      listener();
    }
  }

  toggleMatches() {
    this.matches = !this.matches;
  }
}
