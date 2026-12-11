// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { useEffect, useState } from 'react'
import { ArrowLeftRight, Maximize2, Monitor, Printer } from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import { pxToMm, type PrintDpi } from '@/lib/imposition/units'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

interface PrintPreset {
  id: string
  name: string
  widthMm: number
  heightMm: number
  bleedMm: number
}

const PRINT_PRESETS: PrintPreset[] = [
  { id: 'card', name: 'Cartão de Visita', widthMm: 90, heightMm: 50, bleedMm: 3 },
  { id: 'a6', name: 'Panfleto A6', widthMm: 105, heightMm: 148, bleedMm: 3 },
  { id: 'a5', name: 'Folheto A5', widthMm: 148, heightMm: 210, bleedMm: 3 },
  { id: 'a4', name: 'Folder A4', widthMm: 210, heightMm: 297, bleedMm: 3 },
  { id: 'a3', name: 'Cartaz A3', widthMm: 297, heightMm: 420, bleedMm: 3 },
  { id: 'tag', name: 'Tag 50×90', widthMm: 50, heightMm: 90, bleedMm: 3 },
  { id: 'sticker', name: 'Adesivo 50×50', widthMm: 50, heightMm: 50, bleedMm: 2 },
  { id: 'banner', name: 'Banner 600×900', widthMm: 600, heightMm: 900, bleedMm: 5 },
]

const DIGITAL_PRESETS = [
  { id: 'fhd', name: 'Full HD (16:9)', widthPx: 1920, heightPx: 1080 },
  { id: 'sq', name: 'Quadrado 1:1', widthPx: 1080, heightPx: 1080 },
  { id: 'a4px', name: 'Tela 1240×1754', widthPx: 1240, heightPx: 1754 },
]

