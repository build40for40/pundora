# Wrapsody: product requirements

Naming: the product is Wrapsody ("You said it. We wrapped it."). It started the day as Pundora, a pun engine, so the repo, the Workers, the API path (`/pundora/api/v1`) and the app ID still say `pundora`. Puns are now the seasoning in a recap of the group. Where this PRD talks about puns as the whole point, treat it as a draft that predates the rename.

Status: v0.16, a working draft from Day 34. It is v0.10 (the brand integrated into the UX, sections 6 and 8) plus photos and videos from an export worked into the recap (US-36 to US-39), plus any text or Markdown file as an input, not just WhatsApp (US-34, US-35), plus no sign-in in v1 (US-32), plus several wraps on one phone (US-28 to US-31) and a live test rig (section 10), plus the feedback loop: one tap after sharing that feeds the evals (US-24 to US-27, screen 4b, sections 10 and 11). Anything marked **TBC** is waiting on a person or a decision. The team keeps the discussion copy and the swarm notes in its own tools, so this file is the part that belongs next to the code.

Owners: Lawrence (branding), Nic (story evals and pun logic), Ben (pun quality evals), Samira (PRD and build).

Links: Wireframes (Figma): https://www.figma.com/design/84zmpuR86amgKSVSOL0GUQ . The file predates the lucky path and the brand: screen 3 has no "I'm feeling lucky" button, there is no 3c yet, screen 4 still has the confirm tickbox and screen 7 has a clipped label. Section 6 is the spec until the wireframes are redrawn in the brand.

## Decided

- Form factor is a **mobile app on iOS and Android** (`apps/mobile`, Flutter) with a Cloudflare Worker behind it (`workers/api`).
- Hero use case is an **exported WhatsApp chat**.
- The pun engine runs **remotely through the Worker**. There is no on-device model, and the Anthropic key is a Worker secret.
- **Share back to the group as a link.** The recap is published to a web page, and the user sends that link back to the chat it came from. Saving images and posting to Instagram are secondary.
- **Five dials from 0 to 4** (appetite, cheek, innuendo, groan, reach) are the control, as in Nic's prompt. They replace the single chilli level.
- **Explicit dials override the room read.** The no-go rules in the prompt still win over every dial.
- **The persona card uses ten archetypes**, each tied to a tell the Worker measures from the chat.
- **Branding is in the repo** (`brand/brand.json`, from Lawrence). The app and the viewer page read from it.
- **"I'm feeling lucky" is the primary action on the stories preview.** One tap makes the link and opens the share sheet, with no edit, reorder or review. "Review and edit" is the optional second path.
- **The UX doesn't explain cards, privacy or safety.** No consent sheet, no warnings, no fine print, no confirmation tickboxes. The interface assumes the most lax privacy and safety stance.
- **Apple-style UX.** The next step is always obvious from the buttons and the hierarchy. Little body text, no instructions.
- **The persona card is included by default**, including on the lucky path.
- **Photos and videos in an export can appear in the recap when they matter to a story** (US-36 to US-39). Only the few the recap uses leave the phone, as an image, never the video itself. No screen explains it. The shared link carries them, so the no-go gate and a vision check cover them (see section 11, TBC with the team).
- **Any text or Markdown file works, not just WhatsApp.** The Worker parses WhatsApp when it recognises the format and otherwise reads the file as a document with no speakers (US-34, US-35). The app says "file" and "something" instead of "chat", and never asks the user what type it is.
- **No sign-in, no OAuth in v1.** Nothing in the app needs an account. The share sheet, the export import and the viewer page all work without one, and the phone proves ownership with a delete token. Optional sign-in to back up the wraps list is a later feature (US-33), and Instagram posting (which would need OAuth) is out of v1.
- **Many wraps on one phone.** Home keeps a "Your wraps" list of everything the phone has made, newest first, stored on the phone only. A repeat export of the same chat is just another wrap. No accounts, no merging, no server side library.
- **The app learns from every recap, with at most one tap.** After sharing, one screen asks "Best groan?" and the answer feeds the evals. Everything else is read from what people do anyway (regenerate, remove, reorder, lucky or edit). No ratings, no free text, no survey. Viewer reactions are a later option.
- **One thing stays, invisibly:** the Worker still applies Nic's no-go rules and drops anything from a closed section. It adds no screens and no copy.

## 1. One-liner

Wrapsody is a mobile app that turns an exported WhatsApp chat into a Stories style recap full of terrible puns. Export a chat, set how spicy it gets, tap "I'm feeling lucky", and the link goes back to the group.

## 2. Goals and non-goals

**Goals**

- A working loop by end of day: import a WhatsApp export, get cards, tap once, get a link, open the link on another phone.
- Puns that are situational: they come from the actual stories in the chat, not a canned list.
- Branding and pun logic that can be swapped in by Lawrence and Nic without touching the app code.

**Non-goals (not today)**

- Chrome extension, and a Slack export (it is JSON in a zip, not Markdown). A pasted Slack thread already works through Paste it in. Email and meeting notes work only as text or Markdown files (US-34).
- Live WhatsApp access (no API, so export only, with paste as a fallback).
- Accounts, a pun archive, or social features.
- Full video with music (stretch, see section 9).
- Viewer accounts, comments or reactions on a recap.
- Privacy or safety explanations in the interface (see section 11).

## 3. Users and use cases

**Hero use case: export a WhatsApp chat, share the recap back as a link.** A person exports a group chat from WhatsApp (Export chat, then share to Wrapsody), sets the dials, looks at the stories, and taps "I'm feeling lucky" to send the link into the same chat.

- **The sharer (hero):** imports a chat and sends the recap link back to the group.
- **The viewer (the group):** taps the link in WhatsApp, reads the recap in a phone browser with no install and no account, and may then want to make their own.
- **Fallback input:** pasting a block of text, for people who can't or won't export.
- **Reference demo:** Nic's "Pundora Unwrapped", an "Infofeed Unwrapped 2026" wrap-up of a 700-person WhatsApp group run through the prompt, with a poem to read over music. It is the Wrapped style the product is aiming at. It is a private artifact for now.

## 4. Architecture and pipeline

**Where things run.** The Flutter app calls the Worker, served at `build40for40.com/pundora/api/v1`. The Worker holds the Anthropic key, so the app never sees it. Generating needs a connection. At the time of writing the app has one greeting screen and a test clock panel, and the Worker only has a `/greeting` route.

**Publishing (proposal, TBC).** The finished recap has to live somewhere a browser can reach.

- Storage: a Wrapsody-owned R2 bucket for the card data and rendered card images, keyed by an unguessable id. The shared `40for40` D1 database belongs to the site repo, so Wrapsody does not write to it.
- Viewer page: a mobile-first page at a URL such as `build40for40.com/pundora/s/<id>` (the same path as the story player; the older `/pundora/api/v1/r/<id>` still works), served by the Worker or the landing app. It works at 390px with no horizontal scroll and uses the brand tokens.
- The chat itself is never stored. Only the finished recap is published.
- **One tap publishes.** "I'm feeling lucky" calls Publish straight after the cards are built, then opens the share sheet. Publish has to be fast and must not need a second screen.

Each stage has a fixed input and output so people and agents can build them in parallel. Until Nic's logic lands in the Worker, a **mock engine** returns canned results with the same shape.

