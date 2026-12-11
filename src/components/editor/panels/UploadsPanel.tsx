// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Upload, Trash2, ImageIcon, Replace, Wallpaper, Loader2, Pencil, FileType2, AlertCircle } from 'lucide-react'
import { replaceSelectedImage, addImageFromSrc, uploadImageToLibrary, probeImageSize } from '../add-element'
import { createImageElement } from '@/lib/types'
import type { PrintDpi } from '@/lib/imposition/units'
import { importAdvancedFile } from '@/lib/studio/file-import'
import { useEditorStore } from '@/store/editor-store'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { fetchLibrary, renameLibraryItem, removeLibraryItem, formatBytes, type LibraryItem } from '@/lib/media/library-client'
import { PanelShell } from './panel-shell'

interface UploadJob {
  key: string
  name: string
  ratio: number
  failed?: boolean
}

export function UploadsPanel() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploads, setUploads] = useState<UploadJob[]>([])
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [quota, setQuota] = useState<{ used: number; total: number } | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null)
  const [svgMode, setSvgMode] = useState<'editable' | 'raster'>('editable')
  const [importDpi, setImportDpi] = useState<PrintDpi>(300)
  const [resizePageToImport, setResizePageToImport] = useState(true)

  const selectedIds = useEditorStore((s) => s.selectedIds)
  const pages = useEditorStore((s) => s.pages)
  const currentPage = useEditorStore((s) => s.currentPage)
  const hasImageSelected = pages[currentPage]?.elements.some(
    (e) => selectedIds.includes(e.id) && e.type === 'image',
  )

  const refresh = useCallback(async () => {
    try {
      const lib = await fetchLibrary()
      setItems(lib.items.filter((i) => i.mime.startsWith('image/')))
      setQuota({ used: lib.usedBytes, total: lib.quotaBytes })
    } catch {
      /* offline */
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchLibrary()
      .then((lib) => {
        if (cancelled) return
        setItems(lib.items.filter((i) => i.mime.startsWith('image/')))
        setQuota({ used: lib.usedBytes, total: lib.quotaBytes })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const state = useEditorStore.getState()

    for (const file of Array.from(files)) {
      const lower = file.name.toLowerCase()
      const isComplexOrDoc =
        lower.endsWith('.pdf') ||
        lower.endsWith('.ai') ||
        lower.endsWith('.svg') ||
        lower.endsWith('.psd') ||
        lower.endsWith('.eps') ||
        lower.endsWith('.tif') ||
        lower.endsWith('.tiff') ||
        lower.endsWith('.designprod.json') ||
        lower.endsWith('.json')

      const key = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setUploads((prev) => [...prev, { key, name: file.name, ratio: 0.25 }])

      try {
        if (isComplexOrDoc) {
          const res = await importAdvancedFile(file, { dpi: importDpi, svgMode })
          setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ratio: 0.9 } : u)))

          if (resizePageToImport && res.detectedPrintSpec?.trimWidthMm && res.detectedPrintSpec?.trimHeightMm) {
            state.enablePrintMode(
              res.detectedPrintSpec.trimWidthMm,
              res.detectedPrintSpec.trimHeightMm,
              res.detectedPrintSpec.bleedMm ?? 0,
              importDpi,
            )
          }

          if ((res.format === 'pdf' || res.format === 'ai' || res.format === 'designprod-json') && res.pages.length > 1) {
            for (const pg of res.pages) state.appendPage(pg)
          } else {
            const els = res.pages.flatMap((pg) => pg.elements)
            if (els.length) state.addElementsBulk(els)
          }

          toast({
            title: `Arquivo importado: ${file.name}`,
            description: res.warnings[0] ?? res.summary,
          })
          setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ratio: 1 } : u)))
          continue
        }

        if (file.type.startsWith('image/')) {
          const { src, w, h } = await uploadImageToLibrary(file, (ratio) => {
            setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ratio } : u)))
          })
          if (hasImageSelected) {
            replaceSelectedImage(src, w, h)
            toast({ title: 'Imagem substituída' })
          } else {
            addImageFromSrc(src, w, h)
            toast({ title: 'Imagem adicionada à biblioteca e canvas' })
          }
          continue
        }

        throw new Error(`Formato não suportado: ${file.name}`)
      } catch (err) {
        setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, failed: true } : u)))
        toast({
          title: `Falha ao importar ${file.name}`,
          description: err instanceof Error ? err.message.slice(0, 160) : 'Erro inesperado.',
          variant: 'destructive',
        })
      } finally {
        setTimeout(() => setUploads((prev) => prev.filter((u) => u.key !== key)), 20_000)
      }
    }
    void refresh()
  }

  const insertItem = async (item: LibraryItem) => {
    try {
      const { w, h } = await probeImageSize(`/api/media/${item.id}`)
      if (hasImageSelected) {
        replaceSelectedImage(`/api/media/${item.id}`, w, h)
        toast({ title: 'Imagem substituída' })
      } else {
        addImageFromSrc(`/api/media/${item.id}`, w, h)
      }
    } catch {
      toast({ title: 'Não foi possível inserir o arquivo', variant: 'destructive' })
    }
  }

  const setAsBackground = async (item: LibraryItem) => {
    const { w, h } = await probeImageSize(`/api/media/${item.id}`)
    const state = useEditorStore.getState()
    const ratio = Math.max(state.width / w, state.height / h)
    const bw = Math.round(w * ratio)
    const bh = Math.round(h * ratio)
    state.addElement(
      createImageElement(`/api/media/${item.id}`, w, h, {
        x: Math.round((state.width - bw) / 2),
        y: Math.round((state.height - bh) / 2),
        width: bw,
        height: bh,
      }),
    )
    const el = useEditorStore.getState().pages[useEditorStore.getState().currentPage].elements.at(-1)
    if (el) {
      state.moveLayer(el.id, 'back')
      state.setLock([el.id], true)
    }
    toast({ title: 'Definida como fundo' })
  }

  const commitRename = async () => {
    if (!renaming) return
    const { id, value } = renaming
    setRenaming(null)
    const trimmed = value.trim().slice(0, 200)
    if (!trimmed) return
    const prev = items
    setItems((cur) => (cur ?? []).map((i) => (i.id === id ? { ...i, name: trimmed } : i)))
    try {
      await renameLibraryItem(id, trimmed)
    } catch {
      setItems(prev)
      toast({ title: 'Não foi possível renomear', variant: 'destructive' })
    }
  }

  const removeItem = async (item: LibraryItem) => {
    const prev = items
    const prevQuota = quota
    setItems((cur) => (cur ?? []).filter((i) => i.id !== item.id))
    try {
      await removeLibraryItem(item.id)
      if (prevQuota) setQuota({ ...prevQuota, used: Math.max(0, prevQuota.used - item.size) })
      toast({ title: 'Removido da biblioteca' })
    } catch {
      setItems(prev)
      setQuota(prevQuota)
      toast({ title: 'Não foi possível remover', variant: 'destructive' })
    }
  }

  return (
    <PanelShell
      title="Importar & Biblioteca"
      subtitle="PDF, Illustrator (.ai), SVG, PSD, TIFF, PNG, JPG"
    >
      <div
        className="space-y-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void handleFiles(e.dataTransfer.files)
        }}
      >
        {hasImageSelected && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#68a8e8] bg-[#68a8e8]/10 border border-[#68a8e8]/30 rounded-full px-2.5 py-1">
            <Replace size={11} /> Modo substituir imagem selecionada
          </div>
        )}

        <button
          onClick={() => fileRef.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-[#2e333d] hover:border-[#f0c419] hover:bg-[#f0c419]/5 transition-all py-7 px-3 flex flex-col items-center gap-2 text-[#8890a0]"
          aria-label="Importar arquivos gráficos e imagens"
        >
          <Upload size={22} className="text-[#f0c419]" />
          <span className="text-sm font-semibold text-[#e4e7ee]">Clique ou arraste arquivos aqui</span>
          <span className="text-[11px] font-mono text-center text-[#8890a0]">
            PDF · AI · SVG · PSD · PNG · JPG · WebP · .designprod.json
          </span>
        </button>

        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.ai,.svg,.psd,.eps,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff,.designprod.json,.json,image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files)
            e.target.value = ''
          }}
          aria-label="Upload de arquivo"
        />

        {/* Advanced import options */}
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e4e7ee]">
            <FileType2 size={13} className="text-[#68a8e8]" /> Opções de Importação Avançada
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="block text-[10px] font-mono uppercase text-[#8890a0] mb-1">SVG</span>
              <select
                value={svgMode}
                onChange={(e) => setSvgMode(e.target.value as 'editable' | 'raster')}
                className="w-full h-8 rounded-md bg-[#20232a] border border-[#2e333d] px-2 text-xs text-[#e4e7ee]"
              >
                <option value="editable">Vetor Editável</option>
                <option value="raster">Raster 300 DPI</option>
              </select>
            </div>
            <div>
              <span className="block text-[10px] font-mono uppercase text-[#8890a0] mb-1">PDF / AI DPI</span>
              <select
                value={importDpi}
                onChange={(e) => setImportDpi(Number(e.target.value) as PrintDpi)}
                className="w-full h-8 rounded-md bg-[#20232a] border border-[#2e333d] px-2 text-xs font-mono text-[#e4e7ee]"
              >
                <option value={300}>300 DPI (Gráfica)</option>
                <option value={150}>150 DPI (Rápido)</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-[#b6bcc8] cursor-pointer">
            <input
              type="checkbox"
              checked={resizePageToImport}
              onChange={(e) => setResizePageToImport(e.target.checked)}
              className="accent-[#f0c419]"
            />
            Ajustar página para o tamanho real (mm) ao importar
          </label>
        </div>

        {uploads.length > 0 && (
          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-semibold text-[#8890a0]">Processando</h4>
            {uploads.map((u) => (
              <div
                key={u.key}
                className={cn(
                  'rounded-lg border px-3 py-2 flex items-center gap-2.5',
                  u.failed ? 'border-red-500/40 bg-red-500/10' : 'border-[#2e333d] bg-[#20232a]',
                )}
              >
                {u.failed ? (
                  <AlertCircle size={15} className="text-red-400 shrink-0" />
                ) : (
                  <Loader2 size={15} className="text-[#f0c419] shrink-0 animate-spin" />
                )}
                <div className="min-w-0 flex-1">
                  <span className="text-xs truncate block text-[#e4e7ee]">{u.name}</span>
                  {!u.failed && (
                    <div className="mt-1 h-1 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#f0c419] transition-all"
                        style={{ width: `${Math.round(Math.max(0.08, u.ratio) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {items === null ? (
          <div className="py-6 flex flex-col items-center text-[#8890a0]">
            <Loader2 size={20} className="animate-spin text-[#f0c419]" />
            <p className="text-xs mt-2">Carregando biblioteca…</p>
          </div>
        ) : items.length > 0 ? (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold text-[#8890a0]">Imagens do Estúdio</h4>
              {quota && (
                <span className="text-[10px] font-mono text-[#8890a0] tabular-nums">
                  {formatBytes(quota.used)} / {formatBytes(quota.total)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {items.map((item) => (
                <div key={item.id} className="group relative">
                  {renaming?.id === item.id ? (
                    <input
                      autoFocus
                      value={renaming.value}
                      onChange={(e) => setRenaming({ id: item.id, value: e.target.value })}
                      onBlur={() => void commitRename()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commitRename()
                        if (e.key === 'Escape') setRenaming(null)
                      }}
                      className="w-full rounded-lg border border-[#f0c419] bg-[#14161a] px-2 py-1 text-xs text-[#e4e7ee] outline-none"
                      aria-label="Renomear"
                    />
                  ) : (
                    <button
                      onClick={() => void insertItem(item)}
                      className={cn(
                        'w-full rounded-lg overflow-hidden border transition-all aspect-square bg-[#14161a]',
                        hasImageSelected
                          ? 'border-[#68a8e8]/60 hover:border-[#68a8e8]'
                          : 'border-[#2e333d] hover:border-[#f0c419]',
                      )}
                      title={item.name ?? undefined}
                    >
                      <img src={`/api/media/${item.id}`} alt={item.name ?? 'Imagem'} className="w-full h-full object-cover" loading="lazy" />
                    </button>
                  )}
                  <div className="absolute top-1 right-1 hidden group-hover:flex flex-col gap-1">
                    <button
                      onClick={() => setRenaming({ id: item.id, value: item.name ?? '' })}
                      className="h-6 w-6 rounded bg-black/70 text-white flex items-center justify-center hover:bg-black"
                      title="Renomear"
                    >
                      <Pencil size={11} />
                    </button>
                    <button
                      onClick={() => void removeItem(item)}
                      className="h-6 w-6 rounded bg-black/70 text-white flex items-center justify-center hover:bg-red-600"
                      title="Remover"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <button
                    onClick={() => void setAsBackground(item)}
                    className="absolute bottom-1 left-1 h-6 w-6 rounded bg-black/70 text-white hidden group-hover:flex items-center justify-center hover:bg-black"
                    title="Definir como fundo"
                  >
                    <Wallpaper size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="py-6 flex flex-col items-center text-[#8890a0]">
            <ImageIcon size={24} strokeWidth={1.4} />
            <p className="text-xs mt-2 text-center">Nenhuma imagem salva na biblioteca ainda.</p>
          </div>
        )}
      </div>
    </PanelShell>
  )
}
