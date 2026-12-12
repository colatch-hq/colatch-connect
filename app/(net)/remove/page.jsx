// Public page where any creator can ask Colatch to remove their public data and stop it being collected again.
// Requests land in creator_removal_requests; the team handles them on /team/discovery (lib/net/discovery.ts).
import { redirect } from "next/navigation";
import PublicShell from "../_ui/PublicShell";
import Flash, { flashUrl } from "../_ui/flash";
import { PageHeader, Grid, Section, AsideCard } from "@/components/ui";
import { env } from "@/lib/net/env";
import { normHandle } from "@/lib/net/discovery";
import { loginBlocked, recordLogin } from "@/lib/net/security";
import { headers } from "next/headers";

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
  const ip = (headers().get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (await loginBlocked(`remove:${ip}`, 10)) redirect(flashUrl("/remove", "err", "Too many requests from this connection. Try again later or email marketing@colatch.com."));
  await recordLogin(`remove:${ip}`, false);
  await env.DB.prepare("INSERT INTO creator_removal_requests (id, platform, handle, contact, note) VALUES (?,?,?,?,?)")
    .bind(crypto.randomUUID(), platform, handle, contact, note).run();
  redirect(flashUrl("/remove", "ok", "Request received. The Colatch team removes your data and blocks it from being collected again, usually within 7 days."));
}

export default function Page({ searchParams }) {
  const hero = (
    <PageHeader variant="hero" eyebrow="Colatch Connect · Your data" title="Remove <b>my data.</b>"
      sub="Colatch Connect keeps a list of public creators for campaign planning, built from public web sources and official Instagram and YouTube data. If you're on it and don't want to be, tell us here." />
  );
  return (
    <PublicShell mode="client" hero={hero}>
      <div className="v2b">
        <Grid aside={<>
          <AsideCard eyebrow="What happens" title="After you send this">
            <p className="small">We delete what we hold about you, or hide it if you already work with Colatch, and add your handle to a block list so the Discovery agent never adds you again. We only keep the block list entry, as a one-way code, not your handle in plain text.</p>
          </AsideCard>
          <AsideCard tone="night" eyebrow="Prefer email?" title="Write to us">
            <p className="small">marketing@colatch.com</p>
          </AsideCard>
        </>}>
          <Section title="Your request">
            <Flash sp={searchParams} />
            <form action={send} className="box" style={{ padding: 20, display: "grid", gap: 14, maxWidth: 520 }}>
              <div className="fld"><label htmlFor="rm-platform">Platform</label>
                <select id="rm-platform" name="platform" defaultValue="instagram"><option value="instagram">Instagram</option><option value="youtube">YouTube</option></select></div>
              <div className="fld"><label htmlFor="rm-handle">Your handle</label>
                <input id="rm-handle" name="handle" placeholder="@yourname" required maxLength={80} autoComplete="off" /></div>
              <div className="fld"><label htmlFor="rm-contact">Email or phone, if you want a reply (optional)</label>
                <input id="rm-contact" name="contact" maxLength={120} autoComplete="email" /></div>
              <div className="fld"><label htmlFor="rm-note">Anything else (optional)</label>
                <textarea id="rm-note" name="note" rows={3} maxLength={500} /></div>
              <button className="btn plum">Send request</button>
            </form>
          </Section>
        </Grid>
      </div>
    </PublicShell>
  );
}
