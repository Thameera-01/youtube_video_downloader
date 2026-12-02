#!/bin/sh
set -e

DOWNLOAD_DIR="${DOWNLOAD_DIR:-/downloads}"
mkdir -p "$DOWNLOAD_DIR"

if [ -z "$REDIS_URL" ]; then
    redis-server --daemonize yes --bind 127.0.0.1 --port 6379
    export REDIS_URL="redis://127.0.0.1:6379"
fi

/app/worker &

exec node /app/node-app/server.js
