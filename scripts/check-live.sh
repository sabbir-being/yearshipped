#!/usr/bin/env bash
# Checks the live site by flow, not just status codes. Usage: check-live.sh <short-sha>
set -euo pipefail
BASE="${BASE:-https://yearshipped.com}"
want="${1:-}"

if [ -n "$want" ]; then
  for _ in $(seq 1 40); do
    got=$(curl -s --max-time 15 "$BASE/api/version" | grep -o '"commit":"[^"]*"' | cut -d'"' -f4 || true)
    [ "$got" = "$want" ] && { echo "live on $got"; break; }
    sleep 3
  done
  [ "$got" = "$want" ] || { echo "live site reports '$got', expected $want" >&2; exit 1; }
fi

fail=0
check() { # name, expected, actual
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: expected $2, got $3" >&2; fail=1; fi
}

check "home page" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")"
# Read the whole page first: grep -q quits early, curl then fails on a broken
# pipe, and pipefail would report a page that is actually fine.
has() { local body; body=$(curl -s "$BASE$1"); grep -q -e "$2" <<<"$body" && echo yes || echo no; }
check "profile page renders a year" yes "$(has /torvalds 'Longest streak')"
check "unknown user page" yes "$(has /zzqq-no-such-user-91x 'find that person')"
check "wrap API" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/wrap/torvalds")"
check "share image is a PNG" "image/png" "$(curl -s -o /dev/null -w '%{content_type}' "$BASE/og/torvalds")"
check "avatar proxy" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/avatar/torvalds")"
check "font served" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/fonts/inter-latin-400-normal.woff2")"
check "www redirects to apex" "301 $BASE/" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "https://www.${BASE#https://}/")"
exit $fail
