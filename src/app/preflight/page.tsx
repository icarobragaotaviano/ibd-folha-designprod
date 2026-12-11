'use client'

import Link from 'next/link'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/logo'
import { PreflightReportView } from '@/components/preflight/PreflightReportView'

export default function PreflightPage() {
  return (
    <div className="min-h-screen bg-[#181a1f] text-[#e4e7ee] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#2e333d] bg-[#14161a]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#20232a] border border-[#2e333d] hover:border-[#f0c419] text-xs font-semibold text-[#e4e7ee] transition-colors"
            >
              <ArrowLeft size={14} />
              Voltar ao Estúdio
            </Link>
            <Logo size={22} />
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-[#f0c419]">
              <ShieldCheck size={14} />
              Preflight de Balcão & Pré-Impressão
            </span>
          </div>
          <span className="text-[11px] font-mono text-[#8890a0]">
            DesignProd / Folha · v1.1
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 flex-1">
        <PreflightReportView />
      </main>
    </div>
  )
}
