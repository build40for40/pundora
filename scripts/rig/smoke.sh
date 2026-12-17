#!/usr/bin/env bash
# Proves the emulator, the Worker and the app are talking. Run it after
# `make rig` has the app on screen (or let it launch the installed app).
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STATE="$ROOT/.rig"
PORT="${PORT:-8787}"
BASE="http://localhost:$PORT/pundora/api/v1"
APP_ID="com.build40for40.pundora"
ok=0
pass() { printf '  \033[32mok\033[0m   %s\n' "$*"; }
bad() { printf '  \033[31mFAIL\033[0m %s\n' "$*"; ok=1; }

for d in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Library/Android/sdk"; do
  [ -n "$d" ] && [ -d "$d/platform-tools" ] && export PATH="$d/platform-tools:$PATH" && break
done

echo "Worker"
health="$(curl -fs "$BASE/health")" && pass "health: $health" || bad "no answer from $BASE/health (is the Worker up?)"
pun="$(curl -fs -X POST "$BASE/pun" -H 'content-type: application/json' -d '{"text":"The bins again.","chilli":1}')" \
  && pass "pun route answers: $(echo "$pun" | cut -c1-70)" || bad "pun route failed"

echo "Emulator"
command -v adb >/dev/null || { bad "adb not found (see docs/testing.md)"; exit 1; }
adb devices | grep -q '^emulator-.*device$' && pass "emulator is up" || { bad "no emulator running"; exit 1; }
adb shell "ls /sdcard/Download" 2>/dev/null | grep -q 'Flat 4B' && pass "fixtures are in Downloads" || bad "fixtures are not in Downloads"

echo "App"
adb shell pm list packages | grep -q "$APP_ID" && pass "app is installed" || bad "app is not installed"
# The starter screen calls /greeting when it opens. Relaunch it and look for that call in the Worker log.
mark="$(wc -l <"$STATE/worker.log" 2>/dev/null || echo 0)"
adb shell am force-stop "$APP_ID"
adb shell monkey -p "$APP_ID" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
seen=0
for _ in $(seq 1 20); do
  if tail -n +"$((mark + 1))" "$STATE/worker.log" 2>/dev/null | grep -q '/pundora/api/v1/greeting'; then seen=1; break; fi
  sleep 1
done
[ "$seen" = 1 ] && pass "the app reached the Worker from the emulator" || bad "the Worker saw no call from the app (is the app built with API_BASE=http://10.0.2.2:$PORT/pundora/api/v1?)"

echo
[ "$ok" = 0 ] && echo "Smoke test passed." || echo "Smoke test failed."
exit "$ok"
