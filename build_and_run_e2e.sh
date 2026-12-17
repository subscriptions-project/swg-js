#!/bin/bash

# Build all binaries, in parallel.
npx vite build -- --target=classic &
npx vite build -- --target=gaa &
npx vite build -- --target=basic &
npx vite build -- --target=publisher &
wait

# Run E2E tests and report failures.
if [[ "$1" == "update-screenshots" ]]; then
    npx playwright test --update-snapshots
else
    npx playwright test "$@"
fi
