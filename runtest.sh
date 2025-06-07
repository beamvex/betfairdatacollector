#!/bin/bash

docker run -it --rm --name swaggle \
  -v $(pwd):$(pwd) \
  -w $(pwd) \
  -p 3000:3000 \
  --env-file .env \
  -e POSTGRES_PASSWORD=${1} \
  mcr.microsoft.com/playwright:v1.52.0-jammy \
  sh test.sh