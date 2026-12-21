# Testing the real app on an Android emulator

One command brings up an Android emulator, the API Worker on this laptop and the Flutter app, and puts fake WhatsApp exports and fake notes and docs in the emulator's Downloads, so one person can use the app end to end as a user (PRD section 10, "Live test rig").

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
6. Runs the app on the emulator with `--dart-define=API_BASE=http://10.0.2.2:8787/api/v1` (10.0.2.2 is how the emulator reaches the laptop). Debug builds allow plain http for this; release builds do not.

Other targets: `make rig-smoke` (proves the emulator, Worker and app are talking), `make rig-stop` (stops the Worker and emulator this script started).

## The fixtures

`fixtures/whatsapp/` holds a fake group, "Flat 4B (fake)", as a `.txt` and a `.zip` in the shape WhatsApp makes. Every name and line is invented. Never commit a real chat.

`fixtures/documents/` holds a fake Notion style `.md`, a fake notes `.txt` and a `.zip` of two `.md` files. Any `.txt` or `.md` works, not only WhatsApp: the Worker reads a non chat file as a document with no speakers, splits it by headings (else paragraphs), and the stats are about words and topics, with no persona card. A zip of `.md` files is one wrap with a section per file.

## Decisions made while building this

- The mock engine is switched on by the Worker variable `ENGINE=mock`, passed by the rig on the command line. It is never set in production.
- Local R2 and other bindings persist in `.rig/wrangler`, so wraps survive a Worker restart. Delete `.rig/` to start clean.
- The rig does not touch the Android SDK beyond one system image download, which it asks about.

## The Worker routes the app uses

All under `/api/v1`. The rig runs the Worker with `--env rig`, which binds a local R2 bucket (`RECAPS`, persisted in `.rig/wrangler`).

| Route | What it does |
| --- | --- |
| `POST /generate` | `{ text, chatName?, dials? }` in (the export text). Parses it, counts the Stats, runs the engine, returns the cards: cover, up to three pun cards with a quote the Worker looked up, a persona card when there is a clear tell, and the share card. The chat is never stored or logged |
| `POST /publish` | `{ cards, chatName, dials, preset, path, signals, promptVersion, engine }` in. Re-checks the cards (12 word puns, the no-go gate), stores the recap in R2 under an unguessable id, writes a feedback record apart from it, returns `{ id, url, deleteToken }` |
| `GET /r/:id` | The viewer page (noindex), or a plain "gone" page |
| `DELETE /recaps/:id` | With the `x-delete-token` header. The link dies at once and the feedback record keeps counts only |
| `POST /recaps/:id/feedback` | `{ bestGroan: cardId \| null }` with the same token. Once per recap |

More decisions:

