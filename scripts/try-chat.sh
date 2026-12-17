#!/usr/bin/env bash
# Runs a chat export (or any .txt or .md file) through the local Worker and prints
# the cards that come back, so you can see what Wrapsody makes of a real chat.
#
#   scripts/try-chat.sh local-chats/my-group.txt [chatName]
#
# Put real chats in local-chats/ (gitignored: this repo is public, so a real chat
# must never be committed). It needs the Worker running locally, in another tab:
#   pnpm dev:api        (the real engine needs ANTHROPIC_API_KEY in workers/api/.dev.vars)
# Without a key the Worker uses the mock engine only if .dev.vars has ENGINE=mock.
# The chat is sent to the model through your own key and is not stored. It is only
# published if you run this with PUBLISH=1, which makes a real link.
set -euo pipefail
file="${1:?Usage: scripts/try-chat.sh <chat file> [chatName]}"
name="${2:-}"
base="${API_BASE:-http://localhost:8787/pundora/api/v1}"
command -v jq >/dev/null || { echo "Needs jq (brew install jq)"; exit 1; }
[ -f "$file" ] || { echo "No such file: $file"; exit 1; }

body="$(jq -n --rawfile text "$file" --arg chatName "$name" \
  '{text: $text} + (if $chatName == "" then {} else {chatName: $chatName} end)')"
res="$(curl -sS -X POST "$base/generate" -H 'content-type: application/json' --data "$body")"

if ! echo "$res" | jq -e '.cards' >/dev/null 2>&1; then
  echo "The Worker said no:"; echo "$res" | jq . 2>/dev/null || echo "$res"; exit 1
fi

echo "$res" | jq -r '"\n\(.chatName)  (\(.engine), prompt \(.promptVersion), \(.people | length) people)\n"'
echo "$res" | jq -r '.cards[] |
  if .kind == "cover" then "COVER     \(.title): \(.number) \(.label)"
  elif .kind == "pun" then "PUN       \(.punchline)\n          \(.reveal.a)  /  \(.reveal.b)\n          from \(.quote.speaker): \"\(.quote.text)\""
  elif .kind == "persona" then "PERSONA   \(.persona.archetype): \(.persona.person). \(.persona.story) \(.persona.toast)"
  else "SHARE     \([.tiles[] | "\(.value) \(.label)"] | join(", "))" end'

if [ "${PUBLISH:-}" = "1" ]; then
  pub="$(jq -n --argjson c "$(echo "$res" | jq .cards)" --arg n "$(echo "$res" | jq -r .chatName)" '{cards: $c, chatName: $n}' \
    | curl -sS -X POST "$base/publish" -H 'content-type: application/json' --data @-)"
  echo; echo "Link: $(echo "$pub" | jq -r '.url // .error')"
fi
