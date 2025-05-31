#!/bin/bash

docker run -it --rm --name swaggle -v $(pwd):$(pwd) -w $(pwd) mcr.microsoft.com/playwright:v1.52.0-jammy sh test.sh