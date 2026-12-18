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

// This must load before all other tests.
import * as describes from '../test/describes';

globalThis.describes = describes;

expect.extend({
  toSatisfy(received, predicate) {
    const pass = Boolean(predicate(received));
    return {
      pass,
      message: () =>
        `expected ${this.utils.printReceived(received)} ${
          pass ? 'not ' : ''
        }to satisfy predicate`,
    };
  },
});

beforeEach(async () => {
  window.TEST = true;
  const {MODES} = await import('../src/runtime/services');
  MODES.default['feCache'] = 'zero';
});

afterEach(() => {
  delete window.TEST;
  self.location.hash = '';
  vi.useRealTimers();
});