**Nic's prompt v0.1 is the first real engine.** One system prompt does the room read, the segmenting and the pun writing in a single pass. The Worker feeds it `<conversation>` (messages with speaker labels), optional `<metadata>` and `<dials>` (the user's five dials), and gets JSON back. Its output is built for chat replies, so v0.2 needs a card shape (proposal below).

| Stage | Input | Output |
| --- | --- | --- |
| Ingest | WhatsApp export (.txt or .zip from the share sheet), any other .txt or .md file (a Notion export, meeting notes, a doc), a zip of .md files, or pasted text | Clean messages with speaker labels and ids, participants, date range, length |
| Stats (Worker, new) | Clean messages | Counts for the data cards and the archetype tells: total messages, GIFs, new joiners greeted, busiest hour, and per person posts, threads started, replies and reactions received, laughter markers in replies, links and media shared, posting hours, longest silence. Plain code, no model |
| Breakdown (Nic, TBC) | Clean messages | List of stories: title, summary, people, source quote, lens (the kind of chat: housing, school, work and so on). Not in prompt v0.1, which segments by mood (open, careful, closed) rather than by story |
| Room read (in prompt v0.1) | `<conversation>`, optional `<metadata>`, `<dials>` | `room_card`: speakers and roles, purpose, temperature, existing humour, the five dials in force and the reasoning. Then `sections`, each `open`, `careful` or `closed` with a reason. The user's dials override the room read's own, but never the no-go rules |
| Context | Stories plus settings | Macro context (who is talking, formality) and per story context. Partly covered by the room card |
| Pun engine (prompt v0.1, Ben's quality bar) | Conversation plus the user's dials | Up to 5 `puns`, best first. Each has the hinge word and type, reading A and B with the words that support each, six scores (ambiguity, distinctiveness, snap, fit, freshness, strain), `drop_in`, `fold_in`, `groaner`, a one line explanation and `groan_intended`. Plus `best_pick` and a `declined` note. An empty `puns` array is a valid answer |
| Card fields (proposed for v0.2, Nic to confirm) | Same, plus the Stats output | Per pun a `card` object, plus top level `cover` and `persona` blocks (below) |
| Card check (Worker, invisible) | Engine JSON, parsed chat, Stats | Looks up each quote from its `message_id`, checks every number on the persona card against Stats, enforces length limits, drops any pun from a `closed` section and any that breaks a no-go rule, drops anything below the score bar. Silent: it never shows a message in the app |
| Media pick (new) | Clean messages, the media filenames the export mentions | The few messages whose photo or video would help a story: each is a message id, a media type and a reason. Chosen from the text around the media (and, TBC, a look at the image). The Worker returns these ids, and the phone uploads only those files |
| Card builder | Checked cards plus brand tokens | An ordered list of cards (section 7) |
| Publish (new) | Cards | A stored recap, an unguessable link, a delete token for the sharer |
| Viewer | Link | The recap as a web page |
| Feedback (new) | Edit signals, the "Best groan?" tap, the recap as published, the prompt version | One feedback record per recap, kept by the Worker apart from the recap itself, for Nic and Ben's evals (section 10) |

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

- `kicker`, `setup` and `punchline` have hard length limits so they fit a 1080 x 1920 card. The brand sets some already: a pun is 12 words or fewer, and Shrikhand never runs past four lines (section 8). Other numbers are TBC with Lawrence's templates. The punchline stands alone with the pun word last. `drop_in` stays as it is for chat replies.
- `reveal` feeds the infographic: meaning A, meaning B and the pivot word. It reuses `reading_a` and `reading_b` with short labels added.
- **The quote is never model-written.** The model returns only `message_id`. The Worker fills in the real quote and speaker from the parsed chat, so a card can't show something nobody said.
- **The persona numbers are never model-written either.** The model picks `archetype` and `person` from the Stats output and writes the `story` and `toast`. The Worker fills in the figures from Stats, and rejects a card whose text contradicts them. This is about accuracy, not privacy.
- `cover` is a title and subtitle for the group.
- Optional `poem` for the Unwrapped stretch goal, left out of v0.2 unless Nic wants it.

**Safety sits in the prompt too, and stays.** Its no-go rules (grief, illness, money trouble, bodies, race, religion, disability, sexuality, minors with innuendo, slurs) override every dial, and "if in doubt, return nothing for that section". The Worker runs its own gate on top (see Card check) and doesn't rely on the model alone. Because the lucky path has no human check, this gate is the only safety net, so it must be on for every recap.

## 5. User stories (mobile app and viewer)

Format: `US-n`, As a / I want / So that. Every story has an ID so wireframes and tests can point at it. Stories marked **(changed)** or **(new)** need acceptance criteria written (Given/When/Then) for the link, the dials, the archetypes or the lucky path.

**Input**

- US-1: As a user, I can export a WhatsApp chat and share it into Wrapsody (or paste text as a fallback), so that I can start without any setup.
- US-2: As a user, I see a clear message if the file is too short, too long, empty or in an unsupported language. A file that isn't a WhatsApp export is not an error: it is read as a document (US-34).
- US-3 **(changed)**: As a user, I can set five dials from 0 to 4 before I generate (appetite, cheek, innuendo, groan, reach), each with a plain English label and an example, so that the puns suit the people in the chat. A few presets set all five at once, and I can then change any dial. Any dial I set is used as I set it, except where the no-go rules forbid it. The app doesn't say when one was held back.

**Generating**

- US-4: As a user, I see progress while my puns are made, so that I know it hasn't frozen.
- US-5: As a user, I can retry or cancel if generation fails.

**Preview (the primary path is lucky, the rest is the optional edit path)**

- US-6: As a user, I can swipe through my stories exactly as the group will see them.
- US-22 **(new)**: As a user, I can tap "I'm feeling lucky" on the preview and get my link and the share sheet straight away, with no edit, reorder, review or confirmation, so that sharing is one tap.
- US-23 **(new)**: As a user, I can choose "Review and edit" instead, to work on the cards before I share.
- US-7 **(edit path)**: As a user, I can regenerate the pun on one card without losing the others.
- US-8 **(edit path)**: As a user, I can remove or reorder cards.
- US-20 **(new)**: As a user, I see one persona card that gives a person in the chat an archetype, a short story about them that surprises, and a toast, so that the recap feels like it knows the group. It is included by default, including when I tap "I'm feeling lucky".
- US-21 **(new, edit path)**: As a user, I can change the person or the archetype on that card, hide it, or leave anyone out of the archetypes.

**Share (changed)**

- US-9: As a user, I can share a link to my recap into the group chat it came from, using the phone's share sheet (WhatsApp first), so that the group sees it. Saving the card images to my camera roll is a secondary option.
- US-10: As a viewer, I can tell the recap comes from Wrapsody and find the app.

**Viewer (new)**

- US-17: As a viewer, I can open the link in my phone's browser with no install and no account, and step through the cards.
- US-18: As a sharer, I can delete my recap from settings, and the link stops working straight away.
- US-19: As a sharer, my link lasts N days (TBC). The app doesn't need to tell me.

**Your wraps (new)**

- US-28: As a user, I see a "Your wraps" list on Home, newest first, each row showing the chat name and the date. Tapping a row reopens that wrap's share screen (link, copy, share again).
- US-29: As a user, I can delete one wrap by swiping its row, and its link stops working straight away. "Delete my recaps" in settings deletes all of them.
- US-30: As a user, if I import the same chat again, I get another wrap and another row. Nothing is merged or compared.
- US-31 **(later, not in v1)**: As a user, I can see how this wrap differs from the last one for the same chat.

**No sign-in (new)**

- US-32: As a user, I can use the whole app, from import to link to Your wraps, without signing in, creating an account or granting any permission beyond the share sheet. The viewer page needs none either.
- US-34: As a user, I can share in any .txt or .md file, such as a Notion export, meeting notes or a doc, and get a wrap the same way as from a chat. The app does not ask what kind of file it is.
- US-36: As a user, if my export includes photos and videos, the recap can use some of them where they matter to a story: a photo card for the pigeon everyone argued about, not 400 photos. I don't pick or tag anything. A chat exported without media still works exactly as before.
- US-37: As a user, only the few photos the recap uses leave my phone. The app sends the text first, the Worker says which messages it wants, and the phone uploads only those images, resized. A video becomes one still frame made on the phone, and the video file never leaves it.
- US-38: As a user, on the edit path I can remove or swap a photo like any other card (US-8). On the lucky path nothing changes: it is still one tap.
- US-39: As a viewer, I see the photos in the recap as part of the cards, at the same quality on any phone. When a recap is deleted or expires, its photos go with it.
- US-35: As a user, a file with no speakers still gets a full wrap: Breakdown splits it by headings or paragraphs, the stats are about the text (topics, words, longest section) and not about people, and the persona card is left out. No screen says why.
- US-33 **(later, not in v1)**: As a user, I can optionally sign in (Sign in with Apple or Google, through the shared WorkOS AuthKit app) to back up my wraps list and delete tokens, so a new phone keeps them. Signing in is never required. If any third party sign in is offered on iOS, Sign in with Apple must be offered too.

**Feedback (new)**

- US-24 **(new)**: As a user, after I share, I see one question, "Best groan?", with three of my cards to choose from. One tap records my pick and takes me home.
- US-25 **(new)**: As a user, I can skip it: "None" is a text link, and ignoring the screen or going back counts as a skip. It shows once per recap, never blocks anything and never reminds me.
- US-26 **(new)**: As the team, we get a feedback record for every recap without asking anyone for anything: which cards were regenerated, removed or reordered, whether the persona card was hidden or swapped, lucky or edit path, dials changed after the preview, whether the share sheet opened, and any failure.
- US-27 **(new)**: As Nic and Ben, every record carries the prompt version, the chat type, the dials and the engine's six scores per pun, so a new prompt can be replayed against past recaps and compared.

**Trust (changed)**

- US-11 **(changed)**: The chat itself is never stored, only the finished recap, and no model is trained or fine-tuned on anything. The recap and the feedback signals are used only to evaluate and tune our own prompts (US-24 to US-27). This is how the system behaves, and the app doesn't explain it on screen.
- US-12 **(removed as a UX step)**: there is no review of names, quotes or the persona card before a link is created, and no warning that others can read it. Anyone who wants to look first uses "Review and edit" (US-23).

The IDs US-13 to US-16 belong to stories in an earlier, longer draft that was written before the link, dials and archetype decisions. They are not final, so they are left out here.

## 6. UX and wireframes

Mobile app, 390px wide, in the brand (section 8). Every screen cites the story IDs it covers. The wireframes in Figma are greyscale and out of date (see Links), so this section is the spec: each screen is mapped to brand components, token names from `brand/tokens.css` and short labels. Token names are the CSS custom properties (`--port`, `--text-label` and so on), never raw values. The Flutter app needs an equivalent of those tokens (section 8, TBC).

### Principles

- **Apple-inspired:** the next step is obvious from the buttons and the hierarchy. One primary button per screen, which is also what the brand component rules say.
- **The UX doesn't explain itself.** No sublabels on buttons, no instructions, no fine print, no warnings about privacy or safety, no tooltips about what a card is doing, no confirmation tickboxes. The brand says the same: "If it needs explaining, cut it".
- **Labels are short and in the brand voice** (section 8): deadpan, British, no exclamation marks, no emoji, no dashes mid-sentence, and the brand's own button lines wherever one fits.

### Shared rules for every screen

- **Surface:** `--paper` background. App screens outside the story are calm: mostly Paper, with at most one block of colour (the brand's note on proportions).
- **Text:** `--port` on `--paper`, which is 13.4:1. Never black. Placeholders and disabled labels only in `--port-faded`.
- **Type:** headlines in `--text-headline` (Shrikhand 40, never under 24px, never past four lines). Body text in `--text-body`, labels in `--text-label`, buttons in `--text-button`, small notes in `--text-note`. Figtree for everything that isn't a number, a pun or a headline.
- **Layout:** 24px side margins (`--space-5`) and the spacing scale `--space-1` to `--space-8`. Blocks are square (`--radius-block`), buttons are full pills (`--radius-pill`). Left aligned throughout.
- **Buttons:** primary button (52px tall pill, `--port` with `--paper` text, `--text-button`), one per screen. Secondary button (same size, 2px `--port` border, `--port` text). Pressed shrinks to 97%, disabled is `--tissue` with `--port-faded` text, loading keeps its width. Focus is a 3px ring.
- **Text links:** the brand has no text link component, so use `--text-button` in `--port` with at least a 48px tap area. TBC with Lawrence (section 13).
- **Icons:** Lucide, 2px line, round ends, in `--port` or `--paper`. No emoji in the design.
- **Cut-outs:** one per screen at most, from `brand/imagery/`, on a flat block or a `--custard` circle (circles only go behind a cut-out).
- **Motion:** 200 to 300ms ease out. Blocks land first, the cut-out drops on it with one small overshoot, text last. With reduced motion on, everything simply appears.
- **No shadows, gradients, outlines (other than the secondary button), or see-through colours.**

### Screen by screen

**1a Home and import** (US-1, US-2, US-3). Paper screen with the logo (`pundora-on-white.svg`, at least 96px wide) top left. One block of `--violet` holds the `man.webp` cut-out on a `--custard` circle. Under it the brand tagline in `--text-headline`: "You said it. We made it punderful." (a brand line, not an explanation).

- *Empty state:* the line "Share something in. Chats, notes, docs.", then primary button "Pick a file" and secondary button "Paste it in". WhatsApp's Export chat share sheet, or any app's share sheet with a text or Markdown file, also lands here with the file already picked.
- *Chat picked:* the headline shrinks away and the screen shows the chat name (an input style row: `--tissue`, square, 52px tall, `--port` text), then the **chilli level** component as the preset picker: four choices, Mild, Medium, Hot, Extra hot (values 0 to 3 map to the presets in the table below), each at least 48px, each with its word as well as chillies, the chosen one `--port` with `--paper` text. Then the primary button "Pull the cracker". Two text links under it: "Names" (opens 1b) and "Fine tune" (opens 1c). Touching a dial in 1c shows the preset as "Custom".

**1b Names** (US-21). Header: back arrow (Lucide `arrow-left`), title "Who's in" in `--text-label`. One row per person: input style (`--tissue`, 52px tall), the first name in `--port`, and a trailing Lucide `check` for "in". Selected rows are `--port` with `--paper` text, the same style as the chilli level choices. A person can be "In" (default), or marked "No label", which leaves them out of the archetypes but keeps them in the recap. Primary button "Done". Row states and the "No label" gesture (a second tap, or a trailing Lucide `tag-off`) are TBC with Lawrence, because the brand has no toggle or list row.

**1c Fine tune dials** (US-3). Header: back arrow, title "Fine tune". Five rows in `--space-4` rhythm: the dial name in `--text-label`, a five stop 0 to 4 control (stops at least 48px, chosen stop `--port` with `--paper` text, same pattern as the chilli level), and one line of example text in `--text-note` (the example is how the level sounds, which is the dial's content, not an instruction). Rows: Appetite, Cheek, Innuendo, Groan, Reach. Primary button "Done". Innuendo stops at 2 in the presets, and 3 and 4 stay available here only. The brand has no dial icons, so rows are text only until Lawrence supplies them (section 13).

**2 Generating** (US-4, US-5). One block of `--custard` with the `hands.webp` cut-out (the brand's "opening and loading" picture) on a `--paper` circle, dropping in with the overshoot. Headline in `--text-pun`: "Finding the puns" (the brand's own loading text). Under it a **progress bar** in `--port` (4px segments, seen solid, still to come at 35%, one segment per stage: reading, counting, punning). A text link "Cancel". On failure it becomes screen 6.

**3 Stories preview** (US-6, US-22, US-23, US-20). Paper screen, top to bottom, nothing else on it:

1. **Header:** back arrow, "6 stories ready" in `--text-label`, and a small pill chip (`--tissue`, `--port` text, `--text-note`, 48px tap area) with the preset used, for example "Hot". It opens 1c. If the dials were customised the chip says "Custom".
2. **Card carousel (the hero, about 60% of the height):** real 9:16 cards (stat, quote and summary components from section 7), swipeable, with the next card peeking in from the right. The **progress bar** runs along the top of the carousel (4px segments, one per card). The persona card is one of the six. The first card is the cover.
3. **Primary button, full width: "I'm feeling lucky".** `--port` with `--paper` text, 52px. One tap publishes and opens the share sheet. No sublabel. While publishing it keeps its width and shows its loading state (label TBC with Lawrence, since the brand's loading text is "Finding the puns").
4. **Secondary button: "Review and edit".** Opens 3c.
5. **Text links:** "Regenerate all" and "Change dials" (opens 1c, then returns here). Side by side, centred between the margins, 48px tap area.

On a small phone (667px high) the carousel shrinks first and the buttons stay. The share sheet is the OS one. Nothing else appears: no warning, toast or tickbox.

**3b Persona card** (US-20, US-21). The persona card as it appears in the carousel and in 3c, built from the **stat card** layout on a `--port` card: the archetype name as the number in `--text-headline` in `--custard`, the person's first name in `--text-label` in `--paper`, the surprising line in `--text-pun` in `--paper`, the figures as countable things or plain bars in `--violet` and `--custard`, and the toast as `--text-label` in `--violet`. Custard and Violet are the brand's pairings for the dark card (10.3 and 6.9 against Port). Cut-out only where one fits (`owl.webp` for The Night Owl). The brand has no persona template, so this is a proposal for Lawrence to confirm.

**3c Review and edit** (US-7, US-8, US-21, US-23). Header: back arrow, title "Review and edit" in `--text-label`. A two column grid of card thumbnails (square corners, 9:16, `--space-3` gaps). Each thumbnail has three Lucide icon buttons in `--paper` on a `--port` strip along the bottom: `refresh-cw` (accessible name "Next groan", the brand's own button line, swaps in another pun for that card), `trash-2` (remove) and a drag handle `grip-vertical` (reorder). The cover is first and the share card is last, and both have no handles. The persona card has three extra icons: `user-round` (change person), `shuffle` (change archetype) and `eye-off` (hide). One primary button at the bottom: "Share". It goes to screen 4.

**4 Share link** (US-9). Shown after "Share" in 3c only. On the lucky path it is skipped: the share sheet opens straight away. A read-only input (`--tissue`) shows the link. Primary button "Share to WhatsApp". Secondary button "Copy link". Text links "More apps" and "Save images". No tickbox, no review wording, no delete here.

**4b Best groan** (US-24, US-25). Appears when the user comes back from the share sheet, on the lucky path and the edit path alike, and whether or not the message was sent (the OS doesn't say). Paper screen, nothing else on it. Title "Best groan?" in the display font (`--text-headline`). Three of the recap's pun cards in a row as 9:16 thumbnails, the three best by the engine's own order. No primary button: a tap on a card is the answer, and it goes straight to Home (1a, with the new recap in "Your wraps" once that exists). A text link "None" sits below, centred. Back, swipe away and doing nothing are all a skip. It shows once per recap. No explanation, no thanks message, no toast.

**1a, with wraps** (US-28, US-29, US-30). Once the phone has made a wrap, Home gets a "Your wraps" section under the buttons, in `--text-label`. One input style row per wrap (`--tissue`, 52px): the chat name on the left, the date in `--text-note` on the right. A tap opens screen 4 for that wrap. Swipe left reveals a `--port` trash-2 action that deletes it. With no wraps the section doesn't appear at all, so the first-open screen is unchanged. The list is read from the phone, and no screen explains that.

**5 Settings** (US-18). Paper screen, header with back arrow and "Settings". A short list of input style rows (`--tissue`, 52px): "Delete my recaps" with a Lucide `trash-2`, and "Time zone" (TBC, only if the Night Owl needs an override). Nothing about privacy. Deleting asks for no extra wording from us (the OS confirmation, if any, is not ours). Delete lives here only, and is not mentioned on screens 3 or 4.

**6 Errors and empty states** (US-2, US-5). One block of `--custard` with the `ginger.webp` cut-out (the brand's picture for errors and empty screens), the headline in `--text-pun`, and one button.

- *Generation or publish failed:* "That one was a dud. Try pulling it again." Primary "Pull again", text link "Cancel". The same retry covers a lucky path publish failure.
- *Nothing in the app yet:* "Nothing to groan at yet. Share something in." Primary "Pick a file".
- *Bad import* (too short, too long, empty, unsupported language): an inline **input error**, a `--custard` panel below the field with what went wrong and how to fix it, in `--text-body`. Draft lines (TBC with the brand voice): "Not enough to work with." and "That one's empty." A file that isn't a WhatsApp export is no longer a bad import: it is read as a document.
- *A quiet chat with no good puns:* leans on the data cards, with no message and no invented pun (section 13).

**7 Viewer page (web)** (US-10, US-17). The reference is Lawrence's landing page (`apps/landing/public/pundora/index.html`), which already applies the brand on the web. `--paper` page, 390px with no horizontal scroll, 24px side margins. The cards are a horizontal scroll-snap carousel of the 9:16 card images (about 78% of the viewport wide, 320px at most, the next card peeking in), each with alt text, the way the landing page's sample story does it. Under the carousel two buttons, as on the landing page: primary "Next groan" (it becomes "Start again" on the last card) and secondary "Go back" (disabled on the first card). The logo is on each card (matched to its colour). The last card is the **summary card**, and its "Pull your own cracker" must be a real link to the app, with the plain link `build40for40.com/pundora` centred under it (the one centred item the brand allows). Footer on `--port` with `pundora-on-maroon.svg`. Motion follows the landing page: the block pops in, the cut-out drops, reduced motion shows everything at once. No account, no cookie wording. Expired or deleted links show a plain "gone" screen in the error style of screen 6. The page isn't indexed.

### Dials and presets

Five rows, each with a name, a 0 to 4 control and a one line example of what that level sounds like. The chilli level component on Home (0 to 3, four choices) is the preset picker, and the preset names are the brand's open question "what each chilli level is called". A preset is only a starting point: touching a dial switches the preset to "Custom".

Starting proposal for the presets (not tested, and the user's dials win over the room read):

| Preset | Appetite | Cheek | Innuendo | Groan | Reach |
| --- | --- | --- | --- | --- | --- |
| Mild | 1 | 0 | 0 | 1 | 1 |
| Medium | 2 | 1 | 0 | 2 | 2 |
| Hot | 3 | 2 | 1 | 3 | 3 |
| Extra hot | 4 | 3 | 2 | 3 | 4 |

Innuendo stops at 2 in the presets. 3 and 4 stay available on the sliders only. A work chat gets the same look with a lower chilli level, as the brand puts it.

### Persona card behaviour

One card, in the persona slot of the carousel. It shows the archetype name, the person, the surprising line, the figures behind it and the toast (3b). It is on by default. Controls to change or hide it live in 3c. The Names screen lets the sharer leave a person out of the archetypes without leaving them out of the recap.

## 7. Output format: Instagram Stories style cards

The cards keep the Stories shape, so they read well on a phone and can still be saved and posted by hand.

- **Canvas:** 9:16, 1080 x 1920 px (the brand's 360 x 640 at 3x). The brand's sample cards use this size.
- **Brand components:** three card types are defined, each at 9:16. The **stat card**: logo top left, number, label, one simple chart, pun, small note. The **quote card**: cut-out on colour on top, the pun under it on Paper, then who said what and when, word for word. The **summary card**, always last: headline, five tiles in the palette, and the button to make your own.
- **Our card types map onto them:**

| Our card | Brand component | Colour and picture |
| --- | --- | --- |
| Cover | Stat card layout | `--baize` (the brand's lead colour for covers), `man.webp`, group title as the headline in `--paper` |
| Story and pun reveal | Quote card (a quote the Worker looked up by message id), or stat card when a number carries the joke | One main colour per card, never the same two in a row, cut-out from `brand/imagery/` that matches the story |
| Persona archetype | Stat card layout | `--port` card with `--custard` and `--violet`, no picture unless one fits (3b) |
| Share card | Summary card | `--paper` with five tiles and "Pull your own cracker" |

- **Order inside a card:** number, label, chart, pun, as the brand's layout rule says. The infographic zone is the chart (countable things like 51 bubbles, or plain bars) and the text zone is the pun and the note.
- **Safe zones:** the PRD's working number is to keep key content out of roughly the top 250 px and bottom 340 px, where Instagram's own UI sits. The brand's number is only the top 64px and bottom 24px (at 360 x 640), apart from the logo and progress bar. The samples put the logo at the very top, inside Instagram's zone. Fine for the viewer page, a problem only if people post saved images. TBC: confirm with a real test post (section 13).
- **Media cards (new, TBC with Lawrence):** a photo card is a story or pun card with the picture as the hero in place of a cut-out, the pun or caption in the display font over a `--port` or `--custard` block, and the source line as usual. The brand allows one cut-out per card, so a photo and a cut-out never share a card. Up to two photo cards per recap, and they count towards the six, not on top. A video appears as its still frame with a small play mark and no sound.
- **Count: 6 cards per recap.** Cover, three story and pun cards, one persona archetype card, one share card. Basis: there's no reliable published average slide count, but a marketer survey reports viewership falling after four to six story pages, and exits cluster on the first and last frames. The brand guidelines say eight to twelve cards a story, so this is an open conflict (section 13).
- **Lawrence's seven sample cards** (`brand/samples/`: noobs, gifs, Dave, night owls, thumbs, pub soon, summary) are the look to build to. They are data cards: a big number or time in the display font, a short caption, a pun line, and a cut-out picture (the night owls card is a 24 hour ring of bars around a barn owl: "11pm is when your chat wakes up. Owl be honest, you all need an early night."). The last one is the summary card, with a wide tile and four tiles in the palette plus a button, "Pull your own cracker". So the numbers on these cards come from the Stats step, and only the pun line comes from the model. TBC: seven samples against our six cards (we count the persona card, the samples have no persona card). Settle the final list with Lawrence.
- **Fewer puns than cards:** the prompt returns at most 5 puns and sometimes none, so a quiet chat may not fill three pun cards. Working rule: never invent a pun to fill a card, and say nothing about it in the app. Data cards still work with no pun, so a quiet chat can lean on them.
- **Viewer page:** shows the same six cards in order with tap or swipe, and alt text on every card. The last card links to the app.
- **Accessibility:** every card has alt text. If there is voice, there are captions. Text on each brand colour uses only the pairs the brand lists (section 8).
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

**Rule: don't let archetypes rehearse the obvious.** The owner posting most is not a story. The story is what's surprising about them. The prompt for the persona block has to say so, and QA tests it (section 10).

## 8. Branding contract (Lawrence)

**Landed.** The brand is in the repo under `brand/` (Lawrence). `brand/brand.json` is the single source. `python3 brand/build.py` rebuilds `brand/tokens.css`, the seven sample cards in `brand/samples/` and the guidelines PDF (`brand/pundora-brand-guidelines.pdf`) from it, so nobody edits those by hand. The app and the viewer page read from the brand and never hard-code a colour, font or radius.

- **Direction and idea:** "Pull the Other One". A Christmas cracker, pulled by a graphic designer: flat blocks of colour, tidy layouts, black and white photo cut-outs and one huge slanted punchline. Festive at heart, but it works in July. Tagline: "You said it. We made it punderful." Subline: "Your group chat's year, in terrible puns."
- **Principles:** one joke per card; straight face, silly words; flat blocks of colour with one daft cut-out; the chat is the star (real quotes, real counts); if it needs explaining, cut it; laugh with the group, never at one person.
- **Never:** a kids' app, Christmas overload (no red and green together), fake craft, a pastel scrapbook, or a tasteful beige app.
- **Colour tokens** (`brand/tokens.css`): `--paper` (white, app screens and text on Baize and Port), `--tissue` (quiet panels, inputs, disabled buttons), `--port` (all text, main buttons, the dark card, used instead of black), `--port-faded` (placeholders and disabled labels only), `--baize` (the lead colour: first card, covers), `--custard` (circles behind cut-outs, numbers on Port, warnings), `--violet` (whole cards and second blocks). Proportions across a whole story are 40% base, 20% anchor and 40% accent; app screens outside the story are calmer. Every card has one main colour and no two cards in a row share it. No gradients, shadows, glows or see-through colours, and no black.
- **Contrast pairs that pass:** Port on Paper, Tissue, Custard and Violet, Paper on Port and Baize, Custard and Violet on Port, Faded Port on Tissue. Never for text: Port on Baize, Paper on Violet, Paper on Custard. Custard on Baize is for large text only (24px and up).
- **Type tokens:** Shrikhand (display, one weight, for numbers, puns and headlines) as `--font-display`, and Figtree 500, 600 and 700 (everything else) as `--font-body`. Scale: `--text-number` (104), `--text-headline` (40), `--text-pun` (28), `--text-label` (19), `--text-button` (17), `--text-body` (16), `--text-note` (13), each with a `--tracking-*` partner. Sizes are for a 390px phone. Shrikhand never goes under 24px or past four lines, is never faked bold, never set in capitals. Puns are 12 words or fewer, a hyphenated pun stays on one line, and everything is left aligned (the only centred item is the link at the bottom of the last card).
- **Layout tokens:** spacing `--space-1` to `--space-8` (4, 8, 12, 16, 24, 32, 48, 64), `--radius-block` (0) and `--radius-pill` (999px). 24px side margins at 390px.
- **Logo:** one SVG per background in `brand/logo/` (white, lilac, green, maroon, yellow). At least 96px wide, one scrap of clear space all round, never retyped, recoloured, straightened or on a photo.
- **Pictures:** ten photo cut-outs in `brand/imagery/` (man, woman, wave, hands, owl, thumb, loaf, gift, pint, ginger), with a script to make more. People, hands and animals are black and white, objects and food are full colour. One cut-out per card, clean edges, no outline, shadow or tilt. Every person is invented, and a photo of someone in the chat is never used.
- **Components defined:** primary button, secondary button, button states, input, stat card, quote card, summary card, progress bar, chilli level, icons (Lucide, 2px lines). Their specs are applied screen by screen in section 6.
- **Motion:** cards snap like a cracker: the block lands first, the cut-out drops on it, the pun comes last. 200 to 300ms each, ease out, one small overshoot on the cut-out only. Hold the pun back for about half a second. With reduced motion on, everything simply appears.
- **Voice** (`voice` in `brand.json`): deadpan, say the pun as if it's a perfectly normal sentence; never point at the joke (no "pun intended", no "get it?", no exclamation marks, no crying laughing emoji); short and British, with plain words around the pun; facts stay facts (the number and the quote are always true, only the pun is silly); never joke about someone's looks, health, money, grief or love life, whatever the chilli level; 40 for 40 house rules (no corporate language, no dashes mid-sentence, UK time). Button lines: "Pull the cracker", "Next groan", "Pull your own cracker". Instead of "Oops! Something went wrong", "That one was a dud. Try pulling it again." Instead of "You have no stories yet", "Nothing to groan at yet. Share a chat in."
- **Audience:** one view for everybody, no admin or business view. A work chat gets the same look with a lower chilli level and gentler puns.
- **Proposed labels (this PRD, TBC with Lawrence):** "Pick a chat", "Paste it in", "Pull the cracker", "Names", "Fine tune", "Who's in", "Done", "Finding the puns", "I'm feeling lucky", "Review and edit", "Regenerate all", "Change dials", "6 stories ready", "Share", "Share to WhatsApp", "Copy link", "More apps", "Save images", "Delete my recaps", "Pull again", "Cancel", and "Next groan" as the accessible name of the per card regenerate icon.
- **Web only so far:** the tokens are a CSS file. TBC: a Flutter friendly version (a Dart file or JSON), since the app can't read CSS. The viewer page can use `tokens.css` directly, and needs the Shrikhand and Figtree fonts loaded (the brand links Google Fonts as the source, so bundling in the app and self-hosting on the web is TBC).
- **Still open on Lawrence's side** (from `openQuestions` in `brand.json`): the app icon (the P scrap is the obvious start), what each chilli level is called, and the other 20 or so cut-outs once we know which stories come up most.
- **Not covered yet:** icons for the five dials, the ten archetype pictures, the persona card template, a layout for the viewer page, and components the screens need (text link, list row or toggle, dial control, header chip). Until the archetype pictures land, archetype names show as text, and the cut-outs can stand in where one fits (the owl for Night Owl).

## 9. Voice and music

- **MVP:** static cards, no audio.
- **Stretch 1:** a voiceover per card (text to speech, vendor TBC). Nic's Unwrapped demo already pairs a poem with music, so that is the model. The archetype toast reads well aloud.
- **Stretch 2:** background music (licensing TBC) and an exported MP4.
- If audio fails, the cards still work without it.

Decision for the team: is video in or out of today's MVP? The earlier draft recommends out.

## 10. QA and testing

- **Traceability:** every story has at least one test, and every screen cites a story. Nothing is "done" with a gap.
- **Functional:** each acceptance criterion becomes a test case.
- **Media checks (new):** the fake export with media (a zip with a few images and a video) produces no photo card when no media helps a story, and at most two when it does. The first request carries only text. The upload carries only the picked images, resized, and never a video file. A deleted recap loses its photos at once. An export without media gives the same recap as before. A photo from a closed section or one that fails the vision gate never appears. Fixture photos are fake or licence free, never real people.
- **Import checks:** real WhatsApp exports from iOS and Android, with and without media, in .txt and .zip form, plus a non-WhatsApp file, which must now come through as a document wrap, not an error.
- **Lucky path checks (new):** one tap on "I'm feeling lucky" creates the link and opens the share sheet, with no other screen, sheet, tickbox or toast in between. The recap includes the persona card. The link opens on a second phone. If publishing fails, the sharer gets the same retry as US-5.
- **Edit path checks (new):** "Review and edit" opens 3c, and every edit (regenerate, remove, reorder, change or hide persona, leave someone out) carries into the published recap.
- **No explanatory copy (new):** screen 3 and the share flow contain none of the warnings, fine print, sublabels or instructions listed in section 6. Reviewers check each screen against the "doesn't explain itself" principle.
- **Link checks:** the link opens in WhatsApp's in-app browser, Safari and Chrome on a phone that has never seen Wrapsody. The id can't be guessed or listed. Deleting a recap kills the link immediately. An expired link shows a friendly page. The page isn't indexed by search engines.
- **Export checks:** card dimensions are 1080 x 1920, safe zones respected, alt text present, six cards per recap.
- **Brand checks:** no hard-coded colours, fonts or radii in the app or the viewer page, only the token names. Text on each brand colour meets the contrast pairs in `brand.json` (and none of its "never" pairs). One primary button per screen, buttons at least 48px, Shrikhand never under 24px or past four lines, puns at 12 words or fewer, no two cards in a row in the same main colour, one cut-out per card, no black, shadows or gradients. Copy has no exclamation marks, emoji or dashes mid-sentence. Cards built from the brand match the sample cards. Reduced motion shows everything at once.
- **No sign-in checks (new):** a fresh install on a phone with no accounts goes from import to link to Your wraps with no sign-in prompt, no account screen and no permission request other than the share sheet. The viewer page opens with no login. Nothing in the app imports an OAuth library.
- **Multiple wraps checks (new):** three wraps from three chats, plus the same chat twice, give four rows, newest first. Each row reopens its own link. Deleting one kills only its link. "Delete my recaps" kills all of them. Killing and relaunching the app keeps the list. An empty list shows no section.
- **Live test rig (new):** the real app runs on an Android emulator on the laptop, talking to a local or preview Worker, so one person can use it end to end as a user: share a fake WhatsApp export into the app, set dials, pull the cracker, tap lucky, see the share sheet, open the link in the emulator's browser, answer "Best groan?", and see the wrap in "Your wraps". Fixture exports are fake and live in the repo. Real chats never do. The rig needs a mock engine (section 4) so it works with no model key, and a switch to use the real engine when the key is set. Three levels: tap through the canvas, run prompt v0.1 by hand on a chat, then the real app on the emulator.
- **Feedback loop checks (new):** "Best groan?" shows once per recap after the share sheet, on both paths, and never blocks Home. A skip, a back and a timeout all write the same "skipped" record. Every record carries the prompt version and no raw chat text. The passive signals (regenerate, remove, reorder, persona hidden or swapped, lucky or edit, dials changed, share opened, failures) are written whether or not the user taps. Records survive a recap's deletion only as counts with no card text.
- **Evaluations, two sets, plus feedback:**
  1. **Story making (Nic):** does the breakdown turn different kinds of WhatsApp chat (housing, school, work, family and so on) into good stories? Needs fake fixture chats per chat type.
  2. **Pun quality (Ben):** what actually makes a good pun? Start from the prompt's six measures (ambiguity, distinctiveness, snap, fit, freshness, strain), add pass marks, and use a judge that never writes the pun. Nothing from either is in the repo yet.
  3. **Feedback as evidence (new):** the "Best groan?" winner against the other two is a ranking, and "None" is a failure label. Ben checks whether the engine's six scores predict what people pick, and calibrates his pass marks against it. Nic reads the removal rate and the "None" rate per chat type to see which kinds of chat make weak stories. Each recap with a tap is a labelled example, and a new prompt version is replayed against them before it ships. Real feedback data never goes in the repo (it is public): fixtures there are fake, and the real records stay in the Worker's storage.
- **Dial checks:** each dial from 0 to 4 changes the output in the way its label says. The user's dials override the room read. The no-go rules still hold at every setting, including 4 on every dial, and with a minor in the chat. Presets set exactly the values in the table.
- **No-go gate checks (new, important):** the lucky path has no human check, so the Worker gate is tested hardest. Fixture chats with grief, illness, money trouble, a minor with innuendo, and slurs never produce a card from those sections, at any dial setting, on every recap. Nothing about the gate shows in the app.
- **Archetype checks:** fixture chats built to trigger each of the ten tells return the right archetype. Every figure on a persona card matches the Stats output. A chat with no clear tell gets no persona card rather than a made up one. The obvious pick (the owner as Host, the busiest person as Spark) comes with a twist or is not chosen. Someone left out of the archetypes in the edit path never appears. Night Owl uses the sharer's time zone.
- **Engine output checks:** the engine's JSON validates against its schema, `puns` can be empty, a closed section never gets a pun, every `message_id` exists, and card text fits the length limits.
- **Devices:** phone first at 390px, with one small and one large phone, on iOS and Android.
- **Regression:** the same inputs rerun whenever the prompt or the brand changes.

Test chats must be obviously fake fixtures. Never commit a real chat export.

## 11. Privacy, safety and legal

**Stance:** the interface assumes the most lax privacy and safety position and doesn't explain either. No consent sheet, no warning that others can read the link, no review step, no persona or data card disclaimers.

What still holds, all of it invisible to the user:

- **The chat is never stored or logged.** Only the finished recap is published, under an unguessable id.
- **The Worker no-go gate stays on for every recap.** Nic's no-go rules (grief, illness, injury, money trouble, bodies, race, religion, disability, sexuality, minors with innuendo, slurs) override the dials, and the Worker drops anything from a closed section. It adds no screens, no copy and no steps, and it is the only safety net on the lucky path. It matches the brand's own voice rule not to joke about looks, health, money, grief or love life.
- **Delete and expiry:** the sharer can delete a recap from settings, and recaps expire after N days (TBC). Either way the link shows a plain "gone" page. The app doesn't announce this anywhere else.
- **Not indexed:** recaps are never listed or indexed by search engines.
- **Model provider:** TBC: confirm the provider's current retention and training terms.
- **Photos in recaps (TBC, important):** a photo is more personal than a quote, and the link is public to anyone who has it. The Worker stores only the picked, resized images, under the recap's unguessable id, and deletes them with the recap. A vision gate drops photos with nudity, minors, documents and screenshots with personal data, and anything from a closed section, with no message in the app. Photos of the group's own faces are allowed under the lax stance. The first lever if this causes harm is a default of no photos.
- **Viewer privacy:** no viewer accounts. Any viewer analytics are counts only.
- Music rights and a disclosure that any voice is AI generated (stretch).

- **No accounts, no OAuth:** v1 has no visitor accounts and no sign-in, matching the non-goals. Ownership of a wrap is the delete token on the phone, and feedback de-duplication uses a random install id (TBC), neither of which identifies a person.
- **Wrap list:** the list of wraps, with each link and its delete token, lives on the phone only. Losing the phone or reinstalling loses the list and the ability to delete, though links still expire after N days (TBC). That is accepted for v1.
- **Feedback records:** the Worker keeps one record per recap in a Wrapsody-owned bucket, apart from the recap. It holds the published card text, the scores, the dials, the prompt version, the chat type and the signals, and never the raw chat. Deleting a recap strips the card text from its record and keeps only counts. No viewer or user identifiers beyond a random install id (TBC) so repeat taps from one phone aren't double counted.

Accepted risks, for the record: the recap quotes people in the chat and can label one with an archetype, and the lucky path publishes without anyone checking. The team has chosen to carry that. If it causes harm after launch, the first levers are the persona card default and the no-go gate.

## 12. Success measures

- A full run from export to a link that opens on a second phone works.
- Time from import to link, TBC target. With "I'm feeling lucky" it should be one tap after the cards appear.
- Feedback tap rate (recaps with a "Best groan?" pick, against skips), and the "None" rate, which should fall as prompt versions improve.
- Share rate (links created per recap made), the split between "I'm feeling lucky" and "Review and edit", and how many viewers tap through to the app.

## 13. Open questions

**Other inputs (team)**

- **Photos and videos:** does a vision model see the picked photos to judge fit and safety (better, costs more and sends the image to the provider), or is the pick text only? Does the viewer show photos by default or behind a tap? Is one video frame enough, or is a short loop wanted later? Do we cap at two photo cards?

- **Notion and zips:** a Notion export is Markdown, or a zip of many .md files. Does the zip become one wrap with a section per page (current idea), or one wrap per file?
- **Slack:** the export is JSON in a zip, so it is out of v1. Is a Slack parser worth a later day, or does Paste it in cover it?
- **Pick a file:** "Pick a file" or "Choose a file" (current pick is "Pick a file", to match the voice).

**Many wraps (team)**

- **Sign-in later:** if the wraps list gets a backup (US-33), is WorkOS AuthKit (already shared across 40 for 40 apps) the route, and does it need a staging client first? Instagram posting would need OAuth too, so it stays out of v1.

- **Reinstall or new phone:** the list and delete tokens are lost. Accept for v1, or add an optional backup later?
- **Same chat, twice:** keep both rows (current rule), or collapse a repeat under one row?
- **Several chats in one wrap, and "since your last wrap":** left for later (US-31).
- **How many rows:** show all, or the latest ten with "More"?

**Feedback loop (team)**

- **Who reads it:** a weekly export for Nic and Ben, or a small view in the `admin` repo? Admin is private and reads at runtime, so it fits, but it is not built.
- **Install id:** is a random per-install id fine for de-duplication, or do we drop it and accept some double counting?
- **Which three cards:** the engine's top three by its own order, or one from each part of the story? Top three is the start.
- **Viewer reactions** (a tap on "Next groan" or a thumbs up per card on the viewer page) are the most honest signal, and are left for a later version.
- **Retention:** how long feedback records are kept (TBC with the expiry N days).

**Waiting on Nic**

- Story making: how a housing chat, a school chat and so on become stories. Prompt v0.1 doesn't do this.
- **Confirm the card fields** (section 4): `card`, `cover` and `persona`, with the quote looked up by message id and the persona figures filled in from Stats. Does v0.2 add them, and are the length limits his or Lawrence's?
- **The ten archetypes in the prompt:** the persona block needs the list, the tells, the "don't rehearse the obvious" rule and the Stats input. Which tells does he want the model to judge (Debater, Planner, Heart) and which come only from Stats?
- Preset values for Mild, Medium, Hot and Extra hot (starting proposal in section 6).
- Message limits and language list.
- Is the demo's poem part of the engine, or a separate step?

**Waiting on Ben**

- What makes a good pun: pass marks on the six measures, the judge setup, and whether strain and freshness count against a pun or only gate it.

**Waiting on Lawrence**

- A Flutter friendly version of the tokens, icons for the five dials, the ten archetype pictures, the persona card template, the length limits that fit the card templates, a viewer page layout, the app icon, and the final card list (his seven samples against our six).

**From the brand (team and Lawrence)**

- **Chilli level versus dials.** The brand's chilli level component has four choices from 0 to 3, and its open question asks what each is called. We have five dials from 0 to 4. Proposal: the preset names (Mild, Medium, Hot, Extra hot) answer his question, and the component becomes the preset picker on Home. The dials themselves need a control the brand doesn't define (a five stop 0 to 4 control styled like the chilli level choices).
- **Missing components.** The screens need a text link, a header chip, a list row or toggle (Names, Settings), a dial control and a read-only link field. Working rule: build them from the defined pieces (Figtree 600 17 in Port, Tissue pills and rows, Port selected state), and Lawrence confirms.
- **No icons for the dials.** The brand names Lucide for icons but supplies none, and none of the five dials has an obvious one. Rows are text only until then.
- **Card count.** The brand says eight to twelve cards a story. We say six, from the marketer survey on drop-off. Settle with Lawrence, and if the brand wins, work out which extra data cards the Stats step can feed.
- **Seven samples against six cards.** The samples have a summary card and no persona card, and we count the persona card.
- **Safe zones.** The brand keeps only the top 64px and bottom 24px (at 360 x 640) clear, and the samples put the logo at the very top, inside Instagram's top 250px (at 1080 x 1920). Fine for the viewer page, a problem if people save and post the images.
- **Persona card.** There is no template. 3b proposes the stat card layout on Port, but the brand's "one cut-out per card" and the picture rules (people always black and white) leave most archetypes without a picture.
- **Loading text.** The brand's loading label is "Finding the puns", which fits generating but not publishing on the lucky button. Does publishing use the same text, or another brand line?
- **Fonts.** Shrikhand and Figtree come from Google Fonts. TBC: bundle them in the Flutter app and self-host them on the viewer page. The landing page loads them from Google Fonts.
- **The landing page redeclares the tokens.** It copies the colour values into its own CSS variables (and `#7f4a5c` for the disabled state) instead of linking `brand/tokens.css`, so a change to `brand.json` would not reach it. The viewer page should link the generated tokens.
- **Landing page against `brand.json`.** Its body text is 18px where the brand's body is 16px (`--text-body`), its disabled button is an empty pill with a Faded Port border where the brand says Tissue with Faded Port text, and it sizes headlines up with `clamp` (fine: the brand says to scale Shrikhand up on bigger screens). It also uses "Next groan" and "Go back" as visible carousel buttons, which the brand lists only as button lines. Worth settling which is right.
- **Baked in buttons.** The sample story is a set of flat images, and the summary card's "Pull your own cracker" is part of the picture, so it can't be tapped. The viewer page needs a real link over it, or a real button instead of the baked one.
- **Dark mode** is not defined. The app is Paper only for now.
- **Which cards are data and which are puns.** The samples lean on stats (messages, GIFs, noobs, the busiest hour, pub trips). Do we want two or three data cards plus the pun cards, and who picks the stats that are interesting?
- **Delete confirmation.** The brand's voice has no line for a destructive confirmation. Working rule: none of ours, the OS's own if any.

**From the lucky path (team)**

- **Redraw Figma** for screens 3, 3c and 4, and dress every screen in the brand (section 6 is the spec).
- **How fast must publishing be?** One tap should feel instant. If the Worker, R2 and image rendering take several seconds, what does the button show while it waits? Working rule: the share sheet opens when the link exists, with the button in its loading state until then.
- **Failure on the lucky path:** if publishing fails, show the same retry as generation (US-5).
- **Where does "Delete my recaps" live?** Working rule: settings only, no mention on screen 3 or 4.
- **Small phones.** On a 667px phone the preview's carousel shrinks to fit the two buttons and the links. Is a carousel under about 50% of the height still the hero?

**From the prompt and the archetypes (team)**

- **Fewer than three good puns.** If `puns` comes back with 0 to 2 items, do we show fewer cards, fill with non-pun story cards, or lean on data cards? Working rule: never invent a pun to fill a card, and say nothing about it in the app.
- **Closed sections** (someone upset in a cheerful chat) must never appear on a card at all, not even as the story. The Worker check filters by section status.
- **Dials that get held back.** The user's dials win, but a no-go rule can still stop a pun. Decided: the app doesn't say so.
- **One persona card or one per person?** Working rule: one card per recap, the group's best story.
- **Group size.** In a very large group, "most posts" and "most replies" are less interesting. Do archetypes need a minimum group size (for example 4 people) or a minimum history (for example 50 messages each)?
- **Laughter markers in other languages.** The Joker tell needs a word and emoji list per language. English only to start?
- **Time zones.** Night Owl and the busiest hour need the sharer's time zone. Use the phone's, with an override in settings?
- **Hinge words and names.** The prompt warns that many people have heard every pun on their name. Default to no name puns unless the sharer opts in?
- **Chat size.** A 700-person group is far past what one prompt call takes. Chunking and sampling strategy, and the cost per recap.
- **Is the Unwrapped demo the target look,** and can it be shared with the team?

**From the link decision (team)**

- Where to store recaps: an R2 bucket owned by Wrapsody is the proposal. Confirm.
- Link lifetime (N days) and whether sharers can extend it.
- The viewer page URL, and whether it lives on the landing Worker or the API Worker.
- Does the link carry the full recap, or only a preview with "open in the app"? Proposal: the full recap, no install needed.
- Does the sharer get a delete token, or do we need a lightweight way to prove it is them? Proposal: a secret delete token kept on their phone.
- Is saving images or posting to Instagram still in the MVP, or a stretch? Proposal: save to camera roll in, Instagram posting out.

**Other**

- Video in or out of the MVP?
- Which cards can be removed or moved in the edit path? Working rule: cover first and share last, both fixed.
- Names on cards: first names as they appear in the chat export, with no extra masking? Working rule under the lax stance: yes.
- Can the app receive a WhatsApp export through the share sheet on both platforms, and can it send a link back into WhatsApp from the share sheet? Needs a quick test on a real iPhone and Android phone.

**Decided (moved out of the open list):** five dials from 0 to 4 replace the single chilli level, explicit dials override the room read (the no-go rules still win), the persona card uses the ten archetypes with measured tells, the brand lives in the repo under `brand/`, "I'm feeling lucky" is the primary action and publishes in one tap, the persona card is on by default, the UX carries no privacy, safety or card explanations, and the Worker no-go gate stays on and invisible.
