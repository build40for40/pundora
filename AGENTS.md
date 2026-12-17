# Wrapsody

**The name:** the product is Wrapsody. The day started as Pundora, a pun engine, so the repo, the Workers (`pundora`, `pundora-api`), the API path, the app ID and the Dart package still say `pundora`. Leave those alone: renaming them breaks teammates' work and shared links. Anything a person can see says Wrapsody. Pundora may come back as its own stretch app (see `brand/pundora/`).

Day 34 of 40 for 40, built live on Twitch on Thursday 17 December 2026, a guest day with Nic, author of The Equity Estate. The problem is "Life needs more terrible puns". Work is tracked on the Superthread `day34` board, and the brief is the "Day 34 - plan & brief" page.

- **Form factor:** most likely a phone app (Flutter, iOS and Android), fed through the share sheet. The repo is scaffolded for that: a Flutter app plus the Cloudflare Worker it talks to. Setup, commands and getting builds onto phones are in `README.md`.
- **Live at:** https://build40for40.com/wrapsody/ (landing page, moving to wrapsody.lol once its DNS points at us; `/pundora/` redirects there) and https://build40for40.com/pundora/api/v1 (API).
- **App ID:** `com.build40for40.pundora` on both platforms, a placeholder until store submission.
- **Licence:** MIT (`LICENSE`).

Shared 40 for 40 context, services and rules live in `../AGENTS.md`.

**Before building any UI or writing any copy, read `brand/brand.json`.** It holds the colours, type, logo, wrapping, pictures, components and voice, and starts with how to use it.

## Layout

A pnpm workspace with three artifacts:

- `apps/landing`: the landing page. Plain HTML in `public/wrapsody/`, served as static assets by a Cloudflare Worker named `pundora` at build40for40.com/wrapsody/. The folder is named after the URL path so the files match it, and `public/_redirects` sends the old `/pundora/` links on. Its "Wrap your own chat" section (`wrap.js`) is the web version of the app: it reads a WhatsApp `.zip` or any text file in the browser, then runs the same story engine as the app (`/recap`, then `/recap/:id/cards` and `/publish`) and hands back the story link. Add `?api=http://localhost:8787/pundora/api/v1` to point it at a local API Worker.
- `apps/mobile`: the Flutter app for iOS and Android. Run Flutter commands from there. It's still the starter's one screen, which asks the API for a greeting, plus a test panel that moves the app's clock.
- `workers/api`: the API Worker `pundora-api`, served at build40for40.com/pundora/api and `/pundora/api/*`. Run its scripts from there with pnpm.
- `scripts/android-keystore.sh`: makes the Android release keystore and sets its repo secrets.
- `packages/`: where shared code goes, when there is some.
- `docs/prd.md`: the product requirements (draft v0.15): pipeline, card fields, dials, archetypes, QA and open questions. Proposals in it are marked TBC until the team decides.
- `docs/architecture.md`: the three-module architecture (Card 616 upstream pipeline, Card 614 pun engine, Card 615 wrapped endpoint & story renderer), Mermaid diagrams, and exact JSON integration seams.
- `brand/`: the brand guidelines. `brand.json` is the source; `python3 brand/build.py` rebuilds `tokens.css`, `samples/` and `wrapsody-brand-guidelines.pdf` from it, so never edit those by hand. Then run `scripts/sync-viewer-assets.sh`, which copies the logos and pictures to the API Worker for shared stories. `logo/` has one SVG per background and `imagery/` the gift wrapped cut-outs. `pundora/` is the complete separate brand for Pundora: don't use it for Wrapsody.

`pnpm-workspace.yaml` lists the packages (`apps/*`, `packages/*`, `workers/*`), the only lockfile is the root `pnpm-lock.yaml`, and the pnpm version is pinned in the root `package.json`. Run `pnpm install` from the root and `pnpm --filter <package> add <dep>` to add a dependency. Never npm or yarn, and never a `package-lock.json`. A new dependency with an install script needs an entry under `allowBuilds` in `pnpm-workspace.yaml`. Flutter is pinned in `apps/mobile/pubspec.yaml`.

