import { stageLabel } from "@/lib/net/mass";
import { Pill } from "@/components/ui";

const TONE = { check: "mine", client: "wait", policy: "wait", draft: "wait", draft_check: "mine", insurer: "wait", post: "wait", live_check: "mine", completed: "done", paid: "gold", rejected: "off", dropped: "off" };
export const StagePill = ({ stage, k }) => <Pill tone={TONE[stage] || "quiet"}>{stageLabel(stage, k)}</Pill>;
export const FitPill = ({ m }) => (m.fit ? <span title={m.misses || undefined}><Pill tone={{ yes: "done", check: "wait", no: "off" }[m.fit]}>{{ yes: "Fits", check: "Check", no: "Doesn't fit" }[m.fit]}</Pill>{m.misses && <span className="hint" style={{ display: "block", width: 230, marginTop: 4 }}>{m.misses}</span>}</span> : null);

export const STATUS = { setup: ["wait", "Setting up"], open: ["done", "Open"], paused: ["quiet", "Paused"], closed: ["off", "Closed"] };
export const rs = (paise) => `₹${Math.round(Number(paise) / 100).toLocaleString("en-IN")}`;
export const when = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
export const people = (n) => `${Number(n).toLocaleString("en-IN")} ${Number(n) === 1 ? "creator" : "creators"}`;

/** Styles shared by every mass-campaign screen. Colours come from the workspace tokens, so dark mode works too. */
export const MassStyle = () => <style dangerouslySetInnerHTML={{ __html: `
.mc-bar{height:12px;border-radius:99px;background:var(--line-3);overflow:hidden;margin:10px 0 8px}
.mc-bar i{display:block;height:100%;border-radius:99px;background:var(--p700);min-width:2px}
.mc-flow.mc-flow{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:10px}
.mc-flow a{display:flex;flex-direction:column;gap:2px;padding:14px;border:1px solid var(--line-3);border-radius:12px;color:inherit;text-decoration:none;min-height:76px}
.mc-flow a:hover,.mc-flow a:focus-visible{border-color:var(--p700)}
.mc-flow b{font-size:24px;font-weight:500;font-variant-numeric:tabular-nums;line-height:1.15}
.mc-flow span{font-size:13px}
.mc-bulk{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px;border:1px solid var(--line-3);border-radius:12px;margin:0 0 12px}
.mc-bulk select,.mc-bulk input:not([type=checkbox]),.mc-form details input,.mc-edit select,.mc-edit input:not([type=checkbox]){min-height:44px;flex:1 1 200px;min-width:0;font:inherit;font-size:16px;color:inherit;background:transparent;border:1px solid var(--line-3);border-radius:10px;padding:8px 12px}
.mc-bulk select:focus-visible,.mc-bulk input:focus-visible{outline:2px solid var(--p700);outline-offset:1px}
.mc-pickall{display:inline-flex;gap:14px;align-items:center;flex-wrap:wrap;font-size:14px}
.mc-pickall label,.mc-tick{display:inline-flex;align-items:center;gap:8px;min-height:44px;cursor:pointer}
.mc-pickall input,.mc-tick input,.mc-check input{width:20px;height:20px;flex:none;accent-color:var(--p700)}
.mc-check{display:flex;gap:12px;align-items:flex-start;font-size:15px;line-height:1.5;padding:8px 0;cursor:pointer}
.mc-q{border:1px solid var(--line-3);border-radius:12px;padding:14px;margin:0 0 14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px;min-width:0}
.mc-q>legend{padding:0 6px}.mc-q>.mc-check{padding:0;align-items:center}
.mc-who{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:18px;margin-top:14px}.mc-who .hint{margin:6px 0 0}
.net fieldset.mc-set{border:0;padding:0;margin:0;min-width:0;grid-column:1/-1}.net .mc-set legend{padding:0;margin:0 0 8px;font-size:13px}
.mc-q>input:not([type=hidden]),.mc-q>select{min-height:44px;width:100%;min-width:0;font:inherit;font-size:16px;color:inherit;background:var(--card,transparent);border:1px solid var(--line-3);border-radius:10px;padding:0 12px}
.mc-links{display:flex;gap:8px;flex-wrap:wrap}
.mc-steps.mc-steps{list-style:none;margin:0;padding:0}
.mc-steps li{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line-3)}
.mc-steps li:first-child{border-top:0}
.mc-steps li::before{content:"";width:12px;height:12px;border-radius:50%;margin-top:5px;flex:none;box-shadow:inset 0 0 0 2px var(--line-strong)}
.mc-steps li.done::before{background:var(--p700);box-shadow:none}
.mc-steps li.now{font-weight:500}.mc-steps li.now::before{box-shadow:inset 0 0 0 4px var(--p700)}
.mc-pre{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;margin:0}
.mc-form{display:grid;gap:16px}
.mc-form input:not([type=checkbox]),.mc-form select,.mc-form textarea{width:100%;min-height:46px;font-size:16px}
@media(max-width:640px){.mc-form .btn-foil,.mc-form .btn{width:100%;justify-content:center;min-height:48px}}
` }} />;
