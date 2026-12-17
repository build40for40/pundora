#!/usr/bin/env bash
# The live test rig: one command brings up an Android emulator, the API Worker
# on this laptop and the Flutter app, and puts the fake WhatsApp exports in the
# emulator's Downloads. See docs/testing.md.
#
#   scripts/rig/rig.sh            bring everything up
#   scripts/rig/rig.sh doctor     only check the toolchain
#   scripts/rig/rig.sh stop       stop the Worker and the emulator this script started
#   scripts/rig/rig.sh smoke      prove the emulator, Worker and app are talking
#
# Engine: the mock one when workers/api/.dev.vars has no ANTHROPIC_API_KEY, else the real one.
# Env: AVD_NAME (default pundora_pixel), RIG_YES=1 (answer yes to downloads),
#      PORT (default 8787), HEADLESS=1 (emulator without a window).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STATE="$ROOT/.rig"
[ -n "${AVD_NAME:-}" ] && AVD_NAME_SET=1
AVD_NAME="${AVD_NAME:-pundora_pixel}"
PORT="${PORT:-8787}"
APP_ID="com.build40for40.pundora"
API_BASE_EMU="http://10.0.2.2:$PORT/pundora/api/v1"
API_BASE_HOST="http://localhost:$PORT/pundora/api/v1"
mkdir -p "$STATE"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

find_sdk() {
  local c
  for c in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Library/Android/sdk" "$HOME/Android/Sdk" /opt/homebrew/share/android-commandlinetools /usr/local/share/android-commandlinetools; do
    [ -n "$c" ] && [ -d "$c" ] && { echo "$c"; return 0; }
  done
  return 1
}

# Prints what is missing, with the exact fix, and returns non-zero if anything is.
doctor() {
  local missing=0
  say "Checking the toolchain"
  command -v node >/dev/null || { echo "MISSING node: brew install node"; missing=1; }
  if command -v pnpm >/dev/null; then PNPM=pnpm
  elif command -v corepack >/dev/null; then PNPM="corepack pnpm"
  else echo "MISSING pnpm: brew install pnpm"; missing=1; fi
  command -v flutter >/dev/null || { echo "MISSING flutter: brew install --cask flutter"; missing=1; }
  # Android Studio ships its own Java: use it when there is no system one.
  local jbr="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  if ! java -version >/dev/null 2>&1 && [ -x "$jbr/bin/java" ]; then
    export JAVA_HOME="$jbr" PATH="$jbr/bin:$PATH"
  fi
  if ! java -version >/dev/null 2>&1; then
    echo "MISSING Java 17 (Android builds need it): brew install --cask temurin@17"; missing=1
  fi
  if SDK="$(find_sdk)"; then
    export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"
    export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
    command -v adb >/dev/null || { echo "MISSING adb: sdkmanager \"platform-tools\""; missing=1; }
    command -v emulator >/dev/null || { echo "MISSING emulator: sdkmanager \"emulator\""; missing=1; }
    command -v avdmanager >/dev/null || { echo "MISSING avdmanager: sdkmanager \"cmdline-tools;latest\""; missing=1; }
  else
    cat <<'MSG'
MISSING the Android SDK. Easiest fix, nothing else needed:
  1. Install Android Studio: brew install --cask android-studio
  2. Open it once and accept the defaults. That installs the SDK (platform-tools,
     emulator, command line tools) into ~/Library/Android/sdk.
  3. Then: flutter doctor --android-licenses
Run this script again after.
MSG
    missing=1
  fi
  [ "$missing" = 0 ] && echo "All good." && return 0
  echo; echo "Nothing was installed. Install what is listed above, then run this again."
  return 1
}

ensure_avd() {
  if emulator -list-avds | grep -qx "$AVD_NAME"; then return 0; fi
  # No pundora_pixel: reuse an emulator the machine already has, rather than download another image.
  if [ -z "${AVD_NAME_SET:-}" ]; then
    local existing
    existing="$(emulator -list-avds | head -1)"
    if [ -n "$existing" ]; then AVD_NAME="$existing"; echo "Using your existing emulator: $AVD_NAME"; return 0; fi
  fi
  local arch abi image
  arch="$(uname -m)"; [ "$arch" = arm64 ] && abi=arm64-v8a || abi=x86_64
  image="system-images;android-35;google_apis;$abi"
  say "No emulator named $AVD_NAME yet"
  if [ ! -d "$ANDROID_HOME/system-images/android-35/google_apis/$abi" ]; then
    echo "It needs the Android 35 system image ($image, about 1.5 GB)."
    if [ "${RIG_YES:-}" != 1 ]; then
      read -r -p "Download it with sdkmanager? [y/N] " a
      [ "$a" = y ] || [ "$a" = Y ] || fail "Okay. Install it yourself with: sdkmanager \"$image\" , then run this again."
    fi
    yes | sdkmanager --licenses >/dev/null 2>&1
    sdkmanager "$image" || fail "sdkmanager could not install $image."
  fi
  echo "no" | avdmanager create avd -n "$AVD_NAME" -k "$image" -d pixel_7 --force || fail "Could not create the AVD."
}

