import { NextRequest, NextResponse } from 'next/server'
import {
  downloadDriveFile,
  isDriveConfigured,
  isFileInManagedFolder,
  isValidDriveFileId,
} from '@/lib/drive/client'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  if (!isDriveConfigured()) {
    return NextResponse.json(
      { error: 'Google Drive não configurado neste servidor.' },
      { status: 503 },
    )
  }
  const { fileId } = await params
  if (!isValidDriveFileId(fileId)) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })
  }
  try {
    const allowed = await isFileInManagedFolder(fileId)
    if (!allowed) {
      return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 })
    }
    const downloaded = await downloadDriveFile(fileId)
    return new Response(new Uint8Array(downloaded.bytes), {
      status: 200,
      headers: {
        'Content-Type': downloaded.contentType || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('[api/drive/files/[fileId]] failed', error)
    return NextResponse.json({ error: 'Falha ao baixar arquivo do Drive.' }, { status: 500 })
  }
}
