#!/bin/sh

set -e

#npm i --no-audit --no-fund --prefer-offline

#npx -y playwright install

#npm i -g ts-node

npm run lint

npm run test

#ts-node src/main.ts