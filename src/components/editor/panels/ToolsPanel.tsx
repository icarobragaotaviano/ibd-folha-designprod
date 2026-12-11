// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { useState } from 'react'
import {
  Brush,
  Eraser,
  MousePointer2,
  BringToFront,
  SendToBack,
  ArrowUp,
  ArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignHorizontalJustifyCenter,
  FlipHorizontal2,
  FlipVertical2,
  Palette,
  Sparkles,
  Move,
  Maximize2,
  Grid2x2Plus,
} from 'lucide-react'
import { useEditorStore, selectedElements, currentPageData } from '@/store/editor-store'
import { mmToPx, pxToMm } from '@/lib/imposition/units'
import {
  alignToTrimEdgePatch,
  buildStepAndRepeatElements,
  centerInTrimPatch,
  fitToBleedPatch,
} from '@/lib/studio/vector-ops'
import { BackgroundPanel } from './BackgroundPanel'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

const SUB_TABS = [
  { id: 'guides', label: 'Guias', icon: Sparkles },
  { id: 'position', label: 'Posição', icon: Move },
  { id: 'draw', label: 'Desenho', icon: Brush },
  { id: 'background', label: 'Fundo', icon: Palette },
] as const

type SubTab = (typeof SUB_TABS)[number]['id']

export function ToolsPanel() {
  const [tab, setTab] = useState<SubTab>('guides')

  return (
    <div className="flex flex-col h-full bg-[#181a1f] text-[#e4e7ee]">
      <div className="px-4 pt-4 pb-3 border-b border-[#2e333d] shrink-0">
        <h3 className="font-bold text-sm text-[#e4e7ee]">Ferramentas &amp; Precisão</h3>
        <div className="grid grid-cols-4 gap-1 mt-2.5 bg-[#14161a] border border-[#2e333d] rounded-lg p-1">
          {SUB_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'h-8 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors',
                tab === t.id
                  ? 'bg-[#f0c419] text-[#16181d]'
                  : 'text-[#8890a0] hover:text-[#e4e7ee] hover:bg-[#20232a]',
              )}
              aria-pressed={tab === t.id}
            >
              <t.icon size={12} /> {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto cv-scroll-dark">
        {tab === 'guides' && <GuidesTab />}
        {tab === 'position' && <PositionTab />}
        {tab === 'draw' && <DrawTab />}
        {tab === 'background' && <BackgroundPanel />}
      </div>
    </div>
  )
}

