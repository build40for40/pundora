// Wrap your own chat, on the web: the same /generate and /publish the app uses.
// The file is read here in the browser, a WhatsApp .zip included, and only its text is sent.

// The API answers on wrapsody.lol. Anywhere else (a preview link, localhost) calls it across
// origins, which its CORS allows. ?api=http://localhost:8787/api/v1 points at a local Worker.
const API = new URLSearchParams(location.search).get("api")
  || (location.hostname === "wrapsody.lol" ? "/api/v1" : "https://wrapsody.lol/api/v1");

// The app's presets (apps/mobile/lib/models.dart), in the same order.
const PRESETS = [
  ["Mild", { appetite: 1, cheek: 0, innuendo: 0, groan: 1, reach: 1 }],
  ["Medium", { appetite: 2, cheek: 1, innuendo: 0, groan: 2, reach: 2 }],
  ["Hot", { appetite: 3, cheek: 2, innuendo: 1, groan: 3, reach: 3 }],
  ["Extra hot", { appetite: 4, cheek: 3, innuendo: 2, groan: 3, reach: 4 }],
];
// A zip can be any size: only the chat inside it is read. A bare text file is read whole.
const MAX_TEXT_BYTES = 20 * 1024 * 1024;
const MAX_CHAT_BYTES = 20 * 1024 * 1024; // workers/api/src/recap/ingest.ts MAX_EXPORT_BYTES
const TEXT = /\.(txt|md|markdown)$/i;

class Oops extends Error {}

/**
 * The entries of a zip, read from its central directory. Each has a name and a read() for its bytes.
 * Works on slices of the file, so an export with media, hundreds of MB of photos, only costs the chat's own bytes.
 */
