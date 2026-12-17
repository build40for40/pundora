# Story engine plan

The story engine turns a group chat export into a recap: stories, puns, awards, toasts and a closing poem. It is Card 616 in `docs/architecture.md` (the upstream story-finding pipeline), built inside the API Worker so the app has one thing to call.

## Where it sits next to the wrap loop

This was built on an older snapshot of the repo and then moved onto `main` after the wrap loop (#14) and the app loop (#15) landed. It is added beside them, not wired into them:

- **`POST /generate` and the app are untouched.** The wrap loop answers in one call, with three chat slices, a pun each and one persona card. The story engine runs for minutes (several Opus calls), so it's a background job with its own endpoints, `POST /recap` and `GET /recap/:id`. Feeding its stories, toasts and poem into the app's cards (pun cards, persona cards, a new poem card) and moving `/generate` to the job model is the next step, for the team to decide.
- **Its own parser.** `src/recap/whatsapp.ts` and `slack.ts` also read `.zip` and Slack exports, iOS direction marks, and system lines (joins, leaves, removals), which the stories and the safety rules need. `src/parse.ts` is unchanged.
- **Single shared pun prompt.** Puns go through the `PunClient` interface (Seam B in `docs/architecture.md`) using the single shared pun core (`PUN_CORE_V03` in `src/prompt-v03.ts`), via `Card614PunClient` (`src/claude.ts`) in production and `ClaudePunClient` in fake-model/eval runs, alongside `src/prompts/pun-judge.md`.
- **Storage.** Each job lives in its own Durable Object (`RecapJob`, SQLite backed): status, stage and the final recap, deleted by an alarm after 30 days. The wrap loop's R2 `RECAPS` store holds published recaps; a finished story-engine recap would be published through it once the cards are unified.
- **Evals.** `workers/api/evals/recap/` sits beside the pun evals in `workers/api/evals/`.
- **Model.** `src/recap/model.ts` uses Claude Opus 5.5 (`MODEL`), not `ANTHROPIC_MODEL`.

## Endpoint

`POST /pundora/api/v1/recap`, multipart:

- `file`: the export (`.txt`, `.zip` or Slack `.json`). Over 20 MB is a 413. Unreadable is a 400.
- `group_name` (optional), `dials` (optional JSON, `Partial<Licence>`), `debug` (optional, honoured only when the Worker has `RECAP_DEBUG=true`).

The Worker parses the file straight away (so a bad file fails fast), creates an unguessable id (128 bits, base64url), hands the normalised messages to that id's `RecapJob` and returns `202 { id }`. The raw file is dropped as soon as it's parsed.

`GET /pundora/api/v1/recap/:id` returns `{ status: 'working'|'done'|'failed', stage?, recap?, error? }`. Stages: `counting`, `reading_the_room`, `finding_stories`, `writing_puns`, `composing`, `checking`.

503 while `ANTHROPIC_API_KEY` is missing (unless `RECAP_MODEL=fake`).

## How the stages chain

```
file → ingest (whatsapp.ts / slack.ts, zip via fflate) → Chat { messages, system, removed }
     → window.ts: last 12 months, period label ("your year" only for a full year)
     → stats.ts: group stats + per-person features              (code)
     → signals.ts: candidate moments with message windows       (code, capped ~60k tokens)
     → A room-profile.md → RoomProfile, dials applied, safety caps   (model)
     → B story-miner.md  → stories; code drops safety < 4, surprise + recognition < 6, bad stats
     → puns: ClaudePunClient per story (concurrency 5), judge, keep score ≥ 4
     → C composer.md     → Recap
     → D safety.md + checks.ts (numbers, quotes, toasts, removed members, sensitive words, "your year")
     → cuts applied, warnings if < 10 cards → stored in the RecapJob
```

Every model call goes through `callJson`: structured output from a zod schema, then zod validation in code, and one retry with the validation error attached.

Names are cut to first names at ingest, so no model ever sees a surname.

## Files

```
workers/api/src/
  index.ts                 routes, exports RecapJob
  prompts/*.md             room-profile, story-miner, pun, pun-judge, composer, safety (text imports)
  recap/types.ts           Message, Chat, Stats and the zod schemas (RoomProfile, Story, Recap, …)
  recap/ingest.ts          format detection, zip, first names
  recap/whatsapp.ts        iOS and Android exports
  recap/slack.ts           Slack channel export JSON
  recap/window.ts          12-month window and the period label
  recap/stats.ts           group and per-person stats
  recap/signals.ts         candidate signals and windows
  recap/model.ts           ModelClient, AnthropicModel, callJson
  recap/fake-model.ts      canned engine for tests and keyless local dev (RECAP_MODEL=fake)
  recap/pun.ts             PunClient (Seam B) and ClaudePunClient
  recap/checks.ts          code checks shared by the pipeline and the evals
  recap/pipeline.ts        runs the stages
  recap/job.ts             RecapJob Durable Object
workers/api/evals/recap/
  fixtures/build.ts        writes the four fake chats and manifest.json
  fixtures/*.txt|json      the generated chats (obviously fake)
  run.ts                   pnpm eval:recap
  judge.md                 the judge prompt
  baseline.json            last recorded scores
```

## Risks

- A Durable Object keeps running while the pipeline has I/O in flight, but there's no hard guarantee for a 90 second job. The job sets an alarm that marks itself failed if it's still working after 15 minutes, so the app never waits forever.
- Structured outputs ignore some zod constraints (number ranges), so ranges are clamped in code after parsing.
- The number check allows small counting numbers (up to 10) that aren't in the stats, otherwise "two plans" written as "2 plans" would cut a card.
