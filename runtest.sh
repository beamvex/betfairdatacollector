#!/bin/bash

docker build -t datacollector -f datacollector.dockerfile .

docker run -it --rm --name datacollector \
  -v $(pwd):$(pwd) \
  -w $(pwd) \
  -p 3000:3000 \
  --env-file .env \
  -e POSTGRES_PASSWORD="${1}" \
  -e BETFAIR_PASSWORD="${2}" \
  datacollector \
  sh test.sh