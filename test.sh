#!/bin/sh

npm i 

npx -y playwright install

npm i -g ts-node

echo ${POSTGRES_PASSWORD}

ts-node tuitest.ts