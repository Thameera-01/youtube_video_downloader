#!/bin/sh
set -e

DOWNLOAD_DIR="${DOWNLOAD_DIR:-/downloads}"
mkdir -p "$DOWNLOAD_DIR"

if [ -z "$REDIS_URL" ]; then
    redis-server --daemonize yes --bind 127.0.0.1 --port 6379 --save "" --appendonly no
    export REDIS_URL="redis://127.0.0.1:6379"
    until redis-cli -h 127.0.0.1 -p 6379 ping >/dev/null 2>&1; do
        sleep 0.2
    done
fi

/app/worker &

exec node /app/node-app/server.js
