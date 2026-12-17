# Pundora Pun Evals & Human Grader

This folder holds the 24-case eval dataset, deterministic hard checks, Claude judge, and interactive human grading tool for `POST /pundora/api/v1/pun`.

## Quickstart: Grade Puns Right Away (No API Key Needed)

We check in a live baseline run (`baseline-v0.3.json`) so anyone on the team can grade immediately:

```bash
pnpm install
pnpm eval:grade
```

Open **http://127.0.0.1:4040** in your browser:
1. Enter your **name** in the top bar (optional) so your grades save to `workers/api/evals/results/human-grades-<name>.json` without overwriting teammates' grades.
2. Grade in **Blind Mode** (AI Judge scores stay hidden until you save or click *Reveal Judge*).
3. Rate each pun on **Verdict** (`Gold / Solid / Meh / Miss`), the 5 Kao–Levy–Goodman / Pundora dimensions (1–5), plus optional notes or your own suggested pun.
4. Click **Summary** to compare your scores against the AI Judge, then **Copy Feedback** (Markdown) or **Download JSON** to feed your ratings back into prompt iteration.

## Running Fresh Evals

With `ANTHROPIC_API_KEY` in a root `.env` (or `workers/api/.dev.vars` or shell env):

```bash
# Run all 24 cases directly against the local Worker handler
pnpm eval

# Run against a deployed URL (e.g. production)
pnpm eval -- --url https://build40for40.com

# Dry-run without calling Anthropic
pnpm eval -- --mock
```

Results are written to `workers/api/evals/results/latest.json` (and a timestamped `run-*.json`) and automatically appear in the run selector in `pnpm eval:grade`.
