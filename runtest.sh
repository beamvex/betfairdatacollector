#!/bin/bash
clear

#docker build -t datacollector -f datacollector.dockerfile .

docker run -it --rm --name datacollector \
  -v $(pwd):$(pwd) \
  -w $(pwd) \
  -p 3000:3000 \
  --env-file .env \
  --env-file secret.env \
  datacollector \
  sh test.sh src/login.test.ts "performs login successfully"