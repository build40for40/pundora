import { MAX_EXPORT_BYTES, UnreadableExport, ingest } from "./ingest.ts";
import { signup } from "./signup.ts";
import { debugPage } from "./debug-page.ts";
import { recapToCards, recapToGenerated } from "./to-cards.ts";
import { viewerPage } from "../viewer.ts";
import type { Licence } from "./types.ts";

const DIALS = ["appetite", "cheek", "innuendo", "groan", "reach"] as const;

const methodNotAllowed = (allow: string) => Response.json({ error: "method_not_allowed" }, { status: 405, headers: { Allow: allow } });

/**
 * The chat recap (story engine): POST {base}/recap starts a job, GET {base}/recap/:id reports on it.
 * Returns null for any other path.
 */
export async function handleRecap(request: Request, path: string, base: string, env: Env): Promise<Response | null> {
  if (path === `${base}/recap`) {
    if (request.method !== "POST") return methodNotAllowed("POST");
    return startRecap(request, env);
  }
  if (path === `${base}/signup`) {
    if (request.method !== "POST") return methodNotAllowed("POST");
    return signup(request, env);
  }
  const job = path.startsWith(`${base}/recap/`) ? path.slice(base.length + "/recap/".length) : null;
  if (job !== null) {
    if (job.endsWith("/email")) {
      if (request.method !== "POST") return methodNotAllowed("POST");
      return recapEmail(job.slice(0, -"/email".length), request, env);
    }
    if (request.method !== "GET") return methodNotAllowed("GET");
    if (job.endsWith("/cards")) return recapCards(job.slice(0, -"/cards".length), env);
    if (job.endsWith("/view")) return recapView(job.slice(0, -"/view".length), env);
    if (job.endsWith("/trace") || job.endsWith("/debug")) return recapDebug(job.slice(0, job.lastIndexOf("/")), job.endsWith("/trace"), env);
    return recapStatus(job, request, env);
  }
  return null;
}

async function startRecap(request: Request, env: Env): Promise<Response> {
  if (env.RECAP_MODEL !== "fake" && !env.ANTHROPIC_API_KEY) return Response.json({ error: "not_configured" }, { status: 503 });
  const tooBig = () => Response.json({ error: "too_large", limit_bytes: MAX_EXPORT_BYTES }, { status: 413 });
  // A little headroom for the multipart wrapping and the other fields.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_EXPORT_BYTES + 64 * 1024) return tooBig();

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "expected_multipart" }, { status: 400 });
  }
  const file = form.get("file");
  if (!file || typeof file === "string") return Response.json({ error: "missing_file" }, { status: 400 });
  if (file.size > MAX_EXPORT_BYTES) return tooBig();

  const dials = parseDials(form.get("dials"));
  if (dials === null) return Response.json({ error: "bad_dials" }, { status: 400 });

  let ingested: ReturnType<typeof ingest>;
  try {
    ingested = ingest(new Uint8Array(await file.arrayBuffer()), file.name);
  } catch (e) {
    if (e instanceof UnreadableExport) return Response.json({ error: "unreadable_export" }, { status: 400 });
    throw e;
  }

  const groupName = (form.get("group_name") as string | null)?.trim().slice(0, 80) || undefined;
  const debug = form.get("debug") === "1" && env.RECAP_DEBUG === "true";
  const id = newId();
  const stub = env.RECAP_JOB.get(env.RECAP_JOB.idFromName(id));
  await stub.start({ ingested, groupName, dials, debug });
  const address = form.get("email");
  if (typeof address === "string" && address.trim()) {
    const email = await stub.notify(address, shareLink(request, id));
    return Response.json({ id, email }, { status: 202 });
  }
  return Response.json({ id }, { status: 202 });
}

/** Where the emailed link opens: the shared story page on the same site the upload came in on. */
const shareLink = (request: Request, id: string) => `${new URL(request.url).origin}/s/${id}`;

/** POST {base}/recap/:id/email {email}: emails the link when the recap is ready (now, if it already is). */
async function recapEmail(id: string, request: Request, env: Env): Promise<Response> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const address = typeof body?.email === "string" ? body.email : "";
  const result = await env.RECAP_JOB.get(env.RECAP_JOB.idFromName(id)).notify(address, shareLink(request, id));
  if (result === "bad_email") return Response.json({ error: "bad_email" }, { status: 400 });
  if (result === "gone") return Response.json({ error: "not_found" }, { status: 404 });
  if (result === "unavailable") return Response.json({ error: "email_unavailable" }, { status: 503 });
  return Response.json({ email: result }, { headers: { "Cache-Control": "no-store" } });
}

async function recapStatus(id: string, request: Request, env: Env): Promise<Response> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const state = await env.RECAP_JOB.get(env.RECAP_JOB.idFromName(id)).status();
  if (!state) return Response.json({ error: "not_found" }, { status: 404 });
  const origin = new URL(request.url).origin;
  const url = state.status === "done" ? `${origin}/api/v1/recap/${id}/view` : undefined;
  return Response.json(
    { status: state.status, stage: state.stage, reading: state.reading, preview: state.preview, recap: state.recap, url, error: state.error },
    { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );
}

/**
 * Stage by stage, what the engine was asked and answered (needs RECAP_DEBUG=true and a job started with debug=1).
 * /trace is the JSON, /debug a page that refreshes itself while the job is working.
 */
async function recapDebug(id: string, json: boolean, env: Env): Promise<Response> {
  if (env.RECAP_DEBUG !== "true" || !/^[A-Za-z0-9_-]{22}$/.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const stub = env.RECAP_JOB.get(env.RECAP_JOB.idFromName(id));
  const state = await stub.status();
  if (!state) return Response.json({ error: "not_found" }, { status: 404 });
  const events = await stub.debugEvents();
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (json) return Response.json({ status: state.status, stage: state.stage, events }, { headers });
  return new Response(debugPage(id, state, events), { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}

/** The finished recap as the app's cards, in the same shape POST /generate answers with. 409 while it is still working. */
async function recapCards(id: string, env: Env): Promise<Response> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const state = await env.RECAP_JOB.get(env.RECAP_JOB.idFromName(id)).status();
  if (!state) return Response.json({ error: "not_found" }, { status: 404 });
  if (state.status === "failed") return Response.json({ error: state.error ?? "failed" }, { status: 500 });
  if (!state.recap) return Response.json({ error: "not_ready", stage: state.stage }, { status: 409 });
  const engine = env.RECAP_MODEL === "fake" ? "mock" : "claude";
  return Response.json(recapToGenerated(state.recap, engine), {
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

async function recapView(id: string, env: Env): Promise<Response> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const state = await env.RECAP_JOB.get(env.RECAP_JOB.idFromName(id)).status();
  if (!state?.recap) return Response.json({ error: "not_found" }, { status: 404 });
  const recap = state.recap;
  return new Response(viewerPage(recap.group_name || recap.title, recapToCards(recap)), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

/** 128 random bits, base64url: unguessable and unlistable. */
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Optional `dials` field: JSON with any of the five dials, 0 to 4. Returns null when it's malformed. */
function parseDials(value: string | File | null): Partial<Licence> | undefined | null {
  if (value === null || value === "") return undefined;
  if (typeof value !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const out: Partial<Licence> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (!(DIALS as readonly string[]).includes(k) || typeof v !== "number" || v < 0 || v > 4) return null;
    out[k as keyof Licence] = Math.round(v);
  }
  return out;
}
