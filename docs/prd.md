# Pundora: product requirements

Status: v0.7, a working draft from Day 34. Anything marked **TBC** is waiting on a person or a decision. The team keeps the discussion copy, the wireframes and the swarm notes in its own tools, so this file is the part that belongs next to the code.

Owners: Lawrence (branding), Nic (story evals and pun logic), Ben (pun quality evals), Samira (PRD and build).

## Decided

- Form factor is a **mobile app on iOS and Android** (`apps/mobile`, Flutter) with a Cloudflare Worker behind it (`workers/api`).
- Hero use case is an **exported WhatsApp chat**.
- The pun engine runs **remotely through the Worker**. There is no on-device model, and the Anthropic key is a Worker secret.
- **Share back to the group as a link.** The recap is published to a web page, and the user sends that link back to the chat it came from. Saving images and posting to Instagram are secondary.
- **Five dials from 0 to 4** (appetite, cheek, innuendo, groan, reach) are the control, as in Nic's prompt. They replace the single chili level.
- **Explicit dials override the room read.** The no-go rules in the prompt still win over every dial.
- **The persona card uses ten archetypes**, each tied to a tell the Worker measures from the chat. The sharer reviews the card before the link is made.

## 1. One-liner

Pundora is a mobile app that turns an exported WhatsApp chat into a Stories style recap full of terrible puns. Export a chat, set how spicy it gets, get a link, and send it back to the group.

## 2. Goals and non-goals

**Goals**

- A working loop by end of day: import a WhatsApp export, get cards, preview them, get a link, open the link on another phone.
- Puns that are situational: they come from the actual stories in the chat, not a canned list.
- Branding and pun logic that can be swapped in by Lawrence and Nic without touching the app code.

**Non-goals (not today)**

- Chrome extension, Slack, email or meeting-notes inputs.
- Live WhatsApp access (no API, so export only, with paste as a fallback).
- Accounts, a pun archive, or social features.
- Full video with music (stretch, see section 9).
- Viewer accounts, comments or reactions on a recap.

## 3. Users and use cases

**Hero use case: export a WhatsApp chat, share the recap back as a link.** A person exports a group chat from WhatsApp (Export chat, then share to Pundora), sets the dials, previews the recap, and shares a link into the same chat.

- **The sharer:** imports a chat and sends the recap link back to the group.
- **The viewer (the group):** taps the link in WhatsApp, reads the recap in a phone browser with no install and no account, and may then want to make their own.
- **Fallback input:** pasting a block of text, for people who can't or won't export.
- **Reference demo:** Nic's "Pundora Unwrapped", an "Infofeed Unwrapped 2026" wrap-up of a 700-person WhatsApp group run through the prompt, with a poem to read over music. It is the Wrapped style the product is aiming at.

## 4. Architecture and pipeline

**Where things run.** The Flutter app calls the Worker, served at `build40for40.com/pundora/api/v1`. The Worker holds the Anthropic key, so the app never sees it. Generating needs a connection. At the time of writing the app has one greeting screen and a test clock panel, and the Worker only has a `/greeting` route.

**Publishing (proposal, TBC).** The finished recap has to live somewhere a browser can reach.

- Storage: a Pundora-owned R2 bucket for the card data and rendered card images, keyed by an unguessable id. The shared `40for40` D1 database belongs to the site repo, so Pundora does not write to it.
- Viewer page: a mobile-first page at a URL such as `build40for40.com/pundora/r/<id>` (path TBC), served by the Worker or the landing app. It works at 390px with no horizontal scroll and uses the brand tokens.
- The chat itself is never stored. Only the finished recap is published.

Each stage has a fixed input and output so people and agents can build them in parallel. Until Nic's logic lands in the Worker, a **mock engine** returns canned results with the same shape.

