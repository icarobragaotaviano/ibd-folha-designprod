export type ClientDriveCategory = 'imposed-pdf' | 'export' | 'backup'

export interface DriveUploadResult {
  id: string
  name: string
  mimeType: string
  size: number
  webViewLink: string
}

export interface DriveStatusResult {
  configured: boolean
  folderIdSet?: boolean
  credentialsSet?: boolean
}

export interface DriveFileListItem {
  id: string
  name: string
  mimeType: string
  size: number
  modifiedTime: string
  webViewLink: string
}

const DIRECT_UPLOAD_CAP = 3.5 * 1024 * 1024
const CHUNK_SIZE = 3 * 1024 * 1024

export async function fetchDriveStatus(): Promise<DriveStatusResult> {
  try {
    const res = await fetch('/api/drive/status', { cache: 'no-store' })
    if (!res.ok) return { configured: false }
    return (await res.json()) as DriveStatusResult
  } catch {
    return { configured: false }
  }
}

export async function uploadBlobToDrive(opts: {
  blob: Blob
  filename: string
  category: ClientDriveCategory
  onProgress?: (pct: number) => void
}): Promise<DriveUploadResult> {
  const mimeType = opts.blob.type || 'application/octet-stream'

  if (opts.blob.size <= DIRECT_UPLOAD_CAP) {
    opts.onProgress?.(20)
    const form = new FormData()
    form.append('file', opts.blob, opts.filename)
    form.append('category', opts.category)
    form.append('name', opts.filename)

    const res = await fetch('/api/drive/upload', {
      method: 'POST',
      body: form,
    })
    const body = (await res.json().catch(() => ({}))) as {
      error?: string
    } & Partial<DriveUploadResult>
    if (!res.ok || !body.id) {
      throw new Error(body.error || `Falha ao enviar para o Drive (${res.status}).`)
    }
    opts.onProgress?.(100)
    return {
      id: body.id,
      name: body.name ?? opts.filename,
      mimeType: body.mimeType ?? mimeType,
      size: body.size ?? opts.blob.size,
      webViewLink: body.webViewLink ?? `https://drive.google.com/file/d/${body.id}/view`,
    }
  }

  opts.onProgress?.(5)
  const initRes = await fetch('/api/drive/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'init',
      name: opts.filename,
      mimeType,
      totalSize: opts.blob.size,
      category: opts.category,
    }),
  })
  const initBody = (await initRes.json().catch(() => ({}))) as {
    uploadToken?: string
    error?: string
  }
  if (!initRes.ok || !initBody.uploadToken) {
    throw new Error(initBody.error || `Falha ao iniciar envio ao Drive (${initRes.status}).`)
  }

  let offset = 0
  const total = opts.blob.size
  while (offset < total) {
    const end = Math.min(offset + CHUNK_SIZE, total)
    const chunk = opts.blob.slice(offset, end)
    const qs = new URLSearchParams({
      token: initBody.uploadToken,
      offset: String(offset),
      total: String(total),
      mime: mimeType,
    })
    const patchRes = await fetch(`/api/drive/upload?${qs.toString()}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: chunk,
    })
    const patchBody = (await patchRes.json().catch(() => ({}))) as {
      done?: boolean
      file?: DriveUploadResult
      error?: string
    }
    if (!patchRes.ok) {
      throw new Error(patchBody.error || `Falha no envio em partes ao Drive (${patchRes.status}).`)
    }
    offset = end
    opts.onProgress?.(Math.min(98, Math.round((offset / total) * 100)))
    if (patchBody.done && patchBody.file) {
      opts.onProgress?.(100)
      return patchBody.file
    }
  }
  throw new Error('Envio resumível terminou sem confirmação do Google Drive.')
}

export function buildDesignBackupBlob(design: {
  name: string
  width: number
  height: number
  pages: unknown
  printSpec?: unknown
}): Blob {
  const payload = {
    format: 'ibd-folha-designprod-v1',
    exportedAt: new Date().toISOString(),
    name: design.name,
    width: design.width,
    height: design.height,
    pages: design.pages,
    ...(design.printSpec ? { printSpec: design.printSpec } : {}),
  }
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
}
