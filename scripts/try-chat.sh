#!/usr/bin/env bash
# Runs a chat export (or any .txt file) through the local Worker's story engine and prints
# the cards that come back, so you can see what Wrapsody makes of a real chat.
#
#   scripts/try-chat.sh local-chats/my-group.txt [chatName]
#
# Put real chats in local-chats/ (gitignored: this repo is public, so a real chat
# must never be committed). It needs the Worker running locally, in another tab:
#   pnpm dev:api        (the real engine needs ANTHROPIC_API_KEY in workers/api/.dev.vars)
# Without a key, start the Worker with RECAP_MODEL=fake for canned output.
# The chat is sent to the model through your own key and is not stored. It is only
# published if you run this with PUBLISH=1, which makes a real link.
set -euo pipefail
file="${1:?Usage: scripts/try-chat.sh <chat file> [chatName]}"
name="${2:-}"
base="${API_BASE:-http://localhost:8787/pundora/api/v1}"
command -v jq >/dev/null || { echo "Needs jq (brew install jq)"; exit 1; }
[ -f "$file" ] || { echo "No such file: $file"; exit 1; }

# DEBUG=1 records every stage (needs the Worker started with RECAP_DEBUG=true) and prints a link to the debugger.
id="$(curl -sS -X POST "$base/recap" -F "file=@$file;filename=chat.txt" ${name:+-F "group_name=$name"} ${DEBUG:+-F debug=1} | jq -r '.id // empty')"
[ -n "$id" ] || { echo "The Worker would not start a recap (is it running, and is ANTHROPIC_API_KEY set?)"; exit 1; }
echo "Recap $id started. The real engine takes a few minutes."
[ -z "${DEBUG:-}" ] || echo "Debugger (fills in as it goes): $base/recap/$id/debug"
last=""
while true; do
  st="$(curl -sS "$base/recap/$id")"
  case "$(echo "$st" | jq -r .status)" in
    done) break ;;
    failed) echo "It failed: $(echo "$st" | jq -r .error)"; exit 1 ;;
  esac
  stage="$(echo "$st" | jq -r '.stage // ""')"
  [ "$stage" = "$last" ] || { echo "  $stage"; last="$stage"; }
  sleep 3
done
if [ -n "${DEBUG:-}" ]; then
  echo; echo "Stage timings:"
  curl -sS "$base/recap/$id/trace" | jq -r '.events | group_by(.stage)[] | "  \(.[0].stage): \(length) call(s), \((map(.ms)|add)/1000|floor)s"'
fi
res="$(curl -sS "$base/recap/$id/cards")"
echo "$res" | jq -e '.cards' >/dev/null 2>&1 || { echo "No cards: $res"; exit 1; }

echo "$res" | jq -r '"\n\(.chatName)  (\(.engine), prompt \(.promptVersion), \(.people | length) people)\n"'
echo "$res" | jq -r '.cards[] |
  if .kind == "story" then "STORY     \(.number) \(.title)\n          \(.body)"
  elif .kind == "toast" then "TOAST     \([.toasts[] | "\(.title): \(.body)"] | join("\n          "))"
  elif .kind == "poem" then "POEM      \(.title)\n\(.verses | join("\n\n"))"
  elif .kind == "cover" then "COVER     \(.title): \(.number) \(.label)"
  elif .kind == "pun" then "PUN       \(.punchline)\n          \(.setup)\n          \(.quote.speaker): \"\(.quote.text)\""
  elif .kind == "persona" then "PERSONA   \(.persona.archetype): \(.persona.person). \(.persona.story) \(.persona.toast)"
  else "SHARE     \([.tiles[] | "\(.value) \(.label)"] | join(", "))" end'

if [ "${PUBLISH:-}" = "1" ]; then
  pub="$(jq -n --argjson c "$(echo "$res" | jq .cards)" --arg n "$(echo "$res" | jq -r .chatName)" '{cards: $c, chatName: $n}' \
    | curl -sS -X POST "$base/publish" -H 'content-type: application/json' --data @-)"
  # A local Worker reports the production host in the link, so point it at the one we called.
  origin="$(echo "$base" | sed -E 's#^(https?://[^/]+).*#\1#')"
  echo; echo "Link: $(echo "$pub" | jq -r '.url // .error' | sed -E "s#^https?://[^/]+#$origin#")"
fi
