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

const {installRuntimeMock, logMock} = vi.hoisted(() => ({
  installRuntimeMock: vi.fn(),
  logMock: vi.fn(),
}));

vi.mock('./runtime/runtime', () => ({
  installRuntime: installRuntimeMock,
}));

vi.mock('./utils/log', () => ({
  log: logMock,
}));

describe('main entry point', () => {
  it('logs runtime version and installs runtime on self', async () => {
    await import('./main');

    expect(logMock).toHaveBeenCalledWith(
      expect.stringContaining('Subscriptions Runtime:')
    );
    expect(installRuntimeMock).toHaveBeenCalledWith(self);
  });
});
