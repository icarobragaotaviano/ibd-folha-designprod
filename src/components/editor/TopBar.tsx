// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { useRef, useState } from 'react'
import {
  Home,
  ChevronDown,
  Undo2,
  Redo2,
  Download,
  Cloud,
  Check,
  Loader2,
  Ruler,
  History,
  MousePointer2,
  Brush,
  Eye,
  FileUp,
  Printer,
  Sparkles,
  Maximize2,
} from 'lucide-react'
import { useAppStore } from '@/store/app-store'
import { useEditorStore } from '@/store/editor-store'
import { interactionMode } from '@/lib/editor-utils'
import { importAdvancedFile } from '@/lib/studio/file-import'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { ExportDialog } from './ExportDialog'
import { ResizeDialog } from './ResizeDialog'
import { VersionHistoryDialog } from './VersionHistoryDialog'
import { ContextToolbar } from './PropertiesBar'

export function TopBar({ onSave, onShortcuts }: { onSave: () => Promise<void>; onShortcuts: () => void }) {
  const goDashboard = useAppStore((s) => s.goDashboard)
  const name = useEditorStore((s) => s.designName)
  const rename = useEditorStore((s) => s.rename)
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const printSpec = useEditorStore((s) => s.printSpec)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const canUndo = useEditorStore((s) => s.past.length > 0)
  const canRedo = useEditorStore((s) => s.future.length > 0)
  const dirty = useEditorStore((s) => s.dirty)
  const saving = useEditorStore((s) => s.saving)
  const savedAt = useEditorStore((s) => s.savedAt)
  const editingMode = useEditorStore((s) => s.editingMode)
  const setEditingMode = useEditorStore((s) => s.setEditingMode)
  const tool = useEditorStore((s) => s.tool)
  const setTool = useEditorStore((s) => s.setTool)
  const setPanel = useEditorStore((s) => s.setPanel)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const showRulers = useEditorStore((s) => s.showRulers)
  const toggleRulers = useEditorStore((s) => s.toggleRulers)
  const smartGuides = useEditorStore((s) => s.smartGuides)
  const setSmartGuides = useEditorStore((s) => s.setSmartGuides)

  const [exportOpen, setExportOpen] = useState(false)
  const [resizeOpen, setResizeOpen] = useState(false)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const item =
    'h-9 px-2.5 rounded-lg text-[#e4e7ee] hover:bg-white/10 transition-colors text-xs font-semibold flex items-center gap-1.5 select-none'

  const mode = interactionMode(editingMode, tool)
  const hasSelection = selectedIds.length > 0

  const handleImportFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const state = useEditorStore.getState()
    for (const file of Array.from(files)) {
      try {
        const res = await importAdvancedFile(file, { dpi: state.printSpec.dpi })
        const els = res.pages.flatMap((pg) => pg.elements)
        if ((res.format === 'pdf' || res.format === 'ai') && res.pages.length > 1) {
          for (const pg of res.pages) state.appendPage(pg)
        } else if (els.length) {
          state.addElementsBulk(els)
        }
        toast({ title: `Importado: ${file.name}`, description: res.summary })
      } catch (err) {
        toast({
          title: `Falha ao importar ${file.name}`,
          description: err instanceof Error ? err.message : 'Formato inválido.',
          variant: 'destructive',
        })
      }
    }
  }

  return (
    <header className="h-14 cv-topbar-gradient flex items-center gap-1.5 px-2.5 sm:px-3 z-40 shrink-0 shadow-[0_1px_0_rgba(0,0,0,0.2)]">
      <Button
        variant="ghost"
        size="icon"
        className="rounded-lg text-[#e4e7ee] hover:bg-white/10 hover:text-[#f0c419] shrink-0"
        onClick={goDashboard}
        aria-label="Voltar ao início"
        title="Dashboard"
      >
        <Home size={18} />
      </Button>

      <span
        aria-live="polite"
        data-testid="save-status"
        className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-[#8890a0] shrink-0 mr-1"
      >
        {saving ? (
          <>
            <Loader2 size={12} className="animate-spin text-[#f0c419]" /> Salvando…
          </>
        ) : dirty ? (
          <>
            <Cloud size={12} className="text-[#e5a93c]" /> Alterações
          </>
        ) : savedAt ? (
          <>
            <Check size={12} className="text-[#52b788]" /> Salvo
          </>
        ) : null}
      </span>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.ai,.svg,.psd,.eps,.png,.jpg,.jpeg,.webp,.tif,.tiff,.designprod.json,.json"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {hasSelection ? (
        <div className="hidden md:flex flex-1 min-w-0 overflow-hidden">
          <ContextToolbar />
        </div>
      ) : (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={item} aria-label="Menu Arquivo">
                Arquivo <ChevronDown size={12} className="opacity-70" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64 bg-[#181a1f] border-[#2e333d] text-[#e4e7ee]">
              <DropdownMenuItem className="gap-2" onClick={goDashboard}>
                <Home size={14} /> Início (Projetos)
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => void onSave()}>
                <Cloud size={14} /> Salvar agora
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => fileInputRef.current?.click()}>
                <FileUp size={14} className="text-[#68a8e8]" /> Importar arquivo (PDF, AI, SVG, PSD)
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => setResizeOpen(true)}>
                <Maximize2 size={14} /> Tamanho da página…
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={toggleRulers}>
                <Ruler size={14} /> {showRulers ? 'Ocultar réguas' : 'Mostrar réguas'}
                <span className="ml-auto text-[10px] text-[#8890a0] font-mono">⇧R</span>
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => setSmartGuides(!smartGuides)}>
                <Sparkles size={14} className="text-[#ff3dfc]" /> {smartGuides ? 'Desativar guias inteligentes' : 'Ativar guias inteligentes'}
                <span className="ml-auto text-[10px] text-[#8890a0] font-mono">⌘U</span>
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => setVersionsOpen(true)}>
                <History size={14} /> Histórico de versões
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-[#2e333d]" />
              <DropdownMenuItem className="gap-2" onClick={() => setExportOpen(true)}>
                <Download size={14} className="text-[#f0c419]" /> Exportar avançado (PDF/X, PNG)…
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-[#2e333d]" />
              <DropdownMenuItem className="gap-2" onClick={onShortcuts}>
                Atalhos de teclado
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            className={cn(item, 'hidden sm:flex')}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Importar arquivo"
          >
            <FileUp size={13} className="text-[#68a8e8]" /> Importar
          </button>

          <button
            className={cn(item, 'hidden md:flex')}
            onClick={() => setResizeOpen(true)}
            aria-label="Tamanho da página"
          >
            <Maximize2 size={13} className="text-[#8890a0]" /> Página
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={item} aria-label="Modo de edição">
                {mode === 'viewing' ? (
                  <Eye size={13} className="text-[#8890a0]" />
                ) : mode === 'draw' ? (
                  <Brush size={13} className="text-[#f0c419]" />
                ) : (
                  <MousePointer2 size={13} className="text-[#8890a0]" />
                )}
                {mode === 'viewing' ? 'Visualizar' : mode === 'draw' ? 'Desenho' : 'Edição'}
                <ChevronDown size={11} className="opacity-70" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48 bg-[#181a1f] border-[#2e333d] text-[#e4e7ee]">
              <DropdownMenuItem className="gap-2" onClick={() => { setEditingMode('editing'); setTool('select') }}>
                <MousePointer2 size={14} /> Selecionar e editar
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => { setEditingMode('editing'); setTool('draw') }}>
                <Brush size={14} /> Desenho livre
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => setEditingMode('viewing')}>
                <Eye size={14} /> Somente leitura
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex items-center gap-2 min-w-0 ml-1">
            <input
              value={name}
              onChange={(e) => rename(e.target.value)}
              onBlur={() => void onSave()}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="text-sm font-semibold bg-transparent text-[#e4e7ee] outline-none rounded-lg px-2 py-1 hover:bg-white/10 focus:bg-[#20232a] min-w-0 w-32 sm:w-44 truncate placeholder:text-[#8890a0]"
              aria-label="Nome do projeto"
              maxLength={80}
              placeholder="Projeto sem nome"
            />
          </div>
        </>
      )}

      <div className="ml-auto flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setPanel('print')}
          className={cn(
            'hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-[11px] font-mono transition-colors',
            printSpec.enabled
              ? 'border-[#f0c419]/50 bg-[#f0c419]/10 text-[#f0c419]'
              : 'border-[#2e333d] bg-[#20232a] text-[#b6bcc8] hover:border-[#68a8e8]',
          )}
          title="Abrir painel de Imposição e dimensões em mm"
        >
          <Printer size={12} />
          {printSpec.enabled
            ? `${printSpec.trimWidthMm}×${printSpec.trimHeightMm}mm · ${printSpec.dpi} DPI`
            : `${width}×${height}px`}
        </button>

        <Button
          variant="ghost"
          size="icon"
          className="rounded-lg text-[#e4e7ee] hover:bg-white/10 hover:text-white"
          onClick={undo}
          disabled={!canUndo}
          aria-label="Desfazer"
          title="Desfazer (Ctrl+Z)"
        >
          <Undo2 size={16} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-lg text-[#e4e7ee] hover:bg-white/10 hover:text-white"
          onClick={redo}
          disabled={!canRedo}
          aria-label="Refazer"
          title="Refazer (Ctrl+Shift+Z)"
        >
          <Redo2 size={16} />
        </Button>

        <Button
          size="sm"
          className="h-9 px-3.5 rounded-lg bg-[#f0c419] hover:bg-[#ddb211] text-[#16181d] font-bold gap-1.5"
          onClick={() => setExportOpen(true)}
          aria-label="Exportar"
        >
          <Download size={15} />
          <span className="hidden sm:inline">Exportar</span>
        </Button>
      </div>

      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} />
      <ResizeDialog open={resizeOpen} onOpenChange={setResizeOpen} />
      <VersionHistoryDialog open={versionsOpen} onOpenChange={setVersionsOpen} />
    </header>
  )
}
