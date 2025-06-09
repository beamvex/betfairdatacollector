#!/bin/sh

npm i 

npx -y playwright install

npm i -g ts-node

npx eslint src/

npx jest src/

ts-node src/main.ts