async function unzip(file) {
  const slice = async (from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer());
  const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tailFrom = Math.max(0, file.size - 22 - 65535);
  const tail = await slice(tailFrom, file.size);
  const t = dv(tail);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (t.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Oops("That zip won't open. Try exporting the chat again.");
  const count = t.getUint16(end + 10, true);
  const dirSize = t.getUint32(end + 12, true);
  const dirFrom = t.getUint32(end + 16, true);
  const dir = await slice(dirFrom, dirFrom + dirSize);
  const v = dv(dir);
  const out = [];
  let at = 0;
  for (let n = 0; n < count && at + 46 <= dir.length; n++) {
    if (v.getUint32(at, true) !== 0x02014b50) break;
    const method = v.getUint16(at + 10, true);
    const size = v.getUint32(at + 20, true);
    const nameLen = v.getUint16(at + 28, true);
    const extraLen = v.getUint16(at + 30, true);
    const commentLen = v.getUint16(at + 32, true);
    const local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(dir.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extraLen + commentLen;
    out.push({
      name,
      async read() {
        const h = dv(await slice(local, local + 30));
        const start = local + 30 + h.getUint16(26, true) + h.getUint16(28, true);
        const data = await slice(start, start + size);
        if (method === 0) return data;
        if (method !== 8) throw new Oops("That zip is packed in a way we can't open. Try the .txt inside it.");
        if (typeof DecompressionStream === "undefined") throw new Oops("This browser can't open zips. Unzip it and pick the .txt inside.");
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      },
    });
  }
  return out;
}

/** "WhatsApp Chat with Flat 4B.txt" to "Flat 4B", as the app does. */
function friendlyName(file) {
  const n = file.split("/").pop().replace(/\.(txt|md|markdown|zip)$/i, "").replace(/^WhatsApp Chat (with|-) /i, "").trim();
  return n || "Your chat";
}

/** A file to { name, text }: a text file as it is, a zip as its text files, like the app's decodeExport. */
async function readExport(file) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const utf8 = (b) => new TextDecoder("utf-8").decode(b);
  const isZip = /\.zip$/i.test(file.name) || (head[0] === 0x50 && head[1] === 0x4b);
  if (!isZip) {
    if (file.size > MAX_TEXT_BYTES) throw new Oops("That's a lot of chat. Try exporting a shorter one.");
    const name = friendlyName(file.name);
    return { name: name === "_chat" ? "Your chat" : name, text: utf8(new Uint8Array(await file.arrayBuffer())) };
  }
  const files = (await unzip(file)).filter((f) => !f.name.endsWith("/") && !f.name.includes("__MACOSX") && TEXT.test(f.name));
  if (!files.length) throw new Oops("There's no chat in that zip. Look for the .txt WhatsApp made.");
  // An iPhone export names the chat _chat.txt, so the zip's own name is the group's.
  if (files.length === 1) {
    const inner = friendlyName(files[0].name);
    return { name: inner === "_chat" ? friendlyName(file.name) : inner, text: utf8(await files[0].read()) };
  }
  files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const parts = [];
  for (const f of files) parts.push(`# ${friendlyName(f.name)}\n\n${utf8(await f.read())}`);
  return { name: friendlyName(file.name), text: parts.join("\n\n") };
}

async function call(path, init) {
  let res;
  try {
    res = await fetch(`${API}${path}`, init);
  } catch {
    throw new Oops("We couldn't reach the wrapping room. Check your connection and try again.");
  }
  const json = await res.json().catch(() => ({}));
  if (res.ok) return json;
  if (json.code === "empty") throw new Oops("That one's empty.");
  if (json.code === "too_short") throw new Oops("Not enough to work with. Try a busier chat.");
  if (json.code === "too_long" || json.error === "too_large") throw new Oops("That's a lot of chat. Try exporting a shorter one.");
  if (json.error === "unreadable_export") throw new Oops("We couldn't read that one. Try exporting the chat again.");
  if (json.error === "not_configured") throw new Oops("The wrapping room's shut for a bit. Try again later.");
  throw new Oops("That one came undone. Try wrapping it again.");
}

const post = (path, body) => call(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The story engine, as the app runs it (apps/mobile/lib/api.dart): start a recap job with the chat's text,
 * ask how it's getting on every two seconds, then take its cards. onStage hears the engine's stage names,
 * onReading how many messages it's reading.
 */
async function recap(chat, dials, onStage, onReading, onPreview, onId) {
  const form = new FormData();
  form.append("group_name", chat.name);
  form.append("dials", JSON.stringify(dials));
  form.append("file", new Blob([chat.text], { type: "text/plain" }), "chat.txt");
  const { id } = await call("/recap", { method: "POST", body: form });
  if (typeof id !== "string") throw new Oops("That one came undone. Try wrapping it again.");
  onId(id);
  const giveUp = Date.now() + 12 * 60 * 1000;
  for (;;) {
    const b = await call(`/recap/${id}`);
    if (b.status === "done") break;
    if (b.status === "failed") throw new Oops("That one came undone. Try wrapping it again.");
    if (b.stage) onStage(b.stage);
    if (b.reading) onReading(b.reading);
    if (b.preview) onPreview(b.preview);
    if (Date.now() > giveUp) throw new Oops("That took too long. Try wrapping it again.");
    await wait(2000);
  }
  return call(`/recap/${id}/cards`);
}

/** The first things we spot in the chat, shown while the rest is still being written. Text only: names come from the chat. */
function peek(p) {
  const n = p.numbers;
  if (!n && !p.vibe && !p.stories) return;
  document.getElementById("peek").hidden = false;
  const vibe = document.getElementById("peekvibe");
  if (p.vibe?.line) { vibe.textContent = `“${p.vibe.line.replace(/\.$/, "")}.”`; vibe.hidden = false; }
  if (p.stories?.length) {
    document.getElementById("peekfoundhead").hidden = false;
    document.getElementById("peekfound").replaceChildren(...p.stories.map((s) => {
      const li = document.createElement("li");
      li.append(s.text);
      if (s.quote) {
        const q = document.createElement("q");
        q.textContent = s.quote.replace(/^["“']|["”']$/g, "");
        li.append(q);
      }
      return li;
    }));
  }
  if (!n) return;
  const hour = n.busiestHour % 12 === 0 ? 12 : n.busiestHour % 12;
  const day = new Date(`${n.busiestDay.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const rows = [
    [`${n.messages.toLocaleString("en-GB")}`, ` messages from ${n.people} people, about ${n.perDay} a day`],
    [day, ` was the busiest, with ${n.busiestDay.count} messages`],
    [`${hour}${n.busiestHour < 12 ? "am" : "pm"}`, ` is when you're most likely to be talking`],
  ];
  if (n.topTalkers.length) rows.push([n.topTalkers.map((t) => t.name).join(", "), " do most of the talking"]);
  const list = document.getElementById("peeknums");
  list.replaceChildren(...rows.map(([big, rest]) => {
    const li = document.createElement("li");
    const b = document.createElement("b");
    b.textContent = big;
    li.append(b, rest);
    return li;
  }));
}

/**
 * The steps the person sees, the engine stages each covers and roughly how long each takes, in seconds
 * (timed on production, December 2026: a 430 line chat took 5 minutes 44). The last step includes publishing.
 */
const STEPS = [
  { stages: [], secs: 3 },
  { stages: ["counting", "reading_the_room"], secs: 30 },
  { stages: ["finding_stories", "writing_puns"], secs: 80 },
  { stages: ["composing"], secs: 220 },
  { stages: ["checking"], secs: 15 },
];
const TITLES = ["Reading your chat", "Getting to know the group", "Finding the good bits", "Writing your story", "A last look over it"];

const mins = (s) => (s < 50 ? "Less than a minute to go" : `About ${Math.ceil(s / 60)} minute${s > 60 ? "s" : ""} to go`);

/** Draws the progress panel: which step, how far along and roughly how long is left. Call tick() every second. */
function progress($) {
  const started = Date.now();
  let step = 0, stepFrom = started;
  const items = [...$("stages").children];
  const total = STEPS.reduce((n, s) => n + s.secs, 0);
  const tick = () => {
    const now = Date.now();
    const inStep = (now - stepFrom) / 1000;
    const expected = STEPS[step].secs;
    // Eases towards the end of its step and never quite gets there, so a slow step still creeps along.
    const share = 1 - Math.exp(-inStep / expected);
    const before = STEPS.slice(0, step).reduce((n, s) => n + s.secs, 0);
    const pct = Math.min(97, ((before + share * expected) / total) * 100);
    $("barfill").style.width = `${pct}%`;
    $("bar").setAttribute("aria-valuenow", String(Math.round(pct)));
    const left = Math.max(0, expected - inStep) + STEPS.slice(step + 1).reduce((n, s) => n + s.secs, 0);
    $("eta").textContent = inStep > expected * 1.5 && step >= 3 ? "Nearly there. Busy chats take a little longer" : mins(left);
    const secs = Math.floor((now - started) / 1000);
    $("clock").textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    items.forEach((li, i) => {
      li.className = i < step ? "done" : i === step ? "now" : "";
    });
    $("busynow").textContent = TITLES[step];
  };
  return {
    tick,
    /** Moves on to the step that covers this engine stage. Never goes back. */
    stage(name) {
      const i = STEPS.findIndex((s) => s.stages.includes(name));
      if (i > step) { step = i; stepFrom = Date.now(); tick(); }
    },
    /** What the engine says it's reading: { messages, label }, label like "your 2026". */
    reading(r) {
      if (r && typeof r.messages === "number") $("counted").textContent = `${r.messages.toLocaleString("en-GB")} messages${r.label ? ` from ${r.label}` : ""}`;
    },
  };
}

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const form = $("wrapform"), input = $("file"), drop = $("drop"), go = $("go"), busy = $("busy"), oops = $("oops"), done = $("done");
  let chosen = null, published = null;

  const show = (msg) => { oops.textContent = msg; oops.hidden = !msg; };
  const pick = (file) => {
    show("");
    if (!file) return;
    chosen = file;
    $("dropname").textContent = friendlyName(file.name);
    $("drophint").textContent = "Got it. Pick another to swap.";
    go.disabled = false;
  };

  // iPhone or Android steps, guessed from the phone and switchable.
  const phone = document.querySelectorAll('input[name="phone"]');
  const steps = (which) => {
    $("steps-iphone").hidden = which !== "iphone";
    $("steps-android").hidden = which !== "android";
  };
  if (/android/i.test(navigator.userAgent)) phone[1].checked = true;
  for (const r of phone) r.addEventListener("change", () => steps(r.value));
  steps(phone[1].checked ? "android" : "iphone");

  input.addEventListener("change", () => pick(input.files[0]));
  for (const t of ["dragenter", "dragover"]) drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); });
  for (const t of ["dragleave", "drop"]) drop.addEventListener(t, () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); });

  // "Don't want to wait?": leave an address and the link is emailed when the wrap is ready.
  const mail = $("mail");
  let jobId = null;
  let emailed = false;
  const sync = () => { $("mailgo").disabled = !jobId || emailed || !$("email").value.trim(); };
  $("email").addEventListener("input", sync);
  mail.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("email").value.trim();
    const note = $("mailnote");
    if (!jobId || !email) return;
    $("mailgo").disabled = true;
    const res = await fetch(`${API}/recap/${jobId}/email`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
    if (res?.ok) {
      emailed = true;
      note.textContent = `Done. We'll email ${email} when it's ready. You can close this tab.`;
      $("keepopen").hidden = true;
    } else if (res?.status === 400) note.textContent = "That email doesn't look right.";
    else if (res?.status === 503) note.textContent = "Email isn't switched on yet. Keep this tab open instead.";
    else note.textContent = "We couldn't save that just now. Keep this tab open, or try again.";
    sync();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!chosen) return;
    const [preset, dials] = PRESETS[Number(form.elements.heat.value)] ?? PRESETS[1];
    show("");
    form.hidden = true;
    busy.hidden = false;
    jobId = null;
    emailed = false;
    mail.hidden = false;
    $("email").value = "";
    $("mailnote").textContent = "We keep your address only until we've sent the link.";
    $("keepopen").hidden = false;
    sync();
    $("counted").textContent = "";
    $("peek").hidden = true;
    $("peekvibe").hidden = true;
    $("peeknums").replaceChildren();
    $("peekfoundhead").hidden = true;
    $("peekfound").replaceChildren();
    const bar = progress($);
    bar.tick();
    busy.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const timer = setInterval(bar.tick, 1000);
    try {
      const chat = await readExport(chosen);
      if (!chat.text.trim()) throw new Oops("That one's empty.");
      if (new Blob([chat.text]).size > MAX_CHAT_BYTES) throw new Oops("That's a lot of chat. Try exporting a shorter one.");
      const g = await recap(chat, dials, bar.stage, bar.reading, peek, (id) => { jobId = id; sync(); });
      const p = await post("/publish", {
        cards: g.cards, chatName: g.chatName, dials, preset, path: "lucky",
        signals: { source: "web" }, promptVersion: g.promptVersion, engine: g.engine,
      });
      published = p;
      $("link").textContent = p.url;
      $("open").href = p.url;
      $("wa").href = `https://wa.me/?text=${encodeURIComponent(`${g.chatName}, wrapped: ${p.url}`)}`;
      clearInterval(timer);
      busy.hidden = true;
      done.hidden = false;
      $("open").focus();
    } catch (err) {
      clearInterval(timer);
      busy.hidden = true;
      form.hidden = false;
      show(err instanceof Oops ? err.message : "That one came undone. Try wrapping it again.");
    }
  });

  $("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(published.url); $("copy").textContent = "Copied"; } catch { getSelection().selectAllChildren($("link")); }
  };
  $("again").onclick = () => {
    done.hidden = true;
    form.hidden = false;
    form.reset();
    chosen = published = null;
    go.disabled = true;
    $("copy").textContent = "Copy link";
    $("dropname").textContent = "Pick your chat";
    $("drophint").textContent = "Or drop it here. A WhatsApp .zip or .txt, or any text file.";
  };
  $("down").onclick = async () => {
    const res = await fetch(`${API}/recaps/${published.id}`, { method: "DELETE", headers: { "x-delete-token": published.deleteToken } }).catch(() => null);
    if (res?.ok) { $("again").onclick(); show("Taken down. That link now says it's gone."); }
    else show("We couldn't take it down just now. Try again in a minute.");
  };
}

