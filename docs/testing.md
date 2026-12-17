# Testing the real app on an Android emulator

One command brings up an Android emulator, the API Worker on this laptop and the Flutter app, and puts fake WhatsApp exports in the emulator's Downloads, so one person can use the app end to end as a user (PRD section 10, "Live test rig").

```sh
make rig
```

## What you need first

`make rig-doctor` checks everything and prints the exact fix for anything missing. It never installs system software. You need:

| Tool | Install |
| --- | --- |
| Node, pnpm | `brew install node pnpm` |
| Flutter | `brew install --cask flutter` |
| Java 17 | `brew install --cask temurin@17` |
| Android SDK (platform-tools, emulator, command line tools) | `brew install --cask android-studio`, open it once and accept the defaults. The SDK lands in `~/Library/Android/sdk` |
| Android licences | `flutter doctor --android-licenses` |

Then `pnpm install` from the repo root.

## What `make rig` does

1. Checks the toolchain (above).
2. Creates an emulator called `pundora_pixel` if there is none (Pixel 7, Android 35, Google APIs). It asks before downloading the system image, about 1.5 GB. `RIG_YES=1` answers yes.
3. Boots it (`HEADLESS=1` for no window).
4. Starts the API Worker with `wrangler dev` on port 8787, with local storage under `.rig/` (gitignored). It uses the **mock engine** when `workers/api/.dev.vars` has no `ANTHROPIC_API_KEY`, and the **real engine** when it does. The first run copies `.dev.vars.example` for you.
5. Pushes the fixtures in `fixtures/whatsapp/` into the emulator's `Download` folder.
6. Runs the app on the emulator with `--dart-define=API_BASE=http://10.0.2.2:8787/pundora/api/v1` (10.0.2.2 is how the emulator reaches the laptop). Debug builds allow plain http for this; release builds do not.

Other targets: `make rig-smoke` (proves the emulator, Worker and app are talking), `make rig-stop` (stops the Worker and emulator this script started).

## The fixtures

`fixtures/whatsapp/` holds a fake group, "Flat 4B (fake)", as a `.txt` and a `.zip` in the shape WhatsApp makes. Every name and line is invented. Never commit a real chat.

## Decisions made while building this

- The mock engine is switched on by the Worker variable `ENGINE=mock`, passed by the rig on the command line. It is never set in production.
- Local R2 and other bindings persist in `.rig/wrangler`, so wraps survive a Worker restart. Delete `.rig/` to start clean.
- The rig does not touch the Android SDK beyond one system image download, which it asks about.

## The Worker routes the app uses

All under `/pundora/api/v1`. The rig runs the Worker with `--env rig`, which binds a local R2 bucket (`RECAPS`, persisted in `.rig/wrangler`).

| Route | What it does |
| --- | --- |
| `POST /generate` | `{ text, chatName?, dials? }` in (the export text). Parses it, counts the Stats, runs the engine, returns the cards: cover, up to three pun cards with a quote the Worker looked up, a persona card when there is a clear tell, and the share card. The chat is never stored or logged |
| `POST /publish` | `{ cards, chatName, dials, preset, path, signals, promptVersion, engine }` in. Re-checks the cards (12 word puns, the no-go gate), stores the recap in R2 under an unguessable id, writes a feedback record apart from it, returns `{ id, url, deleteToken }` |
| `GET /r/:id` | The viewer page (noindex), or a plain "gone" page |
| `DELETE /recaps/:id` | With the `x-delete-token` header. The link dies at once and the feedback record keeps counts only |
| `POST /recaps/:id/feedback` | `{ bestGroan: cardId \| null }` with the same token. Once per recap |

More decisions:

- Share links come from `PUBLIC_BASE` when it is set (the rig sets it to the emulator's `10.0.2.2` address), else from the request URL.
- The viewer is at `/pundora/api/v1/r/:id` for now, because the Worker's routes are `/pundora/api/*`. The PRD's `/pundora/r/:id` needs a route change.
- The viewer loads fonts, logo and cut-outs from build40for40.com, so the emulator needs internet for those. Only `man`, `woman` and `hands` are on the live landing page, so other cut-outs are left off the viewer for now.
- The mock engine and the real one both go through `/generate`. The real one runs the existing single-pun prompt once per story window (the five dials are folded into the old chilli level) until Nic's v0.2 prompt lands.
- Production has no recap bucket yet, so `/publish` answers 503 there. Creating `pundora-recaps` and binding it as `RECAPS` is a follow-up that touches the shared Cloudflare account.
- A zipped export is unzipped on the phone, not in the Worker.
