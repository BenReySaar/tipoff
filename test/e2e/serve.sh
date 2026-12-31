#!/usr/bin/env bash
# Runs the test copy's server, and starts it again if it stops: the local Workers runtime (wrangler dev) sometimes exits
# with an empty error in the middle of a run, while every request it answered was fine. Each restart is noted in wrangler.log.
cd "$(dirname "$0")/../.."
while true; do
  npx wrangler dev -c test/e2e/test-copy.toml --persist-to test/e2e/.data/state --port 8787 --ip 127.0.0.1
  echo "### test server stopped ($(date -u +%T)), starting it again"
  sleep 1
done
