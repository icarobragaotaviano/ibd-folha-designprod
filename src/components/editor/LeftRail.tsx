// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { Printer, ShieldCheck, Shapes, Type, Upload, Wrench, FolderOpen, Layers } from 'lucide-react'
import { useEditorStore, type PanelId } from '@/store/editor-store'
import { cn } from '@/lib/utils'
import { Tip } from './tooltip'

const PANELS: { id: Exclude<PanelId, null>; label: string; icon: typeof Printer }[] = [
  { id: 'print', label: 'Imposição', icon: Printer },
  { id: 'preflight', label: 'Preflight', icon: ShieldCheck },
  { id: 'elements', label: 'Elementos', icon: Shapes },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'uploads', label: 'Importar', icon: Upload },
  { id: 'tools', label: 'Ferramentas', icon: Wrench },
  { id: 'layers', label: 'Camadas', icon: Layers },
  { id: 'projects', label: 'Projetos', icon: FolderOpen },
]

export function LeftRail({ vertical = true }: { vertical?: boolean }) {
  const panel = useEditorStore((s) => s.panel)
  const setPanel = useEditorStore((s) => s.setPanel)

  return (
    <nav
      className={cn(
        'bg-[#181a1f] shrink-0 z-30 border-r border-[#2e333d]',
        vertical
          ? 'w-[72px] flex flex-col items-center pt-1.5 gap-1'
          : 'flex items-center justify-around px-2 h-14 overflow-x-auto cv-scroll-dark',
      )}
      aria-label="Ferramentas do editor"
    >
      {PANELS.map((p) => {
        const active = panel === p.id
        return (
          <Tip key={p.id} label={p.label} side={vertical ? 'right' : 'top'}>
            <button
              onClick={() => setPanel(p.id)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 transition-colors text-[#8890a0] hover:text-[#e4e7ee]',
                vertical ? 'w-[62px] h-[64px] rounded-lg' : 'w-16 h-11 shrink-0 rounded-lg',
                active && 'bg-[#282c35] text-[#f0c419] border border-[#3a404d]',
              )}
              aria-label={p.label}
              aria-pressed={active}
            >
              <p.icon size={21} strokeWidth={active ? 2.2 : 1.9} />
              <span className="text-[10px] font-medium leading-none">{p.label}</span>
            </button>
          </Tip>
        )
      })}
    </nav>
  )
}
