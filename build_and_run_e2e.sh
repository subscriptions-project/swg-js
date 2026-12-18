#!/bin/bash

# Build all binaries, in parallel.
npx vite build -- --target=classic &
npx vite build -- --target=gaa &
npx vite build -- --target=basic &
npx vite build -- --target=publisher &
wait

# Run E2E tests and report failures.
status=0
if [[ "$1" == "update-screenshots" ]]; then
    node build-system/tasks/e2e.js --update-screenshots || ((status++))
else
    node build-system/tasks/e2e.js || ((status++))
fi

exit $status
