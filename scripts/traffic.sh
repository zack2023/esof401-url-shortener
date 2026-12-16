#!/usr/bin/env bash
# Generates demo traffic so the dashboards and logs have something to show:
# normal requests, a few client errors (400/404), slow requests and server errors (500).
#
# Usage:   ./scripts/traffic.sh            (runs 60 rounds, about 1 minute)
#          ./scripts/traffic.sh 300        (runs 300 rounds)

BASE="${BASE:-http://localhost:3000}"
ROUNDS="${1:-60}"

echo "Sending traffic to $BASE for $ROUNDS rounds..."

for i in $(seq 1 "$ROUNDS"); do
  # Normal use: create a link, follow it, list all links
  code=$(curl -s -X POST "$BASE/api/shorten" \
    -H 'Content-Type: application/json' \
    -d "{\"url\": \"https://example.com/page/$i\"}" | sed -E 's/.*"code":"([^"]+)".*/\1/')
  curl -s -o /dev/null "$BASE/r/$code"
  curl -s -o /dev/null "$BASE/r/$code"
  curl -s -o /dev/null "$BASE/api/links"

  # Every 3rd round: client errors (bad URL -> 400, unknown code -> 404)
  if (( i % 3 == 0 )); then
    curl -s -o /dev/null -X POST "$BASE/api/shorten" -H 'Content-Type: application/json' -d '{"url": "not-a-url"}'
    curl -s -o /dev/null "$BASE/r/doesnotexist"
  fi

  # Every 5th round: a slow request (0.3 - 1.2 s)
  if (( i % 5 == 0 )); then
    curl -s -o /dev/null "$BASE/api/simulate?delayMs=$(( (RANDOM % 900) + 300 ))"
  fi

  # Every 10th round: a server error (500)
  if (( i % 10 == 0 )); then
    curl -s -o /dev/null "$BASE/api/simulate?fail=true"
  fi

  sleep 1
done

echo "Done."