**Nic's prompt v0.1 is the first real engine.** One system prompt does the room read, the segmenting and the pun writing in a single pass. The Worker feeds it `<conversation>` (messages with speaker labels), optional `<metadata>` and `<dials>` (the user's five dials), and gets JSON back. Its output is built for chat replies, so v0.2 needs a card shape (proposal below).

| Stage | Input | Output |
| --- | --- | --- |
| Ingest | WhatsApp export (.txt or .zip from the share sheet), or pasted text | Clean messages with speaker labels and ids, participants, date range, length |
| Stats (Worker, new) | Clean messages | Per person counts the archetype tells need: posts, threads started, replies and reactions received, laughter markers in replies, links and media shared, posting hours, longest silence. Plain code, no model |
| Breakdown (Nic, TBC) | Clean messages | List of stories: title, summary, people, source quote, lens (the kind of chat: housing, school, work and so on). Not in prompt v0.1, which segments by mood (open, careful, closed) rather than by story |
| Room read (in prompt v0.1) | `<conversation>`, optional `<metadata>`, `<dials>` | `room_card`: speakers and roles, purpose, temperature, existing humour, the five dials in force and the reasoning. Then `sections`, each `open`, `careful` or `closed` with a reason. The user's dials override the room read's own, but never the no-go rules |
| Context | Stories plus settings | Macro context (who is talking, formality) and per story context. Partly covered by the room card |
| Pun engine (prompt v0.1) | Conversation plus the user's dials | Up to 5 `puns`, best first. Each has the hinge word and type, reading A and B with the words that support each, six scores (ambiguity, distinctiveness, snap, fit, freshness, strain), `drop_in`, `fold_in`, `groaner`, a one line explanation and `groan_intended`. Plus `best_pick` and a `declined` note. An empty `puns` array is a valid answer |
| Card fields (proposed for v0.2, Nic to confirm) | Same, plus the Stats output | Per pun a `card` object, plus top level `cover` and `persona` blocks (below) |
| Card check (Worker) | Engine JSON, parsed chat, Stats | Looks up each quote from its `message_id`, checks every number on the persona card against Stats, enforces length limits, drops any pun from a `closed` section, drops anything below the score bar |
| Card builder | Checked cards plus brand tokens | An ordered list of cards (section 7) |
| Publish (new) | Cards | A stored recap, an unguessable link, a delete token for the sharer |
| Viewer | Link | The recap as a web page |

### Proposed card fields (v0.2)

The model writes the card text in the same pass, so the Worker doesn't have to guess how to turn a chat reply into a card.

```json
"card": {
  "kicker": "Flat 4B, the bin saga",
  "setup": "Three weeks of arguing about who takes the bins out.",
  "punchline": "Nobody wants to take out the rubbish, but someone has to refuse.",
  "reveal": {
    "a": { "label": "rubbish", "words": ["bins", "kitchen"] },
    "b": { "label": "refuse", "words": ["argued", "no"] },
    "pivot": "refuse"
  },
  "source": { "message_id": "m412" },
  "alt_text": "..."
}
```

```json
"persona": {
  "archetype": "lurker",
  "person": "p3",
  "story": "Three posts in nine months. One of them got 41 reactions.",
  "toast": "Your one post was the best of the year. Give us two.",
  "evidence": ["m88"]
}
```

- `kicker`, `setup` and `punchline` have hard length limits so they fit a 1080 x 1920 card (numbers TBC with the card templates). The punchline stands alone with the pun word last. `drop_in` stays as it is for chat replies.
- `reveal` feeds the infographic: meaning A, meaning B and the pivot word. It reuses `reading_a` and `reading_b` with short labels added.
- **The quote is never model-written.** The model returns only `message_id`. The Worker fills in the real quote and speaker from the parsed chat, so a card can't show something nobody said, and hiding a name or quote is a Worker decision.
- **The persona numbers are never model-written either.** The model picks `archetype` and `person` from the Stats output and writes the `story` and `toast`. The Worker fills in the figures from Stats, and rejects a card whose text contradicts them.
- `cover` is a title and subtitle for the group.
- Optional `poem` for the Unwrapped stretch goal, left out of v0.2 unless Nic wants it.

