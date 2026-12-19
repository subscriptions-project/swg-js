---
name: Running Unit Tests
description: How to correctly run unit tests in the Subscribe with Google (swg-js) repository
---

# Running Unit Tests in swg-js

Unit tests run in headless Chromium via [Vitest](https://vitest.dev/) (`vitest.config.mts`).

## Running All Unit Tests

```bash
npm test
```

Or with code coverage (writes reports to `test/coverage/`):

```bash
npm run coverage
```

## Running Specific Test Files

Pass one or more relative test paths directly to Vitest:

```bash
npx vitest run src/runtime/gis/gis-login-flow-test.js
```

To filter tests by name, use `-t`:

```bash
npx vitest run src/runtime/runtime-test.js -t "should set experiments"
```

To run in watch mode during development:

```bash
npx vitest src/runtime/gis/gis-login-flow-test.js
```

## First-Time Browser Setup

If Playwright's Chromium binary is not installed yet on your machine:

```bash
npx playwright install chromium
```