## Commands

From the root:

- `pnpm dev`: the landing page at http://localhost:8787/wrapsody/.
- `pnpm dev:api`: the API Worker at http://localhost:8787/pundora/api/v1 (needs `workers/api/.dev.vars`). It shares port 8787 with the landing page, so run one at a time.
- `pnpm test:api` and `pnpm typecheck:api`: the Worker's tests and typecheck.
- `pnpm run deploy`: deploy the landing page by hand as the `40for40` wrangler profile. CI normally does it.

In `apps/mobile`: `flutter run`, `flutter test`, `flutter analyze` and `dart format .` (CI fails on unformatted code).

In `workers/api`: `pnpm types` regenerates `worker-configuration.d.ts` after a change to `wrangler.jsonc`.

Run wrangler as `pnpm --filter <package> wrangler <args>` (or `pnpm wrangler <args>` inside a package), never `npx wrangler`.

## CI and CD

`.github/workflows/ci.yml` runs on every PR and every push to `main`, and its `changes` job works out what changed.

- **Always:** a wrangler dry run of the landing page, then a preview of it. PRs get the preview link in a comment. Only the landing page gets a preview, so API calls fail on preview links.
- **When `apps/mobile/` changes:** format check, analyze and tests, then an Android debug build and an iOS build without codesigning.
- **When `workers/api/` or the root pnpm files change:** the Worker's typecheck and tests.
- **On a push to `main`:** one `deploy` job, which never runs if any job failed. It deploys `workers/api` first, only when it changed, then the landing page last, so the page never calls a route that isn't live yet.
- **`check`:** the last job, always runs and fails unless every other job succeeded or was skipped, so a job that failed, was cancelled or never got a runner blocks it. It's the one check `main` requires, so jobs skipped by the path filter never block a PR.

Deploys use the `CLOUDFLARE_API_TOKEN` organisation secret. `ANTHROPIC_API_KEY`, also an organisation secret, travels through CI to the API Worker as a Worker secret; if it isn't set, the Worker keeps whatever value it already has.

`app-build.yml` runs on merges to `main` that touch `apps/mobile/` and publishes the Android release (see "How this repo works").

Changes reach `main` through PRs with auto-merge (`gh pr merge --auto --squash`): direct pushes are rejected until `check` has passed.

## The problem

A group chat holds a year of in-jokes, near misses and plans that never happened, then it all scrolls away. Wrapsody finds the good bits and gives them back to the people who wrote them.

The day's problem on the site came out of the guest session, as "Life needs more terrible puns". The team then moved from puns to the story of the group, with a pun now and then.

## What we're building

Wrapsody: your group chat, wrapped. You export a chat (WhatsApp first, through Export chat and the share button) and share it into the app. It comes back as a Spotify Wrapped style story: daft numbers, real quotes, who's who and the funniest moments. The story goes back to the group as a link.

Puns are the seasoning, one or two a story. `docs/prd.md` and `docs/architecture.md` were written when puns were the whole point, so where they disagree with this section or with `brand/brand.json` on name, words or look, these win.

**Stretch, Pundora:** a separate app that listens to a meeting or reads a transcript and points out the pun opportunities, the way Pineapple sits beside the main app on Day 25.

## How this repo works

