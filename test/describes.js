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

/**
 * @fileoverview
 *
 * describes.js provides `describes.realWin()`, which wraps Vitest's `describe`
 * to set up and tear down an isolated iframed `Window` (`env.win`,
 * `env.iframe`) with external resource loading stubbed out for unit tests.
 */

/** Should have something in the name, otherwise nothing is shown. */
const SUB = ' ';

/** @type {number} */
let iframeCount = 0;

/**
 * A test with a real (iframed) window.
 * @param {string} name
 * @param {function({
 *   win: !Window,
 *   iframe: !HTMLIFrameElement,
 * })} fn
 */
export const realWin = describeEnv(() => [new RealWinFixture()]);

/**
 * Returns a wrapped version of Vitest's describe() that sets up and tears down
 * the provided fixtures for each test.
 * @param {function(!Object):!Array<?Fixture>} factory
 */
function describeEnv(factory) {
  /**
   * @param {string} name
   * @param {function(!Object)} fn
   * @param {function(string, function())} describeFunc
   */
  const templateFunc = function (name, fn, describeFunc) {
    const fixtures = factory().filter((fixture) => fixture && fixture.isOn());

    return describeFunc(name, function () {
      const env = Object.create(null);

      beforeEach(() => {
        // Set up all fixtures.
        for (const fixture of fixtures) {
          fixture.setup(env);
        }
      });

      afterEach(() => {
        // Tear down all fixtures.
        for (const fixture of fixtures.slice(0).reverse()) {
          fixture.teardown(env);
        }

        // Delete all other keys.
        for (const key in env) {
          delete env[key];
        }
      });

      describe(SUB, function () {
        fn.call(this, env);
      });
    });
  };

  /**
   * @param {string} name
   * @param {function(!Object)} fn
   */
  const mainFunc = (name, fn) => {
    return templateFunc(name, fn, describe);
  };

  /**
   * @param {string} name
   * @param {function(!Object)} fn
   */
  mainFunc.only = (name, fn) => {
    return templateFunc(name, fn, describe./*OK*/ only);
  };

  mainFunc.skip = (name, fn) => {
    return templateFunc(name, fn, describe.skip);
  };

  return mainFunc;
}

/** @interface */
class Fixture {
  /** @return {boolean} */
  isOn() {}

  /**
   * @param {!Object} env
   * @return {!Promise|undefined}
   */
  setup(env) {}

  /**
   * @param {!Object} env
   */
  teardown(env) {}
}

/** @implements {Fixture} */
class RealWinFixture {
  /** @override */
  isOn() {
    return true;
  }

  /** @override */
  setup(env) {
    const iframe = document.createElement('iframe');
    env.iframe = iframe;
    iframe.name = 'test_' + iframeCount++;
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    iframe.contentDocument.body.style.margin = '0';

    env.win = win;

    // Isolate web storage per test so parallel and shuffled test files cannot
    // leak localStorage/sessionStorage state across same-origin iframes.
    Object.defineProperty(win, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(win, 'sessionStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });

    // Flag as being a test window.
    win.TEST_IFRAME = true;

    // Block external resource requests.
    doNotLoadExternalResourcesInTest(win);
  }

  /** @override */
  teardown(env) {
    if (env.iframe.parentNode) {
      env.iframe.parentNode.removeChild(env.iframe);
    }
  }
}

/**
 * For the given iframe, makes the creation of iframes and images
 * create elements that do not actually load their underlying
 * resources.
 * @param {!Window} win
 */
function doNotLoadExternalResourcesInTest(win) {
  const createElement = win.document.createElement;
  win.document.createElement = function (tagName) {
    const element = createElement.apply(this, arguments);

    // Only override iframes and images.
    tagName = tagName.toLowerCase();
    if (tagName !== 'iframe' && tagName !== 'img') {
      return element;
    }

    // Make get/set write to a fake property instead of
    // triggering invocation.
    element.fakeSrc = '';
    Object.defineProperty(element, 'src', {
      set: (val) => {
        element.fakeSrc = val;
      },
      get: () => {
        return element.fakeSrc;
      },
    });

    // Block setAttribute('src', ...) for external URLs as well while allowing
    // about:blank so child iframes load without async srcdoc navigation.
    const setAttribute = element.setAttribute;
    const getAttribute = element.getAttribute;
    element.setAttribute = function (name, value) {
      if (String(name).toLowerCase() === 'src') {
        if (String(value) !== 'about:blank') {
          element.fakeSrc = String(value);
          return;
        }
        element.fakeSrc = '';
      }
      return setAttribute.apply(this, arguments);
    };
    element.getAttribute = function (name) {
      if (String(name).toLowerCase() === 'src' && element.fakeSrc) {
        return element.fakeSrc;
      }
      return getAttribute.apply(this, arguments);
    };

    return element;
  };
}

/**
 * Returns an isolated in-memory Storage implementation for a test iframe.
 * @return {!Storage}
 */
function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      return store.has(String(key)) ? store.get(String(key)) : null;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key) {
      store.delete(String(key));
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
  };
}
