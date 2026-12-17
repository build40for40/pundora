# Pundora Architecture

> **Now called Wrapsody.** The day moved from a pun engine to the story of the group chat, with a pun now and then. Pundora is a stretch app of its own. `brand/brand.json` has the current name, words, logo files (`wrapsody-on-*.svg`) and pictures (`hands.webp` is now `unwrap.webp`), and wins where this file says otherwise. The rest is still to be updated by its owners.

Pundora turns group chats and transcripts into Spotify Wrapped-style, pun-laced stories. The system is deliberately split into **three isolated modules** connected by explicit JSON contracts so each part can be built, tested, and deployed independently.

## 1. System Overview & Module Boundaries

```mermaid
flowchart LR
    subgraph U["Upstream: Story-Finding Pipeline (Card 616)"]
        U1["1. Ingest & Normalise<br/>(WhatsApp / Slack / text)"]
        U2["2. Room Profile & Archetypes"]
        U3["3. Mine, Score & Filter Stories"]
        U4["4. 5-Beat Arc, Toasts & Verse"]
        U5["5. Final Safety Pass"]
        U1 --> U2 --> U3 --> U4 --> U5
    end

    C1(["Seam A: WrappedInput JSON<br/>(No raw chat, first names only)"])

    subgraph W["Wrapped Endpoint & Renderer (Card 615)"]
        W1["POST /pundora/api/v1/wrapped<br/>Validate → Enrich → Assemble → Persist"]
        W2[("RecapStore<br/>(KV / R2 + TTL)")]
        W3["GET /pundora/s/:id<br/>9:16 HTML/CSS/SVG Story Player"]
        W1 --> W2 --> W3
    end

    subgraph P["Pun Engine (Card 614)"]
        P1["POST /pundora/api/v1/pun<br/>{ text, chilli, context } → { pun, meanings, why }"]
    end

    U5 --> C1 --> W1
    W1 <-->|"Seam B: PunClient<br/>(Parallel fan-out)"| P1
    W3 --> Web["Shareable Web Link<br/>& App WebView"]
```

### Module Ownership

| Module | Card | Owns | Does **not** own |
| --- | --- | --- | --- |
| **Upstream Story-Finding Pipeline** | 616 | Raw chat parsing (WhatsApp/Slack/etc.), privacy scrubbing (first names only), room profiling, archetype classification, signal mining, story scoring, 5-beat arc, toasts, verse, safety pass. | Rendering cards, storing shareable recaps, hosting `/pundora/s/:id`. |
| **Pun Engine** | 614 | Short-text pun generation (`POST /pundora/api/v1/pun`) tuned to `chilli` (0–3) and `context`, plus prompt evals. | Long transcript parsing, story extraction, card layout. |
| **Wrapped Endpoint & Renderer** | 615 | Validating `WrappedInput`, enriching stories/titles with puns via `PunClient`, deterministic deck assembly & inline SVG charts, persisting recap JSON with TTL, rendering the 9:16 tap-through story player (`GET /pundora/s/:id`). | Raw chat parsing, LLM story extraction, pun prompt internals. |

---

## 2. Detailed `POST /pundora/api/v1/wrapped` Pipeline

```mermaid
flowchart TD
    Req["POST /pundora/api/v1/wrapped<br/>(WrappedInput JSON)"] --> V["1. Validate Schema (Zod)<br/>meta, optional stats, stories[], toasts, verse"]
    V -->|"Invalid"| Err400["400 Bad Request<br/>(structured field errors)"]
    V -->|"Valid"| Enrich["2. Pun Enrichment<br/>Find intro/stories missing a pun"]

    Enrich -->|"Promise.allSettled()<br/>per story"| PunAPI["Card 614: PunClient<br/>POST /pundora/api/v1/pun<br/>{ text, chilli, context }"]
    PunAPI -->|"Returns { pun, meanings, why }<br/>or fails gracefully → story told straight"| Deck["3. Assemble Card Deck (Deterministic)<br/>Order by 5-beat arc, attach SVG chart data,<br/>assign card themes, append toasts & verse"]

    Deck -.->|"Phase 2 (optional)"| Media["3b. Media Generation<br/>Text-free bg art (Gemini) + 1200×630 OG PNG<br/>(v1 fallback: CSS gradients + emoji)"]
    Deck --> Store["4. Persist Deck JSON<br/>Unguessable ID + TTL (e.g. 30d)<br/>via RecapStore (KV / R2)"]
    Store --> Res["201 Created<br/>{ id, url, cardCount, punStats, deck }"]
```

### Request Sequence