- Share links come from `PUBLIC_BASE` when it is set (the rig sets it to the emulator's `10.0.2.2` address), else from the request URL.
- The viewer is at `/api/v1/r/:id` for now, because the Worker's routes are `/api/*`. The PRD's `/r/:id` needs a route change.
- The Worker serves the viewer's fonts, logos and cut-outs itself, from `workers/api/public`. Run `scripts/sync-viewer-assets.sh` after a change to `brand/`.
- The mock engine and the real one both go through `/generate`. The real one runs the existing single-pun prompt once per story window (the five dials are folded into the old chilli level) until Nic's v0.2 prompt lands.
- Production has no recap bucket yet, so `/publish` answers 503 there. Creating `pundora-recaps` and binding it as `RECAPS` is a follow-up that touches the shared Cloudflare account.
- A zipped export is unzipped on the phone, not in the Worker.

## Using the app on the emulator (the QA path)

1. `make rig`. Wait for the app to open on the emulator.
2. **Share in:** open the emulator's Files app, then Downloads, long press `WhatsApp Chat with Flat 4B (fake).zip` (or the `.txt`), Share, Wrapsody. Or tap **Pick a file** in the app and choose one of them from Downloads.
3. Pick a preset (or **Fine tune**), tap **Unwrap it**.
4. On the preview tap **I'm feeling lucky**. The OS share sheet opens.
5. Close the share sheet. **Best bit?** appears. Tap a card, or **None**.
6. Home now has **Your wraps**. Swipe a row left to delete it (its link stops working).
7. **Open the link in the emulator's browser:** the bug icon (test panel, top right of Home) has **Open last link**. The viewer page loads fonts and pictures from build40for40.com, so the emulator needs internet.
8. The other path: **Review and edit** on the preview (remove or reorder cards), **Share**, then **Share to WhatsApp** (shows the OS share sheet) and **Best bit?** after.

Settings (the cog) has **Delete my recaps**.

Fixtures to share in: `fixtures/whatsapp/`. Bad import check: share any other text file in, and the inline error shows.

## What is built, and what is not

Built: share-sheet intake (`.txt`, `.md` and `.zip`, Android), **Pick a file**, **Paste it in**, Home with and without wraps, presets, **Fine tune**, Generating, the Stories preview with **I'm feeling lucky**, **Review and edit** (remove and reorder), Share link, **Best bit?**, Your wraps on the phone with delete, Settings, and the viewer page.

Not built yet: **Names** (1b), the per card **Keep unwrapping** regenerate and the persona edit icons in Review and edit, **Save images**, a ten archetype persona (three tells exist: Night Owl, Joker, Curator), expiry, Lucide icons (Material outlined icons stand in), the dials' own icons, and the real engine being tuned past the single pun prompt. The app was written to the PRD's screen specs from the text, without the Claude design artifact, which could not be opened from here.

## The app now uses the story engine

The app no longer calls `POST /generate`. It starts a recap job (`POST /pundora/api/v1/recap`, multipart, the chat text as `chat.txt` plus the dials), polls `GET /recap/:id` until it is done, then takes the cards from `GET /recap/:id/cards`, which builds the ten-card story deck in `src/recap/to-cards.ts`. Open `GET /recap/:id/view` to see those same cards in the browser, or publish from the app to check sharing.

- With no key the rig runs the **fake** story engine (`RECAP_MODEL=fake`), so the output is canned but the plumbing is real.
- The real engine takes a few minutes, so the app shows its three stage segments while it waits, and gives up after 12 minutes.
- A wrap has at most ten cards. It selects illustrated story highlights in Claude’s order, keeps the big callouts and first names, pairs up to two toasts per card, and ends with the full poem.
- The app recap does not call the pun engine. On the app preview and shared link, check that the original jingle starts by default and that mute and unmute work. Browsers may wait for the first interaction before playing sound.
- `scripts/try-chat.sh local-chats/yourchat.txt` runs the same flow from the terminal.

## The engine debugger

To see what each stage of the story engine was asked and what it answered, start the local Worker with `RECAP_DEBUG=true` (add that line to `workers/api/.dev.vars`, or run `wrangler dev --var RECAP_DEBUG:true`), then run a chat with `DEBUG=1`:

```bash
DEBUG=1 scripts/try-chat.sh local-chats/yourchat.txt "Group name"
```

It prints a link like `http://localhost:8787/pundora/api/v1/recap/<id>/debug`. The page refreshes itself while the job works, and shows for each stage: its instructions, what it was given, what it answered, how long it took and whether it had to retry. Below that is what the code did (counts, candidate moments, kept and dropped stories, safety cuts) and the cards the app gets. `.../recap/<id>/trace` is the same data as JSON.

It keeps the chat text, so it only works when `RECAP_DEBUG` is on and the job was started with debug. Production never has it on, and it answers 404 there.

## Emailing the link

While a chat is being wrapped, the page offers "Don't want to wait? We'll email you the link." The address goes to `POST /api/v1/recap/:id/email` (or an `email` field on the `POST /recap` upload). The job holds it until the recap is ready, sends one email through Postmark from `noreply@build40for40.com`, then drops it. The link is the `/s/:id` page, good for 30 days.

- It needs the `POSTMARK_SERVER_TOKEN` Worker secret. Without it the route answers 503 and the page says email isn't switched on. CI passes it through when the repo secret is set; set the value yourself, never in the repo.
- Tests mock Postmark, so they never send anything.
