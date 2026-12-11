// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Download,
  FileCode2,
  FileImage,
  FileJson,
  FileType2,
  HardDriveUpload,
  Loader2,
  Printer,
} from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import { captureStage, canvasBridge } from './canvas/canvas-bridge'
import { exportDesignToSVGs, downloadSVG, inlineMediaImages } from '@/lib/svg-export'
import {
  buildDesignBackupBlob,
  fetchDriveStatus,
  uploadBlobToDrive,
} from '@/lib/drive/browser-upload'
import { computePrintImposition } from '@/lib/imposition'
import {
  DEFAULT_PRINT_MARKS,
  exportAdvancedImposedPdf,
  exportPrintReadyPdf,
  type PdfColorProfile,
  type PrintMarkOptions,
} from '@/lib/studio/advanced-pdf'
import { stampBlobDpi } from '@/lib/studio/raster-dpi'
import {
  QUALITY_PRESETS,
  estimateRasterBytes,
  formatEstimate,
  formatSupports,
  presetFor,
} from '@/lib/export-options'
import { toast } from '@/hooks/use-toast'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

type Format = 'pdf-imposed' | 'pdf' | 'svg' | 'png' | 'jpg' | 'webp' | 'json'

const FORMATS: {
  id: Format
  name: string
  hint: string
  icon: typeof Printer
}[] = [
  { id: 'pdf-imposed', name: 'PDF Imposto', hint: 'Folha montada + marcas de corte', icon: Printer },
  { id: 'pdf', name: 'PDF Impressão', hint: 'PDF/X-1a CMYK ou PDF/X-4', icon: FileType2 },
  { id: 'svg', name: 'SVG Vetorial', hint: 'Vetor editável sem perda', icon: FileCode2 },
  { id: 'png', name: 'PNG Alta Res.', hint: 'Com metadados reais de DPI', icon: FileImage },
  { id: 'jpg', name: 'JPG Gráfica', hint: 'Imagem compacta com DPI', icon: FileImage },
  { id: 'webp', name: 'WebP', hint: 'Web leve e rápida', icon: FileImage },
  { id: 'json', name: 'Backup (.designprod.json)', hint: 'Projeto editável completo', icon: FileJson },
]

const PROFILE_OPTIONS: { id: PdfColorProfile; label: string; desc: string }[] = [
  { id: 'pdf-x1a', label: 'PDF/X-1a:2001 CMYK', desc: 'Offset/gráfica · %PDF-1.3 DeviceCMYK + preto K puro' },
  { id: 'pdf-x4', label: 'PDF/X-4:2010', desc: 'Fluxo gráfico moderno com transparências' },
  { id: 'standard-rgb', label: 'PDF RGB Padrão', desc: 'Provas digitais e impressão rápida' },
]

const RASTER_DPI_OPTIONS = [72, 150, 300, 600] as const

