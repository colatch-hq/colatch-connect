// The contact page and its form. A message is stored in the notifications outbox first (Team desk > Notifications),
// then emailed to the team inbox, so nothing is lost if email is down.
import { createHash } from "crypto";
import { contactHtml, WHO } from "../../lib/site/contact";
import { HTML, CO } from "../../lib/site/shell";
import { env } from "../../lib/net/env";
import { notify, teamInbox } from "../../lib/net/notify";
import { isEmail, loginBlocked, recordLogin, logError } from "../../lib/net/security";

export const dynamic = "force-dynamic";
const CACHE = { ...HTML, "cache-control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=86400" };
const line = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export const GET = () => new Response(contactHtml(), { headers: CACHE });

export async function POST(req) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const origin = req.headers.get("origin");
  let sameSite = !origin;
  try { sameSite = !origin || new URL(origin).host === host; } catch { sameSite = false; }
  if (!sameSite) return new Response("Forbidden", { status: 403 });

  const fd = await req.formData().catch(() => null);
  if (!fd) return new Response("Bad request", { status: 400 });
  const v = {
    who: Object.hasOwn(WHO, String(fd.get("who"))) ? String(fd.get("who")) : "other",
    name: line(fd.get("name"), 80), email: line(fd.get("email"), 254).toLowerCase(), phone: line(fd.get("phone"), 20),
    message: String(fd.get("message") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 3000),
  };
  const done = () => new Response(null, { status: 303, headers: { location: "/contact/sent" } });
  const fail = (error, status) => new Response(contactHtml({ v, error }), { status, headers: { ...HTML, "cache-control": "no-store" } });
  if (fd.get("website")) return done(); // hidden field, only bots fill it
  if (!v.name) return fail("Please add your name.", 400);
  if (!isEmail(v.email)) return fail("Please check your email address so we can reply.", 400);
  if (v.message.length < 5) return fail("Please write a short message so we know how to help.", 400);

  const sorry = `We could not send your message. Please call or WhatsApp ${CO.phone}, or email ${CO.mail}.`;
  try {
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
    const key = `contact:${ip}`;
    if (await loginBlocked(key, 5)) return fail(`You have sent several messages already. Please try again in 15 minutes, or call ${CO.phone}.`, 429);
    await recordLogin(key, false); // counts messages per visitor with the same 15-minute window as logins
    const day = new Date().toISOString().slice(0, 10);
    const dedupeKey = "contact:" + createHash("sha256").update([day, v.email, v.message].join("\n")).digest("hex").slice(0, 40);
    const status = await notify({ template: "contact_message", to: teamInbox(), toKind: "team", payload: { ...v, who: WHO[v.who] }, dedupeKey });
    // "failed" can mean the email bounced (message is stored) or the save itself failed (message is lost).
    if (status === "failed" && !(await env.DB.prepare("SELECT id FROM notifications WHERE dedupe_key = ?").bind(dedupeKey).first())) return fail(sorry, 503);
    return done();
  } catch (e) {
    await logError("contact", e).catch(() => {});
    return fail(sorry, 503);
  }
}
