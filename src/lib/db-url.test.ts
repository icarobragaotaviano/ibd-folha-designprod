import { describe, expect, it } from 'vitest'
import {
  databaseSchema,
  describeDatabaseUrl,
  driverConnectionString,
  normalizeDatabaseUrl,
  schemaTable,
} from './db-url'

describe('db-url schema isolation helpers', () => {
  it('defaults to public when DATABASE_URL is missing or has no schema query', () => {
    expect(databaseSchema(undefined)).toBe('public')
    expect(databaseSchema('')).toBe('public')
    expect(databaseSchema('postgresql://user:pass@localhost:5432/app')).toBe('public')
    expect(schemaTable('Folder', 'postgresql://user:pass@localhost:5432/app')).toBe('"Folder"')
  })

  it('extracts valid ?schema= parameter and qualifies table names', () => {
    const url =
      'postgresql://postgres.ref:secret@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?schema=designprod'
    expect(databaseSchema(url)).toBe('designprod')
    expect(schemaTable('Folder', url)).toBe('"designprod"."Folder"')
    expect(schemaTable('Media', url)).toBe('"designprod"."Media"')
    expect(describeDatabaseUrl(url)).toMatchObject({
      kind: 'supabase-pooler',
      schema: 'designprod',
    })
  })

  it('rejects invalid SQL identifier characters in ?schema= to prevent injection', () => {
    const evil = 'postgresql://user:pass@localhost:5432/app?schema=public";DROP%20TABLE'
    expect(databaseSchema(evil)).toBe('public')
    expect(schemaTable('Design', evil)).toBe('"Design"')
  })

  it('preserves ?schema= in normalizeDatabaseUrl for Prisma CLI but strips it for pg driverConnectionString', () => {
    const raw =
      'postgresql://postgres.ref:secret@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?schema=designprod'
    const normalized = normalizeDatabaseUrl(raw)
    const driver = driverConnectionString(raw)

    expect(normalized).toContain('schema=designprod')
    expect(normalized).toContain('pgbouncer=true')
    expect(normalized).toContain('sslmode=require')

    expect(driver).not.toContain('schema=')
    expect(driver).not.toContain('pgbouncer=')
    expect(driver).not.toContain('connection_limit=')
    expect(driver).toContain('sslmode=no-verify')
  })
})