**Safety sits in the prompt too.** Its no-go rules (grief, illness, money trouble, bodies, race, religion, disability, sexuality, minors with innuendo, slurs) override every dial, and "if in doubt, return nothing for that section". The Worker should still run its own gate on top and not rely on the model alone.

## 5. User stories

Every story has an ID so wireframes and tests can point at it.

**Input**

- US-1: As a user, I can export a WhatsApp chat and share it into Pundora (or paste text as a fallback), so that I can start without any setup.
- US-2: As a user, I see a clear message if the file isn't a WhatsApp export, or the chat is too short, too long, empty or in an unsupported language.
- US-3: As a user, I can set five dials from 0 to 4 before I generate (appetite, cheek, innuendo, groan, reach), each with a plain English label and an example, so that the puns suit the people in the chat. A few presets set all five at once, and I can then change any dial. Any dial I set is used as I set it, except where the no-go rules forbid it, and the app tells me when one was held back.

**Generating**

- US-4: As a user, I see progress while my puns are made, so that I know it hasn't frozen.
- US-5: As a user, I can retry or cancel if generation fails.

**Preview**

- US-6: As a user, I can step through my stories exactly as the group will see them.
- US-7: As a user, I can regenerate the pun on one card without losing the others.
- US-8: As a user, I can remove or reorder cards.
- US-20: As a user, I see one persona card that gives a person in the chat an archetype, a short story about them that surprises, and a toast, so that the recap feels like it knows the group.
- US-21: As a user, I can change the person or the archetype on that card, or hide it, and I can leave anyone out of the archetypes, before a link is created.

**Share**

- US-9: As a user, I can share a link to my recap into the group chat it came from, using the phone's share sheet (WhatsApp first), so that the group sees it. Saving the card images to my camera roll is a secondary option.
- US-10: As a viewer, I can tell the recap comes from Pundora and find the app.

**Viewer**

- US-17: As a viewer, I can open the link in my phone's browser with no install and no account, and step through the cards.
- US-18: As a sharer, I can delete my recap, and the link stops working straight away.
- US-19: As a sharer, I know how long the link lasts. Recaps expire after N days (TBC).

**Trust**

- US-11: As a user, I know what happens to my chat: the chat itself is never stored, but the finished recap is published at a link until it expires or I delete it, and nothing is used to train anything.
- US-12: As a user, I'm warned that the recap quotes other people's messages and labels a named person, and I review the names, quotes and the persona card before a link is created, because anyone who gets the link can read it.

The IDs US-13 to US-16 belong to stories in an earlier, longer draft that was written before the link, dials and archetype decisions. They are not final, so they are left out here.

## 6. UX and wireframes

Mobile app, greyscale, low fidelity, no brand. Every screen cites the story IDs it covers. Screens:

1. 1a Home and import (with the presets)
2. 1b Names (with a "no archetype" option)
3. 1c Fine tune dials
4. 2 Generating
5. 3 Stories preview
6. 3b Persona card preview
7. 4 Share link
8. 5 Privacy and settings (with delete my recaps)
9. 6 Error and empty states
10. 7 Viewer page (web)

Wireframes are checked at 390px wide.

**Dials.** Five rows, each with a name, a 0 to 4 control and a one line example of what that level sounds like. Presets (names and values TBC with Nic) sit on Home as shortcuts. A preset is only a starting point: touching a dial switches the preset to "Custom".

