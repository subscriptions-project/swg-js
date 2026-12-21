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

import {
  GaaGoogle3pSignInButton,
  GaaGoogleSignInButton,
  GaaMetering,
  GaaMeteringRegwall,
  GaaSignInWithGoogleButton,
} from './runtime/extended-access';

const {logMock} = vi.hoisted(() => ({
  logMock: vi.fn(),
}));

vi.mock('./utils/log', () => ({
  log: logMock,
}));

describe('gaa-main entry point', () => {
  afterEach(() => {
    delete self.GaaGoogleSignInButton;
    delete self.GaaGoogle3pSignInButton;
    delete self.GaaSignInWithGoogleButton;
    delete self.GaaMeteringRegwall;
    delete self.GaaMetering;
  });

  it('logs showcase version and exposes GAA globals on self', async () => {
    await import('./gaa-main');

    expect(logMock).toHaveBeenCalledWith(
      expect.stringContaining('Subscriptions Showcase Version:')
    );
    expect(self.GaaGoogleSignInButton).toBe(GaaGoogleSignInButton);
    expect(self.GaaGoogle3pSignInButton).toBe(GaaGoogle3pSignInButton);
    expect(self.GaaSignInWithGoogleButton).toBe(GaaSignInWithGoogleButton);
    expect(self.GaaMeteringRegwall).toBe(GaaMeteringRegwall);
    expect(self.GaaMetering).toBe(GaaMetering);
  });
});
