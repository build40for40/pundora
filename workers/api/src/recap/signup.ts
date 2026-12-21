/**
 * "Tell me about the next one": the sign-up form on the last slide of a shared wrap.
 * An address is kept as one small private object in the wraps bucket, under signups/, keyed by a hash of
 * the address so signing up twice is harmless. Nothing serves that folder, and the address is never logged.
 */
import { cleanEmail } from "./email.ts";

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** POST {base}/signup {email}: 200 {ok:true}, 400 bad_email, 503 signup_unavailable. */
export async function signup(request: Request, env: Env): Promise<Response> {
  const text = (await request.text().catch(() => "")).slice(0, 2000);
  let body: { email?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const email = cleanEmail(body?.email);
  if (!email) return Response.json({ error: "bad_email" }, { status: 400 });
  if (!env.RECAPS) return Response.json({ error: "signup_unavailable" }, { status: 503 });
  const key = `signups/${hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.toLowerCase())))}.json`;
  if (!(await env.RECAPS.head(key))) {
    await env.RECAPS.put(key, JSON.stringify({ email, at: new Date().toISOString(), from: "wrap" }));
  }
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
