'use client'

import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { PanelShell } from './panel-shell'
import { PreflightReportView } from '@/components/preflight/PreflightReportView'

export function PreflightPanel() {
  return (
    <PanelShell
      title="Preflight Categorizado"
      subtitle="Diagnóstico por categoria, destino e perfis ICC (v1.1)"
    >
      <div className="flex-1 overflow-y-auto cv-scroll-dark">
        <div className="px-3 pt-2.5">
          <Link
            href="/preflight"
            className="w-full h-8 rounded-lg bg-[#20232a] border border-[#2e333d] hover:border-[#f0c419] text-[11px] font-semibold text-[#e4e7ee] flex items-center justify-center gap-1.5 transition-colors"
          >
            <ExternalLink size={12} className="text-[#f0c419]" />
            Abrir tela completa de Preflight
          </Link>
        </div>
        <PreflightReportView compact />
      </div>
    </PanelShell>
  )
}
