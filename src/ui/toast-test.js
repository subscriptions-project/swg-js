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

import * as animation from '../utils/animation';
import {ConfiguredRuntime} from '../runtime/runtime';
import {MockActivityPort} from '../../test/mock-activity-port';
import {PageConfig} from '../model/page-config';
import {Toast} from './toast';

vi.mock('../utils/animation', {spy: true});

const src = 'https://news.google.com/swglib/toastiframe?_=_';

const args = {
  _client: 'SwG 0.0.0',
  publicationId: 'pub1',
  source: 'google',
};

describes.realWin('Toast', (env) => {
  let win;
  let runtime;
  let openIframeSpy;
  let getLanguageSpy;
  let pageConfig;
  let port;
  let toast;
  let iframe;

  beforeEach(() => {
    win = env.win;
    pageConfig = new PageConfig('pub1:label1');
    runtime = new ConfiguredRuntime(win, pageConfig);
    port = new MockActivityPort();
    port.onResizeRequest = () => {};
    port.whenReady = () => Promise.resolve();

    openIframeSpy = vi
      .spyOn(runtime.activities(), 'openIframe')
      .mockResolvedValue(port);
    getLanguageSpy = vi
      .spyOn(runtime.clientConfigManager(), 'getLanguage')
      .mockReturnValue('en');
    toast = new Toast(runtime, src, args);
    iframe = toast.getElement();
  });

  afterEach(() => {
    if (openIframeSpy.mock.calls.length > 0) {
      expect(openIframeSpy).toHaveBeenCalledWith(
        expect.toSatisfy((arg) => arg.tagName == 'IFRAME'),
        'https://news.google.com/swglib/toastiframe?_=_',
        {
          _client: 'SwG 0.0.0',
          publicationId: 'pub1',
          source: 'google',
        }
      );
      expect(getLanguageSpy).toHaveBeenCalled();
    }
  });

  it('should have created Notification View', async () => {
    expect(iframe.nodeType).toBe(1);
    expect(iframe.nodeName).toBe('IFRAME');
  });

  it('should build the content of toast iframe', async () => {
    await toast.open();
    const iframeStyles = getComputedStyle(iframe);
    expect(iframeStyles.opacity).toBe('1');
    expect(iframeStyles.bottom).toBe('0px');
    expect(iframeStyles.display).toBe('block');

    // These two properties are not set !important.
    expect(iframeStyles.width).toBe('300px');
    expect(iframeStyles.left).toBe('0px');

    expect(iframe.getAttribute('title')).toBe(
      'Subscribe with Google Notification'
    );
  });

  it('should resize iframe when port emits resize request', async () => {
    let resizeCallback;
    port.onResizeRequest = (callback) => {
      resizeCallback = callback;
    };
    port.resized = vi.fn();

    let readyResolver;
    port.whenReady = () =>
      new Promise((resolve) => {
        readyResolver = resolve;
      });

    const openPromise = toast.open();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(typeof resizeCallback).toBe('function');

    resizeCallback(56);
    expect(iframe.style.height).toBe('56px');
    expect(port.resized).toHaveBeenCalledTimes(1);

    readyResolver();
    await openPromise;
    // Sized height should be preserved after whenReady resolves
    expect(iframe.style.height).toBe('56px');
  });

  it('should automatically close', async () => {
    // Instantly execute setTimeout callbacks for this test.
    win.setTimeout = (callback) => void callback();

    // Toast should add itself to DOM.
    expect(iframe.parentElement).toBeFalsy();
    await toast.open();
    expect(iframe.parentElement).toBeTruthy();

    // Toast should remove itself from DOM after all its animations finish.
    await toast.animating_;
    expect(iframe.parentElement).toBeFalsy();
  });

  it('should animate desktop publisher toast with translateX', async () => {
    vi.spyOn(win, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(min-width: 641px) and (min-height: 641px)',
    }));
    const transitionSpy = vi.mocked(animation.transition).mockResolvedValue();
    const publisherToast = new Toast(runtime, src, args, 'publisher-toast');

    await publisherToast.open();

    expect(transitionSpy).toHaveBeenCalledWith(
      publisherToast.getElement(),
      {
        'transform': 'translateX(0)',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );

    await publisherToast.close();

    expect(transitionSpy).toHaveBeenCalledWith(
      publisherToast.getElement(),
      {
        'transform': 'translateX(calc(100% + 30px))',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );
  });

  it('should animate mobile publisher toast with translateY', async () => {
    vi.spyOn(win, 'matchMedia').mockImplementation(() => ({matches: false}));
    const transitionSpy = vi.mocked(animation.transition).mockResolvedValue();
    const publisherToast = new Toast(runtime, src, args, 'publisher-toast');

    await publisherToast.open();

    expect(transitionSpy).toHaveBeenCalledWith(
      publisherToast.getElement(),
      {
        'transform': 'translateY(0)',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );

    await publisherToast.close();

    expect(transitionSpy).toHaveBeenCalledWith(
      publisherToast.getElement(),
      {
        'transform': 'translateY(100%)',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );
  });

  it('should animate standard desktop swg-toast with translateY', async () => {
    vi.spyOn(win, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(min-width: 641px) and (min-height: 641px)',
    }));
    const transitionSpy = vi.mocked(animation.transition).mockResolvedValue();
    const swgToast = new Toast(runtime, src, args, 'swg-toast');

    await swgToast.open();

    expect(transitionSpy).toHaveBeenCalledWith(
      swgToast.getElement(),
      {
        'transform': 'translateY(0)',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );
  });

  it('should maintain desktop animation axis on close even if window is resized', async () => {
    let isDesktop = true;
    vi.spyOn(win, 'matchMedia').mockImplementation((query) => ({
      matches:
        query === '(min-width: 641px) and (min-height: 641px)' && isDesktop,
    }));
    const transitionSpy = vi.mocked(animation.transition).mockResolvedValue();
    const publisherToast = new Toast(runtime, src, args, 'publisher-toast');

    await publisherToast.open();
    // Simulate user resizing window to mobile size while toast is open.
    isDesktop = false;

    await publisherToast.close();

    expect(transitionSpy).toHaveBeenCalledWith(
      publisherToast.getElement(),
      {
        'transform': 'translateX(calc(100% + 30px))',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );
  });

  it('should preserve transparent background and normal color-scheme on publisher-toast when host document uses dark color-scheme', async () => {
    win.document.documentElement.style.colorScheme = 'dark';
    const publisherToast = new Toast(runtime, src, args, 'publisher-toast');

    await publisherToast.open();

    const iframeStyles = getComputedStyle(publisherToast.getElement());
    expect(iframeStyles.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(iframeStyles.colorScheme).toBe('normal');
  });

  it('should animate subscription linking toast with translateY on desktop', async () => {
    vi.spyOn(win, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(min-width: 641px) and (min-height: 641px)',
    }));
    const transitionSpy = vi.mocked(animation.transition).mockResolvedValue();
    const slToast = new Toast(
      runtime,
      src,
      args,
      'swg-subscription-linking-toast'
    );

    await slToast.open();

    expect(transitionSpy).toHaveBeenCalledWith(
      slToast.getElement(),
      {
        'transform': 'translateY(0)',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );

    await slToast.close();

    expect(transitionSpy).toHaveBeenCalledWith(
      slToast.getElement(),
      {
        'transform': 'translateY(100%)',
        'opacity': '1',
        'visibility': 'visible',
      },
      400,
      'ease-out'
    );
  });

  it('should position subscription linking toast at bottom-center on desktop (LTR and RTL) with transparent background', async () => {
    env.iframe.style.width = '800px';
    env.iframe.style.height = '800px';
    win.document.documentElement.style.colorScheme = 'dark';
    const slToast = new Toast(
      runtime,
      src,
      args,
      'swg-subscription-linking-toast'
    );

    await slToast.open();

    const el = slToast.getElement();
    const iframeStyles = getComputedStyle(el);
    expect(iframeStyles.position).toBe('fixed');
    expect(iframeStyles.bottom).toBe('8px');
    expect(iframeStyles.maxWidth).toBe('360px');
    expect(iframeStyles.maxHeight).toBe('none');
    expect(iframeStyles.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(iframeStyles.colorScheme).toBe('normal');

    const rect = el.getBoundingClientRect();
    expect(rect.width).toBe(360);
    expect(
      Math.abs(rect.left - (win.innerWidth - rect.right))
    ).toBeLessThanOrEqual(1);

    win.document.documentElement.setAttribute('dir', 'rtl');
    const rtlRect = el.getBoundingClientRect();
    expect(rtlRect.width).toBe(360);
    expect(
      Math.abs(rtlRect.left - (win.innerWidth - rtlRect.right))
    ).toBeLessThanOrEqual(1);
  });

  it('should position subscription linking toast at bottom-center on phone viewports', async () => {
    env.iframe.style.width = '375px';
    env.iframe.style.height = '667px';
    const slToast = new Toast(
      runtime,
      src,
      args,
      'swg-subscription-linking-toast'
    );

    await slToast.open();

    const el = slToast.getElement();
    expect(getComputedStyle(el).bottom).toBe('0px');
    const rect = el.getBoundingClientRect();
    expect(rect.width).toBe(360);
    expect(
      Math.abs(rect.left - (win.innerWidth - rect.right))
    ).toBeLessThanOrEqual(1);

    env.iframe.style.width = '320px';
    env.iframe.style.height = '568px';
    const smallRect = el.getBoundingClientRect();
    expect(smallRect.width).toBe(320);
    expect(smallRect.left).toBe(0);
    expect(smallRect.right).toBe(320);
  });
});
