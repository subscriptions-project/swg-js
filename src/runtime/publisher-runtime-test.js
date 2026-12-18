/**
 * Copyright 2024 The Subscribe with Google Authors. All Rights Reserved.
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
import {ActivityPorts} from '../components/activities';
import {AddPreferredSourceButton} from '../ui/add-preferred-source-button';
import {AddPreferredSourceFlow} from './add-preferred-source-flow';
import {
  AddPreferredSourceResponse,
  AddPreferredSourceStatus,
  AnalyticsEvent,
  PreferredSourcesAddSourceTrigger,
} from '../proto/api_messages';
import {AnalyticsService} from './analytics-service';
import {ClientEventManager} from './client-event-manager';
import {PublisherRuntime, installPublisherRuntime} from './publisher-runtime';
import {Toast} from '../ui/toast';

describes.realWin('installPublisherRuntime', (env) => {
  let win;

  beforeEach(() => {
    win = env.win;
  });

  function dep(callback) {
    (win.PREFERRED_SOURCE = win.PREFERRED_SOURCE || []).push(callback);
  }

  it('should be able to install', () => {
    installPublisherRuntime(win);
    expect(win.PREFERRED_SOURCE).not.toBeUndefined();
    expect(typeof win.PREFERRED_SOURCE.push).toBe('function');
  });

  it('should supply a functioning PreferredSourceApi to callbacks', async () => {
    const apiPromise = new Promise((resolve) => {
      dep((api) => resolve(api));
    });
    installPublisherRuntime(win);
    const api = await apiPromise;
    expect(api).not.toBeUndefined();
    expect(typeof api.init).toBe('function');
    expect(typeof api.addPreferredSource).toBe('function');
  });

  it('should only install once if called multiple times', () => {
    const firstApi = installPublisherRuntime(win);
    const firstObj = win.PREFERRED_SOURCE;
    const secondApi = installPublisherRuntime(win);

    expect(win.PREFERRED_SOURCE).toBe(firstObj);
    expect(secondApi).toBe(firstApi);
  });

  it('should auto-init by default if no script attributes are present', () => {
    const pubInitStub = vi
      .spyOn(PublisherRuntime.prototype, 'init')
      .mockImplementation(() => {});
    const script = win.document.createElement('script');
    script.src = 'https://news.google.com/swg/js/v1/publisher.js';
    win.document.body.appendChild(script);

    installPublisherRuntime(win);
    expect(pubInitStub).toHaveBeenCalledTimes(1);
    script.remove();
  });

  it('should not auto-init if script has preferred-sources-control="manual"', () => {
    const pubInitStub = vi
      .spyOn(PublisherRuntime.prototype, 'init')
      .mockImplementation(() => {});
    const script = win.document.createElement('script');
    script.src = 'https://news.google.com/swg/js/v1/publisher.js';
    script.setAttribute('preferred-sources-control', 'manual');
    win.document.body.appendChild(script);

    win.PREFERRED_SOURCE = undefined; // reset
    installPublisherRuntime(win);
    expect(pubInitStub).not.toHaveBeenCalled();
    script.remove();
  });

  it('should return the public API directly and via .ready() promise', async () => {
    win.PREFERRED_SOURCE = undefined;
    const api = installPublisherRuntime(win);
    const promiseApi = await win.PREFERRED_SOURCE.ready();

    expect(Object.keys(api)).toEqual(['init', 'addPreferredSource']);
    expect(typeof api.init).toBe('function');
    expect(typeof api.addPreferredSource).toBe('function');
    expect(promiseApi).toBe(api);
  });

  it('should suppress auto-init when options.autoStart is false', () => {
    const pubInitStub = vi
      .spyOn(PublisherRuntime.prototype, 'init')
      .mockImplementation(() => {});
    win.PREFERRED_SOURCE = undefined;

    installPublisherRuntime(win, {autoStart: false});

    expect(pubInitStub).not.toHaveBeenCalled();
  });

  it('should emit 0 analytics events and inject 0 iframes when installed on a 0-button page', () => {
    const logSwgEventSpy = vi.spyOn(
      ClientEventManager.prototype,
      'logSwgEvent'
    );
    const analyticsStartSpy = vi.spyOn(AnalyticsService.prototype, 'start');
    win.PREFERRED_SOURCE = undefined;

    installPublisherRuntime(win);

    expect(logSwgEventSpy).not.toHaveBeenCalled();
    expect(analyticsStartSpy).not.toHaveBeenCalled();
    expect(win.document.querySelectorAll('iframe').length).toBe(0);
  });

  it('should emit 0 analytics events and inject 0 iframes with preferred-sources-control="manual" until api.init() is invoked', async () => {
    const executeSpy = vi.fn();
    vi.spyOn(ActivityPorts.prototype, 'openIframe').mockResolvedValue({
      on: vi.fn(),
      whenReady: () => Promise.resolve(),
      execute: executeSpy,
    });
    const logSwgEventSpy = vi.spyOn(
      ClientEventManager.prototype,
      'logSwgEvent'
    );
    const script = win.document.createElement('script');
    script.setAttribute('preferred-sources-control', 'manual');
    const button = win.document.createElement('div');
    button.setAttribute('google-add-preferred-source-btn', '');
    win.document.body.appendChild(script);
    win.document.body.appendChild(button);

    win.PREFERRED_SOURCE = undefined;
    const api = installPublisherRuntime(win);

    expect(logSwgEventSpy).not.toHaveBeenCalled();
    expect(win.document.querySelectorAll('iframe').length).toBe(0);

    api.init();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(win.document.querySelectorAll('iframe').length).toBe(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON,
      false,
      expect.anything()
    );
    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(executeSpy.mock.calls[0][0].getEvent()).toBe(
      AnalyticsEvent.IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON
    );
    script.remove();
    button.remove();
  });

  it('should emit 0 analytics events and inject 0 iframes with preferred-sources-control="manual" until api.addPreferredSource() is invoked', async () => {
    vi.spyOn(ActivityPorts.prototype, 'openIframe').mockResolvedValue({
      on: vi.fn(),
      whenReady: () => Promise.resolve(),
      execute: vi.fn(),
    });
    vi.spyOn(AddPreferredSourceFlow.prototype, 'start').mockImplementation(
      () => {
        const response = new AddPreferredSourceResponse();
        response.setStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
        );
        response.setSiteName('TestSite');
        return Promise.resolve(response);
      }
    );
    vi.spyOn(Toast.prototype, 'open').mockResolvedValue();
    const logSwgEventSpy = vi.spyOn(
      ClientEventManager.prototype,
      'logSwgEvent'
    );
    const script = win.document.createElement('script');
    script.setAttribute('preferred-sources-control', 'manual');
    const button = win.document.createElement('div');
    button.setAttribute('google-add-preferred-source-btn', '');
    win.document.body.appendChild(script);
    win.document.body.appendChild(button);

    win.PREFERRED_SOURCE = undefined;
    const api = installPublisherRuntime(win);

    expect(logSwgEventSpy).not.toHaveBeenCalled();
    expect(win.document.querySelectorAll('iframe').length).toBe(0);

    api.addPreferredSource();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(win.document.querySelectorAll('iframe').length).toBe(1);
    expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
    expect(logSwgEventSpy).toHaveBeenCalledWith(
      AnalyticsEvent.ACTION_ADD_PREFERRED_SOURCE,
      false,
      expect.toSatisfy(
        (params) =>
          params.getPreferredSourcesAddSourceTrigger() ===
            PreferredSourcesAddSourceTrigger.PREFERRED_SOURCES_ADD_SOURCE_TRIGGER_API &&
          params.getPreferredSourcesInstallType() === null
      )
    );
    script.remove();
    button.remove();
  });

  it('should remain silent on api.init({lang, theme}) on a 0-button page while preserving options for api.addPreferredSource()', async () => {
    vi.spyOn(ActivityPorts.prototype, 'openIframe').mockResolvedValue({
      on: vi.fn(),
      whenReady: () => Promise.resolve(),
      execute: vi.fn(),
    });
    const openPopupStub = vi
      .spyOn(ActivityPorts.prototype, 'openPopupWithMessaging')
      .mockImplementation(() => {});
    const toastOpenStub = vi.spyOn(Toast.prototype, 'open').mockResolvedValue();
    let pendingOnResponse;
    vi.spyOn(AddPreferredSourceFlow, 'configurePending').mockImplementation(
      (_deps, onResponse) => {
        pendingOnResponse = onResponse;
      }
    );
    vi.spyOn(AddPreferredSourceFlow.prototype, 'start').mockImplementation(
      function () {
        openPopupStub(this.deps_.clientConfigManager().getLanguage());
        const response = new AddPreferredSourceResponse();
        response.setStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
        );
        response.setSiteName('TestSite');
        pendingOnResponse(response);
        return Promise.resolve();
      }
    );
    const logSwgEventSpy = vi.spyOn(
      ClientEventManager.prototype,
      'logSwgEvent'
    );

    win.PREFERRED_SOURCE = undefined;
    const api = installPublisherRuntime(win, {autoStart: false});
    api.init({lang: 'fr', theme: 'dark'});

    expect(logSwgEventSpy).not.toHaveBeenCalled();
    expect(win.document.querySelectorAll('iframe').length).toBe(0);

    api.addPreferredSource();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(openPopupStub).toHaveBeenCalledTimes(1);
    expect(openPopupStub).toHaveBeenCalledWith('fr');
    expect(toastOpenStub).toHaveBeenCalledTimes(1);
    const toastInstance = toastOpenStub.mock.contexts[0];
    expect(toastInstance.src_).toContain('hl=fr');
    expect(toastInstance.src_).toContain('theme=dark');
  });

  it('should start AnalyticsService before attaching buttons so IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON is delivered', async () => {
    const executeSpy = vi.fn();
    vi.spyOn(ActivityPorts.prototype, 'openIframe').mockResolvedValue({
      on: vi.fn(),
      whenReady: () => Promise.resolve(),
      execute: executeSpy,
    });
    const setReadySpy = vi.spyOn(
      AnalyticsService.prototype,
      'setReadyForLogging'
    );
    const analyticsStartSpy = vi.spyOn(AnalyticsService.prototype, 'start');
    const attachSpy = vi.spyOn(AddPreferredSourceButton.prototype, 'attach');
    const button = win.document.createElement('div');
    button.setAttribute('google-add-preferred-source-btn', '');
    win.document.body.appendChild(button);

    win.PREFERRED_SOURCE = undefined;
    installPublisherRuntime(win);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(setReadySpy).toHaveBeenCalledTimes(1);
    expect(attachSpy).toHaveBeenCalledTimes(1);
    expect(setReadySpy.mock.invocationCallOrder[0]).toBeLessThan(
      attachSpy.mock.invocationCallOrder[0]
    );
    expect(analyticsStartSpy.mock.invocationCallOrder[0]).toBeLessThan(
      attachSpy.mock.invocationCallOrder[0]
    );
    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(executeSpy.mock.calls[0][0].getEvent()).toBe(
      AnalyticsEvent.IMPRESSION_ADD_PREFERRED_SOURCES_BUTTON
    );
    button.remove();
  });

  describe('Favorites label rendering', () => {
    beforeEach(() => {
      vi.spyOn(ActivityPorts.prototype, 'openIframe').mockResolvedValue({
        on: vi.fn(),
        whenReady: () => Promise.resolve(),
        execute: vi.fn(),
      });
    });

    function renderButtonText(dataLabel, initOptions) {
      const button = win.document.createElement('div');
      button.setAttribute('google-favorites-btn', '');
      button.setAttribute('data-lang', 'en');
      button.setAttribute('data-label', dataLabel);
      win.document.body.appendChild(button);
      win.PREFERRED_SOURCE = undefined;
      installPublisherRuntime(win, {autoStart: false}).init(initOptions);
      const text = button.shadowRoot.querySelector(
        '.publisher-btn-text'
      ).textContent;
      button.remove();
      return text;
    }

    it('renders the resolved label from data-label', () => {
      expect(renderButtonText('Creator', {label: 'source'})).toBe(
        'Add creator to favorites'
      );
    });

    it('renders the init label when data-label is blank', () => {
      expect(renderButtonText(' ', {label: 'source'})).toBe(
        'Add source to favorites'
      );
    });
  });

  it('should return defensive fallback dummy object if PREFERRED_SOURCE is initialized without an api property', () => {
    win.PREFERRED_SOURCE = {};
    const api = installPublisherRuntime(win);
    expect(api).not.toBeUndefined();
    expect(typeof api.init).toBe('function');
    expect(typeof api.addPreferredSource).toBe('function');
    expect(() => api.init()).not.toThrow();
    expect(() => api.addPreferredSource()).not.toThrow();
  });

  it('should return existing api object when PREFERRED_SOURCE has api property', () => {
    const mockApi = {
      init: () => {},
      addPreferredSource: () => {},
    };
    win.PREFERRED_SOURCE = {api: mockApi};
    const api = installPublisherRuntime(win);
    expect(api).toBe(mockApi);
  });

  it('should handle non-function callbacks in initial PREFERRED_SOURCE array', () => {
    let callbackInvoked = false;
    win.PREFERRED_SOURCE = [
      null,
      123,
      (api) => {
        callbackInvoked = true;
        expect(api).not.toBeUndefined();
      },
    ];
    installPublisherRuntime(win);
    expect(callbackInvoked).toBe(true);
  });

  it('should handle non-function arguments pushed after installation', () => {
    installPublisherRuntime(win);
    expect(() => {
      win.PREFERRED_SOURCE.push('invalid', null, 456);
    }).not.toThrow();
  });

  it('should execute functions pushed after installation', () => {
    installPublisherRuntime(win);
    let callbackInvoked = false;
    win.PREFERRED_SOURCE.push((api) => {
      callbackInvoked = true;
      expect(api).not.toBeUndefined();
    });
    expect(callbackInvoked).toBe(true);
  });

  describe('Deps implementation', () => {
    let runtime;

    beforeEach(() => {
      runtime = new PublisherRuntime(win);
    });

    it('implements core Deps accessors and lazily caches AnalyticsService singleton', () => {
      expect(win.document.querySelectorAll('iframe').length).toBe(0);
      expect(runtime.win()).toBe(win);
      expect(runtime.doc().getWin()).toBe(win);
      expect(runtime.pageConfig().getPublicationId()).toBe(
        'publication-id-free'
      );
      expect(runtime.activities()).toBeInstanceOf(ActivityPorts);
      const firstAnalytics = runtime.analytics();
      const secondAnalytics = runtime.analytics();
      expect(firstAnalytics).toBeInstanceOf(AnalyticsService);
      expect(secondAnalytics).toBe(firstAnalytics);
      expect(win.document.querySelectorAll('iframe').length).toBe(1);
      expect(runtime.eventManager()).toBeInstanceOf(ClientEventManager);
      expect(typeof runtime.creationTimestamp()).toBe('number');
      expect(runtime.config()).toEqual({enableSwgAnalytics: true});
      expect(runtime.isPublisher()).toBe(true);
    });

    it('implements storage with no-op promises', async () => {
      const storage = runtime.storage();
      expect(await storage.get('key')).toBeNull();
      expect(await storage.set('key', 'value')).toBeUndefined();
      expect(await storage.remove('key')).toBeUndefined();
    });

    it('implements clientConfigManager delegating to resolveLanguage_', () => {
      runtime.init({lang: 'it'});
      expect(runtime.clientConfigManager().getLanguage()).toBe('it');
    });

    it('returns null/undefined for unused full-runtime subsystems', () => {
      expect(runtime.entitlementsManager()).toBeNull();
      expect(runtime.dialogManager()).toBeNull();
      expect(runtime.jserror()).toBeNull();
      expect(runtime.payClient()).toBeNull();
      expect(runtime.callbacks()).toBeNull();
      expect(runtime.gisInteropManager()).toBeUndefined();
    });
  });

  describe('API methods', () => {
    let api;
    let toastOpenStub;
    let capturedButtonOptions;
    let pendingOnResponse;
    let flowResultHandler;

    beforeEach(() => {
      capturedButtonOptions = undefined;
      vi.spyOn(AddPreferredSourceButton.prototype, 'attach').mockImplementation(
        function () {
          capturedButtonOptions = this.options_;
          this.container_.appendChild(win.document.createElement('iframe'));
          return Promise.resolve();
        }
      );
      toastOpenStub = vi.spyOn(Toast.prototype, 'open').mockResolvedValue();
      vi.spyOn(AddPreferredSourceFlow, 'configurePending').mockImplementation(
        (_deps, onResponse) => {
          pendingOnResponse = onResponse;
        }
      );
      flowResultHandler = () => {
        const response = new AddPreferredSourceResponse();
        response.setStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
        );
        response.setSiteName('TestSite');
        pendingOnResponse(response);
      };
      vi.spyOn(AddPreferredSourceFlow.prototype, 'start').mockImplementation(
        () => {
          flowResultHandler();
          return Promise.resolve();
        }
      );
      api = installPublisherRuntime(win);
    });

    it('should inject iframe for buttons when init is called', () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      win.document.body.appendChild(button);

      api.init({theme: 'dark'});

      expect(button.getAttribute('data-initialized')).toBe('true');
      expect(button.querySelector('iframe')).not.toBeNull();
    });

    it('should initialize [google-favorites-btn] elements once', () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-favorites-btn', '');
      button.setAttribute('data-theme', 'dark');
      button.setAttribute('data-lang', 'es');
      button.setAttribute('data-label', 'creator');
      win.document.body.appendChild(button);

      api.init();
      api.init();

      expect(button.getAttribute('data-initialized')).toBe('true');
      expect(button.querySelectorAll('iframe').length).toBe(1);
      expect(capturedButtonOptions.theme).toBe('dark');
      expect(capturedButtonOptions.lang).toBe('es');
      expect(capturedButtonOptions.label).toBe('creator');
    });

    it('should parse data-theme and data-lang from button element', () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      button.setAttribute('data-theme', 'dark');
      button.setAttribute('data-lang', 'es');
      win.document.body.appendChild(button);

      api.init();

      expect(capturedButtonOptions).not.toBeUndefined();
      expect(capturedButtonOptions.theme).toBe('dark');
      expect(capturedButtonOptions.lang).toBe('es');
    });

    it('should prioritize data attributes over init options', () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      button.setAttribute('data-theme', 'light');
      button.setAttribute('data-lang', 'fr');
      win.document.body.appendChild(button);

      api.init({theme: 'dark', lang: 'en'});

      expect(capturedButtonOptions).not.toBeUndefined();
      expect(capturedButtonOptions.theme).toBe('light');
      expect(capturedButtonOptions.lang).toBe('fr');
    });

    describe('label resolution', () => {
      function initButtonWithLabel(dataLabel, initOptions) {
        const button = win.document.createElement('div');
        button.setAttribute('google-add-preferred-source-btn', '');
        if (dataLabel !== undefined) {
          button.setAttribute('data-label', dataLabel);
        }
        win.document.body.appendChild(button);
        api.init(initOptions);
        return capturedButtonOptions.label;
      }

      it('defaults to "default" without data-label or init label', () => {
        expect(initButtonWithLabel(undefined, undefined)).toBe('default');
      });

      for (const label of ['default', 'source', 'creator']) {
        it(`uses data-label="${label}"`, () => {
          expect(initButtonWithLabel(label, undefined)).toBe(label);
        });

        it(`uses init({label: '${label}'}) without data-label`, () => {
          expect(initButtonWithLabel(undefined, {label})).toBe(label);
        });
      }

      it('prioritizes non-empty data-label over init label', () => {
        expect(initButtonWithLabel('creator', {label: 'source'})).toBe(
          'creator'
        );
      });

      it('normalizes data-label case and whitespace', () => {
        expect(initButtonWithLabel('  SoUrCe \n', undefined)).toBe('source');
      });

      it('normalizes init label case and whitespace', () => {
        expect(initButtonWithLabel(undefined, {label: ' CREATOR '})).toBe(
          'creator'
        );
      });

      for (const empty of ['', '   ']) {
        it(`falls through empty data-label "${empty}" to init label`, () => {
          expect(initButtonWithLabel(empty, {label: 'creator'})).toBe(
            'creator'
          );
        });
      }

      it('falls back to "default" for an unknown data-label even when init label is set', () => {
        expect(initButtonWithLabel('publisher', {label: 'source'})).toBe(
          'default'
        );
      });

      it('falls back to "default" for an unknown init label', () => {
        expect(initButtonWithLabel(undefined, {label: 'unknown'})).toBe(
          'default'
        );
      });

      it('keeps the init label for buttons initialized by later init calls', () => {
        initButtonWithLabel(undefined, {label: 'source'});
        expect(initButtonWithLabel(undefined, undefined)).toBe('source');
      });
    });

    it('should call updateStatus on injected buttons if currentStatus_ is already defined', () => {
      const updateStatusStub = vi
        .spyOn(AddPreferredSourceButton.prototype, 'updateStatus')
        .mockImplementation(() => {});

      api.addPreferredSource();

      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      win.document.body.appendChild(button);

      api.init({theme: 'dark'});

      expect(updateStatusStub).toHaveBeenCalledWith(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
    });

    it('should trigger addPreferredSource when button iframe attach callback is invoked', async () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      win.document.body.appendChild(button);

      api.init({theme: 'dark'});

      expect(AddPreferredSourceButton.prototype.attach).toHaveBeenCalled();
      const onResultCallback =
        AddPreferredSourceButton.prototype.attach.mock.calls[0][0];

      AddPreferredSourceFlow.prototype.start.mockClear();
      const res = await onResultCallback();
      expect(AddPreferredSourceFlow.prototype.start).toHaveBeenCalledTimes(1);
      expect(res).toBe(true);
    });

    it('should show toast when addPreferredSource is called', () => {
      api.addPreferredSource();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('flavor=preferred_source');
      expect(toastInstance.src_).toContain('sourceName=TestSite');
      expect(toastInstance.src_).toContain('confirmationType=3');
    });

    it('should include theme parameter in toast URL when theme option is set in init', () => {
      api.init({theme: 'dark'});
      api.addPreferredSource();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('theme=dark');
    });

    it('should use clicked button data-lang and data-theme for toast on multi-button pages without affecting api.addPreferredSource()', async () => {
      const button1 = win.document.createElement('div');
      button1.setAttribute('google-add-preferred-source-btn', '');
      button1.setAttribute('data-lang', 'es');
      button1.setAttribute('data-theme', 'light');
      win.document.body.appendChild(button1);

      const button2 = win.document.createElement('div');
      button2.setAttribute('google-add-preferred-source-btn', '');
      button2.setAttribute('data-lang', 'fr');
      button2.setAttribute('data-theme', 'dark');
      win.document.body.appendChild(button2);

      api.init({lang: 'de', theme: 'light'});

      const button2ClickCallback =
        AddPreferredSourceButton.prototype.attach.mock.calls[1][0];
      await button2ClickCallback();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const button2Toast = toastOpenStub.mock.contexts[0];
      expect(button2Toast.src_).toContain('hl=fr');
      expect(button2Toast.src_).toContain('theme=dark');

      toastOpenStub.mockClear();
      api.addPreferredSource();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const apiToast = toastOpenStub.mock.contexts[0];
      expect(apiToast.src_).toContain('hl=de');
      expect(apiToast.src_).toContain('theme=light');
    });

    it('should swallow rejected AddPreferredSourceFlow.start() promises without unhandled rejections', async () => {
      AddPreferredSourceFlow.prototype.start.mockImplementation(() =>
        Promise.reject(new Error('Popup failed'))
      );
      let unhandled = false;
      const onUnhandled = () => {
        unhandled = true;
      };
      win.addEventListener('unhandledrejection', onUnhandled);

      api.addPreferredSource();
      await new Promise((resolve) => setTimeout(resolve, 0));

      win.removeEventListener('unhandledrejection', onUnhandled);
      expect(unhandled).toBe(false);
      expect(toastOpenStub).not.toHaveBeenCalled();
    });

    it('should ignore toast if response status is UNSPECIFIED', () => {
      flowResultHandler = () => {
        const response = new AddPreferredSourceResponse();
        response.setStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_UNSPECIFIED
        );
        pendingOnResponse(response);
      };

      api.addPreferredSource();

      expect(toastOpenStub).not.toHaveBeenCalled();
    });

    it('should show toast with alternate flavor if status is ALREADY_ADDED', () => {
      flowResultHandler = () => {
        const response = new AddPreferredSourceResponse();
        response.setStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED
        );
        response.setSiteName('TestSite');
        pendingOnResponse(response);
      };

      api.addPreferredSource();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('flavor=preferred_source');
      expect(toastInstance.src_).toContain('sourceName=TestSite');
      expect(toastInstance.src_).toContain('confirmationType=1');
    });

    it('should show toast with ineligible flavor if status is INELIGIBLE', () => {
      flowResultHandler = () => {
        const response = new AddPreferredSourceResponse();
        response.setStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_INELIGIBLE
        );
        response.setSiteName('TestSite');
        pendingOnResponse(response);
      };

      api.addPreferredSource();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('flavor=preferred_source');
      expect(toastInstance.src_).toContain('sourceName=TestSite');
      expect(toastInstance.src_).toContain('confirmationType=2');
    });

    it('should update all registered button components when addPreferredSource completes', () => {
      const updateStatusStub = vi
        .spyOn(AddPreferredSourceButton.prototype, 'updateStatus')
        .mockImplementation(() => {});
      const button1 = win.document.createElement('div');
      button1.setAttribute('google-add-preferred-source-btn', '');
      const button2 = win.document.createElement('div');
      button2.setAttribute('google-add-preferred-source-btn', '');
      win.document.body.appendChild(button1);
      win.document.body.appendChild(button2);

      api.init();
      api.addPreferredSource();

      expect(updateStatusStub).toHaveBeenCalledWith(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(updateStatusStub.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    it('should use lang option when specified in init options', () => {
      api.init({lang: 'fr'});
      api.addPreferredSource();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=fr');
    });

    it('should use navigator.language when no explicit language option is given', () => {
      vi.spyOn(win.navigator, 'language', 'get').mockImplementation(() => 'ja');
      const runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=ja');
    });

    it('should fallback to documentElement.lang or "en" when navigator.language is unavailable', () => {
      vi.spyOn(win.navigator, 'language', 'get').mockImplementation(
        () => undefined
      );
      win.document.documentElement.lang = 'de';

      let runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      let toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=de');

      win.document.documentElement.lang = '';
      toastOpenStub.mockClear();
      runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=en');
    });

    it('should default sourceName to empty string when calling showToast without sourceName parameter', () => {
      const runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toMatch(/[\?&]sourceName=(&|$)/);
    });

    it('should pass empty string to showToast when response.getSiteName() is empty or undefined', () => {
      flowResultHandler = () => {
        const response = new AddPreferredSourceResponse();
        response.setStatus(
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
        );
        pendingOnResponse(response);
      };

      api.addPreferredSource();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toMatch(/[\?&]sourceName=(&|$)/);
    });

    it('should trigger addPreferredSource with button language and theme when attach callback is invoked', async () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      button.setAttribute('data-lang', 'es');
      button.setAttribute('data-theme', 'dark');
      win.document.body.appendChild(button);

      api.init();

      const onResultCallback =
        AddPreferredSourceButton.prototype.attach.mock.calls[0][0];

      toastOpenStub.mockClear();
      await onResultCallback();

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=es');
      expect(toastInstance.src_).toContain('theme=dark');
    });

    it('should prioritize options.language and options.theme in showToast', () => {
      const runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
        'Site',
        {language: 'es', theme: 'dark'}
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=es');
      expect(toastInstance.src_).toContain('theme=dark');
    });

    it('should default theme to light in showToast when none is configured', () => {
      const runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('theme=light');
    });

    it('should default theme to light when invalid theme string is provided', () => {
      const runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
        'Site',
        {theme: 'invalid-theme'}
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('theme=light');
    });

    it('should fallback to en when documentElement has no lang attribute and navigator.language is unavailable', () => {
      vi.spyOn(win.navigator, 'language', 'get').mockImplementation(
        () => undefined
      );
      win.document.documentElement.removeAttribute('lang');

      const runtime = new PublisherRuntime(win);
      runtime.showToast(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=en');
    });

    it('should allow init to be called with no arguments', () => {
      const runtime = new PublisherRuntime(win);
      expect(() => runtime.init()).not.toThrow();
    });

    it('should log ACTION_ADD_PREFERRED_SOURCE with trigger=API and null installType when called via api.addPreferredSource', () => {
      const logSwgEventSpy = vi.spyOn(
        ClientEventManager.prototype,
        'logSwgEvent'
      );
      api.addPreferredSource();

      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_ADD_PREFERRED_SOURCE,
        false,
        expect.toSatisfy((params) => {
          return (
            params.getPreferredSourcesAddSourceTrigger() ===
              PreferredSourcesAddSourceTrigger.PREFERRED_SOURCES_ADD_SOURCE_TRIGGER_API &&
            params.getPreferredSourcesInstallType() === null
          );
        })
      );
    });

    it('should sanitize isFromInflatedButton to false when called via api.addPreferredSource', () => {
      const logSwgEventSpy = vi.spyOn(
        ClientEventManager.prototype,
        'logSwgEvent'
      );
      api.addPreferredSource({isFromInflatedButton: true});

      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_ADD_PREFERRED_SOURCE,
        false,
        expect.toSatisfy((params) => {
          return (
            params.getPreferredSourcesAddSourceTrigger() ===
            PreferredSourcesAddSourceTrigger.PREFERRED_SOURCES_ADD_SOURCE_TRIGGER_API
          );
        })
      );
    });

    it('should log ACTION_ADD_PREFERRED_SOURCE with trigger=INFLATED_BUTTON and null installType when button attach callback is invoked', async () => {
      const logSwgEventSpy = vi.spyOn(
        ClientEventManager.prototype,
        'logSwgEvent'
      );
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      win.document.body.appendChild(button);

      api.init({theme: 'dark'});

      const onResultCallback =
        AddPreferredSourceButton.prototype.attach.mock.calls[0][0];

      logSwgEventSpy.mockClear();
      await onResultCallback();

      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_ADD_PREFERRED_SOURCE,
        true,
        expect.toSatisfy((params) => {
          return (
            params.getPreferredSourcesAddSourceTrigger() ===
              PreferredSourcesAddSourceTrigger.PREFERRED_SOURCES_ADD_SOURCE_TRIGGER_INFLATED_BUTTON &&
            params.getPreferredSourcesInstallType() === null
          );
        })
      );
    });

    it('should truncate canonicalUrl to HTTP(S) origin in ACTION_ADD_PREFERRED_SOURCE and AnalyticsContext', () => {
      const canonicalLink = win.document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      canonicalLink.setAttribute(
        'href',
        'https://www.example.com/news/article-123?utm_source=newsletter'
      );
      win.document.head.appendChild(canonicalLink);

      const runtime = new PublisherRuntime(win);
      const logSwgEventSpy = vi.spyOn(runtime.eventManager(), 'logSwgEvent');
      runtime.addPreferredSource();

      expect(logSwgEventSpy).toHaveBeenCalledTimes(1);
      expect(logSwgEventSpy).toHaveBeenCalledWith(
        AnalyticsEvent.ACTION_ADD_PREFERRED_SOURCE,
        false,
        expect.toSatisfy(
          (params) => params.getCanonicalUrl() === 'https://www.example.com'
        )
      );
      const context = runtime.analytics().getContext();
      expect(context.getUrl()).toBe('https://www.example.com');
      expect(context.getUrlFromMarkup()).toBeNull();
      expect(context.getUtmSource()).toBeNull();
      expect(context.getUtmMedium()).toBeNull();
      expect(context.getUtmCampaign()).toBeNull();

      canonicalLink.remove();
    });
  });

  describe('redirect #__WA_RES__ handling', () => {
    let referrer;
    let toastOpenStub;
    let updateStatusStub;
    let replaceStateCalls;

    async function installWithRedirect(payload) {
      win.location.hash =
        '#__WA_RES__=' + encodeURIComponent(JSON.stringify(payload));
      installPublisherRuntime(win);
      expect(replaceStateCalls).toEqual(['#']);
      expect(win.location.hash).toBe('');
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    beforeEach(() => {
      referrer = 'https://news.google.com/';
      replaceStateCalls = [];
      vi.spyOn(win.document, 'referrer', 'get').mockImplementation(
        () => referrer
      );
      vi.spyOn(win.history, 'replaceState').mockImplementation(
        (_state, _title, url) => {
          replaceStateCalls.push(url);
          win.location.hash = url;
        }
      );
      vi.spyOn(AddPreferredSourceButton.prototype, 'attach').mockImplementation(
        function () {
          this.container_.appendChild(win.document.createElement('iframe'));
          return Promise.resolve();
        }
      );
      updateStatusStub = vi
        .spyOn(AddPreferredSourceButton.prototype, 'updateStatus')
        .mockImplementation(() => {});
      toastOpenStub = vi.spyOn(Toast.prototype, 'open').mockResolvedValue();
    });

    it('synchronously strips #__WA_RES__ and renders toast in manual buttonless mode (e.g. COOP: same-origin)', async () => {
      const script = win.document.createElement('script');
      script.setAttribute('preferred-sources-control', 'manual');
      win.document.body.appendChild(script);
      dep((api) => {
        api.init({lang: 'de', theme: 'dark'});
      });

      await installWithRedirect({
        requestId: 'addPreferredSource',
        origin: 'https://news.google.com',
        code: 'ok',
        data: [
          'AddPreferredSourceResponse',
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
          'TestSite',
        ],
      });

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('flavor=preferred_source');
      expect(toastInstance.src_).toContain('sourceName=TestSite');
      expect(toastInstance.src_).toContain('confirmationType=3');
      expect(toastInstance.src_).toContain('hl=de');
      expect(toastInstance.src_).toContain('theme=dark');
    });

    it('updates Google button without data attributes and shows ALREADY_ADDED toast on redirect return', async () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      win.document.body.appendChild(button);

      await installWithRedirect({
        requestId: 'addPreferredSource',
        origin: 'https://news.google.com',
        code: 'ok',
        data: [
          'AddPreferredSourceResponse',
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED,
          'TestSite',
        ],
      });

      expect(updateStatusStub).toHaveBeenCalledWith(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_ALREADY_ADDED
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('confirmationType=1');
      expect(toastInstance.src_).toContain('sourceName=TestSite');
    });

    it('falls back to button data-lang and data-theme on redirect return', async () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-add-preferred-source-btn', '');
      button.setAttribute('data-lang', 'es');
      button.setAttribute('data-theme', 'dark');
      win.document.body.appendChild(button);

      await installWithRedirect({
        requestId: 'addPreferredSource',
        origin: 'https://news.google.com',
        code: 'ok',
        data: [
          'AddPreferredSourceResponse',
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_INELIGIBLE,
          '',
        ],
      });

      expect(updateStatusStub).toHaveBeenCalledWith(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_INELIGIBLE
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('confirmationType=2');
      expect(toastInstance.src_).toContain('hl=es');
      expect(toastInstance.src_).toContain('theme=dark');
    });

    it('falls back to [google-favorites-btn] data-lang and data-theme on redirect return', async () => {
      const button = win.document.createElement('div');
      button.setAttribute('google-favorites-btn', '');
      button.setAttribute('data-lang', 'fr');
      button.setAttribute('data-theme', 'dark');
      win.document.body.appendChild(button);

      await installWithRedirect({
        requestId: 'addPreferredSource',
        origin: 'https://news.google.com',
        code: 'ok',
        data: [
          'AddPreferredSourceResponse',
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
          'TestSite',
        ],
      });

      expect(updateStatusStub).toHaveBeenCalledWith(
        AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS
      );
      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('confirmationType=3');
      expect(toastInstance.src_).toContain('hl=fr');
      expect(toastInstance.src_).toContain('theme=dark');
    });

    it('strips #__WA_RES__ without showing toast when redirect result is canceled', async () => {
      await installWithRedirect({
        requestId: 'addPreferredSource',
        origin: 'https://news.google.com',
        code: 'canceled',
        data: null,
      });

      expect(toastOpenStub).not.toHaveBeenCalled();
      expect(updateStatusStub).not.toHaveBeenCalled();
    });

    it('strips #__WA_RES__ and rejects spoofed payload when document.referrer is unverified', async () => {
      referrer = 'https://evil.example/';

      await installWithRedirect({
        requestId: 'addPreferredSource',
        origin: 'https://news.google.com',
        code: 'ok',
        data: [
          'AddPreferredSourceResponse',
          AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
          'SpoofedSite',
        ],
      });

      expect(toastOpenStub).not.toHaveBeenCalled();
      expect(updateStatusStub).not.toHaveBeenCalled();
    });

    it('waits for document ready before showing redirect toast when installed in <head> before <body> or manual init()', async () => {
      let readyState = 'loading';
      vi.spyOn(win.document, 'readyState', 'get').mockImplementation(
        () => readyState
      );

      const script = win.document.createElement('script');
      script.setAttribute('preferred-sources-control', 'manual');
      win.document.head.appendChild(script);

      win.location.hash =
        '#__WA_RES__=' +
        encodeURIComponent(
          JSON.stringify({
            requestId: 'addPreferredSource',
            origin: 'https://news.google.com',
            code: 'ok',
            data: [
              'AddPreferredSourceResponse',
              AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_SUCCESS,
              'TestSite',
            ],
          })
        );

      const api = installPublisherRuntime(win);
      expect(replaceStateCalls).toEqual(['#']);
      expect(win.location.hash).toBe('');

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(toastOpenStub).not.toHaveBeenCalled();

      // Body scripts execute and call init() before readystatechange completes.
      api.init({lang: 'de', theme: 'dark'});
      readyState = 'interactive';
      win.document.dispatchEvent(new Event('readystatechange'));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(toastOpenStub).toHaveBeenCalledTimes(1);
      const toastInstance = toastOpenStub.mock.contexts[0];
      expect(toastInstance.src_).toContain('hl=de');
      expect(toastInstance.src_).toContain('theme=dark');
    });
  });
});
