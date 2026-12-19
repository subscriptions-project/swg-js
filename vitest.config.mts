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

import {defineConfig} from 'vitest/config';
import {playwright} from '@vitest/browser-playwright';

export default defineConfig({
  plugins: [
    {
      name: 'transform-gpay-cjs-require',
      transform(code: string, id: string) {
        if (id.includes('/third_party/gpay/')) {
          return code.replace(
            /const\s*(\{[\s\S]*?\})\s*=\s*require\((['"][^'"]+['"])\);/g,
            'import $1 from $2;'
          );
        }
        return null;
      },
    },
  ],
  test: {
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{browser: 'chromium'}],
      screenshotFailures: false,
    },
    globals: true,
    restoreMocks: true,
    clearMocks: true,
    unstubGlobals: true,
    include: ['src/**/*-test.{js,ts}'],
    setupFiles: ['test/_init_tests.js'],
    sequence: {
      shuffle: {
        files: true,
        tests: false,
      },
    },
    testTimeout: process.env.CI ? 10000 : 5000,
    hookTimeout: 5000,
    // Existing unit tests inherit Karma's behavior of ignoring background
    // unhandled promise rejections; continue failing on uncaught exceptions.
    onUnhandledError(error: {type?: string}) {
      if (error.type === 'Unhandled Rejection') {
        return false;
      }
      return undefined;
    },
    coverage: {
      provider: 'v8',
      reportsDirectory: 'test/coverage',
      reporter: process.env.CI
        ? ['lcovonly']
        : ['html', 'text', 'text-summary'],
      include: ['src/**/*.{js,ts}'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*-test.{js,ts}',
        'src/**/*.stories.{js,ts}',
        'src/proto/api_messages.ts',
        'src/constants.ts',
      ],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
