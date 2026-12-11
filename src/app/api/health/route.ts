// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@/generated/prisma/client'
import { db } from '@/lib/db'
import { databaseSchema, describeDatabaseUrl, schemaTable } from '@/lib/db-url'
import { isDriveConfigured } from '@/lib/drive/client'
import { APP_VERSION, APP_BUILD_COMMIT, APP_BUILD_TIME } from '@/lib/observability'
import { withLogging } from '@/lib/observability'

// GET /api/health — one-shot setup diagnostics.
// Tells you whether the database is reachable, migrated and seeded,
// and prints the exact fix when it is not. Point a browser here first
// whenever designs/templates fail to open after a host switch
// (e.g. Neon → Supabase).
//
// v0.12.5 (H7): ?v=2 adds the observability payload — aggregate
// counts (never ids), a DB latency probe and the app version —
// behind an explicit opt-in so plain liveness probes stay as cheap
// as they were. v1's shape is otherwise unchanged (additive `v`).

const REQUIRED_TABLES = [
  'Design',
  'DesignVersion',
  'Template',
  'DesignEvent',
  'Presence',
  'Comment',
  'AIUsage',
  // v0.9: accounts
  'User',
  'Session',
] as const

async function __canvix_get(req: NextRequest) {
  const url = process.env.DATABASE_URL
  const info = describeDatabaseUrl(url)
  const wantsV2 = req.nextUrl.searchParams.get('v') === '2'

  // 1. no DATABASE_URL at all
  if (!url) {
    return NextResponse.json(
      {
        ok: false,
        step: 'env',
        error: 'DATABASE_URL is not set',
        fix: 'Copy .env.example to .env and put your Postgres/Supabase connection string in it.',
      },
      { status: 503 }
    )
  }

  // 2. reachable at all? (also the v2 latency probe)
  const probeStart = Date.now()
  try {
    await db.$queryRaw`SELECT 1`
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const poolerHint =
      info.kind === 'supabase-direct'
        ? ' Tip: Supabase direct connections (db.<ref>.supabase.co:5432) are IPv6-only on most plans — use the transaction pooler URL (…pooler.supabase.com:6543) if the host has no IPv6 route.'
        : ''
    return NextResponse.json(
      {
        ok: false,
        step: 'connect',
        database: { kind: info.kind, host: info.host, database: info.database },
        error: 'Cannot connect to the database',
        detail: message.slice(0, 300),
        fix: `Check the URL, database password and network access.${poolerHint}`,
      },
      { status: 503 }
    )
  }
  const dbLatencyMs = Date.now() - probeStart

  // 3. migrated? (all tables present)
  // (::text — the rust-free query compiler, unlike the classic engine,
  //  refuses Postgres catalog `name` columns in raw results)
  const schema = databaseSchema(url)
  const rows = await db.$queryRaw<{ table_name: string }[]>`
    SELECT table_name::text AS table_name FROM information_schema.tables
    WHERE table_schema = ${schema}
  `
  const present = new Set(rows.map((r) => r.table_name))
  const missing = REQUIRED_TABLES.filter((t) => !present.has(t))
  if (missing.length) {
    return NextResponse.json(
      {
        ok: false,
        step: 'migrate',
        database: { kind: info.kind, host: info.host, database: info.database, schema: info.schema },
        error: `Missing tables: ${missing.join(', ')}`,
        fix: 'Run  npm run db:setup  (applies migrations + seeds the template library).',
      },
      { status: 503 }
    )
  }

  // 4. seeded? (template library loaded)
  const templateTable = Prisma.raw(schemaTable('Template', url))
  const [templateCount] = await db.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count FROM ${templateTable}
  `
  const templates = Number(templateCount?.count ?? 0)
  if (templates === 0) {
    return NextResponse.json(
      {
        ok: false,
        step: 'seed',
        database: { kind: info.kind, host: info.host, database: info.database, schema: info.schema },
        error: 'Template table is empty',
        fix: 'Run  npm run db:seed  to load the built-in template library.',
      },
      { status: 503 }
    )
  }

  // 5. all green (v1: unchanged shape + explicit version tag)
  if (!wantsV2) {
    return NextResponse.json(
      {
        v: 1,
        ok: true,
        database: { kind: info.kind, host: info.host, database: info.database, schema: info.schema },
        drive: { configured: isDriveConfigured() },
        templates,
      },
      {
        headers: {
          // v0.9.2: diagnostics must never be cached (stale health is worse
          // than none) and should not be indexed.
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  }

  // 5b. v2: the observability payload — counts only, never ids
  // (H7 acceptance: “returns counts without leaking ids”)
  const designTable = Prisma.raw(schemaTable('Design', url))
  const userTable = Prisma.raw(schemaTable('User', url))
  const mediaTable = Prisma.raw(schemaTable('Media', url))
  const versionTable = Prisma.raw(schemaTable('DesignVersion', url))
  const commentTable = Prisma.raw(schemaTable('Comment', url))
  const [designs, users, media, versions, comments] = await Promise.all([
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM ${designTable} WHERE "deletedAt" IS NULL`,
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM ${userTable}`,
    db.$queryRaw<{ count: bigint; bytes: bigint | null }[]>`SELECT COUNT(*)::bigint AS count, COALESCE(SUM("size"), 0)::bigint AS bytes FROM ${mediaTable} WHERE "finalizedAt" IS NOT NULL`,
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM ${versionTable}`,
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM ${commentTable}`,
  ])
  const n = (r: { count: bigint }[] | undefined) => Number(r?.[0]?.count ?? 0)
  return NextResponse.json(
    {
      v: 2,
      ok: true,
      database: { kind: info.kind, host: info.host, database: info.database, schema: info.schema },
      drive: { configured: isDriveConfigured() },
      templates,
      counts: {
        designs: n(designs),
        users: n(users),
        media: n(media),
        mediaBytes: Number(media?.[0]?.bytes ?? 0),
        versions: n(versions),
        comments: n(comments),
      },
      db: { latencyMs: dbLatencyMs },
      app: { version: APP_VERSION, commit: APP_BUILD_COMMIT, builtAt: APP_BUILD_TIME, uptimeSec: Math.round(process.uptime()) },
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    }
  )
}

// v0.12.5 (H7): opt-in request logging wrapper — passthrough
// unless CANVIX_LOG=requests (see src/lib/observability.ts)
export const GET = withLogging('GET /api/health', __canvix_get)
