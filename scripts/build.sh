#!/bin/sh
set -eu
test -s public/index.html
# Fail on stale output so old files cannot be included in a deployment.
mkdir dist
cp -R public/. dist/
