/**
 * "Email it to me": a person who doesn't want to wait leaves an address, and when the recap is ready
 * the job sends one email with the link. The address is held only until that email goes, then dropped.
 * Sends through Postmark's REST API with the shared server token, from the shared noreply address.
 */

const FROM = "Wrapsody <noreply@build40for40.com>";
const POSTMARK = "https://api.postmarkapp.com/email";

/** The Worker secret. Without it nothing is held and the API says so. */
const token = (env: Env) => (env as { POSTMARK_SERVER_TOKEN?: string }).POSTMARK_SERVER_TOKEN?.trim();

export const emailConfigured = (env: Env) => Boolean(token(env));

/** A plain sanity check, not a verification: one @, a dot in the domain, no spaces, 254 characters at most. */
export function cleanEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim();
  return email.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email) ? email : null;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Sends the link. Returns whether Postmark accepted it. Never logs the address. */
export async function sendWrapEmail(env: Env, to: string, groupName: string, link: string): Promise<boolean> {
  const key = token(env);
  if (!key) return false;
  const name = groupName.replace(/[\r\n]+/g, " ").slice(0, 80) || "Your chat";
  const res = await fetch(POSTMARK, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "X-Postmark-Server-Token": key },
    body: JSON.stringify({
      From: FROM,
      To: to,
      Subject: `${name}, wrapped`,
      TextBody: `You said it. We wrapped it.\n\nYour wrap of ${name} is ready:\n${link}\n\nAnyone with the link can open it. Pass it round the group.\n`,
      HtmlBody: `<p><b>You said it. We wrapped it.</b></p><p>Your wrap of ${escapeHtml(name)} is ready.</p><p><a href="${escapeHtml(link)}">Unwrap it</a></p><p>Anyone with the link can open it. Pass it round the group.</p>`,
      MessageStream: "outbound",
    }),
  }).catch(() => null);
  if (!res?.ok) console.error("wrap email failed", res?.status ?? "no response");
  return Boolean(res?.ok);
}
