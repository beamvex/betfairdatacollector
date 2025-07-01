#!/bin/sh

set -e

npm run lint

npm run test -- src/login.test.ts -t "handles login failure gracefully"

#npm run build

#node dist/main.js