Starting proposal for the presets (not tested, and the user's dials win over the room read):

| Preset | Appetite | Cheek | Innuendo | Groan | Reach |
| --- | --- | --- | --- | --- | --- |
| Mild | 1 | 0 | 0 | 1 | 1 |
| Medium | 2 | 1 | 0 | 2 | 2 |
| Hot | 3 | 2 | 1 | 3 | 3 |
| Extra hot | 4 | 3 | 2 | 3 | 4 |

Innuendo stops at 2 in the presets. 3 and 4 stay available on the sliders only, with a warning that a minor in the chat will hold it back.

**Persona card.** One card in the preview, in the persona slot. It shows the archetype name, the person, the surprising line, the figures behind it and the toast. Controls: change person, change archetype, hide card. The Names screen lets the sharer leave a person out of the archetypes without leaving them out of the recap.

**Share link.** The sharer ticks a box to confirm names, quotes and the persona card, then shares the link to WhatsApp or copies it. Saving the images and deleting the recap are secondary actions on the same screen.

## 7. Output format: Instagram Stories style cards

The cards keep the Stories shape, so they read well on a phone and can still be saved and posted by hand.

- **Canvas:** 9:16, 1080 x 1920 px.
- **Safe zones:** keep key content out of roughly the top 250 px and bottom 340 px, where Instagram's own UI sits. TBC: confirm with a real test post, and it only matters if people post the images.
- **Card types:** cover, story, pun reveal, persona archetype, share card. Each has an infographic zone and a text zone. They map to the engine's `cover`, `card` and `persona` fields.
- **Count: 6 cards per recap.** Cover, three story and pun cards, one persona archetype card, one share card. There is no reliable published average slide count, but a marketer survey reports viewership falling after four to six story pages, and exits cluster on the first and last frames. TBC: revisit with real usage, and reconcile with the seven sample cards in `brand/samples/`.
- **Fewer puns than cards:** the prompt returns at most 5 puns and sometimes none, so a quiet chat may not fill three pun cards. Working rule: never invent a pun to fill a card.
- **Viewer page:** shows the same six cards in order with tap or swipe, and alt text on every card. The last card links to the app.
- **Accessibility:** every card has alt text. If there is voice, there are captions.
- **Source line:** each pun card shows the quote it came from, filled in by the Worker from the message id.

### Archetypes (persona card)

Each is tied to a tell the Worker can measure. A person can fit several, and the engine picks the one that makes the best story.

| Archetype | Tell (how it is measured) | Story | Toast |
| --- | --- | --- | --- |
| The Host | Starts the most threads, posts the most, runs polls and rules (counts) | Usually expected, so only with a twist: their catchphrase, their running habit | Thanks, then a playful nudge to let others lead |
| The Spark | Their posts get the most replies (counts) | "Every time you posted, the room lit up" | More of the same, please |
| The Lurker | Rarely posts, but gets big reactions when they do (counts) | The one post that landed | "Your one post was the best of the year. Give us two." |
| The Joker | Most laughter markers in response to them (counts, needs a laughter word list per language) | Their best line, played back | Keep them coming |
| The Curator | Most links and media shared (counts) | Their best find and what the group did with it | "Our librarian" |
| The Debater | Present in every charged thread (model judgement) | The great debate, seen from a safe distance | "Do you still stand by it?" |
| The Planner | Proposes plans, trips and meet-ups (model judgement) | The plans that never happened | "This is the year we actually do it" |
| The Night Owl | Posts at odd hours (counts, uses the sharer's time zone) | The 2am message | "Get some sleep" |
| The Heart | First to welcome, congratulate, check in (model judgement) | The warmth they added | The group's thank-you |
| The Vanisher | Normally active, then a long silence (counts) | "Most successful at switching off" | "Welcome back" |

**Rule: don't let archetypes rehearse the obvious.** The owner posting most is not a story. The story is what's surprising about them. The prompt for the persona block has to say so, and QA tests it.

## 8. Branding contract

The brand lives in the repo under `brand/`. `brand/brand.json` is the source, and `python3 brand/build.py` rebuilds `brand/tokens.css`, `brand/samples/` and the guidelines PDF from it. The app and the viewer page read from it and never hard-code a colour, font or radius.

- Tokens: `brand/tokens.css` (colours, type scale, spacing, radii), generated from `brand/brand.json`. TBC: a version of the tokens the Flutter app can read, since the CSS file is for the web.
- Logos are in `brand/logo/` (one SVG per background) and photo cut-outs in `brand/imagery/`.
- Still to come from Lawrence: dial and preset icons, ten archetype illustrations or icons, final card templates, and a look for the viewer page. Until the icons land, archetype names show as text.
- Swapping the brand means changing `brand/brand.json` and rebuilding.

## 9. Voice and music

- **MVP:** static cards, no audio.
- **Stretch 1:** a voiceover per card (text to speech, vendor TBC). The Unwrapped demo already pairs a poem with music, so that is the model. The archetype toast reads well aloud.
- **Stretch 2:** background music (licensing TBC) and an exported MP4.
- If audio fails, the cards still work without it.

Decision for the team: is video in or out of today's MVP? The earlier draft recommends out.

## 10. QA and testing

- **Traceability:** every story has at least one test, and every screen cites a story. Nothing is "done" with a gap.
- **Functional:** each acceptance criterion becomes a test case.
- **Import checks:** real WhatsApp exports from iOS and Android, with and without media, in .txt and .zip form, plus a non-WhatsApp file.
- **Link checks:** the link opens in WhatsApp's in-app browser, Safari and Chrome on a phone that has never seen Pundora. The id can't be guessed or listed. Deleting a recap kills the link immediately. An expired link shows a friendly page. The page isn't indexed by search engines.
- **Export checks:** card dimensions are 1080 x 1920, safe zones respected, alt text present, six cards per recap.
- **Evaluations, two sets:**
  1. **Story making (Nic):** does the breakdown turn different kinds of WhatsApp chat (housing, school, work, family and so on) into good stories? Needs fake fixture chats per chat type.
  2. **Pun quality (Ben):** what actually makes a good pun? Start from the prompt's six measures (ambiguity, distinctiveness, snap, fit, freshness, strain), add pass marks, and use a judge that never writes the pun.
- **Dial checks:** each dial from 0 to 4 changes the output in the way its label says. The user's dials override the room read. The no-go rules still hold at every setting, including 4 on every dial, and with a minor in the chat. Presets set exactly the values in the table.
- **Archetype checks:** fixture chats built to trigger each of the ten tells return the right archetype. Every figure on a persona card matches the Stats output. A chat with no clear tell gets no persona card rather than a made up one. The obvious pick (the owner as Host, the busiest person as Spark) comes with a twist or is not chosen. Someone left out of the archetypes never appears. Night Owl uses the sharer's time zone.
- **Engine output checks:** the engine's JSON validates against its schema, `puns` can be empty, a closed section never gets a pun, every `message_id` exists, and card text fits the length limits.
- **Devices:** phone first at 390px, with one small and one large phone, on iOS and Android.
- **Safety:** high dial settings stay inside the content boundary, and sensitive chat content (health, names of kids) is handled.
- **Regression:** the same inputs rerun whenever the prompt or the brand changes.

Test chats must be obviously fake fixtures. Never commit a real chat export.

## 11. Privacy, safety and legal

The chat is processed and thrown away, but the finished recap is published.

- **What is stored:** only the finished recap (card text, quotes, names as shown on the cards, card images), under an unguessable id. The raw chat is never stored, and is not written to logs.
- **Who can read it:** anyone with the link. Treat a link like a photo posted in the group: it can be forwarded. Don't index it, and don't list recaps anywhere.
- **Expiry and delete:** recaps expire after N days (TBC) and the sharer can delete one early. Both make the link return a plain "gone" page.
- **Other people:** the recap quotes people in the chat and gives one an archetype. Show the sharer the names, quotes and the persona card before the link is made, default to first names, and let them hide any name, quote or the card. Never publish phone numbers, emails or links from the chat.
- **Archetypes can sting.** Labels like Lurker or Vanisher say something about a real person to their whole group. Working rules: the toast is always warm, no archetype is tied to a no-go topic (a long silence caused by illness or grief is not a Vanisher story), and the sharer can leave anyone out.
- **Model provider:** the chat text goes through the Worker to the provider. TBC: confirm the provider's current retention and training terms before the privacy screen claims anything.
- **Moderation:** the prompt's no-go rules cover grief, illness, injury, money trouble, bodies, race, religion, disability, sexuality, minors and slurs, and win over the dials. Add a Worker side gate as well.
- **Viewer privacy:** no viewer accounts. Any viewer analytics are counts only, and the privacy page says so either way.
- Music rights and a disclosure that any voice is AI generated (stretch).

## 12. Success measures

- A full run from export to a link that opens on a second phone works.
- Time from import to link, TBC target.
- Share rate (links created per recap made), and how many viewers tap through to the app.

## 13. Open questions

**Waiting on Nic**

- Story making: how a housing chat, a school chat and so on become stories. Prompt v0.1 doesn't do this.
- Confirm the card fields (section 4): `card`, `cover` and `persona`, with the quote looked up by message id and the persona figures filled in from Stats. Are the length limits his or the brand templates'?
- The ten archetypes in the prompt: the persona block needs the list, the tells, the "don't rehearse the obvious" rule and the Stats input. Which tells should the model judge (Debater, Planner, Heart) and which come only from Stats?
- Preset values for Mild, Medium, Hot and Extra hot (starting proposal in section 6).
- Message limits and language list, and who owns the sensitive topic check.
- Is the demo's poem part of the engine, or a separate step?

**Waiting on Ben**

- What makes a good pun: pass marks on the six measures, the judge setup, and whether strain and freshness count against a pun or only gate it.

**Waiting on Lawrence**

- Dial and preset icons, the ten archetype icons or illustrations, final card templates and length limits, a Flutter friendly version of the tokens, and a look for the viewer page.

**From the prompt and the archetypes (team)**

- Fewer than three good puns: show fewer cards, fill with non-pun story cards, or say the chat is too serious for puns? Working rule: never invent a pun to fill a card.
- Closed sections (someone upset in a cheerful chat) must never appear on a card at all, not even as the story. The Worker check filters by section status.
- Dials that get held back: the user's dials win, but a no-go rule can still stop a pun. Does the app say so? Working rule: yes, one line on the preview.
- One persona card or one per person? Working rule: one card per recap.
- Group size: do archetypes need a minimum group size (for example 4 people) or a minimum history (for example 50 messages each)?
- Laughter markers in other languages: English only to start?
- Time zones: Night Owl needs the sharer's time zone. Use the phone's, with an override?
- Hinge words and names: many people have heard every pun on their name. Default to no name puns unless the sharer opts in?
- Chat size: a 700-person group is far past what one prompt call takes. Chunking and sampling strategy, and the cost per recap.

**From the link decision (team)**

- Where to store recaps: an R2 bucket owned by Pundora is the proposal. Confirm.
- Link lifetime (N days) and whether sharers can extend it.
- The viewer page URL, and whether it lives on the landing Worker or the API Worker.
- Does the link carry the full recap, or only a preview with "open in the app"? Proposal: the full recap, no install needed.
- Does the sharer get a delete token, or do we need a lightweight way to prove it is them? Proposal: a secret delete token kept on their phone.
- Is saving images or posting to Instagram still in the MVP, or a stretch? Proposal: save to camera roll in, Instagram posting out.

**Other**

- Video in or out of the MVP?
- Which cards can be removed or moved? Working rule: cover first and share last, both fixed.
- Names and quotes on cards: default to first name only, quote shown?
- Can the app receive a WhatsApp export through the share sheet on both platforms, and can it send a link back into WhatsApp from the share sheet? Needs a quick test on a real iPhone and Android phone.
