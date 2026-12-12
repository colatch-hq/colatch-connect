// Public page where any creator can ask Colatch to remove their public data and stop it being collected again.
// Requests land in creator_removal_requests; the team handles them on /team/discovery (lib/net/discovery.ts).
import { redirect } from "next/navigation";
import PublicShell from "../_ui/PublicShell";
import Flash, { flashUrl } from "../_ui/flash";
import { SplitAuth } from "@/components/ui";
import { env } from "@/lib/net/env";
import { normHandle } from "@/lib/net/discovery";
import { loginBlocked, recordLogin } from "@/lib/net/security";
import { clientIp } from "../reset/_lib";

export const metadata = {
  title: "Remove my data",
  description: "Ask Colatch to remove your public creator profile data from Colatch Connect and not collect it again.",
  alternates: { canonical: "/remove" },
};
export const dynamic = "force-dynamic";

async function send(fd) {
  "use server";
  const platform = fd.get("platform") === "youtube" ? "youtube" : "instagram";
  const handle = normHandle(platform, String(fd.get("handle") ?? ""));
  if (!handle) redirect(flashUrl("/remove", "err", "Type your handle, for example @yourname."));
  const contact = String(fd.get("contact") ?? "").trim().slice(0, 120) || null;
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;
  // Light abuse limit: 10 requests per hour from one address.
  const ip = clientIp() || "unknown";
  if (await loginBlocked(`remove:${ip}`, 10)) redirect(flashUrl("/remove", "err", "Too many requests from this connection. Try again later or email marketing@colatch.com."));
  await recordLogin(`remove:${ip}`, false);
  await env.DB.prepare("INSERT INTO creator_removal_requests (id, platform, handle, contact, note) VALUES (?,?,?,?,?)")
    .bind(crypto.randomUUID(), platform, handle, contact, note).run();
  redirect(flashUrl("/remove", "ok", "Request received. The Colatch team removes your data and blocks it from being collected again, usually within 7 days."));
}

export default function Page({ searchParams }) {
  return (
    <PublicShell path="/remove" flush>
      <SplitAuth role="creator"
        panel={{
          eyebrow: "Colatch Connect · Your data",
          title: "Your profile, <em>your call.</em>",
          lede: "Colatch keeps a list of public creators for campaign planning, built from public web pages and Instagram's and YouTube's official data. If you're on it and don't want to be, tell us here.",
          quote: { text: "We delete what we hold about you, or hide it if you already work with Colatch, and block your handle so it is never added again. The block list keeps only a one-way code, not your handle.", source: "What happens next" },
          stats: [{ value: "7 days", label: "Handled within", gold: true }, { value: "₹0", label: "Cost to you" }],
        }}
        intro={{ eyebrow: "Remove my data", title: "Take me <b>off the list</b>.", sub: "Just your handle. Add a contact only if you want a reply." }}
      >
        <form className="panel pad" action={send}>
          <div style={{ marginBottom: 14 }}><Flash sp={searchParams} /></div>
          <div className="stack">
            <div className="fld"><label htmlFor="rm-platform">Platform</label>
              <select id="rm-platform" name="platform" defaultValue="instagram"><option value="instagram">Instagram</option><option value="youtube">YouTube</option></select></div>
            <div className="fld"><label htmlFor="rm-handle">Your handle</label>
              <input id="rm-handle" name="handle" placeholder="@yourname" required maxLength={80} autoComplete="off" /></div>
            <div className="fld"><label htmlFor="rm-contact">Email or phone for a reply <span className="hint">(optional)</span></label>
              <input id="rm-contact" name="contact" maxLength={120} autoComplete="email" /></div>
            <div className="fld"><label htmlFor="rm-note">Anything else <span className="hint">(optional)</span></label>
              <textarea id="rm-note" name="note" rows={3} maxLength={500} /></div>
          </div>
          <button className="btn-foil" style={{ marginTop: 20, width: "100%", justifyContent: "center" }}>Send request</button>
          <p className="hint" style={{ margin: "16px 0 0" }}>Prefer email? Write to marketing@colatch.com.</p>
        </form>
      </SplitAuth>
    </PublicShell>
  );
}
