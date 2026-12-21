/**
 * Copyright 2026 The Subscribe with Google Authors. All Rights Reserved.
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

const {installPublisherRuntimeMock, logMock, preferredSourceMock} = vi.hoisted(
  () => {
    const preferredSourceMock = {init: vi.fn()};
    return {
      preferredSourceMock,
      installPublisherRuntimeMock: vi.fn(() => preferredSourceMock),
      logMock: vi.fn(),
    };
  }
);

vi.mock('./runtime/publisher-runtime', () => ({
  installPublisherRuntime: installPublisherRuntimeMock,
}));

vi.mock('./utils/log', () => ({
  log: logMock,
}));

describe('publisher-esm-main entry point', () => {
  it('logs runtime version, installs passive publisher runtime, and exports preferredSource', async () => {
    const mod = await import('./publisher-esm-main');

    expect(logMock).toHaveBeenCalledWith(
      expect.stringContaining('Publisher Runtime:')
    );
    expect(installPublisherRuntimeMock).toHaveBeenCalledWith(self, {
      autoStart: false,
    });
    expect(mod.preferredSource).toBe(preferredSourceMock);
  });
});
