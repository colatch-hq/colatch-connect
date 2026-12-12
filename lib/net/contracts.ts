// Deal contracts with an electronic-signature audit trail.
//
// The team generates the contract from the deal's terms. The exact text is frozen and fingerprinted (SHA-256),
// and each party (creator, brand, Colatch) signs through its own link by typing their full name and agreeing.
// We record name, email, IP address, browser and time against the fingerprint. If the deal's terms change after
// the contract was issued, the old contract can no longer be signed and the team issues a new version.
//
// This is a click-to-sign record (an electronic agreement under the Indian Contract Act and IT Act s.10A).
// It is not an Aadhaar eSign or a digital signature certificate; a provider for those can be connected later.
import { env } from './env';
import { db } from './db';
import { newToken } from './tokens';
import { inr } from './creators';

export class ContractError extends Error {}

export const PARTIES = ['creator', 'brand', 'colatch'] as const;
export type Party = (typeof PARTIES)[number];
export const PARTY_LABEL: Record<Party, string> = { creator: 'Creator', brand: 'Brand', colatch: 'Colatch' };

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The deal facts a contract depends on. If any of these change, the contract is out of date. */
export function contractTerms(d: any, k: any) {
  return {
    brand: String(d.brand || k?.brand || '').trim(),
    deliverable: String(d.deliverable || '').trim(),
    fee: Number(d.fee || 0),
    revisions: Number(d.revisions_included ?? 2),
    go_live: String(d.go_live_date || '').slice(0, 10),
    usage: d.usage_channels ? `${d.usage_channels} for ${d.usage_months} months` : String(k?.usage_rights || '').trim(),
    barter: k?.pay_type && k.pay_type !== 'cash' ? String(k.pay_type) : '',
  };
}

const dateText = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'to be agreed in writing';
  const [y, m, dd] = s.split('-').map(Number);
  return `${dd} ${['January','February','March','April','May','June','July','August','September','October','November','December'][m - 1]} ${y}`;
};

/** The contract text. Plain words, numbered clauses. Pure, so the same deal always gives the same text. */
export function contractBody(t: ReturnType<typeof contractTerms>, names: { creator: string; handle: string; brand: string }, version: number): string {
  const lines = [
    `CREATOR COLLABORATION AGREEMENT (version ${version})`,
    ``,
    `Between: ${names.brand} ("the Brand"); ${names.creator} (${names.handle}) ("the Creator"); and Colatch, which arranges the collaboration and holds the Brand's payment ("Colatch").`,
    ``,
    `1. The work. The Creator will make and publish: ${t.deliverable || 'the deliverable agreed in the deal'}. Go-live date: ${dateText(t.go_live)}.`,
    `2. Brief. The Creator follows the campaign brief, including its must-include and must-not points, shared on Colatch Connect.`,
    `3. Approval. The Creator submits a draft before posting. ${t.revisions} round${t.revisions === 1 ? '' : 's'} of changes ${t.revisions === 1 ? 'is' : 'are'} included. If the Brand does not respond within the review window shown on Colatch Connect, the draft is treated as approved.`,
    `4. Fee. ${t.fee ? `The creator fee is ${inr(t.fee)}` : 'The creator fee is as set in the deal'}${t.barter ? ` (deal type: ${t.barter})` : ''}. The Brand pays Colatch the all-in amount shown on Colatch Connect before work starts. Colatch pays the Creator after the post has been checked live, less any TDS required by law.`,
    `5. Disclosure. The Creator labels the post as a paid partnership or advertisement as required by the ASCI guidelines for influencer advertising and keeps that label for as long as the post is up.`,
    `6. Keeping the post live. The Creator keeps the post published for at least 90 days unless the Brand agrees otherwise in writing.`,
    `7. Usage rights. ${t.usage ? `The Brand may use the content: ${t.usage}.` : 'The Brand may repost the content on its own organic social channels with credit. Any paid-ads use needs separate written agreement.'} The Creator keeps ownership of the content.`,
    `8. Working through Colatch. The Brand and the Creator agree not to contract directly with each other for this campaign or for repeat work introduced here for 12 months, except through Colatch.`,
    `9. Cancellation. If the Brand cancels before the draft is approved, Colatch refunds the Brand's payment less any amount agreed for work already done. If the Creator cannot deliver, the Brand is refunded in full.`,
    `10. Content standards. The Creator will not include anything unlawful, misleading, hateful or harmful to minors, and will not make health or financial claims the Brand has not approved in writing.`,
    `11. Confidentiality. Campaign details, prices and unpublished content are kept confidential until the post is live.`,
    `12. Disputes. The parties first try to resolve any dispute through Colatch's dispute process. This agreement is governed by the laws of India.`,
    `13. Signing. Each party signs electronically on Colatch Connect. The signature record (name, email, time, IP address) and this text's fingerprint are kept as proof of agreement.`,
  ];
  return lines.join('\n');
}