```mermaid
sequenceDiagram
    participant Caller as Caller (Upstream / App)
    participant Wrapped as Wrapped Worker (Card 615)
    participant Pun as Pun Engine (Card 614)
    participant Store as RecapStore (KV / R2)
    participant Viewer as Browser / App WebView

    Caller->>Wrapped: POST /pundora/api/v1/wrapped (WrappedInput JSON)
    Wrapped->>Wrapped: 1. Validate schema (Zod)
    par Parallel pun enrichment (for items without puns)
        Wrapped->>Pun: POST /pundora/api/v1/pun { text, chilli, context }
        Pun-->>Wrapped: { pun, meanings, why } (or graceful fallback)
    end
    Wrapped->>Wrapped: 3. Assemble 5-beat deck & SVG chart payloads
    Wrapped->>Store: 4. Put recap:<id> (JSON + TTL)
    Wrapped-->>Caller: 201 { id, url, cardCount, punStats, deck }

    Viewer->>Wrapped: GET /pundora/s/:id
    Wrapped->>Store: Get recap:<id>
    Store-->>Wrapped: WrappedDeck JSON
    Wrapped-->>Viewer: 200 HTML/CSS/SVG 9:16 Story Player (0 LLM calls)
```

---

## 3. Seam A: Upstream Pipeline → Wrapped Endpoint (`WrappedInput`)

This is the contract between **Nic's upstream pipeline (Card 616)** and **`POST /pundora/api/v1/wrapped` (Card 615)**.

### Integration Rules for Upstream (Card 616)

1. **Never send raw chat transcripts.** Only send scrubbed, post-safety-pass structured data with **first names only**.
2. **Stories are ordered by beat.** Each story carries one of Nic's five beats: `big_picture`, `moments`, `people`, `turn`, or `look_ahead`. The renderer preserves beat order (`big_picture` → `moments` → `people` → `turn` → `look_ahead`).
3. **Puns are optional on input.**
   - If upstream already ran a story through the Pun Engine and scored it, include `pun: { text, meanings, why, hinge? }` and the Wrapped endpoint will use it as-is.
   - If `pun` is omitted or `null`, the Wrapped endpoint will automatically call `PunClient` in parallel using `meta.chilli` and `meta.roomContext`.
   - Set `skipPun: true` on a story that must be told straight (e.g. a warm `turn` milestone where a pun would undercut the moment).
4. **Stats are optional and modular.** Any stat block omitted (`topTalkers`, `hourlyCounts`, `topEmoji`) simply skips that chart card instead of failing validation.
5. **Privacy & expiry.** Recaps are stored under an unguessable ID (128-bit URL-safe token) with a TTL (default 30 days).

### `WrappedInput` JSON Schema

```json
{
  "meta": {
    "chatTitle": "Product Builders",
    "dateRange": "Oct–Dec 2026",
    "windowNote": "8 weeks of chat",
    "chilli": 2,
    "roomContext": "Professional community of ~700 builders, playful banter, dry humour",
    "titlePun": null
  },
  "stats": {
    "totalMessages": 4218,
    "memberCount": 684,
    "busiestDay": "Fri 13 Nov",
    "topTalkers": [
      { "name": "Sam", "count": 394 },
      { "name": "Alex", "count": 281 },
      { "name": "Priya", "count": 219 }
    ],
    "hourlyCounts": [12, 4, 2, 1, 0, 3, 18, 95, 240, 310, 290, 260, 230, 215, 245, 280, 305, 270, 210, 195, 225, 260, 185, 72],
    "topEmoji": [
      { "emoji": "🔥", "count": 91 },
      { "emoji": "😂", "count": 78 },
      { "emoji": "🙌", "count": 64 }
    ]
  },
  "stories": [
    {
      "id": "s1",
      "beat": "moments",
      "signal": "spike",
      "headlineStat": "Fri 13 Nov — busiest day",
      "story": "Microsoft went down across Europe and half the group suddenly discovered the outdoors.",
      "people": [{ "name": "Sam", "archetype": "The Instigator" }],
      "quotes": ["Anyone else actually looking out a window today?"],
      "pun": null,
      "skipPun": false,
      "emoji": "🪟",
      "mood": "electric"
    }
  ],
  "toasts": {
    "individual": [
      {
        "name": "John",
        "archetype": "The Lurker",
        "toast": "John, your one post was the best of the year. Give us two in 2027."
      }
    ],
    "group": "Signal over noise — and the LinkedIn ban actually happens in 2027."
  },
  "verse": {
    "title": "A Year in the Chat",
    "stanzas": [
      {
        "lines": [
          "On Friday the thirteenth when Microsoft fell,",
          "With **Windows** shut tight, we broke out of our shell."
        ]
      }
    ]
  }
}
```

### Field Reference

