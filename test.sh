#!/bin/sh

set -e

#npm run lint

npm run test -- "$1" -t "$2"

#npm run build

#node dist/main.js