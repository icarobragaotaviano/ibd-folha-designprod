'use client'

import Link from 'next/link'
import { ExternalLink, Hash, LayoutGrid, Printer, ShieldCheck, Wrench } from 'lucide-react'
import { Logo } from '@/components/logo'
import { cn } from '@/lib/utils'

export type SuiteModuleId =
  | 'estudio'
  | 'folha'
  | 'numera-bloco'
  | 'preflight'
  | 'designprod'

const SUITE_ITEMS: Array<{
  id: SuiteModuleId
  label: string
  href: string
  icon: typeof LayoutGrid
}> = [
  { id: 'estudio', label: 'Estúdio', href: '/', icon: LayoutGrid },
  { id: 'folha', label: 'Folha', href: '/folha', icon: Printer },
  { id: 'numera-bloco', label: 'Numera Bloco', href: '/numera-bloco', icon: Hash },
  { id: 'preflight', label: 'Preflight', href: '/preflight', icon: ShieldCheck },
  { id: 'designprod', label: 'DesignProd', href: '/designprod', icon: Wrench },
]

export function SuiteNavBar({
  active,
  standaloneHref,
}: {
  active: SuiteModuleId
  standaloneHref?: string
}) {
  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-[#2e333d] bg-[#14161a]/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-3 sm:px-5 h-13 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" aria-label="Folha DesignProd" className="shrink-0">
            <Logo size={22} />
          </Link>

          <nav
            className="flex items-center gap-1 rounded-lg bg-[#20232a] border border-[#2e333d] p-1 overflow-x-auto"
            aria-label="Módulos da Suíte IBD"
          >
            {SUITE_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = active === item.id
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'inline-flex items-center gap-1.5 h-7 px-2.5 rounded text-xs font-semibold whitespace-nowrap transition-colors',
                    isActive
                      ? 'bg-[#f0c419] text-[#16181d] font-bold'
                      : 'text-[#b6bcc8] hover:text-white hover:bg-[#282c35]',
                  )}
                >
                  <Icon size={13} />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {standaloneHref && (
            <a
              href={standaloneHref}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#20232a] border border-[#2e333d] hover:border-[#f0c419] text-[11px] font-semibold text-[#e4e7ee] transition-colors"
            >
              <ExternalLink size={12} className="text-[#f0c419]" />
              Abrir isolado
            </a>
          )}
          <span className="hidden md:inline text-[11px] font-mono text-[#8890a0]">
            Suíte IBD
          </span>
        </div>
      </div>
    </header>
  )
}
