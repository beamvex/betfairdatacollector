#!/bin/sh

set -e

npm i --no-audit --no-fund --prefer-offline

npx -y playwright install

npm i -g ts-node

npx eslint src/ --max-warnings=0

npx jest src/

ts-node src/main.ts