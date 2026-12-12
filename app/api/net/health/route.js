import { NextResponse } from "next/server";
import { db, ensureSchema, SCHEMA_VERSION } from "@/lib/net/db";

export const dynamic = "force-dynamic";

/**
 * Uptime check. Creates the network tables on first call and reports row counts, database time and whether
 * the schema is fully migrated. No personal data. Returns 503 when the database is unreachable or behind.
 */
export async function GET() {
  const t0 = Date.now();
  try {
    await ensureSchema();
    const t = await db.prepare("SELECT (SELECT COUNT(*) FROM creators) creators, (SELECT COUNT(*) FROM campaigns) campaigns, (SELECT COUNT(*) FROM creator_deals) deals, (SELECT COUNT(*) FROM team_users) team, (SELECT value FROM app_settings WHERE key='schema_version') schema").first();
    const schema = Number(t?.schema || 0);
    const jobs = await db.prepare("SELECT MAX(last_run_at) last FROM cron_runs").first().catch(() => null);
    const ok = schema >= SCHEMA_VERSION;
    const { schema: _s, ...counts } = t || {};
    return NextResponse.json({ ok, db: "neon", db_ms: Date.now() - t0, schema: { at: schema, expected: SCHEMA_VERSION }, jobs_last_run: jobs?.last ?? null, counts }, { status: ok ? 200 : 503 });
  } catch (e) {
    return NextResponse.json({ ok: false, db_ms: Date.now() - t0, error: String(e?.message || e).slice(0, 200) }, { status: 503 });
  }
}
