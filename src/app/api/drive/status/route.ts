import { NextResponse } from 'next/server'
import { getDriveConfigStatus } from '@/lib/drive/client'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(getDriveConfigStatus(), {
    headers: {
      'Cache-Control': 'no-store',
    },
  })
}
