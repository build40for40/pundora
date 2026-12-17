# Pundora

A 40 for 40 app: an AI pun engine that finds the stories in your text and lets the puns out. Day 34 of [40 for 40](https://build40for40.com), built live on Twitch from London. A Flutter app for iOS and Android, the Cloudflare Worker it talks to, and a landing page.

## Layout

```
apps/landing/         landing page at build40for40.com/pundora/: plain HTML served by the pundora Worker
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

Without `API_BASE` the app talks to production. `pnpm dev` serves the landing page at http://localhost:8787/pundora/ on the same port, so run one at a time.

## Commands

```sh
# repo root
pnpm dev                          # landing page on :8787
pnpm dev:api                      # API Worker on :8787
pnpm test:api                     # the Worker's tests
pnpm typecheck:api                # the Worker's typecheck
pnpm eval                         # run the 24-case pun eval suite (needs ANTHROPIC_API_KEY, or pass -- --mock)
pnpm eval:grade                   # open the interactive human pun grader on http://127.0.0.1:4040

# apps/mobile
flutter run                       # run on a connected device or simulator
flutter test                      # widget tests
flutter analyze                   # lint
dart format .                     # format (CI fails on unformatted code)

# workers/api
pnpm types                        # regenerate worker-configuration.d.ts after changing wrangler.jsonc
pnpm wrangler <args>              # wrangler as the 40for40 profile
```

## Pun evals & human grader

Anyone on the team can grade puns from the checked-in baseline (`workers/api/evals/baseline-v0.3.json`) with **no API key required**:

```sh
pnpm install
pnpm eval:grade
```

Open **http://127.0.0.1:4040** in your browser:

1. Enter your name in the top bar so your ratings save to `workers/api/evals/results/human-grades-<name>.json` without overwriting teammates' grades.
2. Grade in **Blind Mode** (AI Judge scores stay hidden until you save or reveal), then check **Summary** to compare your scores against the AI Judge.
3. Click **Copy Feedback** (Markdown) or **⬇ JSON** to share results back for prompt tuning.

To run a fresh 24-case eval against Claude (using `ANTHROPIC_API_KEY` from `.env`, `workers/api/.dev.vars`, or your shell), run `pnpm eval` (or `pnpm eval -- --url https://build40for40.com`). See [workers/api/evals/README.md](workers/api/evals/README.md) for full details.

## CI and deploy

`ci.yml` runs on every PR and push to `main`. The landing page always gets a dry run and a preview link (only the landing page is previewed, so API calls fail on preview links). App changes get a format check, analyze, tests and Android and iOS builds; Worker changes get a typecheck and tests. Merging to `main` deploys the API Worker when it changed, then the landing page. The last job, `check`, fails if anything else did, and it's the one check `main` requires.

Deploys use the `CLOUDFLARE_API_TOKEN` org secret, and pass the `ANTHROPIC_API_KEY` org secret to the API Worker when it exists, leaving it alone otherwise.

`app-build.yml` runs on merges to `main` that touch `apps/mobile/` (or by hand): tests, then one release APK per ABI and an AAB. With the `ANDROID_KEYSTORE_*` secrets set it signs them with the release key and publishes the APKs as a GitHub Release tagged `v<version>-<run>`; without them it signs with debug keys and only keeps a 30 day workflow artifact. Started by hand, it also builds an unsigned iOS `Runner.app`.

Live at https://build40for40.com/pundora/.

## Getting it on phones

- **Android:** open the latest GitHub Release and install `pundora-<version>-arm64-v8a.apk` (allow installs from unknown sources). Each new release installs over the last without losing the app's data.
- **Signing, once per repo:** `scripts/android-keystore.sh build40for40/pundora` makes the release keystore in `~/.android/` and sets the four `ANDROID_*` repo secrets. Keep the file and its password in the team's password manager: every update has to be signed with the same key, and GitHub can't hand secrets back.
- **iOS:** the unsigned build only proves it compiles; it can't be installed. Signing and store upload aren't wired yet.

## Licence

[MIT](LICENSE). Use it, fork it, ship it.
