// Wrap your own chat, on the web: the same /generate and /publish the app uses.
// The file is read here in the browser, a WhatsApp .zip included, and only its text is sent.

// The API answers on build40for40.com. Anywhere else (a preview link, localhost) calls it across
// origins, which its CORS allows. ?api=http://localhost:8787/pundora/api/v1 points at a local Worker.
const API = new URLSearchParams(location.search).get("api")
  || (location.hostname === "build40for40.com" ? "/pundora/api/v1" : "https://build40for40.com/pundora/api/v1");

// The app's presets (apps/mobile/lib/models.dart), in the same order.
const PRESETS = [
  ["Mild", { appetite: 1, cheek: 0, innuendo: 0, groan: 1, reach: 1 }],
  ["Medium", { appetite: 2, cheek: 1, innuendo: 0, groan: 2, reach: 2 }],
  ["Hot", { appetite: 3, cheek: 2, innuendo: 1, groan: 3, reach: 3 }],
  ["Extra hot", { appetite: 4, cheek: 3, innuendo: 2, groan: 3, reach: 4 }],
];
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_CHARS = 2_000_000; // workers/api/src/wraps.ts MAX_CHAT_CHARS
const TEXT = /\.(txt|md|markdown)$/i;

class Oops extends Error {}

/** The entries of a zip, read from its central directory. Each has a name and a read() for its bytes. */
function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Oops("That zip won't open. Try exporting the chat again.");
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const out = [];
  for (let n = 0; n < count; n++) {
    if (v.getUint32(at, true) !== 0x02014b50) break;
    const method = v.getUint16(at + 10, true);
    const size = v.getUint32(at + 20, true);
    const nameLen = v.getUint16(at + 28, true);
    const extraLen = v.getUint16(at + 30, true);
    const commentLen = v.getUint16(at + 32, true);
    const local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extraLen + commentLen;
    out.push({
      name,
      async read() {
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const data = bytes.subarray(start, start + size);
        if (method === 0) return data;
        if (method !== 8) throw new Oops("That zip is packed in a way we can't open. Try the .txt inside it.");
        if (typeof DecompressionStream === "undefined") throw new Oops("This browser can't open zips. Unzip it and drop the .txt in.");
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
  const bytes = new Uint8Array(await file.arrayBuffer());
  const utf8 = (b) => new TextDecoder("utf-8").decode(b);
  const isZip = /\.zip$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b);
  if (!isZip) return { name: friendlyName(file.name), text: utf8(bytes) };
  const files = unzip(bytes).filter((f) => !f.name.endsWith("/") && !f.name.includes("__MACOSX") && TEXT.test(f.name));
  if (!files.length) throw new Oops("There's no chat in that zip. Look for the .txt WhatsApp made.");
  if (files.length === 1) return { name: friendlyName(files[0].name), text: utf8(await files[0].read()) };
  files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const parts = [];
  for (const f of files) parts.push(`# ${friendlyName(f.name)}\n\n${utf8(await f.read())}`);
  return { name: friendlyName(file.name), text: parts.join("\n\n") };
}

async function post(path, body) {
  let res;
  try {
    res = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Oops("We couldn't reach the wrapping room. Check your connection and try again.");
  }
  const json = await res.json().catch(() => ({}));
  if (res.ok) return json;
  if (json.code === "empty") throw new Oops("That one's empty.");
  if (json.code === "too_short") throw new Oops("Not enough to work with. Try a busier chat.");
  if (json.code === "too_long") throw new Oops("That's a lot of chat. Try exporting a shorter one.");
  throw new Oops("That one came undone. Try wrapping it again.");
}

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const form = $("wrapform"), input = $("file"), drop = $("drop"), go = $("go"), busy = $("busy"), oops = $("oops"), done = $("done");
  let chosen = null, published = null;

  const show = (msg) => { oops.textContent = msg; oops.hidden = !msg; };
  const pick = (file) => {
    show("");
    if (!file) return;
    if (file.size > MAX_BYTES) { show("That file is too big. Export the chat without media."); return; }
    chosen = file;
    $("dropname").textContent = friendlyName(file.name);
    $("drophint").textContent = "Got it. Pick another to swap.";
    go.disabled = false;
  };

  input.addEventListener("change", () => pick(input.files[0]));
  for (const t of ["dragenter", "dragover"]) drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); });
  for (const t of ["dragleave", "drop"]) drop.addEventListener(t, () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!chosen) return;
    const [preset, dials] = PRESETS[Number(form.elements.heat.value)] ?? PRESETS[1];
    show("");
    form.hidden = true;
    busy.hidden = false;
    try {
      busy.textContent = "Reading your chat";
      const chat = await readExport(chosen);
      if (!chat.text.trim()) throw new Oops("That one's empty.");
      if (chat.text.length > MAX_CHARS) throw new Oops("That's a lot of chat. Try exporting a shorter one.");
      busy.textContent = "Finding the good bits";
      const g = await post("/generate", { text: chat.text, chatName: chat.name, dials });
      busy.textContent = "Wrapping it up";
      const p = await post("/publish", {
        cards: g.cards, chatName: g.chatName, dials, preset, path: "lucky",
        signals: { source: "web" }, promptVersion: g.promptVersion, engine: g.engine,
      });
      published = p;
      $("link").textContent = p.url;
      $("open").href = p.url;
      $("wa").href = `https://wa.me/?text=${encodeURIComponent(`${g.chatName}, wrapped: ${p.url}`)}`;
      busy.hidden = true;
      done.hidden = false;
      $("open").focus();
    } catch (err) {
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