function GuidesTab() {
  const smartGuides = useEditorStore((s) => s.smartGuides)
  const setSmartGuides = useEditorStore((s) => s.setSmartGuides)
  const snapToPrintGuides = useEditorStore((s) => s.snapToPrintGuides)
  const setSnapToPrintGuides = useEditorStore((s) => s.setSnapToPrintGuides)
  const snapEqualSpacing = useEditorStore((s) => s.snapEqualSpacing)
  const setSnapEqualSpacing = useEditorStore((s) => s.setSnapEqualSpacing)
  const smartGuideColor = useEditorStore((s) => s.smartGuideColor)
  const setSmartGuideColor = useEditorStore((s) => s.setSmartGuideColor)
  const snapTolerancePx = useEditorStore((s) => s.snapTolerancePx)
  const setSnapTolerancePx = useEditorStore((s) => s.setSnapTolerancePx)
  const showRulers = useEditorStore((s) => s.showRulers)
  const toggleRulers = useEditorStore((s) => s.toggleRulers)
  const showGrid = useEditorStore((s) => s.showGrid)
  const setShowGrid = useEditorStore((s) => s.setShowGrid)
  const snapToGrid = useEditorStore((s) => s.snapToGrid)
  const setSnapToGrid = useEditorStore((s) => s.setSnapToGrid)
  const clearManualGuides = useEditorStore((s) => s.clearManualGuides)
  const manualGuides = useEditorStore((s) => s.manualGuides)

  const toggleRow = (label: string, hint: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center justify-between gap-3 rounded-lg border border-[#2e333d] bg-[#20232a] px-3 py-2.5 cursor-pointer">
      <span>
        <span className="block text-xs font-semibold text-[#e4e7ee]">{label}</span>
        <span className="block text-[10.5px] text-[#8890a0]">{hint}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[#f0c419] h-4 w-4"
      />
    </label>
  )

  return (
    <div className="p-4 space-y-3">
      {toggleRow('Guias Inteligentes (Ctrl+U)', 'Alinha automaticamente bordas, centros e outros objetos', smartGuides, setSmartGuides)}
      {toggleRow('Espaçamento Igual', 'Mostra cotas em mm/px para distribuir objetos à mesma distância', snapEqualSpacing, setSnapEqualSpacing)}
      {toggleRow('Snap ao Corte & Margem', 'Atrai objetos para a linha de corte e margem de segurança', snapToPrintGuides, setSnapToPrintGuides)}
      {toggleRow('Grade Visual', 'Exibe grade auxiliar sobre a prancheta', showGrid, setShowGrid)}
      {toggleRow('Atrair à Grade', 'Encaixa na grade quando não há guia prioritária', snapToGrid, setSnapToGrid)}
      {toggleRow('Réguas em mm / px (Shift+R)', 'Arraste da régua para puxar guias manuais', showRulers, () => toggleRulers())}

      <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-3">
        <div>
          <span className="block text-[10px] font-mono uppercase text-[#8890a0] mb-1.5">Cor das Guias</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSmartGuideColor('#ff3dfc')}
              className={cn(
                'h-8 rounded-md border text-xs font-semibold flex items-center justify-center gap-1.5',
                smartGuideColor === '#ff3dfc' ? 'border-[#ff3dfc] bg-[#ff3dfc]/15 text-[#ff3dfc]' : 'border-[#2e333d] bg-[#20232a] text-[#b6bcc8]',
              )}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff3dfc]" /> Magenta
            </button>
            <button
              type="button"
              onClick={() => setSmartGuideColor('#68a8e8')}
              className={cn(
                'h-8 rounded-md border text-xs font-semibold flex items-center justify-center gap-1.5',
                smartGuideColor === '#68a8e8' ? 'border-[#68a8e8] bg-[#68a8e8]/15 text-[#68a8e8]' : 'border-[#2e333d] bg-[#20232a] text-[#b6bcc8]',
              )}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[#68a8e8]" /> Azul IBD
            </button>
          </div>
        </div>

        <div>
          <span className="block text-[10px] font-mono uppercase text-[#8890a0] mb-1">
            Tolerância de Snap — {snapTolerancePx} px
          </span>
          <input
            type="range"
            min={3}
            max={16}
            value={snapTolerancePx}
            onChange={(e) => setSnapTolerancePx(Number(e.target.value))}
            className="w-full accent-[#f0c419]"
          />
        </div>
      </div>

      {manualGuides.length > 0 && (
        <button
          type="button"
          onClick={() => {
            clearManualGuides()
            toast({ title: 'Guias manuais removidas da página' })
          }}
          className="w-full h-9 rounded-lg border border-[#2e333d] bg-[#20232a] hover:border-red-400/50 text-xs font-semibold text-[#b6bcc8] hover:text-red-300 transition-colors"
        >
          Limpar guias manuais desta página
        </button>
      )}
      <p className="text-[11px] text-[#8890a0] leading-relaxed">
        Dica: segure <kbd className="px-1 py-0.5 rounded bg-[#20232a] border border-[#2e333d] font-mono text-[#e4e7ee]">Alt</kbd> enquanto arrasta para ignorar temporariamente qualquer snap.
      </p>
    </div>
  )
}

function DrawTab() {
  const tool = useEditorStore((s) => s.tool)
  const setTool = useEditorStore((s) => s.setTool)
  const editingMode = useEditorStore((s) => s.editingMode)
  const drawColor = useEditorStore((s) => s.drawColor)
  const setDrawColor = useEditorStore((s) => s.setDrawColor)
  const drawSize = useEditorStore((s) => s.drawSize)
  const setDrawSize = useEditorStore((s) => s.setDrawSize)

  const swatches = ['#000000', '#FFFFFF', '#00AEEF', '#EC008C', '#FFF200', '#f0c419', '#68a8e8', '#52b788', '#e5a93c', '#EF4444']

  return (
    <div className="p-4 space-y-4">
      {editingMode === 'viewing' && (
        <p className="rounded-lg border border-[#2e333d] bg-[#20232a] px-3 py-2 text-xs text-[#8890a0]">
          Modo visualização — escolher uma ferramenta retoma a edição.
        </p>
      )}
      <div className="flex gap-2">
        <button
          onClick={() => setTool('draw')}
          className={cn(
            'flex-1 h-10 rounded-lg border font-semibold text-xs flex items-center justify-center gap-2 transition-colors',
            tool === 'draw'
              ? 'bg-[#f0c419] border-transparent text-[#16181d]'
              : 'bg-[#20232a] border-[#2e333d] text-[#b6bcc8] hover:text-[#e4e7ee]',
          )}
          aria-pressed={tool === 'draw'}
        >
          <Brush size={14} /> Desenhar
        </button>
        <button
          onClick={() => setTool('select')}
          className={cn(
            'flex-1 h-10 rounded-lg border font-semibold text-xs flex items-center justify-center gap-2 transition-colors',
            tool === 'select'
              ? 'bg-[#f0c419] border-transparent text-[#16181d]'
              : 'bg-[#20232a] border-[#2e333d] text-[#b6bcc8] hover:text-[#e4e7ee]',
          )}
          aria-pressed={tool === 'select'}
        >
          <MousePointer2 size={14} /> Selecionar
        </button>
      </div>

      <div>
        <h4 className="text-[10px] font-mono uppercase tracking-wider text-[#8890a0] mb-2">Cor do traço (CMYK / Studio)</h4>
        <div className="grid grid-cols-5 gap-2">
          {swatches.map((c) => (
            <button
              key={c}
              onClick={() => setDrawColor(c)}
              className={cn(
                'aspect-square rounded-lg border-2 transition-transform hover:scale-105',
                drawColor === c ? 'border-[#f0c419] scale-105' : 'border-[#2e333d]',
              )}
              style={{ background: c }}
              aria-label={`Cor ${c}`}
            />
          ))}
        </div>
        <label className="mt-2.5 flex items-center gap-2 text-xs text-[#8890a0]">
          Personalizada
          <input
            type="color"
            value={drawColor}
            onChange={(e) => setDrawColor(e.target.value)}
            className="w-8 h-8 rounded bg-transparent border border-[#2e333d] cursor-pointer"
          />
        </label>
      </div>

      <div>
        <h4 className="text-[10px] font-mono uppercase tracking-wider text-[#8890a0] mb-2">Espessura — {drawSize}px</h4>
        <input
          type="range"
          min={1}
          max={48}
          value={drawSize}
          onChange={(e) => setDrawSize(parseInt(e.target.value, 10))}
          className="w-full accent-[#f0c419]"
        />
      </div>

      <p className="text-[11px] text-[#8890a0] flex items-center gap-1.5">
        <Eraser size={12} /> Selecione e aperte Delete para apagar traços.
      </p>
    </div>
  )
}

function PositionTab() {
  const store = useEditorStore()
  const selected = selectedElements(store)
  const page = currentPageData(store)
  const width = page.width || store.width
  const height = page.height || store.height
  const printSpec = store.printSpec
  const moveLayer = store.moveLayer
  const updateElements = store.updateElements
  const addElementsBulk = store.addElementsBulk

  const [stepCols, setStepCols] = useState(2)
  const [stepRows, setStepRows] = useState(2)
  const [stepGap, setStepGap] = useState(printSpec.enabled ? 3 : 20)

  if (!selected.length) {
    return (
      <div className="p-4">
        <p className="text-xs text-[#8890a0] text-center py-10">
          Selecione um elemento no canvas para editar medidas exatas, alinhar ao corte ou multiplicar em grade.
        </p>
      </div>
    )
  }

  const first = selected[0]!
  const ids = selected.map((e) => e.id)
  const isMm = printSpec.enabled
  const toDoc = (px: number) => (isMm ? Number(pxToMm(px, printSpec.dpi).toFixed(2)) : Math.round(px))
  const toPx = (val: number) => (isMm ? mmToPx(val, printSpec.dpi) : Math.round(val))

  const applyAlign = (mode: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom') => {
    for (const el of selected) {
      const patch = alignToTrimEdgePatch(el, mode, width, height, printSpec, false)
      updateElements([el.id], patch)
    }
    toast({ title: isMm ? 'Alinhado à linha de corte' : 'Alinhado' })
  }

  const applyStepAndRepeat = () => {
    const gapPx = toPx(stepGap)
    const clones = buildStepAndRepeatElements(selected, {
      cols: stepCols,
      rows: stepRows,
      gapX: gapPx,
      gapY: gapPx,
    })
    if (!clones.length) return
    addElementsBulk(clones)
    toast({ title: `${clones.length} cópia(s) gerada(s) em grade` })
  }

  const flip = (axis: 'x' | 'y') => {
    if (selected.length !== 1) return
    const el = selected[0]!
    updateElements([el.id], { rotation: axis === 'x' ? (360 - el.rotation) % 360 : (el.rotation + 180) % 360 })
  }

  const btn =
    'flex-1 h-9 rounded-lg bg-[#20232a] border border-[#2e333d] hover:border-[#f0c419] hover:text-[#f0c419] text-[#e4e7ee] flex items-center justify-center transition-colors'
  const fieldCls =
    'w-full h-8 rounded-md bg-[#20232a] border border-[#2e333d] px-2 text-xs font-mono text-[#e4e7ee] outline-none focus:border-[#f0c419]'

  return (
    <div className="p-4 space-y-4">
      {selected.length === 1 && (
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#e4e7ee]">
              Geometria ({isMm ? 'mm' : 'px'})
            </span>
            <span className="text-[10px] font-mono text-[#8890a0]">
              {isMm ? `${printSpec.dpi} DPI` : 'Digital'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-mono text-[#8890a0] mb-0.5">X ({isMm ? 'mm' : 'px'})</label>
              <input
                type="number"
                step={isMm ? 0.5 : 1}
                value={toDoc(first.x)}
                onChange={(e) => updateElements([first.id], { x: toPx(Number(e.target.value) || 0) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-[#8890a0] mb-0.5">Y ({isMm ? 'mm' : 'px'})</label>
              <input
                type="number"
                step={isMm ? 0.5 : 1}
                value={toDoc(first.y)}
                onChange={(e) => updateElements([first.id], { y: toPx(Number(e.target.value) || 0) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-[#8890a0] mb-0.5">Largura</label>
              <input
                type="number"
                min={isMm ? 1 : 4}
                step={isMm ? 0.5 : 1}
                value={toDoc(first.width)}
                onChange={(e) => updateElements([first.id], { width: Math.max(4, toPx(Number(e.target.value) || 4)) })}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-[#8890a0] mb-0.5">Altura</label>
              <input
                type="number"
                min={isMm ? 1 : 4}
                step={isMm ? 0.5 : 1}
                value={toDoc(first.height)}
                onChange={(e) => updateElements([first.id], { height: Math.max(4, toPx(Number(e.target.value) || 4)) })}
                className={fieldCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                updateElements([first.id], fitToBleedPatch(width, height))
                toast({ title: 'Ajustado à sangria total' })
              }}
              className="h-8 rounded-md bg-[#20232a] border border-[#2e333d] hover:border-[#f0c419] text-[11px] font-semibold text-[#e4e7ee] flex items-center justify-center gap-1"
            >
              <Maximize2 size={12} className="text-[#f0c419]" /> Ajustar Sangria
            </button>
            <button
              type="button"
              onClick={() => {
                updateElements([first.id], centerInTrimPatch(first, width, height, printSpec))
                toast({ title: 'Centralizado no corte' })
              }}
              className="h-8 rounded-md bg-[#20232a] border border-[#2e333d] hover:border-[#68a8e8] text-[11px] font-semibold text-[#e4e7ee] flex items-center justify-center gap-1"
            >
              Centralizar Corte
            </button>
          </div>
        </div>
      )}

      <div>
        <h4 className="text-[10px] font-mono uppercase tracking-wider text-[#8890a0] mb-2">Camadas</h4>
        <div className="grid grid-cols-4 gap-1.5">
          <button className={btn} onClick={() => moveLayer(ids[0]!, 'front')} title="Trazer para frente"><BringToFront size={15} /></button>
          <button className={btn} onClick={() => moveLayer(ids[0]!, 'up')} title="Avançar"><ArrowUp size={15} /></button>
          <button className={btn} onClick={() => moveLayer(ids[0]!, 'down')} title="Recuar"><ArrowDown size={15} /></button>
          <button className={btn} onClick={() => moveLayer(ids[0]!, 'back')} title="Enviar para trás"><SendToBack size={15} /></button>
        </div>
      </div>

      <div>
        <h4 className="text-[10px] font-mono uppercase tracking-wider text-[#8890a0] mb-2">
          Alinhar ({isMm ? 'área de corte' : 'página'})
        </h4>
        <div className="grid grid-cols-3 gap-1.5">
          <button className={btn} onClick={() => applyAlign('left')} title="Esquerda"><AlignLeft size={14} /></button>
          <button className={btn} onClick={() => applyAlign('center-h')} title="Centro Horizontal"><AlignVerticalJustifyCenter size={14} className="rotate-90" /></button>
          <button className={btn} onClick={() => applyAlign('right')} title="Direita"><AlignRight size={14} /></button>
          <button className={btn} onClick={() => applyAlign('top')} title="Topo"><AlignLeft size={14} className="rotate-90" /></button>
          <button className={btn} onClick={() => applyAlign('center-v')} title="Centro Vertical"><AlignHorizontalJustifyCenter size={14} /></button>
          <button className={btn} onClick={() => applyAlign('bottom')} title="Base"><AlignRight size={14} className="-rotate-90" /></button>
        </div>
      </div>

      <div>
        <h4 className="text-[10px] font-mono uppercase tracking-wider text-[#8890a0] mb-2">Espelhar</h4>
        <div className="grid grid-cols-2 gap-1.5">
          <button className={cn(btn, 'text-xs gap-1.5')} onClick={() => flip('x')}>
            <FlipHorizontal2 size={14} /> Horizontal
          </button>
          <button className={cn(btn, 'text-xs gap-1.5')} onClick={() => flip('y')}>
            <FlipVertical2 size={14} /> Vertical
          </button>
        </div>
      </div>

      {/* Step & Repeat generator */}
      <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#e4e7ee]">
          <Grid2x2Plus size={13} className="text-[#f0c419]" /> Passo &amp; Repete (Step &amp; Repeat)
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <div>
            <label className="block text-[10px] font-mono text-[#8890a0] mb-0.5">Colunas</label>
            <input type="number" min={1} max={12} value={stepCols} onChange={(e) => setStepCols(Math.max(1, Number(e.target.value) || 1))} className={fieldCls} />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#8890a0] mb-0.5">Linhas</label>
            <input type="number" min={1} max={12} value={stepRows} onChange={(e) => setStepRows(Math.max(1, Number(e.target.value) || 1))} className={fieldCls} />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#8890a0] mb-0.5">Gap ({isMm ? 'mm' : 'px'})</label>
            <input type="number" min={0} step={isMm ? 0.5 : 1} value={stepGap} onChange={(e) => setStepGap(Math.max(0, Number(e.target.value) || 0))} className={fieldCls} />
          </div>
        </div>
        <button
          type="button"
          onClick={applyStepAndRepeat}
          className="w-full h-8 rounded-md bg-[#282c35] border border-[#3a404d] hover:border-[#f0c419] text-xs font-semibold text-[#f0c419] transition-colors"
        >
          Gerar Grade ({stepCols}×{stepRows})
        </button>
      </div>
    </div>
  )
}
