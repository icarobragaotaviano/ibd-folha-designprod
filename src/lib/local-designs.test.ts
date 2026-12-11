import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearMemoryLocalDesignsForTest,
  createLocalDesign,
  deleteLocalDesign,
  deleteLocalDesignForever,
  getLocalDesign,
  isDbUnavailable,
  isLocalDesignId,
  listLocalDesigns,
  LOCAL_DESIGN_PREFIX,
  renameLocalDesign,
  restoreLocalDesign,
  saveLocalDesign,
} from './local-designs'

describe('local-designs fallback store', () => {
  beforeEach(() => {
    clearMemoryLocalDesignsForTest()
  })

  it('identifies local IDs and DB unavailability codes', () => {
    expect(isLocalDesignId('local-abc123')).toBe(true)
    expect(isLocalDesignId('cm12345')).toBe(false)
    expect(isLocalDesignId(null)).toBe(false)

    expect(isDbUnavailable(503)).toBe(true)
    expect(isDbUnavailable(500, 'DB_UNREACHABLE')).toBe(true)
    expect(isDbUnavailable(500, 'DB_NOT_MIGRATED')).toBe(true)
    expect(isDbUnavailable(400, 'VALIDATION')).toBe(false)
  })

  it('supports create, get, save, rename, trash, restore, and permanent delete', async () => {
    const created = await createLocalDesign({
      name: 'Cartão IBD',
      width: 1134,
      height: 661,
      pages: [{ id: 'p1', background: { type: 'solid', color: '#FFFFFF' }, elements: [] }],
    })
    expect(created.id.startsWith(LOCAL_DESIGN_PREFIX)).toBe(true)

    const loaded = await getLocalDesign(created.id)
    expect(loaded?.name).toBe('Cartão IBD')

    await saveLocalDesign(created.id, { name: 'Cartão Atualizado', width: 1200 })
    const saved = await getLocalDesign(created.id)
    expect(saved?.name).toBe('Cartão Atualizado')
    expect(saved?.width).toBe(1200)

    await renameLocalDesign(created.id, 'Cartão Final')
    let active = await listLocalDesigns({ trash: false })
    expect(active).toHaveLength(1)
    expect(active[0].name).toBe('Cartão Final')

    await deleteLocalDesign(created.id)
    active = await listLocalDesigns({ trash: false })
    expect(active).toHaveLength(0)
    expect(await getLocalDesign(created.id)).toBeNull()

    let trashed = await listLocalDesigns({ trash: true })
    expect(trashed).toHaveLength(1)

    await restoreLocalDesign(created.id)
    active = await listLocalDesigns({ trash: false })
    expect(active).toHaveLength(1)

    await deleteLocalDesignForever(created.id)
    trashed = await listLocalDesigns({ trash: true })
    active = await listLocalDesigns({ trash: false })
    expect(trashed).toHaveLength(0)
    expect(active).toHaveLength(0)
  })
})
