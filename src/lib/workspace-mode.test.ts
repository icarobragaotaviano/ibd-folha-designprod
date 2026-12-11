import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSharedWorkspace } from './workspace-mode'

describe('workspace-mode + shared designs API behaviour', () => {
  const saved = { ...process.env }

  afterEach(() => {
    process.env = { ...saved }
    vi.resetModules()
  })

  it('defaults isSharedWorkspace() to false unless explicitly enabled', () => {
    delete process.env.DESIGNPROD_SHARED_WORKSPACE
    delete process.env.STUDIO_SHARED_WORKSPACE
    expect(isSharedWorkspace()).toBe(false)

    process.env.DESIGNPROD_SHARED_WORKSPACE = '1'
    expect(isSharedWorkspace()).toBe(true)

    delete process.env.DESIGNPROD_SHARED_WORKSPACE
    process.env.STUDIO_SHARED_WORKSPACE = 'true'
    expect(isSharedWorkspace()).toBe(true)
  })

  it('lists and creates ownerless designs across the studio when DESIGNPROD_SHARED_WORKSPACE=1', async () => {
    process.env.DESIGNPROD_SHARED_WORKSPACE = '1'
    vi.resetModules()

    const findMany = vi.fn().mockResolvedValue([])
    const create = vi.fn().mockResolvedValue({
      id: 'd-shared',
      name: 'Arte Compartilhada',
      width: 1080,
      height: 1080,
      pages: [],
      source: 'blank',
      thumbnail: null,
      ownerId: null,
      anonKey: null,
      folderId: null,
    })

    vi.doMock('@/lib/db', () => ({
      db: {
        design: { findMany, create },
        $queryRawUnsafe: vi.fn(),
      },
    }))
    vi.doMock('@/lib/observability', () => ({
      withLogging: (_name: string, fn: unknown) => fn,
    }))
    vi.doMock('@/lib/admin/traffic', () => ({
      recordActive: vi.fn(),
    }))
    vi.doMock('@/lib/admin/config', () => ({
      getSettings: vi.fn(async () => ({ anonymousEditing: true })),
    }))
    vi.doMock('@/lib/auth/session', () => ({
      getSessionUser: vi.fn(async () => null),
    }))

    const { NextRequest } = await import('next/server')
    const { GET, POST } = await import('@/app/api/designs/route')

    await GET(new NextRequest('http://localhost/api/designs', { headers: { host: 'localhost' } }))
    expect(findMany.mock.calls[0]![0].where.AND[0]).toEqual({ ownerId: null })

    const res = await POST(
      new NextRequest('http://localhost/api/designs', {
        method: 'POST',
        headers: { host: 'localhost', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Arte Compartilhada', width: 1080, height: 1080, pages: [] }),
      }),
    )
    expect(res.status).toBe(201)
    expect(create.mock.calls[0]![0].data).toMatchObject({
      ownerId: null,
      anonKey: null,
    })
  })
})
