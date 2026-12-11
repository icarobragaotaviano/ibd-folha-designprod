import type { DesignRecord, PageData } from '@/lib/types'

export const LOCAL_DESIGN_PREFIX = 'local-'
const DB_NAME = 'ibd-folha-designprod-local'
const DB_VERSION = 1
const STORE_NAME = 'designs'
const LS_KEY = 'ibd-folha-designprod:local-designs'

export interface LocalDesignRow extends DesignRecord {
  folderId: string | null
  deletedAt: string | null
}

export interface LocalDesignMeta {
  id: string
  name: string
  width: number
  height: number
  thumbnail: string | null
  source: string
  ownerId: string | null
  claimable?: boolean
  mine?: boolean
  folderId?: string | null
  deletedAt: string | null
  createdAt: string
  updatedAt: string
}

/** In-memory fallback for environments without IndexedDB or localStorage (SSR / Node tests). */
const memoryStore = new Map<string, LocalDesignRow>()

export function isLocalDesignId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(LOCAL_DESIGN_PREFIX)
}

export function isDbUnavailable(status: number, code?: string): boolean {
  return status === 503 || code === 'DB_UNREACHABLE' || code === 'DB_NOT_MIGRATED'
}

function generateLocalId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  return `${LOCAL_DESIGN_PREFIX}${rand}`
}

function hasIdb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'))
  })
}

function readLsAll(): LocalDesignRow[] {
  try {
    if (typeof localStorage === 'undefined') return [...memoryStore.values()]
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return [...memoryStore.values()]
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as LocalDesignRow[]) : []
  } catch {
    return [...memoryStore.values()]
  }
}

function writeLsAll(rows: LocalDesignRow[]): void {
  memoryStore.clear()
  for (const r of rows) memoryStore.set(r.id, r)
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_KEY, JSON.stringify(rows))
    }
  } catch {
    /* quota or private mode — memoryStore still holds rows for this session */
  }
}

async function readAllRows(): Promise<LocalDesignRow[]> {
  if (!hasIdb()) return readLsAll()
  try {
    const db = await openDb()
    return await new Promise<LocalDesignRow[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.getAll()
      req.onsuccess = () => resolve((req.result as LocalDesignRow[]) ?? [])
      req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB'))
    })
  } catch {
    return readLsAll()
  }
}

async function getRow(id: string): Promise<LocalDesignRow | null> {
  if (!hasIdb()) {
    return readLsAll().find((r) => r.id === id) ?? null
  }
  try {
    const db = await openDb()
    return await new Promise<LocalDesignRow | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(id)
      req.onsuccess = () => resolve((req.result as LocalDesignRow | undefined) ?? null)
      req.onerror = () => reject(req.error ?? new Error('Failed to get IndexedDB row'))
    })
  } catch {
    return readLsAll().find((r) => r.id === id) ?? null
  }
}

async function putRow(row: LocalDesignRow): Promise<void> {
  memoryStore.set(row.id, row)
  if (!hasIdb()) {
    const rows = readLsAll().filter((r) => r.id !== row.id)
    rows.push(row)
    writeLsAll(rows)
    return
  }
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(row)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write IndexedDB'))
    })
  } catch {
    const rows = readLsAll().filter((r) => r.id !== row.id)
    rows.push(row)
    writeLsAll(rows)
  }
}

async function removeRow(id: string): Promise<void> {
  memoryStore.delete(id)
  if (!hasIdb()) {
    writeLsAll(readLsAll().filter((r) => r.id !== id))
    return
  }
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete IndexedDB row'))
    })
  } catch {
    writeLsAll(readLsAll().filter((r) => r.id !== id))
  }
}

function toMeta(row: LocalDesignRow): LocalDesignMeta {
  return {
    id: row.id,
    name: row.name,
    width: row.width,
    height: row.height,
    thumbnail: row.thumbnail ?? null,
    source: row.source ?? 'blank',
    ownerId: null,
    claimable: false,
    mine: true,
    folderId: row.folderId ?? null,
    deletedAt: row.deletedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function createLocalDesign(opts: {
  name: string
  width: number
  height: number
  pages: PageData[]
  source?: string
  folderId?: string | null
}): Promise<DesignRecord> {
  const now = new Date().toISOString()
  const row: LocalDesignRow = {
    id: generateLocalId(),
    name: opts.name,
    width: opts.width,
    height: opts.height,
    pages: opts.pages,
    thumbnail: null,
    source: opts.source ?? 'blank',
    folderId: opts.folderId ?? null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  }
  await putRow(row)
  return row
}

export async function listLocalDesigns(opts?: { trash?: boolean }): Promise<LocalDesignMeta[]> {
  const wantTrash = opts?.trash === true
  const rows = await readAllRows()
  return rows
    .filter((r) => (wantTrash ? r.deletedAt !== null : r.deletedAt === null))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map(toMeta)
}

export async function getLocalDesign(id: string): Promise<DesignRecord | null> {
  const row = await getRow(id)
  if (!row || row.deletedAt !== null) return null
  return row
}

export async function saveLocalDesign(
  id: string,
  patch: {
    name?: string
    pages?: PageData[]
    width?: number
    height?: number
    thumbnail?: string | null
  },
): Promise<{ updatedAt: string }> {
  const existing = await getRow(id)
  const now = new Date().toISOString()
  const next: LocalDesignRow = existing
    ? {
        ...existing,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.pages !== undefined ? { pages: patch.pages } : {}),
        ...(patch.width !== undefined ? { width: patch.width } : {}),
        ...(patch.height !== undefined ? { height: patch.height } : {}),
        ...(patch.thumbnail !== undefined ? { thumbnail: patch.thumbnail } : {}),
        updatedAt: now,
      }
    : {
        id,
        name: patch.name ?? 'Untitled design',
        width: patch.width ?? 1080,
        height: patch.height ?? 1080,
        pages: patch.pages ?? [],
        thumbnail: patch.thumbnail ?? null,
        source: 'local',
        folderId: null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      }
  await putRow(next)
  return { updatedAt: now }
}

export async function renameLocalDesign(id: string, name: string): Promise<void> {
  await saveLocalDesign(id, { name })
}

export async function deleteLocalDesign(id: string): Promise<void> {
  const existing = await getRow(id)
  if (!existing) return
  await putRow({ ...existing, deletedAt: new Date().toISOString() })
}

export async function restoreLocalDesign(id: string): Promise<void> {
  const existing = await getRow(id)
  if (!existing) return
  await putRow({ ...existing, deletedAt: null, updatedAt: new Date().toISOString() })
}

export async function deleteLocalDesignForever(id: string): Promise<void> {
  await removeRow(id)
}

export function clearMemoryLocalDesignsForTest(): void {
  memoryStore.clear()
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LS_KEY)
  } catch {
    /* ignore */
  }
}