- **Keys stay on the server.** Model and API keys are Worker secrets (`.dev.vars` locally, Cloudflare secrets in production). Nothing secret ships in the app.
- **One API base.** Every route lives under `/pundora/api/v1`. The app reads its base from `lib/config.dart`, which defaults to production and takes `--dart-define=API_BASE=...` for local dev.
- **Tests never reach the network.** The app's tests swap in `http`'s `MockClient`; the Worker's run in the Workers runtime through `@cloudflare/vitest-plugin`. App tests sit in `apps/mobile/test/`, mirroring `lib/`; Worker tests sit next to their source as `*.test.ts`.
- **CI deploys both Workers.** Merging to `main` runs the `deploy` job in `.github/workflows/ci.yml`, on the shared `build40for40/actions`: the API first, then the landing page.
- **The app's time comes from `lib/clock.dart`.** Never call `DateTime.now()` directly: the test panel (the bug icon, `lib/debug_panel.dart`) moves the clock ahead so timed things can be tried without waiting, and alarms booked with the phone go in at `clock.onPhone(...)`. `--dart-define=TEST_PANEL=false` leaves the panel out.
- **Merges release the Android app.** `app-build.yml` publishes signed APKs as a GitHub Release once `scripts/android-keystore.sh` has set the `ANDROID_KEYSTORE_*` secrets; until then it keeps debug signed builds as workflow artifacts.
- **App ID:** `com.build40for40.pundora` on both platforms is a placeholder. Confirm it before any store submission.
- **Real hardware is checked on a phone.** Anything using the share sheet, mic, camera or background work can only be proven on a device, so say in the PR what was tried on which phone. Phone screenshots that show someone's account never get committed.

## Decided

- **One pun prompt for both apps:** `workers/api/src/prompt-v03.ts` (v0.3 of Nic's prompt). `PUN_CORE_V03` is the single shared pun core used everywhere (`POST /pun`, `/generate`, `/wrapped`, `/recap`, and Pundora in `build40for40/day34`). Change how puns are written there and bump the version.
- **Module architecture & integration seams:** see [docs/architecture.md](docs/architecture.md) for the three-module split (Card 616 upstream story-finding pipeline, Card 614 pun engine, Card 615 wrapped endpoint & 9:16 story renderer) and the exact JSON contracts between them.

## From the brief and plan

Written in the morning, when this was Pundora.

**Why it matters:** humour pulls you out of tunnel vision and gives you perspective, and that shift helps things stick. Puns are the "lowest" form of humour, which makes them achievable, and they're meant to be terrible.

**MVP, the "minimal viable pun":** up to a paragraph of text in, puns out. If the prompt works, it may need no fine-tuning, but evals check it across inputs.

**The pipeline, beyond the MVP:**

- **Breakdown:** takes a big raw chat or transcript and pulls out the interesting stories and insights, whatever the puns, then picks story formats and lenses by context (housing, school, work).
- **Context layer:** the macro context (who's talking, how formal, the chilli level) and the passage's own context. A pun should work in both, as one master pun or puns throughout.
- **Pun engine:** applied last, as a filter over the stories.
- **Output:** text, cards, images or video. Video over GIFs, which are heavier.

**Chilli levels:** 0 to 3, set by formality and familiarity. Dad jokes are the one-chilli subset.

**What makes a good pun:** the key paper boils it down to two measures. Ambiguity (two meanings at once) separates a pun from a normal sentence, and distinctiveness (the two meanings share nothing else) separates a funny pun from a mediocre one. Each meaning needs its own supporting words in the text. This drives the pun prompt.

**Use cases discussed:** a Chrome extension that rewrites every page with puns; email replies drafted with puns, or "86 pun opportunities" flagged; cold outreach laced with humour; a WhatsApp or Slack group "wrapped" with a pun lens and persona archetypes (devil's advocate, fairy godmother); meeting notes that end on one funny takeaway of about eight words; a pun trainer; a Christmas cracker slip with a QR code to a personalised story.

**Getting chat data in:** WhatsApp has no easy API, so the options are an exported chat from the share sheet, a paste from WhatsApp Web, or a browser agent. Slack is easier through bots and MCP. The same input could take WhatsApp, Slack, email chains or Telegram. A first test on a real group chat came out weak on puns and had no real story, which is why the breakdown step comes first.

**Open questions:**

- Form factor: a phone app is the likely pick, not yet final.
- How much context a pun needs, and where it comes from.

**Next steps:** test the prompt by hand on a WhatsApp chat at three chilli levels, research puns further, and pick the use case.

**Stretch:** the breakdown module, video output, inline suggestions while you write.
