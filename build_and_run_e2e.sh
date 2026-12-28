#!/bin/bash

# Build all minified production bundles.
npm run build -- --minified

# Run E2E tests and report failures.
if [[ "$1" == "update-screenshots" ]]; then
    npx playwright test --update-snapshots
else
    npx playwright test "$@"
fi
