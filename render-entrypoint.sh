#!/bin/sh
# Container entrypoint for Render:
#  - freqtrade runs in the background and is restarted if it ever exits
#    (e.g. a transient SQLite/DB error must not leave the bot dead),
#  - the Next.js dashboard is PID 1 and serves the public port.
set -u

start_freqtrade() {
  python3 -m freqtrade trade \
    -c /root/.freqtrade/config.json \
    --userdir /root/user_data \
    --strategy SimpleDCABot
}

# Supervisor: keep the bot alive for the lifetime of the container.
(
  while true; do
    start_freqtrade
    code=$?
    echo "[supervisor] freqtrade exited with code $code; restarting in 10s" >&2
    sleep 10
  done
) &

# Give freqtrade a moment to open the API port before the dashboard starts
# polling it. The dashboard retries on its own if this is not enough.
sleep 5

exec env HOSTNAME=0.0.0.0 node .next/standalone/server.js
