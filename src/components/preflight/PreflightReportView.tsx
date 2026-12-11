'use client'

import { useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileWarning,
  Filter,
  Layers,
  MessageSquare,
  Palette,
  Ruler,
  ShieldAlert,
  ShieldCheck,
  Type,
  Upload,
  Wrench,
  XCircle,
} from 'lucide-react'
import {
  CATEGORIAS_META,
  CATEGORIAS_ORDEM,
  DEFAULT_JOB_PREFLIGHT_CONFIG,
  DESTINOS_META,
  DESTINOS_ORDEM,
  PERFIS_REFERENCIA_POR_SUBSTRATO,
  SUBSTRATOS_LABEL,
  SYNTHETIC_BALCAO_SAMPLES,
  TAC_LIMITS,
  buildClientMessagesText,
  runPreflightOnPdf,
  serializePreflightReportJson,
  type JobPreflightConfig,
  type OrigemArquivo,
  type PreflightAchado,
  type PreflightCategoria,
  type PreflightDestino,
  type PreflightRelatorio,
  type SubstratoTipo,
} from '@/lib/preflight'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

const CATEGORY_ICONS: Record<PreflightCategoria, typeof Ruler> = {
  pagina: Ruler,
  imagem: FileWarning,
  cor: Palette,
  fonte_texto: Type,
  transparencia: Layers,
  arquivo: FileCode2,
}

const DESTINO_BADGE_STYLES: Record<PreflightDestino, string> = {
  segue: 'bg-[#52b788]/15 text-[#52b788] border-[#52b788]/35',
  corrige_e_segue: 'bg-[#68a8e8]/15 text-[#68a8e8] border-[#68a8e8]/35',
  volta_ao_balcao: 'bg-[#f29ca6]/15 text-[#f29ca6] border-[#f29ca6]/40',
  revisao_icaro: 'bg-[#f0c419]/15 text-[#f0c419] border-[#f0c419]/40',
}

interface LoadedSource {
  fileName: string
  bytes: Uint8Array
}

