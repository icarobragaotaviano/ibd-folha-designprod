'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, HardDriveUpload, Loader2, Printer, Ruler, ShieldCheck, Sparkles, XCircle } from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import {
  checkCanvasImagesDpi,
  computePrintImposition,
  getPaperPresets,
  getPiecePresets,
  suggestSheetsForSpec,
  type PrintDpi,
  type PrintOrientation,
} from '@/lib/imposition'
import { downloadImposedPdf } from '@/lib/imposition/imposed-pdf'
import { exportAdvancedImposedPdf, type PdfColorProfile } from '@/lib/studio/advanced-pdf'
import { fetchDriveStatus, uploadBlobToDrive } from '@/lib/drive/browser-upload'
import { collectPluginElements, primePluginRenders } from '@/lib/plugins/renderer-cache'
import { inlineMediaImages } from '@/lib/svg-export'
import { canvasBridge } from '../canvas/canvas-bridge'
import { toast } from '@/hooks/use-toast'
import { PanelShell } from './panel-shell'
import { cn } from '@/lib/utils'

const QUICK_PRINT_PRESETS = [
  { id: 'cartao', label: 'Cartão 90×50', pw: 90, ph: 50, bleed: 3 },
  { id: 'a6', label: 'Panfleto A6', pw: 105, ph: 148, bleed: 3 },
  { id: 'a5', label: 'Folheto A5', pw: 148, ph: 210, bleed: 3 },
  { id: 'a4', label: 'Folder A4', pw: 210, ph: 297, bleed: 3 },
  { id: 'a3', label: 'Cartaz A3', pw: 297, ph: 420, bleed: 5 },
  { id: 'tag', label: 'Tag 50×90', pw: 50, ph: 90, bleed: 2 },
] as const