async function loadDeal(t: any, dealId: string) {
  const d = await t.prepare('SELECT * FROM creator_deals WHERE id=?').bind(dealId).first();
  if (!d) throw new ContractError('That deal does not exist.');
  const k = d.campaign_id ? await t.prepare('SELECT * FROM campaigns WHERE id=?').bind(d.campaign_id).first() : null;
  const c = await t.prepare('SELECT name, handle FROM creators WHERE id=?').bind(d.creator_id).first();
  return { d, k, c };
}

/** Issue a new contract version. Any earlier unsigned version is voided. */
export async function issueContract(dealId: string, actor: string) {
  return db.tx(async (t: any) => {
    const { d, k, c } = await loadDeal(t, dealId);
    if (d.stage === 'cancelled') throw new ContractError('This deal is cancelled.');
    if (!d.fee && !(k?.pay_type && k.pay_type !== 'cash')) throw new ContractError('Set the creator fee before issuing the contract.');
    if (!String(d.deliverable || '').trim()) throw new ContractError('Set the deliverable before issuing the contract.');
    const terms = contractTerms(d, k);
    const v = Number((await t.prepare('SELECT COALESCE(MAX(version),0) v FROM deal_contracts WHERE deal_id=?').bind(dealId).first())?.v || 0) + 1;
    const body = contractBody(terms, { creator: c?.name || c?.handle || 'The creator', handle: c?.handle ? '@' + String(c.handle).replace(/^yt:/, '') : 'creator', brand: terms.brand || 'The brand' }, v);
    await t.prepare("UPDATE deal_contracts SET status='void', void_reason=? WHERE deal_id=? AND status='sent'").bind(`Replaced by version ${v}`, dealId).run();
    const id = crypto.randomUUID();
    await t.prepare('INSERT INTO deal_contracts (id, deal_id, version, body, body_hash, terms_hash, created_by) VALUES (?,?,?,?,?,?,?)')
      .bind(id, dealId, v, body, await sha256(body), await sha256(JSON.stringify(terms)), actor).run();
    for (const p of PARTIES) await t.prepare('INSERT INTO contract_signatures (id, contract_id, party, token) VALUES (?,?,?,?)').bind(crypto.randomUUID(), id, p, p === 'colatch' ? null : newToken()).run();
    await t.prepare("INSERT INTO deal_events (id, deal_id, actor, kind, note) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(), dealId, `team:${actor}`, 'note', `Contract version ${v} issued for signing`).run();
    return { id, version: v };
  });
}

export async function contractFor(dealId: string) {
  const k: any = await env.DB.prepare("SELECT * FROM deal_contracts WHERE deal_id=? AND status IN ('sent','signed') ORDER BY version DESC LIMIT 1").bind(dealId).first().catch(() => null);
  if (!k) return null;
  const sigs = ((await env.DB.prepare('SELECT * FROM contract_signatures WHERE contract_id=?').bind(k.id).all()).results ?? []) as any[];
  return { ...k, sigs: Object.fromEntries(sigs.map((s) => [s.party, s])) as Record<Party, any> };
}

/** Is the contract still about the deal as it stands? */
export async function contractCurrent(k: { deal_id: string; terms_hash: string }): Promise<boolean> {
  const d: any = await env.DB.prepare('SELECT * FROM creator_deals WHERE id=?').bind(k.deal_id).first();
  const camp: any = d?.campaign_id ? await env.DB.prepare('SELECT * FROM campaigns WHERE id=?').bind(d.campaign_id).first() : null;
  return Boolean(d) && (await sha256(JSON.stringify(contractTerms(d, camp)))) === k.terms_hash;
}

export async function bySignToken(token: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  const s: any = await env.DB.prepare('SELECT * FROM contract_signatures WHERE token=?').bind(token).first().catch(() => null);
  if (!s) return null;
  const k: any = await env.DB.prepare('SELECT * FROM deal_contracts WHERE id=?').bind(s.contract_id).first();
  return k ? { sig: s, contract: k } : null;
}

export type SignInput = { name: unknown; email: unknown; agree: unknown; ip?: string | null; ua?: string | null };

/** Record one party's signature. Checks the text is unchanged and the deal terms still match. */
export async function sign(contractId: string, party: Party, input: SignInput, expectToken?: string) {
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ');
  const email = String(input.email ?? '').trim().toLowerCase();
  if (name.length < 3 || name.length > 120) throw new ContractError('Type your full name to sign.');
  if (!/^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,24}$/.test(email)) throw new ContractError('Add your email address.');
  if (String(input.agree ?? '') !== 'yes') throw new ContractError('Tick the box to agree.');
  return db.tx(async (t: any) => {
    const k = await t.prepare('SELECT * FROM deal_contracts WHERE id=? FOR UPDATE').bind(contractId).first();
    if (!k) throw new ContractError('That contract does not exist.');
    if (k.status !== 'sent') throw new ContractError(k.status === 'signed' ? 'This contract is already fully signed.' : 'This contract was replaced. Ask Colatch for the latest link.');
    if ((await sha256(k.body)) !== k.body_hash) throw new ContractError('The contract text does not match its fingerprint. Ask Colatch to reissue it.');
    const { d, k: camp } = await loadDeal(t, k.deal_id);
    if ((await sha256(JSON.stringify(contractTerms(d, camp)))) !== k.terms_hash) throw new ContractError('The deal terms changed after this contract was issued. Ask Colatch for the new version.');
    const s = await t.prepare('SELECT * FROM contract_signatures WHERE contract_id=? AND party=?').bind(contractId, party).first();
    if (!s) throw new ContractError('Signature slot missing.');
    if (expectToken && s.token !== expectToken) throw new ContractError('This signing link is not valid.');
    if (s.signed_at) throw new ContractError('Already signed.');
    await t.prepare('UPDATE contract_signatures SET name=?, email=?, ip=?, user_agent=?, signed_at=now() WHERE id=?').bind(name, email, String(input.ip || '').slice(0, 80) || null, String(input.ua || '').slice(0, 300) || null, s.id).run();
    const left = Number((await t.prepare('SELECT COUNT(*) n FROM contract_signatures WHERE contract_id=? AND signed_at IS NULL').bind(contractId).first())?.n || 0);
    if (!left) await t.prepare("UPDATE deal_contracts SET status='signed', signed_at=now() WHERE id=?").bind(contractId).run();
    await t.prepare("INSERT INTO deal_events (id, deal_id, actor, kind, note) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(), k.deal_id, `${party}:${email}`, 'note', `Contract v${k.version} signed by the ${PARTY_LABEL[party].toLowerCase()} (${name})${left ? '' : ' · fully signed'}`).run();
    return { complete: !left, version: k.version };
  });
}

export function contractStatusLine(k: any): string {
  if (!k) return 'No contract yet';
  if (k.status === 'signed') return `Signed by all three · v${k.version}`;
  const done = PARTIES.filter((p) => k.sigs?.[p]?.signed_at).map((p) => PARTY_LABEL[p]);
  return done.length ? `v${k.version} · signed by ${done.join(' and ')}` : `v${k.version} · waiting for signatures`;
}