/** IBD Folha — Page dimension dialog for print (mm + bleed + DPI) and digital (px). */
export function ResizeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const printSpec = useEditorStore((s) => s.printSpec)
  const enablePrintMode = useEditorStore((s) => s.enablePrintMode)
  const disablePrintMode = useEditorStore((s) => s.disablePrintMode)
  const resizeDesign = useEditorStore((s) => s.resizeDesign)

  const [mode, setMode] = useState<'print' | 'digital'>(printSpec.enabled ? 'print' : 'digital')
  const [wMm, setWMm] = useState('210')
  const [hMm, setHMm] = useState('297')
  const [bleedMm, setBleedMm] = useState('3')
  const [dpi, setDpi] = useState<PrintDpi>(300)
  const [wPx, setWPx] = useState(String(width))
  const [hPx, setHPx] = useState(String(height))

  useEffect(() => {
    if (!open) return
    setMode(printSpec.enabled ? 'print' : 'digital')
    const baseW = printSpec.enabled ? printSpec.trimWidthMm : Math.round(pxToMm(width, printSpec.dpi))
    const baseH = printSpec.enabled ? printSpec.trimHeightMm : Math.round(pxToMm(height, printSpec.dpi))
    setWMm(String(Number(baseW.toFixed(1))))
    setHMm(String(Number(baseH.toFixed(1))))
    setBleedMm(String(printSpec.bleedMm ?? 3))
    setDpi(printSpec.dpi === 150 ? 150 : 300)
    setWPx(String(width))
    setHPx(String(height))
  }, [open, printSpec, width, height])

  const swapDimensions = () => {
    if (mode === 'print') {
      setWMm(hMm)
      setHMm(wMm)
    } else {
      setWPx(hPx)
      setHPx(wPx)
    }
  }

  const apply = () => {
    if (mode === 'print') {
      const w = Math.max(5, Math.min(3000, Number(wMm) || 0))
      const h = Math.max(5, Math.min(3000, Number(hMm) || 0))
      const b = Math.max(0, Math.min(30, Number(bleedMm) || 0))
      if (!w || !h) return
      enablePrintMode(w, h, b, dpi)
      toast({
        title: `Formato gráfico ${w}×${h} mm`,
        description: `Sangria ${b} mm aplicada a ${dpi} DPI.`,
      })
      onOpenChange(false)
      return
    }

    const w = Math.max(50, Math.min(8000, Math.round(Number(wPx) || 0)))
    const h = Math.max(50, Math.min(8000, Math.round(Number(hPx) || 0)))
    if (!w || !h) return
    resizeDesign(w, h)
    disablePrintMode()
    toast({
      title: `Página digital ${w}×${h} px`,
      description: 'Elementos ajustados ao novo formato em pixels.',
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#181a1f] border border-[#2e333d] text-[#f3f5f8] max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#f3f5f8]">
            <Maximize2 size={18} className="text-[#f0c419]" />
            Tamanho da Página (mm / px)
          </DialogTitle>
          <DialogDescription className="text-white/55">
            Defina o corte final com sangria em milímetros ou dimensões digitais em pixels.
          </DialogDescription>
        </DialogHeader>

        {/* mode switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#14161a] border border-[#2e333d]">
          <button
            type="button"
            onClick={() => setMode('print')}
            className={cn(
              'h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors',
              mode === 'print'
                ? 'bg-[#f0c419] text-[#14161a]'
                : 'text-white/65 hover:text-white hover:bg-[#20232a]',
            )}
          >
            <Printer size={14} /> Impressão (mm)
          </button>
          <button
            type="button"
            onClick={() => setMode('digital')}
            className={cn(
              'h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors',
              mode === 'digital'
                ? 'bg-[#68a8e8] text-[#14161a]'
                : 'text-white/65 hover:text-white hover:bg-[#20232a]',
            )}
          >
            <Monitor size={14} /> Digital (px)
          </button>
        </div>

        {mode === 'print' ? (
          <div className="space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-white/45 mb-2">
                Formatos gráficos (corte final em mm)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PRINT_PRESETS.map((p) => {
                  const active = Number(wMm) === p.widthMm && Number(hMm) === p.heightMm
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setWMm(String(p.widthMm))
                        setHMm(String(p.heightMm))
                        setBleedMm(String(p.bleedMm))
                      }}
                      className={cn(
                        'px-3 py-2 rounded-xl border text-left transition-colors',
                        active
                          ? 'border-[#f0c419] bg-[#f0c419]/10 text-white'
                          : 'border-[#2e333d] bg-[#20232a] text-white/80 hover:border-white/25',
                      )}
                    >
                      <div className="text-[12px] font-semibold truncate">{p.name}</div>
                      <div className="text-[11px] font-mono text-white/50">
                        {p.widthMm}×{p.heightMm} mm · sangria {p.bleedMm} mm
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-xl bg-[#14161a] border border-[#2e333d] p-3 space-y-3">
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-mono text-white/50">Largura (mm)</span>
                  <Input
                    type="number"
                    min={5}
                    max={3000}
                    step="0.5"
                    value={wMm}
                    onChange={(e) => setWMm(e.target.value)}
                    className="bg-[#20232a] border-[#2e333d] text-white h-9 font-mono [color-scheme:dark]"
                  />
                </label>
                <button
                  type="button"
                  onClick={swapDimensions}
                  className="h-9 w-9 rounded-lg border border-[#2e333d] bg-[#20232a] hover:bg-[#282c35] flex items-center justify-center text-white/70"
                  title="Inverter orientação"
                  aria-label="Inverter largura e altura"
                >
                  <ArrowLeftRight size={14} />
                </button>
                <label className="space-y-1">
                  <span className="text-[11px] font-mono text-white/50">Altura (mm)</span>
                  <Input
                    type="number"
                    min={5}
                    max={3000}
                    step="0.5"
                    value={hMm}
                    onChange={(e) => setHMm(e.target.value)}
                    className="bg-[#20232a] border-[#2e333d] text-white h-9 font-mono [color-scheme:dark]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-mono text-white/50">Sangria (mm)</span>
                  <Input
                    type="number"
                    min={0}
                    max={30}
                    step="0.5"
                    value={bleedMm}
                    onChange={(e) => setBleedMm(e.target.value)}
                    className="bg-[#20232a] border-[#2e333d] text-white h-9 font-mono [color-scheme:dark]"
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-[11px] font-mono text-white/50 block">Resolução base</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([150, 300] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDpi(d)}
                        className={cn(
                          'h-9 rounded-lg border text-[12px] font-mono font-semibold transition-colors',
                          dpi === d
                            ? 'border-[#f0c419] bg-[#f0c419]/15 text-[#f0c419]'
                            : 'border-[#2e333d] bg-[#20232a] text-white/65 hover:text-white',
                        )}
                      >
                        {d} DPI
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1.5">
              {DIGITAL_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setWPx(String(p.widthPx))
                    setHPx(String(p.heightPx))
                  }}
                  className="px-2.5 py-2 rounded-xl border border-[#2e333d] bg-[#20232a] hover:border-[#68a8e8]/60 text-left transition-colors"
                >
                  <div className="text-[11px] font-semibold text-white truncate">{p.name}</div>
                  <div className="text-[10px] font-mono text-white/45">
                    {p.widthPx}×{p.heightPx} px
                  </div>
                </button>
              ))}
            </div>

            <div className="rounded-xl bg-[#14161a] border border-[#2e333d] p-3 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-white/50">Largura (px)</span>
                <Input
                  type="number"
                  min={50}
                  max={8000}
                  value={wPx}
                  onChange={(e) => setWPx(e.target.value)}
                  className="bg-[#20232a] border-[#2e333d] text-white h-9 font-mono [color-scheme:dark]"
                />
              </label>
              <button
                type="button"
                onClick={swapDimensions}
                className="h-9 w-9 rounded-lg border border-[#2e333d] bg-[#20232a] hover:bg-[#282c35] flex items-center justify-center text-white/70"
                title="Inverter orientação"
                aria-label="Inverter largura e altura"
              >
                <ArrowLeftRight size={14} />
              </button>
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-white/50">Altura (px)</span>
                <Input
                  type="number"
                  min={50}
                  max={8000}
                  value={hPx}
                  onChange={(e) => setHPx(e.target.value)}
                  className="bg-[#20232a] border-[#2e333d] text-white h-9 font-mono [color-scheme:dark]"
                />
              </label>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-10 rounded-xl border-[#2e333d] bg-[#20232a] text-white/80 hover:bg-[#282c35]"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={apply}
            className="h-10 px-5 rounded-xl bg-[#f0c419] hover:bg-[#f0c419]/90 text-[#14161a] font-semibold"
          >
            Aplicar Formato
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
