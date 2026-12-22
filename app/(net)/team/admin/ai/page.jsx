// Admin › AI key: owners and admins paste the ChatGPT (OpenAI) key here instead of in code or Vercel.
// The key is tested before it is saved, stored encrypted (lib/net/aikey.ts) and never shown again, only its last 4 characters.
import { redirect } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import Flash, { flashUrl } from "../../../_ui/flash";
import { requireTeam } from "../../_guard";
import { audit } from "@/lib/net/security";
import { NAMES, providerOf, aiStatus, saveKey, removeKey, setModel, testKey, markTested, claudeConfig, keyProblem, modelOk, usageSummary, hasStrongSecret, MODELS, DEFAULT_MODEL } from "@/lib/net/aikey";
import { env } from "@/lib/net/env";
import { checkLogin, TOO_MANY } from "../../../reset/_lib";
import { PageHead, Card, Pill, Kpis } from "@/components/cx/parts";

export const metadata = { title: "AI key", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const BACK = "/team/admin/ai";

/** Saving or removing the key asks for the admin's own password again (throttled like a login). Null when it matches. */
async function passwordAgain(me, fd) {
  const pw = String(fd.get("password") ?? "");
  if (!pw) return "Type your own Colatch password to confirm.";
  const row = await env.DB.prepare("SELECT id, password_hash, salt, disabled_at FROM team_users WHERE id=?").bind(me.id).first();
  const res = await checkLogin("team", String(me.email).toLowerCase(), pw, row);
  return res === "ok" ? null : res === "blocked" ? TOO_MANY : "That password is not right. Nothing was changed.";
}

async function save(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  const key = String(fd.get("key") ?? "").trim();
  const model = String(fd.get("model") ?? DEFAULT_MODEL);
  if (!hasStrongSecret()) redirect(flashUrl(BACK, "err", "Not saved. SETTINGS_ENCRYPTION_KEY is not set in Vercel yet, so the key can't be stored safely."));
  const bad = keyProblem(key) || (modelOk(model) ? null : "Pick a model from the list.");
  if (bad) redirect(flashUrl(BACK, "err", bad));
  const pwErr = await passwordAgain(me, fd);
  if (pwErr) redirect(flashUrl(BACK, "err", pwErr));
  // A replacement is tested first; if it fails, the key that was working stays.
  const err = await testKey(key, model);
  if (err) redirect(flashUrl(BACK, "err", `Not saved. ${err}`));
  await saveKey(key, model, me.email);
  await audit({ kind: "team", id: me.id }, "ai.key_saved", "app_setting", "ai_claude", { model, last4: key.slice(-4) });
  redirect(flashUrl(BACK, "ok", `Key tested and saved. Creator search, brief reading and Discover now use ${NAMES[providerOf(key)]}.`));
}

async function test() {
  "use server";
  await requireTeam("team", BACK);
  const cfg = await claudeConfig();
  if (!cfg) redirect(flashUrl(BACK, "err", "No key is saved yet."));
  const err = await testKey(cfg.key, cfg.model);
  if (err) redirect(flashUrl(BACK, "err", err));
  await markTested();
  redirect(flashUrl(BACK, "ok", `${NAMES[providerOf(cfg.key)]} answered (${cfg.model}).`));
}

async function changeModel(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  const model = String(fd.get("model") ?? "");
  if (!modelOk(model)) redirect(flashUrl(BACK, "err", "Pick a model from the list."));
  const cfg = await claudeConfig();
  if (!cfg) redirect(flashUrl(BACK, "err", "Save a key first."));
  const err = await testKey(cfg.key, model);
  if (err) redirect(flashUrl(BACK, "err", `Model not changed. ${err}`));
  await setModel(model);
  await audit({ kind: "team", id: me.id }, "ai.model_changed", "app_setting", "ai_claude", { model });
  redirect(flashUrl(BACK, "ok", `Now using ${model}.`));
}

async function remove(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  if (fd.get("confirm") !== "yes") redirect(flashUrl(BACK, "err", "Tick the box to confirm."));
  const pwErr = await passwordAgain(me, fd);
  if (pwErr) redirect(flashUrl(BACK, "err", pwErr));
  await removeKey();
  await audit({ kind: "team", id: me.id }, "ai.key_removed", "app_setting", "ai_claude");
  redirect(flashUrl(BACK, "ok", "Key removed. Search falls back to keyword mode."));
}

const when = (t) => (t ? new Date(t).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "—");
const num = (n) => Number(n || 0).toLocaleString("en-IN");

export default async function Page({ searchParams }) {
  const me = await requireTeam("team");
  const st = await aiStatus();
  const use = await usageSummary();
  const t = use.tot || {};
  const live = st.source !== "none" && !st.unreadable;
  const pwField = (id) => (
    <div className="fld" style={{ marginTop: 12 }}><label htmlFor={id}>Your Colatch password</label>
      <input id={id} name="password" type="password" autoComplete="current-password" required /></div>
  );
  return (
    <TeamShell active="admin" email={me.email} role={me.role}>
      <PageHead eyebrow="Admin · AI key" title="ChatGPT <b>AI key</b>."
        sub="Turns on smart search for unusual words, brief reading from pasted WhatsApp messages, and Discover creators. Everyday creator search (cities, languages, follower ranges, voice) already works without it. Only owners and admins see this page; the key is tested before saving, stored encrypted, and never shown again." />
      <Flash sp={searchParams} />
      <Kpis label="AI at a glance" items={[
        { label: "Status", value: live ? "On" : "Not set up", foot: st.source === "settings" ? `key ending ${st.last4}` : st.source === "env" ? `Vercel setting, ending ${st.last4}` : "add the key below", feat: live },
        { label: "Calls today", value: num(use.today), foot: `limit ${num(use.caps.platform)} a day · ${num(use.caps.perUser)} per person` },
        { label: "Calls, 30 days", value: num(t.n), foot: `${num(t.failed)} failed` },
        { label: "Tokens, 30 days", value: num(Number(t.tin || 0) + Number(t.tout || 0)), foot: `${num(t.tin)} in · ${num(t.tout)} out` },
        { label: "Average answer", value: t.ms ? `${(Number(t.ms) / 1000).toFixed(1)} s` : "—", foot: "time per call" },
      ]} />
      <div className="cx-grid">
        <div className="cx-stack">
          <Card title={st.source === "settings" ? "Replace the key" : "Add the key"}>
            {!st.strongSecret && <p className="note bad">Saving is switched off until <b>SETTINGS_ENCRYPTION_KEY</b> is added in Vercel (Settings → Environment Variables, a random value of 32+ characters, for Production and Preview), then redeployed. It keeps the AI key locked even if the database password changes.</p>}
            {st.unreadable && <p className="note bad">The saved key can't be read any more (the encryption secret changed). AI is off until you paste it again. We never fall back to a different key silently.</p>}
            <form action={save}>
              <div className="fld"><label htmlFor="ai-key">OpenAI API key</label>
                <input id="ai-key" name="key" type="password" autoComplete="off" spellCheck={false} required placeholder="sk-…" /></div>
              <div className="fld" style={{ marginTop: 12 }}><label htmlFor="ai-model">Model</label>
                <select id="ai-model" name="model" defaultValue={st.model}>{MODELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
              {pwField("ai-pw-save")}
              <button className="btn plum" style={{ marginTop: 16 }} disabled={!st.strongSecret}>Test and save</button>
              <p className="hint" style={{ marginTop: 12 }}>Get a key at platform.openai.com → API keys. API use is billed separately from a ChatGPT Plus or Business plan, so add credit there first. We send one tiny test message; if it fails, nothing is saved and the current key keeps working. Tip: give Colatch its own OpenAI project with a monthly budget. A Claude key also works here.</p>
            </form>
          </Card>
          <Card title="Recent calls">
            {use.recent.length ? (
              <div className="cx-list">{use.recent.map((r, i) => (
                <div key={i} className="cx-li"><div className="cx-grow"><b>{r.feature.replace("_", " ")}</b><small>{when(r.at)} · {r.model} · {num(r.input_tokens)} in / {num(r.output_tokens)} out · {r.ms} ms{r.error ? ` · ${r.error}` : ""}</small></div>
                  <span className="cx-end"><Pill tone={r.ok ? "done" : "out"}>{r.ok ? "OK" : "Failed"}</Pill></span></div>))}</div>
            ) : <p className="cx-small cx-muted" style={{ margin: 0 }}>No calls yet.</p>}
          </Card>
        </div>
        <div className="cx-stack">
          <Card title="Current key">
            <div className="cx-list">
              <div className="cx-li"><div className="cx-grow"><b>Key</b><small>{st.source === "settings" ? `Saved here, ending ${st.last4}` : st.source === "env" ? `From a Vercel setting, ending ${st.last4}` : "None"}</small></div><span className="cx-end"><Pill tone={live ? "done" : "out"}>{live ? "On" : "Off"}</Pill></span></div>
              <div className="cx-li"><div className="cx-grow"><b>Model</b><small>{st.model}</small></div></div>
              <div className="cx-li"><div className="cx-grow"><b>Encryption</b><small>{st.strongSecret ? (st.boxVersion === 1 ? "Dedicated secret set; the key upgrades on next use" : "Dedicated secret (SETTINGS_ENCRYPTION_KEY)") : "Not set up yet"}</small></div><span className="cx-end"><Pill tone={st.strongSecret ? "done" : "out"}>{st.strongSecret ? "Strong" : "Missing"}</Pill></span></div>
              <div className="cx-li"><div className="cx-grow"><b>Saved</b><small>{when(st.savedAt)}</small></div></div>
              <div className="cx-li"><div className="cx-grow"><b>Last tested</b><small>{when(st.testedAt)}</small></div></div>
            </div>
            {live && <form action={test} style={{ marginTop: 12 }}><button className="btn sm">Test now</button></form>}
          </Card>
          {st.source === "settings" && (
            <Card title="Model">
              <form action={changeModel}>
                <select name="model" aria-label="Model" defaultValue={st.model}>{MODELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
                <button className="btn sm" style={{ marginTop: 10 }}>Test and switch</button>
              </form>
            </Card>
          )}
          {use.byFeature.length > 0 && (
            <Card title="Used for, 30 days">
              <div className="cx-list">{use.byFeature.map((r) => <div key={r.feature} className="cx-li"><div className="cx-grow"><b>{r.feature.replace("_", " ")}</b><small>{num(r.tokens)} tokens</small></div><span className="cx-amt">{num(r.n)}</span></div>)}</div>
            </Card>
          )}
          {st.source === "settings" && (
            <Card title="Remove the key">
              <form action={remove}>
                <label className="hint"><input type="checkbox" name="confirm" value="yes" required /> Remove it. Search switches to keyword mode.</label>
                {pwField("ai-pw-remove")}
                <button className="btn sm" style={{ marginTop: 10 }}>Remove key</button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </TeamShell>
  );
}
