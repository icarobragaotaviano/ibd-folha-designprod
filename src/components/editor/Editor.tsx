// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { X, Keyboard, Eye } from 'lucide-react'
import { useAppStore } from '@/store/app-store'
import { useEditorStore, type PanelId } from '@/store/editor-store'
import { readPastedElements, capturePastedImage, fileFromClipboard } from '@/lib/clipboard/system-clipboard'
import { TopBar } from './TopBar'
import { LeftRail } from './LeftRail'
import { ContextToolbar } from './PropertiesBar'
import { MobilePropsSheet } from './MobilePropsSheet'
import { PageBar } from './PageBar'
import { ZoomControls } from './ZoomControls'
import { ElementsPanel } from './panels/ElementsPanel'
import { TextPanel } from './panels/TextPanel'
import { UploadsPanel } from './panels/UploadsPanel'
import { ToolsPanel } from './panels/ToolsPanel'
import { ProjectsPanel } from './panels/ProjectsPanel'
import { PrintImpositionPanel } from './panels/PrintImpositionPanel'
import { PreflightPanel } from './panels/PreflightPanel'
import { BackgroundPanel } from './panels/BackgroundPanel'
import { LayersPanel } from './panels/LayersPanel'
import { captureThumbnail, canvasBridge } from './canvas/canvas-bridge'
import { CropDialog } from './CropDialog'
import { useIsMobile } from '@/hooks/use-mobile'
import { useCollab } from '@/hooks/use-collab'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import type { ImageElement, PageData } from '@/lib/types'
import { ensureDocumentFonts } from '@/lib/fonts/loader'
import { isLocalDesignId, saveLocalDesign } from '@/lib/local-designs'
import { importAdvancedFile } from '@/lib/studio/file-import'

const CanvasStage = dynamic(() => import('./canvas/CanvasStage'), { ssr: false })

const PANEL_TITLES: Partial<Record<Exclude<PanelId, null>, string>> = {
  elements: 'Elementos',
  text: 'Texto',
  uploads: 'Importar Arquivos',
  tools: 'Ferramentas & Guias',
  projects: 'Projetos',
  print: 'Imposição & Pré-Impressão',
  preflight: 'Preflight Categorizado',
  background: 'Fundo',
  layers: 'Camadas',
}

const SHORTCUTS: [string, string][] = [
  ['Ctrl + Z / Ctrl + Shift + Z', 'Desfazer / refazer'],
  ['Ctrl + S', 'Salvar projeto'],
  ['Ctrl + Alt + S', 'Salvar versão'],
  ['Ctrl + U', 'Ativar / desativar guias inteligentes'],
  ['Alt + arrastar', 'Ignorar snap temporariamente'],
  ['Shift + R', 'Mostrar / ocultar réguas'],
  ['Arrastar da régua', 'Criar linha guia manual'],
  ['Ctrl + D', 'Duplicar seleção'],
  ['Ctrl + C / X / V', 'Copiar / recortar / colar'],
  ['Ctrl + G / Ctrl + Shift + G', 'Agrupar / desagrupar'],
  ['Ctrl + A', 'Selecionar tudo'],
  ['Ctrl + L', 'Travar / destravar'],
  ['Ctrl + ] / [', 'Avançar / recuar camada'],
  ['Delete / Backspace', 'Excluir seleção'],
  ['Setas (+ Shift ×10)', 'Mover objeto'],
  ['Espaço + arrastar', 'Mover vista (pan)'],
  ['V', 'Ferramenta Seleção'],
  ['Escape', 'Limpar seleção'],
]

