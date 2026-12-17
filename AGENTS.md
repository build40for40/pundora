# Pundora

Day 34 of 40 for 40, built live on Twitch on Thursday 17 December 2026, a guest day with Nic, author of The Equity Estate. The problem is "Life needs more terrible puns". Work is tracked on the Superthread `day34` board, and the brief is the "Day 34 - plan & brief" page.

- **Form factor:** TBC. Ideas on the table: a Chrome extension, an email or meeting-notes plug-in, a WhatsApp or Slack "wrapped" recap, a web page.
- **Live at:** https://build40for40.com/pundora/.
- **Licence:** MIT (`LICENSE`).

Shared 40 for 40 context, services and rules live in `../AGENTS.md`.

## Layout

A pnpm workspace, so the day can add artifacts without restructuring.

- `apps/landing`: the landing page. Plain HTML in `public/pundora/`, served as static assets by a Cloudflare Worker named `pundora`. The folder is named after the URL path so the files match it.
- `apps/`, `workers/` and `packages/`: where the day's other apps, Workers and shared code go.

`pnpm-workspace.yaml` lists the packages, the only lockfile is the root `pnpm-lock.yaml`, and the pnpm version is pinned in the root `package.json`. Run `pnpm install` from the root and `pnpm --filter <package> add <dep>` to add a dependency. Never npm or yarn, and never a `package-lock.json`. A new dependency with an install script needs an entry under `allowBuilds` in `pnpm-workspace.yaml`.

## Commands

- `pnpm dev`: the landing page at http://localhost:8787/pundora/.
- `pnpm run deploy`: deploy the landing page as the `40for40` wrangler profile. CI does this on every push to `main`.
- Run wrangler as `pnpm --filter landing wrangler <args>`, never `npx wrangler`.

## CI and CD

`.github/workflows/ci.yml` runs on every PR and every push to `main`. PRs get a preview link in a comment once the Worker exists, which is after the first deploy. Pushes to `main` deploy the landing page. Deploys use the `CLOUDFLARE_API_TOKEN` organisation secret.

## The problem

Everyday writing is all business, and humour is what pulls you out of tunnel vision. AI is brilliant at spotting patterns, and puns are patterns, but the best pun depends on who's talking and what's going on. Pundora is a pun engine: give it some text, from one paragraph to a whole group chat, and it finds the stories in it and lets the puns out, as spicy as you dare.

There's no submission on the site for this one: it came out of the guest session, and the text above is drawn from the brief.

## What we're building

Pundora, an AI pun engine. Short text goes in, puns come out, tuned to the context and to a chilli level for how spicy they get. The name is the Pandora's box joke: puns are shameful, and the tech lets them out at scale.

## Decided

Don't record architecture, design or tech choices here until the team has made them.

## From the brief and plan

**Why it matters:** humour pulls you out of tunnel vision and gives you perspective, and that shift helps things stick. Puns are the "lowest" form of humour, which makes them achievable, and they're meant to be terrible.

**MVP, the "minimal viable pun":** up to a paragraph of text in, puns out. If the prompt works, it may need no evals or fine-tuning.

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

- Form factor, still to be drawn.
- WhatsApp recap or meeting notes as the first use case.
- How much context a pun needs, and where it comes from.

**Next steps:** test the prompt by hand on a WhatsApp chat at three chilli levels, research puns further, and pick the use case.

**Stretch:** the breakdown module, video output, inline suggestions while you write.
