/**
 * Copyright 2022 The Subscribe with Google Authors. All Rights Reserved.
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

import {
  callSwg,
  configureGoogleSignIn,
  queryStringHasFreshGaaParams,
} from './utils';

describes.realWin('queryStringHasFreshGaaParams', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });

  it('succeeeds for valid params', () => {
    const queryString = '?gaa_at=at&gaa_n=n&gaa_sig=sig&gaa_ts=99999';
    expect(queryStringHasFreshGaaParams(queryString)).toBe(true);
  });

  it('fails without gaa_at', () => {
    const queryString = '?gaa_n=n0nc3&gaa_sig=s1gn4tur3&gaa_ts=99999';
    expect(queryStringHasFreshGaaParams(queryString)).toBe(false);
  });

  it('fails without gaa_n', () => {
    const queryString = '?gaa_at=gaa&gaa_sig=s1gn4tur3&gaa_ts=99999';
    expect(queryStringHasFreshGaaParams(queryString)).toBe(false);
  });

  it('fails without gaa_sig', () => {
    const queryString = '?gaa_at=gaa&gaa_n=n0nc3&gaa_ts=99999';
    expect(queryStringHasFreshGaaParams(queryString)).toBe(false);
  });

  it('fails without gaa_ts', () => {
    const queryString = '?gaa_at=gaa&gaa_n=n0nc3&gaa_sig=s1gn4tur3';
    expect(queryStringHasFreshGaaParams(queryString)).toBe(false);
  });

  it('fails if GAA URL params are expired', () => {
    // Add GAA URL params with expiration of 7 seconds.
    const queryString = '?gaa_at=gaa&gaa_n=n0nc3&gaa_sig=s1gn4tur3&gaa_ts=7';
    vi.advanceTimersByTime(7001);
    expect(queryStringHasFreshGaaParams(queryString)).toBe(false);
  });

  it('fails if gaa_at param specifies "no access"', () => {
    const queryString = '?gaa_at=na&gaa_n=n&gaa_sig=sig&gaa_ts=99999';
    expect(queryStringHasFreshGaaParams(queryString)).toBe(false);
  });

  it('succeeds if gaa_at param specifies "no access" but allowAllAccessTypes is true', () => {
    const queryString = '?gaa_at=na&gaa_n=n&gaa_sig=sig&gaa_ts=99999';
    expect(queryStringHasFreshGaaParams(queryString, true)).toBe(true);
  });
});

describes.realWin('callSwg', () => {
  beforeEach(() => {
    delete self.SWG;
  });

  it('creates SWG array if necessary', () => {
    expect(self.SWG).toBeUndefined();
    callSwg(() => {});
    expect(self.SWG.length).toBe(1);
  });

  it('pushes to existing SWG array if available', () => {
    self.SWG = [() => {}];
    callSwg(() => {});
    expect(self.SWG.length).toBe(2);
  });
});

describes.realWin('configureGoogleSignIn', () => {
  afterEach(() => {
    delete self.gapi;
  });

  it('waits until self.gapi is available before loading auth2', async () => {
    vi.useFakeTimers();
    delete self.gapi;
    const initSpy = vi.fn();

    const configurePromise = configureGoogleSignIn();
    // Advance once while self.gapi is still undefined.
    vi.advanceTimersByTime(50);

    self.gapi = {
      load: (_module, cb) => cb(),
      auth2: {
        getAuthInstance: () => null,
        init: initSpy,
      },
    };
    vi.advanceTimersByTime(50);

    await configurePromise;
    expect(initSpy).toHaveBeenCalledTimes(1);
  });

  it('skips auth2.init() when auth instance already exists', async () => {
    const initSpy = vi.fn();
    self.gapi = {
      load: (_module, cb) => cb(),
      auth2: {
        getAuthInstance: () => ({}),
        init: initSpy,
      },
    };

    await configureGoogleSignIn();
    expect(initSpy).not.toHaveBeenCalled();
  });
});
