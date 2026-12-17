# Wrapsody

A 40 for 40 app: your group chat's greatest hits, wrapped up as a story you can send back. Day 34 of [40 for 40](https://build40for40.com), built live on Twitch from London. A Flutter app for iOS and Android, the Cloudflare Worker it talks to, and a landing page.

The day started as Pundora, a pun engine, so the repo, the Workers, the API path and the app ID still say `pundora`. The look and the words are in `brand/brand.json`.

## Layout

```
apps/landing/         landing page at build40for40.com/wrapsody/: plain HTML served by the pundora Worker
apps/mobile/          Flutter app: one screen that asks the Worker for a greeting, plus a test panel that moves the app's clock
workers/api/          Worker at build40for40.com/pundora/api: GET /pundora/api/v1/greeting
scripts/              android-keystore.sh: makes the release keystore and sets its repo secrets
pnpm-workspace.yaml   pnpm workspace: one lockfile for every JS and TS package
.github/workflows/    CI, deploys and the Android release
```

The app ID, `com.build40for40.pundora`, is a placeholder until store submission.

## Setup

```sh
brew install pnpm                      # version pinned in package.json
brew install --cask flutter            # version pinned in apps/mobile/pubspec.yaml
(cd apps/mobile && flutter pub get)
pnpm install                           # every JS and TS package, from the repo root
cp workers/api/.dev.vars.example workers/api/.dev.vars
```

iOS builds need full Xcode (plus CocoaPods); Android builds need Android Studio or the Android SDK with Java 17. Without either, `flutter test` still runs and CI builds both platforms.

## Run it locally

Start the Worker, then point the app at it:

```sh
pnpm dev:api                                                                # :8787
cd apps/mobile && flutter run --dart-define=API_BASE=http://localhost:8787/pundora/api/v1
```

- **iOS simulator:** `localhost` reaches the Mac.
- **Android emulator:** use `10.0.2.2` instead of `localhost`.
- **A real phone on the same Wi-Fi:** run `pnpm dev --ip 0.0.0.0` in `workers/api` and use the Mac's LAN address.

To try the whole app on an Android emulator, run `make rig`: see [docs/testing.md](docs/testing.md).

Without `API_BASE` the app talks to production. `pnpm dev` serves the landing page at http://localhost:8787/wrapsody/ on the same port, so run one at a time.

## Commands

```sh
# repo root
pnpm dev                          # landing page on :8787
pnpm dev:api                      # API Worker on :8787
pnpm test:api                     # the Worker's tests
pnpm typecheck:api                # the Worker's typecheck

# apps/mobile
flutter run                       # run on a connected device or simulator
flutter test                      # widget tests
flutter analyze                   # lint
dart format .                     # format (CI fails on unformatted code)

# workers/api
pnpm types                        # regenerate worker-configuration.d.ts after changing wrangler.jsonc
pnpm wrangler <args>              # wrangler as the 40for40 profile
```

## The chat recap (story engine)

Upload a WhatsApp export (`.txt` or `.zip`, iOS or Android) or a Slack export (channel `.json` or workspace `.zip`) and get back story cards, toasts and a poem. It runs beside the wrap loop's `/generate`; `docs/story-engine-plan.md` says how and what's next.

- `POST /pundora/api/v1/recap` takes multipart `file` (20 MB max), optional `group_name` and `dials` (JSON, any of the five dials, 0 to 4), and answers `202 {"id"}`.
- `GET /pundora/api/v1/recap/:id` answers `{status: "working" | "done" | "failed", stage, recap}`. Stages: `counting`, `reading_the_room`, `finding_stories`, `writing_puns`, `composing`, `checking`.
- The pipeline is in `workers/api/src/recap/`, the prompts in `workers/api/src/prompts/` as plain Markdown. Counting, candidate signals and every number shown come from code; the model picks and writes. Each job runs in a `RecapJob` Durable Object that keeps only the finished recap, for 30 days. The raw chat is never stored.
- `RECAP_MODEL=fake` in `.dev.vars` runs it all on canned answers, as the tests do.

**Evals.** `workers/api/evals/recap/` holds four made-up chats (`pnpm --filter @pundora/api eval:recap:fixtures` rebuilds them) with planted moments and two safety traps each. With `pnpm dev:api` running on a real key and `RECAP_DEBUG=true`, `pnpm eval:recap` uploads each one, checks recall, traps, numbers, toasts, period and innuendo, asks a judge for surprise, warmth, fit, puns and poem scores, and prints them against `baseline.json`. Add `--base production`, `--only <fixture>`, `--no-judge` or `--save-baseline`. Every run spends real tokens.

## CI and deploy

`ci.yml` runs on every PR and push to `main`. The landing page always gets a dry run and a preview link (only the landing page is previewed, so API calls fail on preview links). App changes get a format check, analyze, tests and Android and iOS builds; Worker changes get a typecheck and tests. Merging to `main` deploys the API Worker when it changed, then the landing page. The last job, `check`, fails if anything else did, and it's the one check `main` requires.

Deploys use the `CLOUDFLARE_API_TOKEN` org secret, and pass the `ANTHROPIC_API_KEY` org secret to the API Worker when it exists, leaving it alone otherwise.

`app-build.yml` runs on merges to `main` that touch `apps/mobile/` (or by hand): tests, then one release APK per ABI and an AAB. With the `ANDROID_KEYSTORE_*` secrets set it signs them with the release key and publishes the APKs as a GitHub Release tagged `v<version>-<run>`; without them it signs with debug keys and only keeps a 30 day workflow artifact. Started by hand, it also builds an unsigned iOS `Runner.app`.

Live at https://build40for40.com/wrapsody/.

## Getting it on phones

- **Android:** open the latest GitHub Release and install `wrapsody-<version>-arm64-v8a.apk` (allow installs from unknown sources). Each new release installs over the last without losing the app's data.
- **Signing, once per repo:** `scripts/android-keystore.sh build40for40/pundora` makes the release keystore in `~/.android/` and sets the four `ANDROID_*` repo secrets. Keep the file and its password in the team's password manager: every update has to be signed with the same key, and GitHub can't hand secrets back.
- **iOS:** the unsigned build only proves it compiles; it can't be installed. Signing and store upload aren't wired yet.

## Licence

[MIT](LICENSE). Use it, fork it, ship it.