boot_emulator() {
  if adb devices | grep -q '^emulator-.*device$'; then
    echo "An emulator is already running."; return 0
  fi
  say "Booting $AVD_NAME"
  local flags=(-avd "$AVD_NAME" -no-snapshot-save -netdelay none -netspeed full -gpu host)
  [ "${HEADLESS:-}" = 1 ] && flags+=(-no-window -no-audio)
  nohup emulator "${flags[@]}" >"$STATE/emulator.log" 2>&1 &
  echo $! >"$STATE/emulator.pid"
  adb wait-for-device
  local i
  for i in $(seq 1 120); do
    [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && return 0
    sleep 3
  done
  fail "The emulator did not finish booting. See $STATE/emulator.log"
}

start_worker() {
  local vars="$ROOT/workers/api/.dev.vars"
  if [ ! -f "$vars" ]; then
    cp "$ROOT/workers/api/.dev.vars.example" "$vars"
  fi
  # The mock engine when there is no key, the real engine when there is.
  # (ENGINE goes in as a --var: .dev.vars only passes the declared secrets.)
  local key
  key="$(grep -E '^ANTHROPIC_API_KEY=' "$vars" | head -1 | cut -d= -f2-)"
  ENGINE_ARGS=()
  if [ -z "$key" ]; then ENGINE_ARGS=(--var ENGINE:mock); ENGINE_NOW=mock; else ENGINE_NOW=real; fi
  say "Starting the API Worker on :$PORT (engine: $ENGINE_NOW)"
  if curl -fs "$API_BASE_HOST/health" >/dev/null 2>&1; then
    echo "Something already answers on :$PORT. Using it."; return 0
  fi
  (cd "$ROOT/workers/api" && nohup $PNPM exec wrangler dev --env rig --ip 0.0.0.0 --port "$PORT" --var "PUBLIC_BASE:$API_BASE_EMU" \
     --persist-to "$STATE/wrangler" ${ENGINE_ARGS[@]+"${ENGINE_ARGS[@]}"} >"$STATE/worker.log" 2>&1 & echo $! >"$STATE/worker.pid")
  local i
  for i in $(seq 1 60); do
    curl -fs "$API_BASE_HOST/health" >/dev/null 2>&1 && return 0
    sleep 1
  done
  tail -20 "$STATE/worker.log"; fail "The Worker did not start."
}

push_fixtures() {
  say "Putting the fake exports in the emulator's Downloads"
  local f
  for f in "$ROOT"/fixtures/whatsapp/*.txt "$ROOT"/fixtures/whatsapp/*.zip; do
    adb push "$f" "/sdcard/Download/$(basename "$f")" >/dev/null && echo "  $(basename "$f")"
    adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE \
      -d "file:///sdcard/Download/$(basename "$f" | sed 's/ /%20/g')" >/dev/null 2>&1 || true
  done
}

run_app() {
  say "Building and launching the app (first build takes a few minutes)"
  (cd "$ROOT/apps/mobile" && flutter pub get >/dev/null && \
    flutter run -d "$(adb devices | awk '/^emulator-/{print $1; exit}')" \
      --dart-define=API_BASE="$API_BASE_EMU" --dart-define=TEST_PANEL=true)
}

stop_all() {
  local f pid
  for f in worker emulator; do
    if [ -f "$STATE/$f.pid" ]; then
      pid="$(cat "$STATE/$f.pid")"; kill "$pid" 2>/dev/null && echo "stopped $f ($pid)"; rm -f "$STATE/$f.pid"
    fi
  done
}

case "${1:-up}" in
  doctor) doctor ;;
  stop) stop_all ;;
  smoke) exec "$ROOT/scripts/rig/smoke.sh" ;;
  up)
    doctor || exit 1
    ensure_avd
    boot_emulator
    start_worker
    push_fixtures
    say "Ready. Engine: $ENGINE_NOW. Worker log: .rig/worker.log. Stop it all with: make rig-stop"
    run_app
    ;;
  *) fail "Unknown command: $1" ;;
esac
