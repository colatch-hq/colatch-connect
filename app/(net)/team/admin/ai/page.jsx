// Admin › Claude AI: owners and admins paste the Anthropic key here instead of in code or Vercel.
// The key is tested before it is saved, stored encrypted (lib/net/aikey.ts) and never shown again, only its last 4 characters.
import { redirect } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import Flash, { flashUrl } from "../../../_ui/flash";
import { requireTeam } from "../../_guard";
import { audit } from "@/lib/net/security";
import { aiStatus, saveKey, removeKey, setModel, testKey, markTested, claudeConfig, keyProblem, modelOk, usageSummary, MODELS, DEFAULT_MODEL } from "@/lib/net/aikey";
import { PageHead, Card, Pill, Kpis } from "@/components/cx/parts";

export const metadata = { title: "Claude AI", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const BACK = "/team/admin/ai";

async function save(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  const key = String(fd.get("key") ?? "").trim();
  const model = String(fd.get("model") ?? DEFAULT_MODEL);
  const bad = keyProblem(key) || (modelOk(model) ? null : "Pick a model from the list.");
  if (bad) redirect(flashUrl(BACK, "err", bad));
  // A replacement is tested first; if it fails, the key that was working stays.
  const err = await testKey(key, model);
  if (err) redirect(flashUrl(BACK, "err", `Not saved. ${err}`));
  await saveKey(key, model, me.email);
  await audit({ kind: "team", id: me.id }, "ai.key_saved", "app_setting", "ai_claude", { model, last4: key.slice(-4) });
  redirect(flashUrl(BACK, "ok", "Key tested and saved. Creator search and brief reading now use Claude."));
}

async function test() {
  "use server";
  await requireTeam("team", BACK);
  const cfg = await claudeConfig();
  if (!cfg) redirect(flashUrl(BACK, "err", "No key is saved yet."));
  const err = await testKey(cfg.key, cfg.model);
  if (err) redirect(flashUrl(BACK, "err", err));
  await markTested();
  redirect(flashUrl(BACK, "ok", `Claude answered (${cfg.model}).`));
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
  return (
    <TeamShell active="admin" email={me.email} role={me.role}>
      <PageHead eyebrow="Admin · Claude AI" title="Claude <b>AI key</b>."
        sub="Powers the free-text creator search and brief reading. Only owners and admins can see this page. The key is tested before it is saved, stored encrypted, and never shown again." />
      <Flash sp={searchParams} />
      <Kpis label="Claude at a glance" items={[
        { label: "Status", value: live ? "On" : "Off", foot: st.source === "settings" ? `key ending ${st.last4}` : st.source === "env" ? `Vercel setting, ending ${st.last4}` : "no key yet", feat: live },
        { label: "Calls, 30 days", value: num(t.n), foot: `${num(t.failed)} failed` },
        { label: "Tokens, 30 days", value: num(Number(t.tin || 0) + Number(t.tout || 0)), foot: `${num(t.tin)} in · ${num(t.tout)} out` },
        { label: "Average answer", value: t.ms ? `${(Number(t.ms) / 1000).toFixed(1)} s` : "—", foot: "time per call" },
      ]} />
      <div className="cx-grid">
        <div className="cx-stack">
          <Card title={st.source === "settings" ? "Replace the key" : "Add the key"}>
            {st.unreadable && <p className="note bad">The saved key can't be read any more (the database secret changed). Paste it again.</p>}
            <form action={save}>
              <div className="fld"><label htmlFor="ai-key">Anthropic API key</label>
                <input id="ai-key" name="key" type="password" autoComplete="off" spellCheck={false} required placeholder="sk-ant-…" /></div>
              <div className="fld" style={{ marginTop: 12 }}><label htmlFor="ai-model">Model</label>
                <select id="ai-model" name="model" defaultValue={st.model}>{MODELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
              <button className="btn plum" style={{ marginTop: 16 }}>Test and save</button>
              <p className="hint" style={{ marginTop: 12 }}>Get a key at console.anthropic.com → API keys. We send it one tiny test message first; if Claude refuses it, nothing is saved and the current key keeps working.</p>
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
              <div className="cx-li"><div className="cx-grow"><b>Key</b><small>{st.source === "settings" ? `Saved here, ending ${st.last4}` : st.source === "env" ? `From the Vercel setting ANTHROPIC_API_KEY, ending ${st.last4}` : "None"}</small></div><span className="cx-end"><Pill tone={live ? "done" : "out"}>{live ? "On" : "Off"}</Pill></span></div>
              <div className="cx-li"><div className="cx-grow"><b>Model</b><small>{st.model}</small></div></div>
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
                <button className="btn sm" style={{ marginTop: 10 }}>Remove key</button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </TeamShell>
  );
}
