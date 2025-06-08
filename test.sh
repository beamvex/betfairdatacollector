#!/bin/sh

npm i 

npx -y playwright install

npm i -g ts-node

ts-node src/main.ts