export function PrintImpositionPanel() {
  const printSpec = useEditorStore((s) => s.printSpec)
  const setPrintSpec = useEditorStore((s) => s.setPrintSpec)
  const setPanel = useEditorStore((s) => s.setPanel)
  const enablePrintMode = useEditorStore((s) => s.enablePrintMode)
  const disablePrintMode = useEditorStore((s) => s.disablePrintMode)
  const designName = useEditorStore((s) => s.designName)
  const pages = useEditorStore((s) => s.pages)

  const [exporting, setExporting] = useState(false)
  const [savingDrive, setSavingDrive] = useState(false)
  const [driveConfigured, setDriveConfigured] = useState(false)
  const [colorProfile, setColorProfile] = useState<PdfColorProfile>('pdf-x1a')
  const [colorBars, setColorBars] = useState(true)

  useEffect(() => {
    let live = true
    void fetchDriveStatus().then((s) => {
      if (live) setDriveConfigured(s.configured)
    })
    return () => {
      live = false
    }
  }, [])

  const paperPresets = useMemo(() => getPaperPresets(), [])
  const piecePresets = useMemo(() => getPiecePresets().slice(0, 18), [])

  const imposition = useMemo(() => computePrintImposition(printSpec), [printSpec])
  const suggestions = useMemo(
    () => suggestSheetsForSpec(printSpec).suggestions.slice(0, 5),
    [printSpec],
  )
  const imageFindings = useMemo(
    () => checkCanvasImagesDpi(pages, printSpec),
    [pages, printSpec],
  )

  const applyCanvasFormat = () => {
    enablePrintMode(
      printSpec.trimWidthMm,
      printSpec.trimHeightMm,
      printSpec.bleedMm,
      printSpec.dpi,
    )
    toast({
      title: `Modo Impresso ativo (${printSpec.trimWidthMm}×${printSpec.trimHeightMm} mm)`,
      description: `Canvas ajustado com sangria de ${printSpec.bleedMm} mm a ${printSpec.dpi} DPI.`,
    })
  }

  const generateImposedResult = async () => {
    await primePluginRenders(collectPluginElements(pages), 'export')
    const inlined = await inlineMediaImages(pages)
    const result = await exportAdvancedImposedPdf({
      designWidth: canvasBridge.pageWidth || 1080,
      designHeight: canvasBridge.pageHeight || 1080,
      pages: inlined,
      spec: printSpec,
      imposition,
      pixelScale: 2,
      title: designName,
      colorProfile,
      marks: {
        cropMarks: printSpec.cropMarks,
        registrationMarks: printSpec.regMarks,
        colorBars,
        pageInfo: true,
      },
    })
    const base =
      (designName || 'folha-designprod')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_ ]/g, '')
        .replace(/\s+/g, '-') || 'folha-designprod'
    return { result, filename: `${base}-imposto-${imposition.count}up-${colorProfile}.pdf` }
  }

  const handleExportImposed = async () => {
    if (imposition.count <= 0) {
      toast({
        title: 'Imposição inválida',
        description: imposition.errors[0] || 'A peça não cabe na folha selecionada.',
        variant: 'destructive',
      })
      return
    }
    setExporting(true)
    try {
      const { result, filename } = await generateImposedResult()
      downloadImposedPdf(
        {
          blob: result.blob,
          sheets: result.pages,
          itemsPerSheet: result.itemsPerSheet,
          bytes: result.bytes,
        },
        filename,
      )
      toast({
        title: `PDF Imposto gerado (${imposition.count} up · ${colorProfile.toUpperCase()})`,
        description: `${result.pages} folha(s) ${printSpec.sw}×${printSpec.sh} mm · ${(result.bytes / 1024).toFixed(1)} KB`,
      })
    } catch (err) {
      toast({
        title: 'Falha ao exportar PDF Imposto',
        description: err instanceof Error ? err.message : 'Erro inesperado.',
        variant: 'destructive',
      })
    } finally {
      setExporting(false)
    }
  }

  const handleSaveImposedToDrive = async () => {
    if (!driveConfigured || imposition.count <= 0) return
    setSavingDrive(true)
    try {
      const { result, filename } = await generateImposedResult()
      const uploaded = await uploadBlobToDrive({
        blob: result.blob,
        filename,
        category: 'imposed-pdf',
      })
      toast({
        title: 'PDF Imposto salvo no Google Drive',
        description: (
          <span>
            {uploaded.name} ·{' '}
            <a
              href={uploaded.webViewLink}
              target="_blank"
              rel="noreferrer"
              className="underline text-[#68a8e8]"
            >
              Abrir no Drive
            </a>
          </span>
        ),
      })
    } catch (err) {
      toast({
        title: 'Falha ao enviar para o Drive',
        description: err instanceof Error ? err.message : 'Erro inesperado.',
        variant: 'destructive',
      })
    } finally {
      setSavingDrive(false)
    }
  }

  const fieldCls =
    'w-full h-8 rounded-md bg-[#20232a] border border-[#2e333d] px-2 text-xs font-mono text-[#e4e7ee] outline-none focus:border-[#f0c419]'
  const labelCls = 'block text-[10px] font-mono uppercase tracking-wider text-[#8890a0] mb-1'

  return (
    <PanelShell
      title="Imposição & Pré-Impressão"
      subtitle="Arte em mm, sangria e folha imposta (IBD Folha)"
    >
      <div className="space-y-4">
        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#14161a] p-1 border border-[#2e333d]">
          <button
            type="button"
            onClick={disablePrintMode}
            className={cn(
              'h-8 rounded-md text-xs font-semibold transition-colors',
              !printSpec.enabled
                ? 'bg-[#282c35] text-[#e4e7ee] border border-[#3a404d]'
                : 'text-[#8890a0] hover:text-[#e4e7ee]',
            )}
          >
            Digital (px)
          </button>
          <button
            type="button"
            onClick={applyCanvasFormat}
            className={cn(
              'h-8 rounded-md text-xs font-bold transition-colors flex items-center justify-center gap-1.5',
              printSpec.enabled
                ? 'bg-[#f0c419] text-[#16181d]'
                : 'text-[#8890a0] hover:text-[#e4e7ee]',
            )}
          >
            <Ruler size={13} /> Impresso (mm)
          </button>
        </div>

        {/* Quick presets */}
        <div>
          <span className={labelCls}>Formatos rápidos de gráfica</span>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_PRINT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => enablePrintMode(p.pw, p.ph, p.bleed, printSpec.dpi)}
                className="rounded-md border border-[#2e333d] bg-[#20232a] px-2.5 py-1.5 text-left hover:border-[#f0c419]/70 hover:bg-[#282c35] transition-colors"
              >
                <div className="text-[11px] font-semibold text-[#e4e7ee] truncate">{p.label}</div>
                <div className="text-[10px] font-mono text-[#8890a0]">
                  {p.pw}×{p.ph} mm · {p.bleed}mm
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Piece dimensions in mm */}
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#e4e7ee]">Dimensão da Peça (mm)</span>
            <select
              aria-label="Selecionar formato ISO"
              className="h-6 rounded bg-[#20232a] border border-[#2e333d] px-1.5 text-[10px] font-mono text-[#b6bcc8] max-w-[130px]"
              value=""
              onChange={(e) => {
                const found = piecePresets.find((x) => x.id === e.target.value)
                if (found) enablePrintMode(found.pw, found.ph, printSpec.bleedMm, printSpec.dpi)
              }}
            >
              <option value="">Presets ISO…</option>
              {piecePresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls} htmlFor="imp-pw">Largura (mm)</label>
              <input
                id="imp-pw"
                type="number"
                min={5}
                max={3000}
                value={printSpec.trimWidthMm}
                onChange={(e) => setPrintSpec({ trimWidthMm: Math.max(5, Number(e.target.value) || 5) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-ph">Altura (mm)</label>
              <input
                id="imp-ph"
                type="number"
                min={5}
                max={3000}
                value={printSpec.trimHeightMm}
                onChange={(e) => setPrintSpec({ trimHeightMm: Math.max(5, Number(e.target.value) || 5) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-bleed">Sangria (mm)</label>
              <input
                id="imp-bleed"
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={printSpec.bleedMm}
                onChange={(e) => setPrintSpec({ bleedMm: Math.max(0, Number(e.target.value) || 0) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-dpi">Resolução</label>
              <select
                id="imp-dpi"
                value={printSpec.dpi}
                onChange={(e) => setPrintSpec({ dpi: Number(e.target.value) as PrintDpi })}
                className={fieldCls}
              >
                <option value={300}>300 DPI (Offset/Digital)</option>
                <option value={150}>150 DPI (Gr. Formato)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#b6bcc8] cursor-pointer">
              <input
                type="checkbox"
                checked={printSpec.showPrintGuides}
                onChange={(e) => setPrintSpec({ showPrintGuides: e.target.checked })}
                className="accent-[#f0c419]"
              />
              Guias de sangria/corte
            </label>
            <button
              type="button"
              onClick={applyCanvasFormat}
              className="h-7 px-2.5 rounded-md bg-[#282c35] border border-[#3a404d] hover:border-[#f0c419] text-[11px] font-bold text-[#f0c419] transition-colors"
            >
              Aplicar ao Canvas
            </button>
          </div>
        </div>

        {/* Sheet Suggestions */}
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#e4e7ee]">
            <Sparkles size={13} className="text-[#f0c419]" /> Sugestões de Folha (IBD Folha)
          </div>
          <div className="space-y-1.5">
            {suggestions.map((s) => {
              const active = printSpec.sheetId === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    setPrintSpec({
                      sheetId: s.id,
                      sw: s.sw,
                      sh: s.sh,
                      orientation: s.strategyOrientation,
                    })
                  }
                  className={cn(
                    'w-full rounded-md border px-2.5 py-2 text-left transition-colors',
                    active
                      ? 'border-[#f0c419] bg-[#282c35]'
                      : 'border-[#2e333d] bg-[#20232a] hover:border-[#3a404d]',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#e4e7ee] truncate">{s.name}</span>
                    <span className="font-mono text-[11px] font-bold text-[#f0c419] shrink-0">
                      {s.count} up
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-[#8890a0]">
                    <span>
                      {s.sw}×{s.sh} mm · {s.strategyTitle}
                    </span>
                    <span className="text-[#52b788]">{s.sheetUsagePct.toFixed(1)}%</span>
                  </div>
                  <div className="mt-1 h-1 w-full rounded-full bg-[#14161a] overflow-hidden">
                    <div
                      className="h-full bg-[#f0c419]"
                      style={{ width: `${Math.min(100, Math.max(4, s.sheetUsagePct))}%` }}
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Sheet & Machine Parameters */}
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2.5">
          <div className="text-xs font-bold text-[#e4e7ee]">Folha &amp; Parâmetros de Máquina</div>
          <div>
            <label className={labelCls} htmlFor="imp-sheet">Formato de Folha</label>
            <select
              id="imp-sheet"
              value={printSpec.sheetId}
              onChange={(e) => {
                const preset = paperPresets.find((p) => p.id === e.target.value)
                if (preset) {
                  setPrintSpec({ sheetId: preset.id, sw: preset.sw, sh: preset.sh })
                } else {
                  setPrintSpec({ sheetId: 'custom' })
                }
              }}
              className={fieldCls}
            >
              {paperPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
              <option value="custom">Personalizada ({printSpec.sw}×{printSpec.sh} mm)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls} htmlFor="imp-sw">Folha L (mm)</label>
              <input
                id="imp-sw"
                type="number"
                min={50}
                value={printSpec.sw}
                onChange={(e) => setPrintSpec({ sheetId: 'custom', sw: Math.max(50, Number(e.target.value) || 50) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-sh">Folha A (mm)</label>
              <input
                id="imp-sh"
                type="number"
                min={50}
                value={printSpec.sh}
                onChange={(e) => setPrintSpec({ sheetId: 'custom', sh: Math.max(50, Number(e.target.value) || 50) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-orient">Orientação</label>
              <select
                id="imp-orient"
                value={printSpec.orientation}
                onChange={(e) => setPrintSpec({ orientation: e.target.value as PrintOrientation })}
                className={fieldCls}
              >
                <option value="auto">Automática</option>
                <option value="portrait">Retrato (0°)</option>
                <option value="landscape">Paisagem (90°)</option>
                <option value="mixed">Corte Misto (0°+90°)</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-grip">Pinça (mm)</label>
              <input
                id="imp-grip"
                type="number"
                min={0}
                max={40}
                value={printSpec.grip}
                onChange={(e) => setPrintSpec({ grip: Math.max(0, Number(e.target.value) || 0) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-qty">Tiragem (un.)</label>
              <input
                id="imp-qty"
                type="number"
                min={1}
                value={printSpec.qty}
                onChange={(e) => setPrintSpec({ qty: Math.max(1, Number(e.target.value) || 1) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="imp-gsm">Gramatura (g/m²)</label>
              <input
                id="imp-gsm"
                type="number"
                min={50}
                max={600}
                value={printSpec.gsm}
                onChange={(e) => setPrintSpec({ gsm: Math.max(50, Number(e.target.value) || 150) })}
                className={fieldCls}
              />
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-3 pt-1 text-[11px] text-[#b6bcc8]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={printSpec.cropMarks}
                onChange={(e) => setPrintSpec({ cropMarks: e.target.checked })}
                className="accent-[#f0c419]"
              />
              Marcas de corte
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={printSpec.regMarks}
                onChange={(e) => setPrintSpec({ regMarks: e.target.checked })}
                className="accent-[#f0c419]"
              />
              Marcas de registro
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={colorBars}
                onChange={(e) => setColorBars(e.target.checked)}
                className="accent-[#f0c419]"
              />
              Barras CMYK
            </label>
          </div>
          <div className="pt-1">
            <label className={labelCls} htmlFor="imp-profile">Padrão de Cor PDF</label>
            <select
              id="imp-profile"
              value={colorProfile}
              onChange={(e) => setColorProfile(e.target.value as PdfColorProfile)}
              className={fieldCls}
            >
              <option value="pdf-x1a">PDF/X-1a:2001 (DeviceCMYK)</option>
              <option value="pdf-x4">PDF/X-4:2010</option>
              <option value="standard-rgb">PDF RGB Padrão</option>
            </select>
          </div>
        </div>

        {/* Live SVG Sheet Preview */}
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#e4e7ee]">Prévia da Folha Montada</span>
            <span className="font-mono text-[11px] text-[#f0c419] font-bold">
              {imposition.count} up · {imposition.usage.toFixed(1)}%
            </span>
          </div>

          <div className="rounded-md bg-[#181a1f] border border-[#2e333d] p-2 flex items-center justify-center">
            <svg
              viewBox={`0 0 ${printSpec.sw} ${printSpec.sh}`}
              className="w-full max-h-[190px]"
              role="img"
              aria-label={`Esquema de imposição ${printSpec.sw}x${printSpec.sh}mm`}
            >
              {/* sheet */}
              <rect
                x={0}
                y={0}
                width={printSpec.sw}
                height={printSpec.sh}
                fill="#20232a"
                stroke="#3a404d"
                strokeWidth={Math.max(1, printSpec.sw / 220)}
              />
              {/* grip strip */}
              {printSpec.grip > 0 && (
                <rect
                  x={0}
                  y={printSpec.sh - printSpec.grip}
                  width={printSpec.sw}
                  height={printSpec.grip}
                  fill="rgba(229,169,60,0.16)"
                />
              )}
              {/* printable area */}
              <rect
                x={imposition.area.x}
                y={imposition.area.y}
                width={imposition.area.w}
                height={imposition.area.h}
                fill="none"
                stroke="#68a8e8"
                strokeDasharray={`${Math.max(2, printSpec.sw / 80)} ${Math.max(2, printSpec.sw / 100)}`}
                strokeWidth={Math.max(0.8, printSpec.sw / 320)}
              />
              {/* imposed items */}
              {imposition.items.map((item) => (
                <g key={item.id}>
                  {printSpec.bleedMm > 0 && (
                    <rect
                      x={item.x - printSpec.bleedMm}
                      y={item.y - printSpec.bleedMm}
                      width={item.w + printSpec.bleedMm * 2}
                      height={item.h + printSpec.bleedMm * 2}
                      fill="rgba(242,156,166,0.12)"
                      stroke="rgba(242,156,166,0.5)"
                      strokeWidth={Math.max(0.5, printSpec.sw / 450)}
                    />
                  )}
                  <rect
                    x={item.x}
                    y={item.y}
                    width={item.w}
                    height={item.h}
                    fill={item.angle === 90 ? 'rgba(104,168,232,0.22)' : 'rgba(240,196,25,0.20)'}
                    stroke={item.angle === 90 ? '#68a8e8' : '#f0c419'}
                    strokeWidth={Math.max(0.8, printSpec.sw / 300)}
                  />
                </g>
              ))}
            </svg>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
            <div className="rounded bg-[#20232a] border border-[#2e333d] p-1.5">
              <div className="text-[9px] text-[#8890a0]">FOLHAS LÍQ.</div>
              <div className="text-xs font-bold text-[#e4e7ee]">{imposition.net}</div>
            </div>
            <div className="rounded bg-[#20232a] border border-[#2e333d] p-1.5">
              <div className="text-[9px] text-[#8890a0]">TOTAL (+PERDA)</div>
              <div className="text-xs font-bold text-[#e4e7ee]">{imposition.total}</div>
            </div>
            <div className="rounded bg-[#20232a] border border-[#2e333d] p-1.5">
              <div className="text-[9px] text-[#8890a0]">PESO EST.</div>
              <div className="text-xs font-bold text-[#e4e7ee]">{imposition.mass.toFixed(2)} kg</div>
            </div>
          </div>
          {imposition.layoutNote && (
            <div className="text-[10px] font-mono text-[#b6bcc8] truncate" title={imposition.layoutNote}>
              {imposition.layoutNote}
            </div>
          )}
        </div>

        {/* Preflight */}
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-1.5">
          <div className="text-xs font-bold text-[#e4e7ee]">Preflight de Produção</div>
          {imposition.errors.length === 0 &&
          imposition.warnings.length === 0 &&
          imageFindings.length === 0 ? (
            <div className="flex items-center gap-1.5 text-[11px] text-[#52b788]">
              <CheckCircle2 size={13} /> Nenhum bloqueio detectado. Pronto para PDF imposto.
            </div>
          ) : (
            <ul className="space-y-1 text-[11px]">
              {imposition.errors.map((err, i) => (
                <li key={`err-${i}`} className="flex items-start gap-1.5 text-[#f29ca6]">
                  <XCircle size={13} className="shrink-0 mt-0.5" />
                  <span>{err}</span>
                </li>
              ))}
              {imageFindings
                .filter((f) => f.severity === 'error')
                .map((f, i) => (
                  <li key={`img-err-${i}`} className="flex items-start gap-1.5 text-[#f29ca6]">
                    <XCircle size={13} className="shrink-0 mt-0.5" />
                    <span>{f.message}</span>
                  </li>
                ))}
              {imposition.warnings.map((w, i) => (
                <li key={`warn-${i}`} className="flex items-start gap-1.5 text-[#e5a93c]">
                  <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                  <span>{w}</span>
                </li>
              ))}
              {imageFindings
                .filter((f) => f.severity === 'warn')
                .map((f, i) => (
                  <li key={`img-warn-${i}`} className="flex items-start gap-1.5 text-[#e5a93c]">
                    <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                    <span>{f.message}</span>
                  </li>
                ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setPanel('preflight')}
            className="w-full mt-2 h-8 rounded bg-[#20232a] border border-[#2e333d] hover:border-[#f0c419] text-[11px] font-semibold text-[#e4e7ee] flex items-center justify-center gap-1.5 transition-colors"
          >
            <ShieldCheck size={13} className="text-[#f0c419]" />
            Abrir Preflight Categorizado (v1.1)
          </button>
        </div>

        {/* Export CTA */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void handleExportImposed()}
            disabled={exporting || savingDrive || imposition.count <= 0}
            className="w-full h-10 rounded-lg bg-[#f0c419] hover:bg-[#ddb211] disabled:opacity-50 text-[#16181d] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            {exporting ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
            {exporting ? 'Gerando PDF Imposto…' : `Exportar PDF Imposto (${imposition.count} up)`}
            {!exporting && <Download size={13} />}
          </button>
          <button
            type="button"
            onClick={() => void handleSaveImposedToDrive()}
            disabled={!driveConfigured || savingDrive || exporting || imposition.count <= 0}
            title={
              driveConfigured
                ? 'Envia o PDF Imposto direto para a pasta PDFs-Impostos no Google Drive'
                : 'Configure GOOGLE_DRIVE_FOLDER_ID e Service Account para salvar direto no Drive'
            }
            className="w-full h-9 rounded-lg bg-[#20232a] border border-[#2e333d] hover:border-[#68a8e8] disabled:opacity-45 text-[#e4e7ee] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {savingDrive ? <Loader2 size={13} className="animate-spin text-[#68a8e8]" /> : <HardDriveUpload size={13} className="text-[#68a8e8]" />}
            {savingDrive
              ? 'Enviando ao Google Drive…'
              : driveConfigured
                ? 'Salvar PDF Imposto no Drive'
                : 'Salvar no Drive (não configurado)'}
          </button>
        </div>
      </div>
    </PanelShell>
  )
}
