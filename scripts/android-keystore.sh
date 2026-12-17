#!/usr/bin/env bash
# Makes the Android release keystore and stores it as the four repo secrets App build signs with.
# The keystore password opens the file and the key password opens the key inside it. keytool's
# PKCS12 keystores only allow one password, so both secrets get the same value.
set -euo pipefail

repo=${1:?usage: scripts/android-keystore.sh build40for40/<app> [alias]}
alias=${2:-${repo##*/}}
keystore=${KEYSTORE:-$HOME/.android/$alias-release.jks}

if [ -e "$keystore" ]; then
  echo "$keystore already exists. Move it away or set KEYSTORE to another path." >&2
  exit 1
fi

read -rsp "Keystore password (at least 6 characters): " password; echo
read -rsp "Again: " again; echo
[ "$password" = "$again" ] || { echo "The passwords don't match." >&2; exit 1; }

mkdir -p "$(dirname "$keystore")"
STORE_PASSWORD=$password keytool -genkeypair -keystore "$keystore" -alias "$alias" \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass:env STORE_PASSWORD -dname "CN=40 for 40, O=build40for40"

base64 < "$keystore" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64 -R "$repo"
printf %s "$password" | gh secret set ANDROID_KEYSTORE_PASSWORD -R "$repo"
printf %s "$password" | gh secret set ANDROID_KEY_PASSWORD -R "$repo"
printf %s "$alias" | gh secret set ANDROID_KEY_ALIAS -R "$repo"

echo "Saved $keystore and set the four ANDROID_* secrets on $repo."
echo "Put the file and its password in the team's password manager: GitHub can't hand them back, and every update has to be signed with the same key."
