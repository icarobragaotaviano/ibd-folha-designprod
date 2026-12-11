import { NextRequest, NextResponse } from 'next/server'
import { isDriveConfigured, listDriveFiles, type DriveCategory } from '@/lib/drive/client'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = new Set<DriveCategory>(['backup', 'imposed-pdf', 'export'])

export async function GET(req: NextRequest) {
  const categoryRaw = (req.nextUrl.searchParams.get('category') ?? 'backup') as DriveCategory
  if (!VALID_CATEGORIES.has(categoryRaw)) {
    return NextResponse.json({ error: 'Categoria inválida.' }, { status: 400 })
  }
  if (!isDriveConfigured()) {
    return NextResponse.json({ configured: false, files: [] })
  }
  try {
    const files = await listDriveFiles(categoryRaw, 30)
    return NextResponse.json(
      { configured: true, files },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('[api/drive/files] failed', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao listar arquivos do Drive.' },
      { status: 500 },
    )
  }
}
