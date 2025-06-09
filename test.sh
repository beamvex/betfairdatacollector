#!/bin/sh

set -e

npm i 

npx -y playwright install

npm i -g ts-node

npx eslint src/ --max-warnings=0

npx jest src/

ts-node src/main.ts