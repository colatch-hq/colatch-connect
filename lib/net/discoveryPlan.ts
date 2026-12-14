// The Discovery plan: a ready list of briefs that builds Colatch's creator base, run one after another.
//
// Each brief is an ordinary Discover search (web search + official API check + human review), so every rule of
// discovery.ts still applies: no Instagram scraping, evidence for every candidate, a review queue, removal requests.
// Runs count against the team's daily limit (Admin sets it on the Discover page). About 80 briefs, at roughly
// 8-12 new creators each after duplicates, gives about 1,000 candidates.
import { env } from './env';
import { runDiscovery, runBlocked, type RunResult } from './discovery';
import { ClaudeError } from './aikey';

const CITIES = ['Mumbai', 'Delhi NCR', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Chandigarh', 'Indore'];

/** Niche × place × language × size, written the way a team member would type them. */
export const PLAN_BRIEFS: string[] = [
  // Beauty and skincare
  'Skincare creators in Mumbai who post reviews in Hindi or Hinglish, 20k to 2 lakh followers',
  'Makeup artists and beauty creators in Delhi NCR, 50k to 5 lakh followers, Hindi and English',
  'Beauty creators in Bengaluru reviewing Indian D2C skincare brands, 10k to 1 lakh followers',
  'Tamil beauty and skincare creators from Chennai, 20k to 3 lakh followers',
  'Telugu beauty creators from Hyderabad, 20k to 3 lakh followers',
  'Bengali beauty and lifestyle creators from Kolkata, 10k to 2 lakh followers',
  'Men’s grooming creators in India posting in Hindi, 20k to 5 lakh followers',
  'Haircare and Ayurveda beauty creators in India, 20k to 2 lakh followers',
  // Fashion
  'Fashion creators in Mumbai doing styling reels, 50k to 5 lakh followers',
  'Ethnic wear and saree fashion creators in India, 20k to 3 lakh followers',
  'Streetwear and sneaker creators in Delhi NCR, 10k to 2 lakh followers',
  'Plus-size fashion creators in India, 10k to 2 lakh followers',
  'Affordable fashion haul creators in Hindi, 50k to 5 lakh followers',
  'Wedding fashion and bridal creators in Jaipur or Delhi, 20k to 3 lakh followers',
  'Men’s fashion creators in Bengaluru or Pune, 20k to 2 lakh followers',
  'Gujarati fashion and lifestyle creators from Ahmedabad or Surat, 10k to 2 lakh followers',
  // Food
  'Food bloggers in Mumbai reviewing restaurants and street food, 50k to 5 lakh followers',
  'Delhi food bloggers posting in Hindi, 50k to 10 lakh followers',
  'Home cooking and recipe creators posting in Hindi, 1 lakh to 20 lakh followers',
  'Healthy recipe and vegan food creators in India, 10k to 2 lakh followers',
  'South Indian food creators from Chennai or Bengaluru in Tamil or Kannada, 20k to 3 lakh followers',
  'Hyderabad food bloggers posting in Telugu or Hindi, 20k to 3 lakh followers',
  'Kolkata food creators posting in Bengali, 10k to 2 lakh followers',
  'Baking and dessert creators in India, 10k to 2 lakh followers',
  // Fitness and wellness
  'Fitness creators in Mumbai posting workouts in Hindi, 50k to 5 lakh followers',
  'Yoga creators in India posting in Hindi or English, 20k to 5 lakh followers',
  'Women’s fitness creators in Delhi NCR or Bengaluru, 10k to 2 lakh followers',
  'Nutrition and diet creators in India (certified dietitians preferred), 20k to 3 lakh followers',
  'Bodybuilding and gym creators in Punjab or Chandigarh, 20k to 5 lakh followers',
  'Running and marathon creators in India, 5k to 1 lakh followers',
  'Mental wellness and mindfulness creators in India, 10k to 2 lakh followers',
  // Tech and gadgets
  'Tech and gadget review creators posting in Hindi on YouTube, 1 lakh to 20 lakh subscribers',
  'Smartphone review creators in India, 50k to 10 lakh followers',
  'Tamil tech creators on YouTube, 50k to 10 lakh subscribers',
  'Telugu tech creators on YouTube, 50k to 10 lakh subscribers',
  'AI tools and productivity creators in India, 10k to 3 lakh followers',
  'PC building and gaming setup creators in India, 20k to 5 lakh followers',
  // Finance and careers (education only; no stock tips)
  'Personal finance education creators in India posting in Hindi, SEBI-registered preferred, 50k to 10 lakh followers',
  'Career, interview and job-tips creators in India, 20k to 5 lakh followers',
  'Startup and business creators in India posting in Hinglish, 20k to 5 lakh followers',
  'Real estate and home-buying explainer creators in India, 10k to 2 lakh followers',
  // Travel
  'Travel creators in India covering budget trips, 50k to 5 lakh followers',
  'Luxury travel and hotel review creators in India, 20k to 3 lakh followers',
  'Himachal, Uttarakhand and mountain travel creators, 20k to 3 lakh followers',
  'Kerala and South India travel creators, 20k to 3 lakh followers',
  'Couple travel creators from India, 20k to 5 lakh followers',
  // Parenting and family
  'Mom creators in Mumbai or Delhi posting parenting content in Hindi, 20k to 3 lakh followers',
  'Dad and family creators in India, 10k to 2 lakh followers',
  'Kids learning and parenting tips creators in India, 20k to 3 lakh followers',
  // Home and living
  'Home decor and interior creators in India, 20k to 3 lakh followers',
  'Small-space and rental home makeover creators in Mumbai or Bengaluru, 10k to 2 lakh followers',
  'Gardening and plant creators in India, 10k to 2 lakh followers',
  'Pet creators in India (dogs and cats), 20k to 5 lakh followers',
  // Entertainment
  'Comedy and sketch creators posting in Hindi, 1 lakh to 20 lakh followers',
  'Relatable college and office comedy creators in India, 50k to 10 lakh followers',
  'Dance creators in Mumbai posting Bollywood reels, 50k to 10 lakh followers',
  'Music creators and independent singers in India, 20k to 5 lakh followers',
  'Marathi comedy and lifestyle creators from Pune or Mumbai, 20k to 5 lakh followers',
  'Punjabi lifestyle and comedy creators, 50k to 10 lakh followers',
  'Bhojpuri and Bihar lifestyle creators, 20k to 5 lakh followers',
  'Kannada creators from Bengaluru posting lifestyle and comedy, 20k to 5 lakh followers',
  'Malayalam creators from Kerala posting lifestyle and comedy, 20k to 5 lakh followers',
  // Gaming
  'Mobile gaming creators in India (BGMI, Free Fire Max), 50k to 10 lakh followers',
  'Gaming streamers on YouTube in Hindi, 1 lakh to 20 lakh subscribers',
  // Auto
  'Car review and auto creators in India, 50k to 10 lakh followers',
  'Bike and motorcycle touring creators in India, 20k to 5 lakh followers',
  'EV and electric scooter review creators in India, 10k to 3 lakh followers',
  // Education
  'Edtech and study-tips creators for Indian students, 50k to 10 lakh followers',
  'English-speaking and communication-skills creators in India, 50k to 10 lakh followers',
  'UPSC and government exam preparation creators posting in Hindi, 50k to 10 lakh followers',
  // City-led lifestyle
  ...CITIES.slice(6).map((c) => `Lifestyle and things-to-do creators in ${c}, 10k to 2 lakh followers`),
  // Sustainability and niche
  'Sustainable living and eco-friendly product creators in India, 5k to 1 lakh followers',
  'Book and reading creators in India (bookstagram), 5k to 1 lakh followers',
  'Art, craft and DIY creators in India, 10k to 3 lakh followers',
  'Photography and videography creators in India, 20k to 3 lakh followers',
];

export async function loadPlan(actor: string): Promise<number> {
  let n = 0;
  for (let i = 0; i < PLAN_BRIEFS.length; i++) {
    const r = await env.DB.prepare('INSERT INTO discovery_plan (id, position, brief, created_by) VALUES (?,?,?,?) ON CONFLICT (brief) DO NOTHING').bind(crypto.randomUUID(), i + 1, PLAN_BRIEFS[i], actor).run();
    n += Number(r.meta?.changes || 0);
  }
  return n;
}

export async function planStatus() {
  const rows = ((await env.DB.prepare("SELECT state, COUNT(*) n, COALESCE(SUM(added),0) added FROM discovery_plan GROUP BY state").all().catch(() => ({ results: [] }))).results ?? []) as any[];
  const by = Object.fromEntries(rows.map((r) => [r.state, { n: Number(r.n), added: Number(r.added) }]));
  const total = rows.reduce((t, r) => t + Number(r.n), 0);
  const done = (by.done?.n || 0) + (by.failed?.n || 0) + (by.skipped?.n || 0);
  const added = rows.reduce((t, r) => t + Number(r.added), 0);
  return { total, done, queued: by.queued?.n || 0, running: by.running?.n || 0, failed: by.failed?.n || 0, added };
}

export async function planRecent(limit = 8) {
  return ((await env.DB.prepare("SELECT position, brief, state, found, added, note, done_at FROM discovery_plan WHERE state <> 'queued' ORDER BY COALESCE(done_at, started_at) DESC NULLS LAST LIMIT ?").bind(limit).all().catch(() => ({ results: [] }))).results ?? []) as any[];
}

export type StepResult = { state: 'ran' | 'done' | 'stopped'; message: string; brief?: string; result?: RunResult };

/**
 * Run the next queued brief. 'stopped' means stop the loop (daily limit, no Claude key, switched off);
 * a single brief that fails is marked failed and the plan moves on.
 */
export async function runNext(actor: string): Promise<StepResult> {
  // Release items left 'running' by a closed tab or a timeout, so they're tried again.
  await env.DB.prepare("UPDATE discovery_plan SET state='queued', started_at=NULL WHERE state='running' AND started_at < now() - interval '6 minutes'").run().catch(() => {});
  const why = await runBlocked(actor, env.DB, { plan: true });
  if (why) return { state: 'stopped', message: why };
  const item: any = await env.DB.tx(async (t: any) => {
    const it = await t.prepare("SELECT id, brief FROM discovery_plan WHERE state='queued' ORDER BY position LIMIT 1 FOR UPDATE SKIP LOCKED").first();
    if (it) await t.prepare("UPDATE discovery_plan SET state='running', started_at=now() WHERE id=?").bind(it.id).run();
    return it;
  });
  if (!item) return { state: 'done', message: 'Every brief in the plan has run.' };
  try {
    const r = await runDiscovery(item.brief, actor, { plan: true });
    await env.DB.prepare("UPDATE discovery_plan SET state='done', run_id=?, found=?, added=?, note=?, done_at=now() WHERE id=?").bind(r.runId, r.found, r.added, r.note || null, item.id).run();
    return { state: 'ran', message: `Found ${r.found}, added ${r.added} new`, brief: item.brief, result: r };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'failed';
    const stop = e instanceof ClaudeError && ['cap', 'auth', 'spend', 'busy'].includes((e as any).kind);
    // A limit or key problem: put the brief back and stop the loop. Anything else: mark it and move on.
    await env.DB.prepare(`UPDATE discovery_plan SET state=?, note=?, started_at=NULL${stop ? '' : ', done_at=now()'} WHERE id=?`).bind(stop ? 'queued' : 'failed', msg.slice(0, 300), item.id).run();
    return stop ? { state: 'stopped', message: msg, brief: item.brief } : { state: 'ran', message: `Failed: ${msg}`, brief: item.brief };
  }
}

export async function retryFailed(): Promise<number> {
  const r = await env.DB.prepare("UPDATE discovery_plan SET state='queued', note=NULL, done_at=NULL WHERE state='failed'").run();
  return Number(r.meta?.changes || 0);
}
