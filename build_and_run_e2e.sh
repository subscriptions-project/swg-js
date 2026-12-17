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
    npx gulp e2e --update-screenshots || ((status++))
else
    npx gulp e2e || ((status++))
fi

exit $status