function downloadJsonBlob(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function PreflightReportView({ compact = false }: { compact?: boolean }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<LoadedSource | null>(null)
  const [config, setConfig] = useState<JobPreflightConfig>(
    DEFAULT_JOB_PREFLIGHT_CONFIG,
  )
  const [report, setReport] = useState<PreflightRelatorio | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [destinoFilter, setDestinoFilter] = useState<PreflightDestino | 'todos'>(
    'todos',
  )
  const [copiedAll, setCopiedAll] = useState(false)

  const runAnalysis = async (
    nextSource: LoadedSource,
    nextConfig: JobPreflightConfig,
  ) => {
    setAnalyzing(true)
    try {
      const rel = await runPreflightOnPdf({
        fileName: nextSource.fileName,
        bytes: nextSource.bytes,
        config: nextConfig,
      })
      setReport(rel)
    } catch (err) {
      toast({
        title: 'Falha ao analisar arquivo',
        description:
          err instanceof Error ? err.message : 'Erro ao inspecionar o PDF.',
        variant: 'destructive',
      })
    } finally {
      setAnalyzing(false)
    }
  }

  const updateConfig = (patch: Partial<JobPreflightConfig>) => {
    const nextConfig: JobPreflightConfig = { ...config, ...patch }
    setConfig(nextConfig)
    if (source) {
      void runAnalysis(source, nextConfig)
    }
  }

  const handleSubstrateChange = (rawValue: string) => {
    const substrato = (rawValue === '' ? null : rawValue) as SubstratoTipo | null
    let perfil_saida_esperado = config.perfil_saida_esperado ?? ''
    if (substrato === 'couche') {
      perfil_saida_esperado = 'FOGRA39'
    } else if (substrato === 'nao_revestido') {
      perfil_saida_esperado = 'PSO Uncoated v3 (FOGRA52)'
    } else if (substrato === 'toner') {
      // Nunca assumir perfil offset no toner
      perfil_saida_esperado =
        perfil_saida_esperado &&
        !/fogra|coated|uncoated/i.test(perfil_saida_esperado)
          ? perfil_saida_esperado
          : 'AccurioPress C4080'
    } else {
      perfil_saida_esperado = ''
    }
    updateConfig({ substrato, perfil_saida_esperado })
  }

  const handleFile = async (file: File) => {
    const buf = new Uint8Array(await file.arrayBuffer())
    const nextSource: LoadedSource = { fileName: file.name, bytes: buf }
    setSource(nextSource)
    setDestinoFilter('todos')
    await runAnalysis(nextSource, config)
  }

  const handleLoadSample = async (sampleId: string) => {
    const sample = SYNTHETIC_BALCAO_SAMPLES.find((s) => s.id === sampleId)
    if (!sample) return
    const nextSource: LoadedSource = {
      fileName: sample.fileName,
      bytes: sample.buildBytes(),
    }
    setSource(nextSource)
    setConfig(sample.defaultConfig)
    setDestinoFilter('todos')
    await runAnalysis(nextSource, sample.defaultConfig)
  }

  const clientMessagesText = report ? buildClientMessagesText(report.achados) : ''
  const balcaoCount = report?.resumo.contagem_por_destino.volta_ao_balcao ?? 0

  const handleCopyBalcaoMessages = async () => {
    if (!clientMessagesText) {
      toast({
        title: 'Nenhuma mensagem de balcão',
        description: 'Não há achados com destino volta_ao_balcao neste relatório.',
      })
      return
    }
    try {
      await navigator.clipboard.writeText(clientMessagesText)
      setCopiedAll(true)
      setTimeout(() => setCopiedAll(false), 1800)
      toast({
        title: `${balcaoCount} mensagem(ns) copiada(s)`,
        description: 'Frases prontas para atendimento no balcão copiadas para a área de transferência.',
      })
    } catch {
      toast({
        title: 'Não foi possível copiar automaticamente',
        variant: 'destructive',
      })
    }
  }

  const handleCopySingleMessage = async (msg: string) => {
    try {
      await navigator.clipboard.writeText(msg)
      toast({ title: 'Mensagem copiada' })
    } catch {
      toast({ title: 'Erro ao copiar mensagem', variant: 'destructive' })
    }
  }

  const handleExportJson = () => {
    if (!report) return
    const base = report.arquivo.nome
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
    downloadJsonBlob(
      `preflight-${base || 'relatorio'}.json`,
      serializePreflightReportJson(report),
    )
    toast({ title: 'Relatório JSON exportado' })
  }

  const inputCls =
    'w-full h-8 rounded bg-[#20232a] border border-[#2e333d] focus:border-[#f0c419] outline-none px-2 text-xs text-[#e4e7ee] font-mono'
  const labelCls = 'block text-[10px] font-semibold uppercase tracking-wider text-[#8890a0] mb-1'

  return (
    <div className={cn('space-y-4 text-[#e4e7ee]', compact ? 'p-3' : 'p-0')}>
      {/* Banner v1 somente leitura */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2e333d] bg-[#14161a] px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <ShieldCheck size={15} className="text-[#f0c419] shrink-0" />
          <span className="font-semibold">Preflight Categorizado v1.1</span>
          <span className="rounded bg-[#20232a] border border-[#2e333d] px-1.5 py-0.5 text-[10px] font-mono text-[#b6bcc8]">
            somente classificação · sem correção automática
          </span>
        </div>
        {report && (
          <div className="text-[11px] font-mono text-[#8890a0]">
            {report.arquivo.nome} · {(report.arquivo.tamanho_bytes / 1024).toFixed(1)} KB ·{' '}
            {report.arquivo.paginas} pág.
            {report.arquivo.pdfx_versao ? ` · ${report.arquivo.pdfx_versao}` : ''}
          </div>
        )}
      </div>

      {/* Upload + Amostras sintéticas */}
      <div className={cn('grid gap-3', compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12')}>
        <div
          className={cn(
            'rounded-lg border border-dashed border-[#3a404d] bg-[#14161a] p-3 flex flex-col justify-between gap-2.5',
            !compact && 'lg:col-span-5',
          )}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files?.[0]
            if (f) void handleFile(f)
          }}
        >
          <div>
            <div className="text-xs font-bold text-[#e4e7ee] flex items-center gap-1.5">
              <Upload size={14} className="text-[#f0c419]" />
              Analisar arquivo do balcão
            </div>
            <p className="text-[11px] text-[#8890a0] mt-1">
              Arraste um PDF ou outro arquivo recebido do cliente. O módulo lê os metadados e fluxos sem alterar o arquivo original.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleFile(f)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={analyzing}
            className="w-full h-9 rounded-lg bg-[#f0c419] hover:bg-[#ddb211] disabled:opacity-50 text-[#16181d] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Upload size={13} />
            {analyzing ? 'Analisando PDF…' : 'Selecionar arquivo para preflight'}
          </button>

          <div className="pt-1 border-t border-[#2e333d]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8890a0] mb-1.5">
              Amostras sintéticas de validação (balcão)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SYNTHETIC_BALCAO_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void handleLoadSample(s.id)}
                  title={s.descricao}
                  className={cn(
                    'px-2 py-1 rounded text-[10px] font-mono border transition-colors text-left',
                    source?.fileName === s.fileName
                      ? 'bg-[#282c35] border-[#f0c419] text-[#f0c419]'
                      : 'bg-[#20232a] border-[#2e333d] text-[#b6bcc8] hover:border-[#4b5262]',
                  )}
                >
                  {s.fileName.replace(/^balcao-\d+-/, '')}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Parâmetros do Job / OS */}
        <div
          className={cn(
            'rounded-lg border border-[#2e333d] bg-[#14161a] p-3 space-y-2.5',
            !compact && 'lg:col-span-7',
          )}
        >
          <div className="text-xs font-bold text-[#e4e7ee]">
            Parâmetros do Job / OS (Substrato & Perfil ICC)
          </div>
          <div className={cn('grid gap-2', compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4')}>
            <div>
              <label className={labelCls} htmlFor="pf-jobid">OS / Job</label>
              <input
                id="pf-jobid"
                value={config.jobId ?? ''}
                placeholder="ex.: OS-1042"
                onChange={(e) => updateConfig({ jobId: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="pf-substrato">Substrato</label>
              <select
                id="pf-substrato"
                value={config.substrato ?? ''}
                onChange={(e) => handleSubstrateChange(e.target.value)}
                className={inputCls}
              >
                <option value="">Não informado</option>
                <option value="couche">Couché / Revestido</option>
                <option value="nao_revestido">Não Revestido</option>
                <option value="toner">Toner Digital</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="pf-perfil">Perfil saída esperado</label>
              <input
                id="pf-perfil"
                value={config.perfil_saida_esperado ?? ''}
                placeholder={
                  config.substrato === 'toner'
                    ? 'ex.: AccurioPress C4080'
                    : 'FOGRA39 / FOGRA52'
                }
                onChange={(e) =>
                  updateConfig({ perfil_saida_esperado: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="pf-origem">Origem do arquivo</label>
              <select
                id="pf-origem"
                value={config.origem_arquivo}
                onChange={(e) =>
                  updateConfig({ origem_arquivo: e.target.value as OrigemArquivo })
                }
                className={inputCls}
              >
                <option value="cliente">Cliente (fechado)</option>
                <option value="interno">Interno (produção)</option>
              </select>
            </div>
          </div>

          <div className={cn('grid gap-2', compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-4')}>
            <div>
              <label className={labelCls} htmlFor="pf-larg">Larg. esp. (mm)</label>
              <input
                id="pf-larg"
                type="number"
                min={0}
                value={config.formato_esperado_mm?.largura ?? ''}
                placeholder="opcional"
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (!v) {
                    updateConfig({ formato_esperado_mm: null })
                  } else {
                    updateConfig({
                      formato_esperado_mm: {
                        largura: v,
                        altura: config.formato_esperado_mm?.altura ?? v,
                      },
                    })
                  }
                }}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="pf-alt">Alt. esp. (mm)</label>
              <input
                id="pf-alt"
                type="number"
                min={0}
                value={config.formato_esperado_mm?.altura ?? ''}
                placeholder="opcional"
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (!v) {
                    updateConfig({ formato_esperado_mm: null })
                  } else {
                    updateConfig({
                      formato_esperado_mm: {
                        largura: config.formato_esperado_mm?.largura ?? v,
                        altura: v,
                      },
                    })
                  }
                }}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="pf-bleed">Sangria (mm)</label>
              <input
                id="pf-bleed"
                type="number"
                min={0}
                max={20}
                value={config.sangria_esperada_mm ?? 3}
                onChange={(e) =>
                  updateConfig({
                    sangria_esperada_mm: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className={inputCls}
              />
            </div>
            {!compact && (
              <div className="flex flex-col justify-end">
                <div className="text-[10px] font-mono text-[#8890a0] truncate">
                  {config.substrato
                    ? TAC_LIMITS[config.substrato].label
                    : 'Substrato obrigatório para TAC/ICC'}
                </div>
              </div>
            )}
          </div>

          {config.substrato && (
            <div className="text-[10px] text-[#8890a0] flex flex-wrap items-center gap-1.5">
              <span>{SUBSTRATOS_LABEL[config.substrato]}:</span>
              {PERFIS_REFERENCIA_POR_SUBSTRATO[config.substrato].sugestoes.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => updateConfig({ perfil_saida_esperado: sug })}
                  className="px-1.5 py-0.5 rounded bg-[#20232a] border border-[#2e333d] hover:border-[#f0c419] text-[10px] font-mono text-[#e4e7ee]"
                >
                  {sug}
                </button>
              ))}
              <span className="text-[#8890a0]">
                · {PERFIS_REFERENCIA_POR_SUBSTRATO[config.substrato].nota}
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-[#b6bcc8]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.exigir_pdfx !== false}
                onChange={(e) => updateConfig({ exigir_pdfx: e.target.checked })}
                className="accent-[#f0c419]"
              />
              Exigir PDF/X
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.exigir_transparencia_achatada !== false}
                onChange={(e) =>
                  updateConfig({ exigir_transparencia_achatada: e.target.checked })
                }
                className="accent-[#f0c419]"
              />
              Transparência achatada
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.exigir_texto_em_curvas)}
                onChange={(e) =>
                  updateConfig({ exigir_texto_em_curvas: e.target.checked })
                }
                className="accent-[#f0c419]"
              />
              Texto em curvas
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.exigir_marcas_corte)}
                onChange={(e) =>
                  updateConfig({ exigir_marcas_corte: e.target.checked })
                }
                className="accent-[#f0c419]"
              />
              Marcas de corte
            </label>
          </div>
        </div>
      </div>

      {/* Resumo no topo + ações */}
      {!report ? (
        <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-6 text-center text-xs text-[#8890a0]">
          Selecione um PDF do balcão ou clique em uma das amostras sintéticas acima para gerar o relatório categorizado.
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-[#2e333d] bg-[#14161a] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="rounded bg-[#20232a] border border-[#2e333d] px-2.5 py-1.5 text-xs">
                  <span className="text-[#8890a0] mr-1.5">Erros:</span>
                  <span className="font-mono font-bold text-[#f29ca6]">
                    {report.resumo.total_erros}
                  </span>
                </div>
                <div className="rounded bg-[#20232a] border border-[#2e333d] px-2.5 py-1.5 text-xs">
                  <span className="text-[#8890a0] mr-1.5">Avisos:</span>
                  <span className="font-mono font-bold text-[#e5a93c]">
                    {report.resumo.total_avisos}
                  </span>
                </div>
                <div
                  className={cn(
                    'rounded border px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1.5',
                    DESTINO_BADGE_STYLES[report.resumo.destino_predominante],
                  )}
                >
                  <ShieldAlert size={13} />
                  Destino predominante:{' '}
                  <span className="font-mono">
                    {report.resumo.destino_predominante}
                  </span>
                  <span className="opacity-80">
                    ({DESTINOS_META[report.resumo.destino_predominante].titulo})
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyBalcaoMessages()}
                  disabled={balcaoCount === 0}
                  className="h-8 px-3 rounded-lg bg-[#20232a] border border-[#2e333d] hover:border-[#f29ca6] disabled:opacity-40 text-xs font-semibold text-[#e4e7ee] flex items-center gap-1.5 transition-colors"
                >
                  {copiedAll ? (
                    <Check size={13} className="text-[#52b788]" />
                  ) : (
                    <Copy size={13} className="text-[#f29ca6]" />
                  )}
                  Copiar mensagens do balcão ({balcaoCount})
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="h-8 px-3 rounded-lg bg-[#f0c419] hover:bg-[#ddb211] text-[#16181d] text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Download size={13} />
                  Exportar JSON
                </button>
              </div>
            </div>

            {/* Contagem por destino (filtros clicáveis) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#2e333d]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8890a0] mr-1 inline-flex items-center gap-1">
                <Filter size={11} /> Destino:
              </span>
              <button
                type="button"
                onClick={() => setDestinoFilter('todos')}
                className={cn(
                  'px-2 py-0.5 rounded text-[11px] font-mono border transition-colors',
                  destinoFilter === 'todos'
                    ? 'bg-[#282c35] border-[#f0c419] text-[#f0c419]'
                    : 'bg-[#20232a] border-[#2e333d] text-[#b6bcc8]',
                )}
              >
                todos ({report.resumo.total_achados})
              </button>
              {DESTINOS_ORDEM.map((dest) => {
                const count = report.resumo.contagem_por_destino[dest]
                return (
                  <button
                    key={dest}
                    type="button"
                    onClick={() => setDestinoFilter(dest)}
                    title={DESTINOS_META[dest].resumo}
                    className={cn(
                      'px-2 py-0.5 rounded text-[11px] font-mono border transition-colors',
                      destinoFilter === dest
                        ? DESTINO_BADGE_STYLES[dest]
                        : 'bg-[#20232a] border-[#2e333d] text-[#b6bcc8] hover:border-[#4b5262]',
                    )}
                  >
                    {dest} ({count})
                  </button>
                )
              })}
            </div>
          </div>

          {/* Grupos por categoria */}
          <div className="space-y-3">
            {CATEGORIAS_ORDEM.map((cat) => {
              const Icon = CATEGORY_ICONS[cat]
              const allItems = report.grupos[cat]
              const items =
                destinoFilter === 'todos'
                  ? allItems
                  : allItems.filter((a) => a.destino === destinoFilter)
              const destCounts = DESTINOS_ORDEM.map((d) => ({
                dest: d,
                count: allItems.filter((a) => a.destino === d).length,
              })).filter((x) => x.count > 0)

              return (
                <section
                  key={cat}
                  className="rounded-lg border border-[#2e333d] bg-[#14161a] overflow-hidden"
                >
                  <header className="px-3.5 py-2.5 bg-[#181a1f] border-b border-[#2e333d] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon size={15} className="text-[#f0c419] shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-[#e4e7ee] flex items-center gap-2">
                          <span>{CATEGORIAS_META[cat].titulo}</span>
                          <span className="font-mono text-[10px] text-[#8890a0]">
                            ({cat})
                          </span>
                          <span className="rounded-full bg-[#20232a] border border-[#2e333d] px-2 py-0.5 text-[10px] font-mono text-[#e4e7ee]">
                            {allItems.length}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8890a0]">
                          {CATEGORIAS_META[cat].descricao}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {destCounts.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#52b788]">
                          <CheckCircle2 size={12} /> Sem ocorrências
                        </span>
                      ) : (
                        destCounts.map(({ dest, count }) => (
                          <span
                            key={dest}
                            className={cn(
                              'px-2 py-0.5 rounded border text-[10px] font-mono',
                              DESTINO_BADGE_STYLES[dest],
                            )}
                          >
                            {dest}: {count}
                          </span>
                        ))
                      )}
                    </div>
                  </header>

                  {items.length > 0 && (
                    <ul className="divide-y divide-[#2e333d]">
                      {items.map((item, idx) => (
                        <FindingRow
                          key={`${cat}-${item.regra}-${idx}`}
                          item={item}
                          onCopyMessage={handleCopySingleMessage}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function FindingRow({
  item,
  onCopyMessage,
}: {
  item: PreflightAchado
  onCopyMessage: (msg: string) => Promise<void>
}) {
  return (
    <li className="p-3 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {item.severidade === 'erro' ? (
            <span className="inline-flex items-center gap-1 rounded bg-[#f29ca6]/15 border border-[#f29ca6]/40 px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#f29ca6]">
              <XCircle size={11} /> erro
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-[#e5a93c]/15 border border-[#e5a93c]/40 px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#e5a93c]">
              <AlertTriangle size={11} /> aviso
            </span>
          )}
          <span className="font-mono font-bold text-[#e4e7ee]">{item.regra}</span>
        </div>

        <span
          className={cn(
            'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-mono font-semibold',
            DESTINO_BADGE_STYLES[item.destino],
          )}
        >
          {item.destino === 'corrige_e_segue' && <Wrench size={10} />}
          {item.destino}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <div className="rounded bg-[#20232a] border border-[#2e333d] p-2">
          <div className="text-[10px] uppercase tracking-wider text-[#8890a0] mb-0.5">
            Encontrado
          </div>
          <div className="text-[#e4e7ee]">{item.encontrado}</div>
        </div>
        <div className="rounded bg-[#20232a] border border-[#2e333d] p-2">
          <div className="text-[10px] uppercase tracking-wider text-[#8890a0] mb-0.5">
            Esperado
          </div>
          <div className="text-[#b6bcc8]">{item.esperado}</div>
        </div>
      </div>

      {item.mensagem_cliente && (
        <div className="rounded border border-[#f29ca6]/30 bg-[#20232a] p-2.5 flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#f29ca6] flex items-center gap-1">
              <MessageSquare size={11} />
              Mensagem para o cliente
              {item.destino !== 'volta_ao_balcao' && (
                <span className="text-[#8890a0] normal-case font-normal">
                  (opcional caso o cliente possua o editável)
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#e4e7ee]">{item.mensagem_cliente}</p>
          </div>
          <button
            type="button"
            onClick={() => void onCopyMessage(item.mensagem_cliente!)}
            className="shrink-0 h-7 px-2 rounded bg-[#282c35] border border-[#3a404d] hover:border-[#f0c419] text-[10px] font-semibold text-[#e4e7ee] flex items-center gap-1"
          >
            <Copy size={11} /> Copiar
          </button>
        </div>
      )}
    </li>
  )
}
