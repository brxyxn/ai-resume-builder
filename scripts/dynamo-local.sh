#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ "${1:-}" = stop ]; then
  if [ -s .dynamo-id ]; then
    docker stop "$(cat .dynamo-id)" >/dev/null
    : > .dynamo-id
  fi
  exit 0
fi
if ! [ -s .dynamo-id ] || ! docker inspect "$(cat .dynamo-id)" >/dev/null 2>&1; then
  docker run -d --rm -p 127.0.0.1::8000 amazon/dynamodb-local > .dynamo-id
fi
addr=$(docker port "$(cat .dynamo-id)" 8000/tcp)
curl --retry 12 --retry-all-errors --retry-delay 1 -s "http://$addr" >/dev/null
echo "export DYNAMODB_ENDPOINT=http://$addr"
