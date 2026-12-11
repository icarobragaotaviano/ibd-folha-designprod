import { NextRequest, NextResponse } from 'next/server'
import { isSameOrigin, CSRF_REJECTED } from '@/lib/auth/csrf'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import {
  appendResumableChunk,
  initResumableUpload,
  isDriveConfigured,
  signUploadSessionToken,
  uploadBufferToDrive,
  verifyUploadSessionToken,
  type DriveCategory,
} from '@/lib/drive/client'

export const runtime = 'nodejs'
export const maxDuration = 60

const ALLOWED_UPLOAD_CATEGORIES = new Set<DriveCategory>([
  'imposed-pdf',
  'export',
  'backup',
])
const MAX_DRIVE_UPLOAD_BYTES = 50 * 1024 * 1024
const MAX_CHUNK_BYTES = 3.6 * 1024 * 1024

function sanitizeFilename(raw: string): string {
  const clean = raw
    .split(/[\\/]/)
    .pop()!
    .replace(/[\r\n"]/g, '')
    .trim()
    .slice(0, 180)
  return clean || 'folha-designprod-arquivo'
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json(CSRF_REJECTED, { status: 403 })
  const limit = checkRateLimit(req, 'designs:update')
  if (!limit.ok) return rateLimitResponse(limit)

  if (!isDriveConfigured()) {
    return NextResponse.json(
      { error: 'Google Drive não configurado neste servidor.' },
      { status: 503 },
    )
  }

  try {
    const contentType = req.headers.get('content-type') ?? ''

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData()
      const file = form.get('file')
      const categoryRaw = String(form.get('category') ?? 'export')
      const customName = form.get('name')

      if (!ALLOWED_UPLOAD_CATEGORIES.has(categoryRaw as DriveCategory)) {
        return NextResponse.json({ error: 'Categoria inválida.' }, { status: 400 })
      }
      if (!(file instanceof Blob)) {
        return NextResponse.json({ error: 'Arquivo ausente.' }, { status: 400 })
      }
      if (file.size <= 0 || file.size > MAX_DRIVE_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: 'Tamanho de arquivo inválido para upload no Drive.' },
          { status: 413 },
        )
      }

      const rawName =
        typeof customName === 'string' && customName.trim()
          ? customName
          : file instanceof File
            ? file.name
            : 'arquivo'
      const bytes = new Uint8Array(await file.arrayBuffer())
      const uploaded = await uploadBufferToDrive({
        name: sanitizeFilename(rawName),
        mimeType: file.type || 'application/octet-stream',
        bytes,
        category: categoryRaw as DriveCategory,
      })

      return NextResponse.json(
        { ...uploaded, category: categoryRaw },
        { status: 201 },
      )
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: unknown
      name?: unknown
      mimeType?: unknown
      totalSize?: unknown
      category?: unknown
    }
    if (body.action !== 'init') {
      return NextResponse.json({ error: 'Ação de upload inválida.' }, { status: 400 })
    }
    const categoryRaw = String(body.category ?? 'export')
    if (!ALLOWED_UPLOAD_CATEGORIES.has(categoryRaw as DriveCategory)) {
      return NextResponse.json({ error: 'Categoria inválida.' }, { status: 400 })
    }
    const totalSize = Number(body.totalSize)
    if (!Number.isFinite(totalSize) || totalSize <= 0 || totalSize > MAX_DRIVE_UPLOAD_BYTES) {
      return NextResponse.json({ error: 'totalSize inválido (máx. 50 MB).' }, { status: 413 })
    }
    const name = sanitizeFilename(typeof body.name === 'string' ? body.name : 'arquivo')
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().slice(0, 120)
        : 'application/octet-stream'

    const { sessionUri } = await initResumableUpload({
      name,
      mimeType,
      totalSize: Math.round(totalSize),
      category: categoryRaw as DriveCategory,
    })
    const uploadToken = signUploadSessionToken(sessionUri)
    return NextResponse.json({ uploadToken }, { status: 201 })
  } catch (error) {
    console.error('[api/drive/upload POST] failed', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao enviar para o Drive.' },
      { status: 500 },
    )
  }
}

export async function PATCH(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json(CSRF_REJECTED, { status: 403 })
  if (!isDriveConfigured()) {
    return NextResponse.json(
      { error: 'Google Drive não configurado neste servidor.' },
      { status: 503 },
    )
  }

  try {
    const token = req.nextUrl.searchParams.get('token') ?? ''
    const sessionUri = verifyUploadSessionToken(token)
    if (!sessionUri) {
      return NextResponse.json({ error: 'Token de upload inválido ou expirado.' }, { status: 403 })
    }

    const offset = Number(req.nextUrl.searchParams.get('offset'))
    const total = Number(req.nextUrl.searchParams.get('total'))
    const mimeType =
      (req.nextUrl.searchParams.get('mime') ?? 'application/octet-stream').slice(0, 120)

    if (!Number.isFinite(offset) || offset < 0 || !Number.isFinite(total) || total <= 0) {
      return NextResponse.json({ error: 'Offset ou tamanho total inválido.' }, { status: 400 })
    }

    const chunk = new Uint8Array(await req.arrayBuffer())
    if (!chunk.byteLength || chunk.byteLength > MAX_CHUNK_BYTES) {
      return NextResponse.json({ error: 'Tamanho de chunk inválido.' }, { status: 413 })
    }

    const res = await appendResumableChunk({
      sessionUri,
      chunk,
      offset: Math.round(offset),
      totalSize: Math.round(total),
      mimeType,
    })
    return NextResponse.json(res)
  } catch (error) {
    console.error('[api/drive/upload PATCH] failed', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha no chunk do Drive.' },
      { status: 500 },
    )
  }
}