function slugify(s: string): string {
  return (s || 'ibd-folha-designprod')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_ ]/g, '')
    .replace(/\s+/g, '-') || 'ibd-folha-designprod'
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',')
  const mime = header?.match(/:(.*?);/)?.[1] || 'application/octet-stream'
  const binary = atob(b64 ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ExportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const pages = useEditorStore((s) => s.pages)
  const currentPage = useEditorStore((s) => s.currentPage)
  const setCurrentPage = useEditorStore((s) => s.setCurrentPage)
  const designName = useEditorStore((s) => s.designName)
  const printSpec = useEditorStore((s) => s.printSpec)

  const [fmt, setFmt] = useState<Format>(printSpec.enabled ? 'pdf-imposed' : 'pdf')
  const [scope, setScope] = useState<'all' | 'current'>('all')
  const [colorProfile, setColorProfile] = useState<PdfColorProfile>('pdf-x1a')
  const [marks, setMarks] = useState<PrintMarkOptions>({
    cropMarks: printSpec.cropMarks ?? DEFAULT_PRINT_MARKS.cropMarks,
    bleedMarks: DEFAULT_PRINT_MARKS.bleedMarks,
    registrationMarks: printSpec.regMarks ?? DEFAULT_PRINT_MARKS.registrationMarks,
    colorBars: true,
    pageInfo: true,
  })
  const [qualityId, setQualityId] = useState<'low' | 'medium' | 'high'>('high')
  const [rasterDpi, setRasterDpi] = useState<number>(300)

  const [busy, setBusy] = useState(false)
  const [savingDrive, setSavingDrive] = useState(false)
  const [driveConfigured, setDriveConfigured] = useState(false)
  const [progress, setProgress] = useState(0)
  const [stageText, setStageText] = useState('')

  useEffect(() => {
    if (!open) return
    setFmt(printSpec.enabled ? 'pdf-imposed' : 'pdf')
    setMarks((prev) => ({
      ...prev,
      cropMarks: printSpec.cropMarks,
      registrationMarks: printSpec.regMarks,
    }))
    let alive = true
    void fetchDriveStatus().then((st) => {
      if (alive) setDriveConfigured(st.configured)
    })
    return () => {
      alive = false
    }
  }, [open, printSpec.enabled, printSpec.cropMarks, printSpec.regMarks])

  const isPdf = fmt === 'pdf' || fmt === 'pdf-imposed'
  const isRaster = fmt === 'png' || fmt === 'jpg' || fmt === 'webp'
  const supports = formatSupports(fmt === 'pdf-imposed' ? 'pdf' : fmt === 'json' ? 'svg' : fmt)
  const designW = canvasBridge.pageWidth || 1080
  const designH = canvasBridge.pageHeight || 1080
  const baseDpi = printSpec.enabled ? printSpec.dpi : 72
  const pixelScale = Math.min(4, Math.max(0.5, rasterDpi / baseDpi))
  const encoderQuality = presetFor(fmt, qualityId)

  const pagesToExport = scope === 'current' || pages.length === 1 ? [pages[currentPage] ?? pages[0]] : pages
  const baseName = slugify(designName)

  const estimatedBytes = isRaster
    ? estimateRasterBytes({
        format: fmt,
        width: Math.round(designW * pixelScale),
        height: Math.round(designH * pixelScale),
        quality: encoderQuality,
      })
    : null

  const toggleMark = (key: keyof PrintMarkOptions) => {
    setMarks((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const runExport = async (target: 'download' | 'drive') => {
    const isDrive = target === 'drive'
    if (isDrive) setSavingDrive(true)
    else setBusy(true)
    setProgress(5)
    setStageText('Preparando páginas…')

    try {
      if (fmt === 'json') {
        const blob = buildDesignBackupBlob({
          name: designName,
          width: designW,
          height: designH,
          pages,
          printSpec,
        })
        const filename = `${baseName}.designprod.json`
        if (isDrive) {
          const uploaded = await uploadBlobToDrive({ blob, filename, category: 'backup' })
          toast({ title: 'Backup salvo no Google Drive', description: uploaded.name })
        } else {
          triggerDownload(blob, filename)
          toast({ title: 'Backup editável exportado', description: filename })
        }
        onOpenChange(false)
        return
      }

      const inlined = await inlineMediaImages(pagesToExport)
      setProgress(25)

      if (fmt === 'pdf-imposed') {
        const imposition = computePrintImposition(printSpec)
        if (imposition.count <= 0) {
          throw new Error(imposition.errors[0] || 'A peça atual não cabe na folha de imposição.')
        }
        const result = await exportAdvancedImposedPdf({
          designWidth: designW,
          designHeight: designH,
          pages: inlined,
          spec: printSpec,
          imposition,
          pixelScale: 2,
          title: designName,
          colorProfile,
          marks,
          onProgress: (ratio, label) => {
            setProgress(25 + Math.round(ratio * 70))
            setStageText(label)
          },
        })
        const filename = `${baseName}-imposto-${imposition.count}up-${colorProfile}.pdf`
        if (isDrive) {
          const uploaded = await uploadBlobToDrive({
            blob: result.blob,
            filename,
            category: 'imposed-pdf',
          })
          toast({ title: 'PDF Imposto enviado ao Google Drive', description: uploaded.name })
        } else {
          triggerDownload(result.blob, filename)
          toast({
            title: `PDF Imposto gerado (${imposition.count} up)`,
            description: `${result.pages} folha(s) · ${(result.bytes / 1024).toFixed(1)} KB`,
          })
        }
        onOpenChange(false)
        return
      }

      if (fmt === 'pdf') {
        const result = await exportPrintReadyPdf({
          designWidth: designW,
          designHeight: designH,
          pages: inlined,
          spec: printSpec,
          pixelScale: 2,
          title: designName,
          colorProfile,
          marks,
          onProgress: (ratio, label) => {
            setProgress(25 + Math.round(ratio * 70))
            setStageText(label)
          },
        })
        const filename = `${baseName}-${colorProfile}.pdf`
        if (isDrive) {
          const uploaded = await uploadBlobToDrive({
            blob: result.blob,
            filename,
            category: 'export',
          })
          toast({ title: 'PDF de impressão salvo no Drive', description: uploaded.name })
        } else {
          triggerDownload(result.blob, filename)
          toast({
            title: `PDF ${colorProfile.toUpperCase()} exportado`,
            description: `${result.pages} página(s) · ${(result.bytes / 1024).toFixed(1)} KB`,
          })
        }
        onOpenChange(false)
        return
      }

      if (fmt === 'svg') {
        setStageText('Gerando vetores SVG…')
        const svgs = exportDesignToSVGs(inlined, designW, designH)
        let lastDriveName = ''
        for (let i = 0; i < svgs.length; i += 1) {
          const suffix = svgs.length > 1 ? `-p${i + 1}` : ''
          const filename = `${baseName}${suffix}.svg`
          if (isDrive) {
            const uploaded = await uploadBlobToDrive({
              blob: new Blob([svgs[i]], { type: 'image/svg+xml' }),
              filename,
              category: 'export',
            })
            lastDriveName = uploaded.name
          } else {
            downloadSVG(svgs[i], filename)
          }
        }
        toast({
          title: isDrive ? 'SVG enviado ao Google Drive' : `${svgs.length} SVG(s) exportado(s)`,
          description: isDrive ? lastDriveName : `${baseName}.svg`,
        })
        onOpenChange(false)
        return
      }

      // Raster: png | jpg | webp
      setStageText(`Renderizando ${fmt.toUpperCase()} (${rasterDpi} DPI)…`)
      const mime = fmt === 'jpg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png'
      let lastDriveName = ''
      const indices = scope === 'current' || pages.length === 1 ? [currentPage] : pages.map((_, i) => i)
      const savedPage = useEditorStore.getState().currentPage
      for (let i = 0; i < indices.length; i += 1) {
        const idx = indices[i]
        if (idx !== useEditorStore.getState().currentPage) {
          setCurrentPage(idx)
          await new Promise((r) => setTimeout(r, 220))
        }
        const suffix = indices.length > 1 ? `-p${idx + 1}` : ''
        const filename = `${baseName}${suffix}.${fmt}`
        const url = await captureStage({
          pixelScale,
          mimeType: mime,
          quality: supports.quality ? encoderQuality : undefined,
        })
        if (!url) throw new Error('Falha ao capturar o canvas para exportação.')
        let blob = dataUrlToBlob(url)
        if (fmt === 'png' || fmt === 'jpg') {
          blob = await stampBlobDpi(blob, fmt, rasterDpi)
        }
        if (isDrive) {
          const uploaded = await uploadBlobToDrive({
            blob,
            filename,
            category: 'export',
          })
          lastDriveName = uploaded.name
        } else {
          triggerDownload(blob, filename)
        }
        setProgress(35 + Math.round(((i + 1) / indices.length) * 60))
      }
      if (savedPage !== useEditorStore.getState().currentPage) setCurrentPage(savedPage)

      toast({
        title: isDrive ? 'Arquivo enviado ao Drive' : `${fmt.toUpperCase()} exportado (${rasterDpi} DPI)`,
        description: isDrive ? lastDriveName : `${pagesToExport.length} página(s)`,
      })
      onOpenChange(false)
    } catch (err) {
      toast({
        title: isDrive ? 'Erro ao enviar para o Drive' : 'Erro na exportação',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
      setSavingDrive(false)
      setProgress(0)
      setStageText('')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#181a1f] border border-[#2e333d] text-[#f3f5f8] max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto cv-scroll-dark">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#f3f5f8]">
            <Printer size={18} className="text-[#f0c419]" />
            Exportar Arte &amp; Pré-Impressão
          </DialogTitle>
          <DialogDescription className="text-white/55">
            PDF/X CMYK com marcas técnicas, SVG vetorial editável, raster com DPI real ou backup editável.
          </DialogDescription>
        </DialogHeader>

        {/* Format cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {FORMATS.map((f) => {
            const Icon = f.icon
            const active = fmt === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFmt(f.id)}
                className={cn(
                  'rounded-xl border p-2.5 text-left transition-colors flex flex-col gap-1',
                  active
                    ? 'border-[#f0c419] bg-[#f0c419]/10 text-white'
                    : 'border-[#2e333d] bg-[#20232a] text-white/75 hover:border-white/25',
                )}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                  <Icon size={14} className={active ? 'text-[#f0c419]' : 'text-[#68a8e8]'} />
                  <span className="truncate">{f.name}</span>
                </div>
                <span className="text-[10px] text-white/45 leading-tight">{f.hint}</span>
              </button>
            )
          })}
        </div>

        {/* Scope */}
        {pages.length > 1 && fmt !== 'json' && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#14161a] border border-[#2e333d] px-3 py-2">
            <span className="text-xs font-mono text-white/60">Páginas</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as 'all' | 'current')}
              className="w-56 h-8 rounded-md bg-[#20232a] border border-[#2e333d] px-2 text-xs text-white outline-none focus:border-[#f0c419]"
              aria-label="Páginas para exportar"
            >
              <option value="all">Todas as páginas ({pages.length})</option>
              <option value="current">Somente página atual ({currentPage + 1})</option>
            </select>
          </div>
        )}

        {/* PDF Options */}
        {isPdf && (
          <div className="rounded-xl bg-[#14161a] border border-[#2e333d] p-3.5 space-y-3">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-white/50 mb-1.5">
                Perfil de Cor &amp; Padrão PDF
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {PROFILE_OPTIONS.map((p) => {
                  const active = colorProfile === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setColorProfile(p.id)}
                      className={cn(
                        'rounded-lg border p-2 text-left transition-colors',
                        active
                          ? 'border-[#f0c419] bg-[#f0c419]/15 text-white'
                          : 'border-[#2e333d] bg-[#20232a] text-white/70 hover:text-white',
                      )}
                    >
                      <div className="text-[11.5px] font-semibold flex items-center justify-between">
                        {p.label}
                        {active && <CheckCircle2 size={12} className="text-[#f0c419]" />}
                      </div>
                      <div className="text-[10px] text-white/45 leading-snug mt-0.5">{p.desc}</div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-white/50 mb-1.5">
                Marcas de Pré-Impressão
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {(
                  [
                    ['cropMarks', 'Marcas de corte'],
                    ['bleedMarks', 'Marcas de sangria'],
                    ['registrationMarks', 'Marcas de registro'],
                    ['colorBars', 'Barras CMYK'],
                    ['pageInfo', 'Slug técnico'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-1.5 text-white/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={marks[key]}
                      onChange={() => toggleMark(key)}
                      className="accent-[#f0c419]"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Raster Options */}
        {isRaster && (
          <div className="rounded-xl bg-[#14161a] border border-[#2e333d] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-mono text-white/60">Qualidade &amp; Escala</span>
              <div className="flex gap-1.5">
                {QUALITY_PRESETS.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQualityId(q.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors',
                      qualityId === q.id
                        ? 'border-[#f0c419] bg-[#f0c419]/15 text-[#f0c419]'
                        : 'border-[#2e333d] bg-[#20232a] text-white/65 hover:text-white',
                    )}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {isRaster && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-white/60">Resolução (DPI)</span>
                <div className="flex gap-1.5">
                  {RASTER_DPI_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setRasterDpi(d)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold transition-colors',
                        rasterDpi === d
                          ? 'border-[#68a8e8] bg-[#68a8e8]/15 text-[#68a8e8]'
                          : 'border-[#2e333d] bg-[#20232a] text-white/65 hover:text-white',
                      )}
                    >
                      {d} DPI
                    </button>
                  ))}
                </div>
              </div>
            )}

            {estimatedBytes && (
              <div className="text-[11px] font-mono text-white/45">
                Tamanho estimado por página: ~{formatEstimate(estimatedBytes)} ·{' '}
                {Math.round(designW * pixelScale)}×{Math.round(designH * pixelScale)} px
              </div>
            )}
          </div>
        )}

        {(busy || savingDrive) && (
          <div className="space-y-1.5">
            <Progress value={progress} className="h-2 bg-[#20232a]" />
            <div className="text-[11px] font-mono text-white/60 flex items-center justify-between">
              <span>{stageText || 'Processando…'}</span>
              <span>{progress}%</span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy || savingDrive}
            className="h-10 rounded-xl border-[#2e333d] bg-[#20232a] text-white/80 hover:bg-[#282c35]"
          >
            Fechar
          </Button>
          {driveConfigured && (
            <Button
              type="button"
              variant="outline"
              disabled={busy || savingDrive}
              onClick={() => void runExport('drive')}
              className="h-10 px-4 rounded-xl border-[#2e333d] bg-[#20232a] hover:border-[#68a8e8] text-[#e4e7ee] gap-1.5"
            >
              {savingDrive ? (
                <Loader2 size={14} className="animate-spin text-[#68a8e8]" />
              ) : (
                <HardDriveUpload size={14} className="text-[#68a8e8]" />
              )}
              Salvar no Drive
            </Button>
          )}
          <Button
            type="button"
            disabled={busy || savingDrive}
            onClick={() => void runExport('download')}
            className="h-10 px-5 rounded-xl bg-[#f0c419] hover:bg-[#f0c419]/90 text-[#14161a] font-bold gap-1.5"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            Exportar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