- `meta.chatTitle` *(string, required)*: Display title for the intro card.
- `meta.dateRange` *(string, required)*: Human-readable range (e.g. `"2026"` or `"Oct–Dec 2026"`).
- `meta.windowNote` *(string, optional)*: Shown if the export covers less than a full year.
- `meta.chilli` *(integer `0 | 1 | 2 | 3`, default `1`)*: Passed to the Pun Engine for any unpunned items.
- `meta.roomContext` *(string, optional)*: Room profile summary passed to the Pun Engine as `context`.
- `meta.titlePun` *(PunObject | null, optional)*: Pre-generated intro pun; if omitted, generated via `PunClient`.
- `stats` *(optional)*:
  - `totalMessages`, `memberCount`, `busiestDay`
  - `topTalkers[]`: up to 8 `{ name, count }` entries (rendered as an inline SVG horizontal bar chart)
  - `hourlyCounts`: length-24 array of message counts for hours `00`–`23` (rendered as an inline SVG 24-bar histogram)
  - `topEmoji[]`: up to 3 `{ emoji, count }` entries (rendered as the emoji podium card)
- `stories[]` *(array, 1–12 items)*:
  - `id` *(string, required)*
  - `beat` *(`big_picture | moments | people | turn | look_ahead`, required)*
  - `signal` *(string, optional — matches Card 616 signal types)*
  - `headlineStat` *(string, optional)*
  - `story` *(string, required — 1–2 sentences)*
  - `people[]` *(optional — `{ name, archetype? }`)*
  - `quotes[]` *(optional — short verbatim lines)*
  - `pun` *(optional — `{ text, meanings?, why?, hinge? }`)*
  - `skipPun` *(boolean, default `false`)*
  - `emoji` *(string, optional)*
  - `mood` *(`warm | electric | cosmic | midnight | festive | playful`, optional)*
- `toasts` *(optional)*: `{ individual: [{ name, archetype?, toast }], group: string }`
- `verse` *(optional)*: `{ title?, stanzas: [{ lines: string[] }] }` — `**word**` markers highlight pun words in the read-along view.

---

## 4. Seam B: Wrapped Endpoint → Pun Engine (`PunClient`)

The Wrapped module does **not** import or implement the Claude pun prompt from Card 614. Instead, it depends on a small TypeScript interface:

```ts
export interface PunRequest {
  text: string;
  chilli: 0 | 1 | 2 | 3;
  context?: string;
}

export interface PunResponse {
  pun: string;
  meanings: [string, string];
  why: string;
}

export interface PunClient {
  generatePun(req: PunRequest, signal?: AbortSignal): Promise<PunResponse>;
}
```

### Implementations

1. **`HttpPunClient` (Production):** Calls `POST /pundora/api/v1/pun` (configurable via `PUN_API_URL` env var or a Cloudflare Service Binding when both Workers are deployed). Respects per-call timeouts and surfaces errors cleanly so the caller can fall back.
2. **`StubPunClient` (Local dev / tests / pre-614 demo):** Deterministic, zero-network pun stub used when `PUN_API_URL` is unset so the Wrapped endpoint and story player work end-to-end before Card 614 is deployed.

### Failure Handling ("Story First, Pun Second")

- All missing puns are requested in parallel via `Promise.allSettled`.
- If `PunClient` throws, returns non-2xx, or times out for a story, that story is **still included** with `pun: null`, and `punStats.fallback` is incremented in the response.

---

## 5. Seam C: Storage (`RecapStore`)

```ts
export interface RecapStore {
  put(id: string, deck: WrappedDeck, ttlSeconds: number): Promise<void>;
  get(id: string): Promise<WrappedDeck | null>;
}
```

- **`KvRecapStore` (Cloudflare Workers KV):** Stores `recap:<id>` JSON with native `expirationTtl` (default 30 days).
- **`MemoryRecapStore` (Tests & local dev fallback):** In-memory map with expiry timestamps so unit tests and local dev work without external state.

---

## 6. HTTP Endpoints (Card 615)

| Method & Path | Purpose | Status Codes |
| --- | --- | --- |
| `POST /pundora/api/v1/wrapped` | Validate `WrappedInput`, enrich puns via `PunClient`, assemble deck, store in `RecapStore`. | `201` `{ id, url, cardCount, punStats, deck }`, `400` validation error |
| `GET /pundora/api/v1/wrapped/:id` | Return the stored `WrappedDeck` JSON. | `200` JSON, `404` not found / expired |
| `GET /pundora/s/:id` | Render the self-contained 9:16 HTML/CSS/SVG interactive story player (Web + App WebView). | `200` `text/html`, `404` friendly expired/not-found page |
| `GET /pundora/s/demo` | Render a built-in demo recap (based on Card 616's worked example) with zero setup. | `200` `text/html` |

---

## 7. Phase 2 Extensions (Out of Scope for v1)

- `GET /pundora/s/:id/og.png` — 1200×630 PNG link preview rendered with `workers-og` (Satori + resvg) or Takumi and cached in R2.
- Optional text-free background art per story card via Gemini image generation, keeping all typography in HTML/SVG.