export default function Editor() {
  const pendingDesign = useAppStore((s) => s.pendingDesign)
  const goDashboard = useAppStore((s) => s.goDashboard)
  const loadDesign = useEditorStore((s) => s.loadDesign)
  const designId = useEditorStore((s) => s.designId)
  const readOnly = useEditorStore((s) => s.readOnly)
  const panel = useEditorStore((s) => s.panel)
  const setPanel = useEditorStore((s) => s.setPanel)
  const dirty = useEditorStore((s) => s.dirty)
  const saving = useEditorStore((s) => s.saving)
  const version = useEditorStore((s) => s.version)
  const savedVersion = useEditorStore((s) => s.savedVersion)
  const isMobile = useIsMobile()
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const selectedIds = useEditorStore((s) => s.selectedIds)

  const cropTargetId = useEditorStore((s) => s.cropTargetId)
  const closeCrop = useEditorStore((s) => s.closeCrop)
  const cropPages = useEditorStore((s) => s.pages)
  const cropPageIdx = useEditorStore((s) => s.currentPage)
  const cropElement = cropTargetId
    ? (cropPages[cropPageIdx]?.elements.find((e) => e.id === cropTargetId && e.type === 'image') as ImageElement | undefined)
    : undefined

  const loadedRef = useRef(false)
  useCollab()

  useEffect(() => {
    if (loadedRef.current) return
    loadedRef.current = true
    if (pendingDesign) {
      loadDesign(pendingDesign)
      if (!useEditorStore.getState().panel) {
        setPanel('print')
      }
    } else if (!designId) {
      goDashboard()
    }
  }, [])

  useEffect(() => {
    ensureDocumentFonts(cropPages)
  }, [cropPages])

  const persistOfflineDoc = useCallback(async () => {
    const state = useEditorStore.getState()
    if (!state.designId || state.readOnly) return
    try {
      const { putDoc } = await import('@/lib/collab/offline-store')
      const { getActiveCollabSession } = await import('@/hooks/use-collab')
      await putDoc({
        designId: state.designId,
        name: state.designName,
        width: state.width,
        height: state.height,
        pages: state.pages,
        baseUpdatedAt: state.baseUpdatedAt,
        seq: getActiveCollabSession()?.lastSeq ?? 0,
        savedAt: Date.now(),
      })
    } catch {
      /* IndexedDB unavailable */
    }
  }, [])

  const save = useCallback(
    async (withThumbnail: boolean): Promise<boolean> => {
      const state = useEditorStore.getState()
      if (!state.designId || state.saving || state.readOnly) return false
      state.markSaving()
      const ackVersion = state.version
      try {
        let thumbnail: string | null = null
        if (withThumbnail) {
          thumbnail = (await canvasBridge.captureThumbnail?.()) ?? (await captureThumbnail().catch(() => null))
        }
        if (isLocalDesignId(state.designId)) {
          const savedLocal = await saveLocalDesign(state.designId, {
            name: state.designName,
            pages: state.pages,
            width: state.width,
            height: state.height,
            ...(thumbnail ? { thumbnail } : {}),
          })
          useEditorStore.getState().setBaseUpdatedAt(savedLocal.updatedAt)
          useEditorStore.getState().markSaved(ackVersion)
          return true
        }
        const res = await fetch(`/api/designs/${state.designId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: state.designName,
            pages: state.pages,
            width: state.width,
            height: state.height,
            baseUpdatedAt: state.baseUpdatedAt,
            ...(thumbnail ? { thumbnail } : {}),
          }),
        })
        if (!res.ok) throw new Error('save failed')
        const saved = (await res.json()) as {
          updatedAt?: string
          merged?: boolean
          pages?: PageData[]
        }
        if (saved.merged && Array.isArray(saved.pages) && saved.pages.length) {
          useEditorStore.getState().applyRemoteOp({
            seq: 0,
            id: `save-merge-${Date.now()}`,
            designId: state.designId,
            actorId: 'server-merge',
            kind: 'pages:replace',
            payload: { pages: saved.pages },
            createdAt: new Date().toISOString(),
          })
        }
        useEditorStore.getState().setBaseUpdatedAt(saved.updatedAt ?? null)
        useEditorStore.getState().markSaved(ackVersion)
        return true
      } catch (err) {
        console.error('Autosave failed', err)
        useEditorStore.setState({ saving: false })
        return false
      }
      void persistOfflineDoc()
    },
    [persistOfflineDoc],
  )

  useEffect(() => {
    if (!dirty || !designId) return
    const t = setTimeout(() => void save(true), 1600)
    return () => clearTimeout(t)
  }, [dirty, designId, version, save, savedVersion])

  useEffect(() => {
    if (!dirty || !designId) return
    const t = setTimeout(() => void persistOfflineDoc(), 700)
    return () => clearTimeout(t)
  }, [dirty, designId, version, persistOfflineDoc])

  useEffect(() => {
    return () => {
      const state = useEditorStore.getState()
      if (state.designId && (state.dirty || state.saving)) void save(false)
    }
  }, [])

  // ── keyboard shortcuts ─────────────────────────────────────
  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable
    }

    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const state = useEditorStore.getState()

      if (e.key === 'Escape') {
        state.clearSelection()
        return
      }
      if (isTyping()) return

      if (mod && !e.shiftKey && e.key.toLowerCase() === 'u') {
        e.preventDefault()
        const next = !state.smartGuides
        state.setSmartGuides(next)
        toast({ title: next ? 'Guias inteligentes ativadas' : 'Guias inteligentes desativadas' })
        return
      }
      if (!mod && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        state.toggleRulers()
        return
      }
      if (!mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') {
        state.setTool('select')
        return
      }
      if (mod && e.altKey && (e.code === 'KeyS' || e.key.toLowerCase() === 's')) {
        e.preventDefault()
        state.saveVersion()
        toast({ title: 'Versão salva' })
        return
      }
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) state.redo()
        else state.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        state.redo()
        return
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save(true).then((saved) => {
          if (saved) toast({ title: 'Projeto salvo' })
        })
        return
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        state.duplicateSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'c') {
        state.copySelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'x') {
        state.copySelection()
        state.deleteSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'v') {
        state.pasteClipboard()
        return
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault()
        if (e.shiftKey) state.ungroupSelection()
        else state.groupSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        const els = state.pages[state.currentPage].elements.filter((el) => !el.locked)
        state.setSelection(els.map((el) => el.id))
        return
      }
      if (mod && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        const hasLocked = state.pages[state.currentPage].elements.some((el) => state.selectedIds.includes(el.id) && el.locked)
        state.setLock(state.selectedIds, !hasLocked)
        return
      }
      if (mod && (e.key === ']' || e.key === '[')) {
        e.preventDefault()
        for (const id of state.selectedIds) state.moveLayer(id, e.key === ']' ? (e.shiftKey ? 'front' : 'up') : (e.shiftKey ? 'back' : 'down'))
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedIds.length) {
          e.preventDefault()
          state.deleteSelection()
        }
        return
      }
      if (e.key.startsWith('Arrow') && state.selectedIds.length) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        for (const id of state.selectedIds) {
          const el = state.pages[state.currentPage].elements.find((x) => x.id === id)
          if (el) {
            state.updateElementsLive([id], { x: el.x + dx, y: el.y + dy })
          }
        }
        return
      }
      if (e.key === '+' || e.key === '=') state.zoomIn()
      if (e.key === '-') state.zoomOut()
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save])

  // ── paste pipeline ─────────────────────────────────────────
  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable
    }
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping()) return
      const state = useEditorStore.getState()
      if (state.readOnly) return
      const dt = e.clipboardData
      if (!dt) return

      const img = capturePastedImage(dt)
      const els = readPastedElements(dt)

      if (img) {
        e.preventDefault()
        void (async () => {
          const file = await fileFromClipboard(img)
          const { uploadImageToLibrary, addImageFromFile, addImageFromSrc } = await import('@/components/editor/add-element')
          try {
            const { src, w, h } = await uploadImageToLibrary(file)
            addImageFromSrc(src, w, h)
          } catch {
            await addImageFromFile(file).catch(() => undefined)
          }
        })()
        return
      }
      if (els.length) {
        e.preventDefault()
        state.pasteElements(els)
        return
      }
      if (state.hasInternalClipboard()) {
        e.preventDefault()
        state.pasteClipboard()
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // ── drag & drop fallback outside canvas container ─────────
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }
    }
    const onDrop = async (e: DragEvent) => {
      const files = e.dataTransfer?.files
      if (!files?.length || e.defaultPrevented) return
      e.preventDefault()
      const state = useEditorStore.getState()
      for (const file of Array.from(files)) {
        try {
          const res = await importAdvancedFile(file, { dpi: state.printSpec.dpi })
          const els = res.pages.flatMap((pg) => pg.elements)
          if (res.pages.length > 1 && (res.format === 'pdf' || res.format === 'ai')) {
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
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  const renderPanel = () => {
    switch (panel) {
      case 'print': return <PrintImpositionPanel />
      case 'preflight': return <PreflightPanel />
      case 'elements': return <ElementsPanel />
      case 'text': return <TextPanel />
      case 'uploads': return <UploadsPanel />
      case 'tools': return <ToolsPanel />
      case 'layers': return <LayersPanel />
      case 'projects': return <ProjectsPanel />
      case 'background': return <BackgroundPanel />
      default: return null
    }
  }

  const hasPanel = panel !== null

  return (
    <div className="h-screen w-full flex flex-col bg-[#14161a] overflow-hidden">
      <TopBar onSave={async () => { await save(true) }} onShortcuts={() => setShortcutsOpen(true)} />
      {readOnly && (
        <div className="flex items-center justify-center gap-2 bg-[#3B2A00] border-b border-[#F59E0B]/25 px-4 py-1.5 text-[12px] text-[#FBBF24]" role="status">
          <Eye size={13} /> Somente leitura
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        <div className="hidden md:flex">
          <LeftRail vertical />
        </div>

        {hasPanel && (
          <aside
            className={
              isMobile
                ? 'fixed inset-x-0 bottom-14 top-14 z-40 bg-[#181a1f] shadow-2xl flex flex-col'
                : 'w-[340px] bg-[#181a1f] border-r border-[#2e333d] flex flex-col shrink-0'
            }
          >
            {isMobile && (
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07] shrink-0">
                <h2 className="font-bold text-sm text-white">{PANEL_TITLES[panel] ?? 'Painel'}</h2>
                <Button variant="ghost" size="icon" className="rounded-full text-white hover:bg-white/10 hover:text-white" onClick={() => setPanel(null)} aria-label="Fechar painel">
                  <X size={16} />
                </Button>
              </div>
            )}
            <div className="flex-1 min-h-0">{renderPanel()}</div>
          </aside>
        )}

        <main className="flex-1 relative min-w-0 min-h-0" aria-label="Canvas de design">
          <CanvasStage />
          <PageBar />
          <ZoomControls />
        </main>
      </div>

      {isMobile && selectedIds.length > 0 && (
        <MobilePropsSheet>
          <ContextToolbar variant="sheet" />
        </MobilePropsSheet>
      )}

      <div className="md:hidden border-t border-white/[0.07]">
        <LeftRail vertical={false} />
      </div>

      {isMobile && saving && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 text-xs bg-[#f0c419] text-[#16181d] font-bold px-3 py-1 rounded-full">
          Salvando…
        </div>
      )}

      {cropElement && (
        <CropDialog element={cropElement} open onOpenChange={(o) => { if (!o) closeCrop() }} />
      )}

      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="rounded-[24px] bg-[#181a1f] border-[#2e333d] text-[#e4e7ee] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Keyboard size={18} className="text-[#f0c419]" /> Atalhos de teclado
            </DialogTitle>
          </DialogHeader>
          <div className="divide-y divide-[#2e333d] max-h-[60vh] overflow-y-auto pr-1">
            {SHORTCUTS.map(([keys, label]) => (
              <div key={keys} className="flex items-center justify-between py-2">
                <span className="text-[12.5px] text-[#b6bcc8]">{label}</span>
                <kbd className="text-[11px] font-mono bg-[#20232a] border border-[#2e333d] rounded-md px-2 py-0.5 text-[#f0c419]">{keys}</kbd>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
