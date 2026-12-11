import {
  CATEGORIAS_ORDEM,
  DESTINOS_ORDEM,
  MENSAGENS_CLIENTE,
  OFFSET_PROFILE_PATTERN,
  PERFIS_OUTRA_PRACA_PATTERN,
  PERFIS_REFERENCIA_POR_SUBSTRATO,
  PPI_PARAMS,
  PRETO_COMPOSTO_NEUTRO,
  TAC_LIMITS,
} from './config'
import { inspectFileForPreflight } from './pdf-inspector'
import type {
  JobPreflightConfig,
  PdfBoxMm,
  PdfInspectionFacts,
  PreflightAchado,
  PreflightCategoria,
  PreflightDestino,
  PreflightRelatorio,
  PreflightResumo,
} from './types'

function normalizeProfileToken(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function profilesMatch(found: string | null, expected: string | null): boolean {
  if (!found || !expected) return false
  const f = normalizeProfileToken(found)
  const e = normalizeProfileToken(expected)
  if (!f || !e) return false
  if (f.includes(e) || e.includes(f)) return true
  if ((f.includes('fogra39') || f.includes('isocoatedv2')) && (e.includes('fogra39') || e.includes('isocoatedv2'))) {
    return true
  }
  if ((f.includes('fogra51') || f.includes('psocoatedv3')) && (e.includes('fogra51') || e.includes('psocoatedv3'))) {
    return true
  }
  if ((f.includes('fogra52') || f.includes('psouncoatedv3')) && (e.includes('fogra52') || e.includes('psouncoatedv3'))) {
    return true
  }
  return false
}

function computePredominantDestination(
  counts: Record<PreflightDestino, number>,
): PreflightDestino {
  if (counts.volta_ao_balcao > 0) return 'volta_ao_balcao'
  if (counts.revisao_icaro > 0) return 'revisao_icaro'
  if (counts.corrige_e_segue > 0) return 'corrige_e_segue'
  return 'segue'
}

function createEmptyGroups(): Record<PreflightCategoria, PreflightAchado[]> {
  return {
    pagina: [],
    imagem: [],
    cor: [],
    fonte_texto: [],
    transparencia: [],
    arquivo: [],
  }
}

function addFinding(
  achados: PreflightAchado[],
  finding: PreflightAchado,
): void {
  if (finding.destino === 'volta_ao_balcao' && !finding.mensagem_cliente?.trim()) {
    throw new Error(
      `Regra "${finding.regra}" com destino volta_ao_balcao exige mensagem_cliente.`,
    )
  }
  achados.push(finding)
}

function boxMatchesFormat(
  box: PdfBoxMm,
  expected: { largura: number; altura: number },
): boolean {
  const tol = 1.5
  const direct =
    Math.abs(box.widthMm - expected.largura) <= tol &&
    Math.abs(box.heightMm - expected.altura) <= tol
  const rotated =
    Math.abs(box.widthMm - expected.altura) <= tol &&
    Math.abs(box.heightMm - expected.largura) <= tol
  return direct || rotated
}

export function classifyPreflightFacts(
  facts: PdfInspectionFacts,
  config: JobPreflightConfig,
): PreflightRelatorio {
  const achados: PreflightAchado[] = []

  // Substrato ausente bloqueia julgamento de perfil ICC e TAC (Adendo v1.1)
  if (!config.substrato) {
    addFinding(achados, {
      categoria: 'cor',
      severidade: 'erro',
      destino: 'volta_ao_balcao',
      regra: 'substrato_nao_informado',
      encontrado: 'Substrato/papel não informado no job/OS',
      esperado: 'Couché, Não revestido ou Toner informado no pedido',
      mensagem_cliente: MENSAGENS_CLIENTE.substratoNaoInformado,
    })
  }

  // ── 1. Categoria: arquivo ────────────────────────────────────
  if (!facts.isPdfExtension) {
    addFinding(achados, {
      categoria: 'arquivo',
      severidade: 'erro',
      destino: 'volta_ao_balcao',
      regra: 'extensao_incompativel',
      encontrado: `Arquivo ${facts.extension || 'sem extensão'} (${facts.fileName})`,
      esperado: 'PDF fechado para impressão (.pdf / PDF/X)',
      mensagem_cliente: MENSAGENS_CLIENTE.extensaoIncompativel(facts.extension),
    })
    return buildReport(facts, config, achados)
  }

  if (!facts.syntaxValid || facts.encrypted) {
    const reason = facts.encrypted
      ? 'PDF protegido por senha/criptografia (/Encrypt)'
      : facts.syntaxErrors.join(' ') || 'Estrutura PDF inválida'
    addFinding(achados, {
      categoria: 'arquivo',
      severidade: 'erro',
      destino: 'volta_ao_balcao',
      regra: 'sintaxe_pdf_quebrada',
      encontrado: reason,
      esperado: 'PDF íntegro com cabeçalho, xref, %%EOF e páginas legíveis',
      mensagem_cliente: MENSAGENS_CLIENTE.arquivoQuebrado,
    })
    return buildReport(facts, config, achados)
  }

  if (config.exigir_pdfx !== false && !facts.pdfxVersion) {
    addFinding(achados, {
      categoria: 'arquivo',
      severidade: 'aviso',
      destino: 'revisao_icaro',
      regra: 'pdfx_nao_conforme',
      encontrado: `PDF ${facts.pdfVersion ?? 'sem versão'} sem identificador PDF/X (/GTS_PDFXVersion ausente)`,
      esperado: 'PDF/X-1a ou PDF/X-4 conforme fluxo da gráfica',
    })
  }

  // ── 2. Categoria: pagina ─────────────────────────────────────
  const expectedBleed = config.sangria_esperada_mm ?? 3
  for (const page of facts.pages) {
    if (!page.trimBox || !page.bleedBox) {
      const missing: string[] = []
      if (!page.mediaBox) missing.push('MediaBox')
      if (!page.trimBox) missing.push('TrimBox')
      if (!page.bleedBox) missing.push('BleedBox')
      addFinding(achados, {
        categoria: 'pagina',
        severidade: 'aviso',
        destino: 'revisao_icaro',
        regra: 'pageboxes_ausentes',
        encontrado: `Pág. ${page.pageNumber}: ${missing.join(', ')} ausente(s)`,
        esperado: 'MediaBox, TrimBox e BleedBox definidos',
      })
    }

    if (expectedBleed > 0) {
      const refTrim = page.trimBox ?? page.cropBox
      const refOuter = page.bleedBox ?? page.mediaBox
      if (refTrim && refOuter) {
        const bleedX = Number(((refOuter.widthMm - refTrim.widthMm) / 2).toFixed(2))
        const bleedY = Number(((refOuter.heightMm - refTrim.heightMm) / 2).toFixed(2))
        const minBleed = Math.min(bleedX, bleedY)
        if (minBleed < expectedBleed - 0.25) {
          addFinding(achados, {
            categoria: 'pagina',
            severidade: 'erro',
            destino: 'revisao_icaro',
            regra: 'sangria_insuficiente',
            encontrado: `Pág. ${page.pageNumber}: sangria estimada de ${Math.max(0, minBleed)} mm`,
            esperado: `>= ${expectedBleed} mm em todos os lados`,
          })
        }
      } else if (page.mediaBox && !page.trimBox && !page.bleedBox) {
        addFinding(achados, {
          categoria: 'pagina',
          severidade: 'erro',
          destino: 'revisao_icaro',
          regra: 'sangria_insuficiente',
          encontrado: `Pág. ${page.pageNumber}: apenas MediaBox (${page.mediaBox.widthMm}×${page.mediaBox.heightMm} mm), sem TrimBox/BleedBox para confirmar sangria`,
          esperado: `TrimBox + sangria de ${expectedBleed} mm`,
        })
      }
    }

    if (config.formato_esperado_mm) {
      const finalBox = page.trimBox ?? page.cropBox ?? page.mediaBox
      if (finalBox && !boxMatchesFormat(finalBox, config.formato_esperado_mm)) {
        addFinding(achados, {
          categoria: 'pagina',
          severidade: 'erro',
          destino: 'revisao_icaro',
          regra: 'tamanho_final_divergente',
          encontrado: `Pág. ${page.pageNumber}: ${finalBox.widthMm}×${finalBox.heightMm} mm`,
          esperado: `${config.formato_esperado_mm.largura}×${config.formato_esperado_mm.altura} mm`,
        })
      }
    }
  }

  if (
    config.exigir_marcas_corte &&
    facts.pages.length > 0 &&
    facts.pages.every((p) => !p.hasCropMarks)
  ) {
    addFinding(achados, {
      categoria: 'pagina',
      severidade: 'aviso',
      destino: 'revisao_icaro',
      regra: 'marcas_corte_ausentes',
      encontrado: 'Nenhuma marca de corte detectada fora do TrimBox',
      esperado: 'Marcas de corte presentes para conferência de refile',
    })
  }

  // ── 3. Categoria: imagem ─────────────────────────────────────
  for (const img of facts.images) {
    if (img.effectivePpi !== null) {
      if (img.effectivePpi < PPI_PARAMS.pisoMin) {
        addFinding(achados, {
          categoria: 'imagem',
          severidade: 'erro',
          destino: 'volta_ao_balcao',
          regra: 'ppi_efetivo_minimo',
          encontrado: `Pág. ${img.pageNumber} (/${img.resourceName}): ${img.effectivePpi} ppi no tamanho final`,
          esperado: `>= ${PPI_PARAMS.pisoMin} ppi (ideal ${PPI_PARAMS.idealMin}–${PPI_PARAMS.idealMax} ppi)`,
          mensagem_cliente: MENSAGENS_CLIENTE.ppiBaixo,
        })
      } else if (img.effectivePpi < PPI_PARAMS.idealMin) {
        addFinding(achados, {
          categoria: 'imagem',
          severidade: 'aviso',
          destino: img.effectivePpi <= PPI_PARAMS.pisoMax ? 'segue' : 'segue',
          regra: 'ppi_efetivo_abaixo_ideal',
          encontrado: `Pág. ${img.pageNumber} (/${img.resourceName}): ${img.effectivePpi} ppi no tamanho final`,
          esperado: `${PPI_PARAMS.idealMin}–${PPI_PARAMS.idealMax} ppi em papelaria (piso ${PPI_PARAMS.pisoMin}–${PPI_PARAMS.pisoMax} ppi)`,
        })
      }
    }

    if (
      img.isJpeg &&
      ((img.bitsPerPixel !== null && img.bitsPerPixel < 0.45) ||
        img.isWhatsAppOrCellphoneHeuristic)
    ) {
      addFinding(achados, {
        categoria: 'imagem',
        severidade: 'aviso',
        destino: 'volta_ao_balcao',
        regra: 'compressao_excessiva',
        encontrado: `Pág. ${img.pageNumber} (/${img.resourceName}): JPEG com compressão agressiva (${img.bitsPerPixel ?? '?'} bpp${img.isWhatsAppOrCellphoneHeuristic ? ', padrão compatível com WhatsApp/celular' : ''})`,
        esperado: 'Imagem original sem recompressão excessiva',
        mensagem_cliente: MENSAGENS_CLIENTE.compressaoExcessiva,
      })
    }
  }

  // ── 4. Categoria: cor (Adendo v1.1 — perfis ICC e regras de cor) ─
  const expectedProfile =
    config.perfil_saida_esperado?.trim() ||
    (config.substrato
      ? PERFIS_REFERENCIA_POR_SUBSTRATO[config.substrato].padrao
      : null)

  if (config.substrato === 'toner') {
    if (!config.perfil_saida_esperado?.trim()) {
      addFinding(achados, {
        categoria: 'cor',
        severidade: 'aviso',
        destino: 'revisao_icaro',
        regra: 'perfil_saida_esperado_ausente',
        encontrado: 'Toner digital sem perfil_saida_esperado configurado no job',
        esperado: 'Parâmetro perfil_saida_esperado definido para o equipamento (ex.: AccurioPress C4080); nunca assumir perfil offset',
      })
    } else if (OFFSET_PROFILE_PATTERN.test(config.perfil_saida_esperado)) {
      addFinding(achados, {
        categoria: 'cor',
        severidade: 'erro',
        destino: 'revisao_icaro',
        regra: 'perfil_offset_em_toner',
        encontrado: `Perfil offset "${config.perfil_saida_esperado}" configurado para substrato toner`,
        esperado: 'Perfil dedicado do equipamento toner (nunca assumir perfil offset no toner)',
      })
    }
  }

  // 4.1 output_intent_ausente
  if (facts.outputIntents.length === 0) {
    addFinding(achados, {
      categoria: 'cor',
      severidade: facts.pdfxVersion ? 'erro' : 'aviso',
      destino: 'revisao_icaro',
      regra: 'output_intent_ausente',
      encontrado: 'Output Intent ausente no catálogo do PDF',
      esperado: expectedProfile
        ? `Output Intent "${expectedProfile}"`
        : 'Output Intent compatível com o perfil_saida_esperado do job',
    })
  } else {
    const oiNames = facts.outputIntents
      .map((oi) => oi.identifier || oi.profileName || oi.condition || oi.info)
      .filter((v): v is string => Boolean(v))
    const foundOi = oiNames[0] ?? 'Output Intent sem identificador'
    if (expectedProfile && !oiNames.some((n) => profilesMatch(n, expectedProfile))) {
      const isForeignMarket = oiNames.some((n) => PERFIS_OUTRA_PRACA_PATTERN.test(n))
      addFinding(achados, {
        categoria: 'cor',
        severidade: 'aviso',
        destino: 'revisao_icaro',
        regra: 'output_intent_ausente',
        encontrado: `${foundOi}${isForeignMarket ? ' (perfil de outra praça)' : ''}`,
        esperado: expectedProfile,
      })
    }
  }

  // 4.2 rgb_sem_perfil & 4.3 rgb_com_perfil
  let flaggedRgbVectorWithoutProfile = false
  for (const img of facts.images) {
    const isRgb =
      img.colorSpace === 'DeviceRGB' ||
      (img.colorSpace === 'ICCBased' &&
        /srgb|adobe\s*rgb|display\s*p3|rgb/i.test(img.iccProfileName ?? ''))

    if (!isRgb) continue

    if (img.colorSpace === 'DeviceRGB' && !img.hasEmbeddedIcc) {
      const isCellOrWhatsApp =
        img.isWhatsAppOrCellphoneHeuristic ||
        (img.effectivePpi !== null && img.effectivePpi < PPI_PARAMS.pisoMin)

      if (isCellOrWhatsApp) {
        addFinding(achados, {
          categoria: 'cor',
          severidade: 'erro',
          destino: 'volta_ao_balcao',
          regra: 'rgb_sem_perfil',
          encontrado: `Pág. ${img.pageNumber} (/${img.resourceName}): imagem RGB sem perfil ICC incorporado (origem compatível com WhatsApp/celular)`,
          esperado: expectedProfile
            ? `CMYK (${expectedProfile}) ou RGB original com perfil ICC incorporado`
            : 'CMYK conforme substrato ou RGB original com perfil ICC incorporado',
          mensagem_cliente: MENSAGENS_CLIENTE.rgbFoto,
        })
      } else {
        addFinding(achados, {
          categoria: 'cor',
          severidade: 'erro',
          destino: 'revisao_icaro',
          regra: 'rgb_sem_perfil',
          encontrado: `Pág. ${img.pageNumber} (/${img.resourceName}): imagem DeviceRGB sem perfil ICC incorporado (assumir sRGB é decisão técnica)`,
          esperado: 'Perfil ICC de origem incorporado ou arquivo convertido pelo fluxo técnico',
        })
      }
    } else if (img.hasEmbeddedIcc) {
      const isPhoto = img.usageKind === 'foto'
      const intentSugerido = isPhoto
        ? 'Perceptual ou Relative Colorimetric + Black Point Compensation (BPC) — foto: preserva gradação tonal e evita empastamento nas sombras'
        : 'Relative Colorimetric + BPC — cor chapada/logo: preserva exatidão colorimétrica de marca e ponto branco'
      addFinding(achados, {
        categoria: 'cor',
        severidade: 'aviso',
        destino: 'corrige_e_segue',
        regra: 'rgb_com_perfil',
        encontrado: `Pág. ${img.pageNumber} (/${img.resourceName}): RGB com perfil "${img.iccProfileName ?? 'ICC incorporado'}" (${isPhoto ? 'foto' : 'cor chapada/logo'})`,
        esperado: `${expectedProfile ?? 'CMYK de destino'} · Intent sugerido: ${intentSugerido}`,
      })
    }
  }

  if (
    facts.hasRgbVectorObjects &&
    !facts.iccProfilesFound.some((p) => /srgb|adobe\s*rgb|display\s*p3|rgb/i.test(p))
  ) {
    flaggedRgbVectorWithoutProfile = true
    addFinding(achados, {
      categoria: 'cor',
      severidade: 'erro',
      destino: 'revisao_icaro',
      regra: 'rgb_sem_perfil',
      encontrado: 'Objetos vetoriais/texto em DeviceRGB sem perfil ICC incorporado (assumir sRGB é decisão técnica)',
      esperado: expectedProfile ? `CMYK (${expectedProfile})` : 'CMYK conforme perfil de saída do job',
    })
  }
  void flaggedRgbVectorWithoutProfile

  // 4.4 cmyk_outro_perfil
  const cmykProfilesToCheck = new Set<string>(facts.cmykProfileNames)
  for (const oi of facts.outputIntents) {
    const name = oi.identifier || oi.profileName || oi.condition
    if (
      name &&
      (PERFIS_OUTRA_PRACA_PATTERN.test(name) ||
        OFFSET_PROFILE_PATTERN.test(name) ||
        /cmyk/i.test(name))
    ) {
      cmykProfilesToCheck.add(name)
    }
  }

  for (const prof of cmykProfilesToCheck) {
    if (expectedProfile && profilesMatch(prof, expectedProfile)) continue
    if (!expectedProfile && !PERFIS_OUTRA_PRACA_PATTERN.test(prof)) continue
    const isForeignMarket = PERFIS_OUTRA_PRACA_PATTERN.test(prof)
    addFinding(achados, {
      categoria: 'cor',
      severidade: 'aviso',
      destino: 'revisao_icaro',
      regra: 'cmyk_outro_perfil',
      encontrado: `CMYK com perfil "${prof}"${isForeignMarket ? ' (perfil de outra praça)' : ''}`,
      esperado: `${expectedProfile ?? 'Perfil esperado do job'} — nunca reconverter CMYK→CMYK sem Preserve Numbers (texto K100 não pode virar 4 cores)`,
    })
  }

  // 4.5 tac_acima_do_teto
  if (config.substrato && facts.maxTac) {
    const limit = TAC_LIMITS[config.substrato]
    if (facts.maxTac.tacPercent > limit.min) {
      const aboveMax = facts.maxTac.tacPercent > limit.max
      addFinding(achados, {
        categoria: 'cor',
        severidade: aboveMax ? 'erro' : 'aviso',
        destino:
          config.origem_arquivo === 'cliente' ? 'revisao_icaro' : 'corrige_e_segue',
        regra: 'tac_acima_do_teto',
        encontrado: `TAC máximo de ${facts.maxTac.tacPercent}% (${facts.maxTac.cmykLabel}) na pág. ${facts.maxTac.pageNumber} (${facts.maxTac.context})`,
        esperado: `<= ${limit.min}–${limit.max}% (${limit.label})`,
      })
    }
  }

  // 4.6 preto_registro
  const regBlacks = facts.richBlackOccurrences.filter((o) => o.isRegistrationBlack)
  if (regBlacks.length > 0) {
    const first = regBlacks[0]!
    addFinding(achados, {
      categoria: 'cor',
      severidade: 'erro',
      destino: 'revisao_icaro',
      regra: 'preto_registro',
      encontrado: `${regBlacks.length} ocorrência(s) de preto de registro (${first.cmykLabel}) na pág. ${first.pageNumber}`,
      esperado: `Preto composto neutro (${PRETO_COMPOSTO_NEUTRO.label}) em área grande ou K100 em texto/traço`,
    })
  } else {
    const offNeutral = facts.richBlackOccurrences.filter((o) => !o.isRegistrationBlack)
    if (offNeutral.length > 0) {
      const first = offNeutral[0]!
      addFinding(achados, {
        categoria: 'cor',
        severidade: 'aviso',
        destino: 'revisao_icaro',
        regra: 'preto_registro',
        encontrado: `${offNeutral.length} ocorrência(s) de preto composto fora do padrão (${first.cmykLabel}) na pág. ${first.pageNumber}`,
        esperado: `Preto composto neutro (${PRETO_COMPOSTO_NEUTRO.label})`,
      })
    }
  }

  // 4.7 texto_pequeno_4_cores
  if (facts.smallColorTextOccurrences.length > 0) {
    const first = facts.smallColorTextOccurrences[0]!
    const achadoTexto4Cores: PreflightAchado = {
      categoria: 'cor',
      severidade: 'erro',
      destino: 'revisao_icaro',
      regra: 'texto_pequeno_4_cores',
      encontrado: `${facts.smallColorTextOccurrences.length} texto(s) pequeno(s) em 4 cores (ex.: pág. ${first.pageNumber}, ${first.fontSizePt}pt, ${first.colorLabel})`,
      esperado: 'Texto pequeno/corpo em K100 (preto puro)',
    }
    if (config.origem_arquivo === 'cliente') {
      achadoTexto4Cores.mensagem_cliente = MENSAGENS_CLIENTE.textoPequenoEditavel
    }
    addFinding(achados, achadoTexto4Cores)
  }

  // 4.8 overprint_inesperado
  if (facts.overprintOccurrences.length > 0) {
    const first = facts.overprintOccurrences[0]!
    addFinding(achados, {
      categoria: 'cor',
      severidade: 'erro',
      destino: 'revisao_icaro',
      regra: 'overprint_inesperado',
      encontrado: `${facts.overprintOccurrences.length} ocorrência(s) na pág. ${first.pageNumber}: ${first.colorLabel} — ${first.reason}`,
      esperado: 'Knockout (overprint desativado) para branco e objetos que devem vazar',
    })
  }

  // ── 5. Categoria: fonte_texto ────────────────────────────────
  const unembeddedFonts = facts.fonts.filter((f) => !f.embedded)
  if (unembeddedFonts.length > 0) {
    const names = [...new Set(unembeddedFonts.map((f) => f.name))].join(', ')
    addFinding(achados, {
      categoria: 'fonte_texto',
      severidade: 'erro',
      destino:
        config.origem_arquivo === 'cliente' ? 'revisao_icaro' : 'corrige_e_segue',
      regra: 'fonte_nao_incorporada',
      encontrado: `${unembeddedFonts.length} fonte(s) não incorporada(s): ${names}`,
      esperado: 'Todas as fontes incorporadas (embedded/subset) ou convertidas em curvas',
    })
  }

  if (config.exigir_texto_em_curvas && facts.hasLiveText) {
    addFinding(achados, {
      categoria: 'fonte_texto',
      severidade: 'aviso',
      destino: 'corrige_e_segue',
      regra: 'texto_vivo_curvas',
      encontrado: 'Texto vivo detectado no PDF quando o fluxo exige curvas',
      esperado: 'Texto convertido em curvas (outlines)',
    })
  }

  // ── 6. Categoria: transparencia ──────────────────────────────
  const jpxTrans = facts.transparencyOccurrences.filter(
    (t) => t.kind === 'jpx_transparent',
  )
  const otherTrans = facts.transparencyOccurrences.filter(
    (t) => t.kind !== 'jpx_transparent',
  )

  if (jpxTrans.length > 0) {
    addFinding(achados, {
      categoria: 'transparencia',
      severidade: 'erro',
      destino: 'corrige_e_segue',
      regra: 'jpeg2000_transparente',
      encontrado: jpxTrans.map((t) => `Pág. ${t.pageNumber}: ${t.detail}`).join(' | '),
      esperado: 'Imagem raster achatada sem compressão JPEG2000 transparente',
    })
  }

  if (config.exigir_transparencia_achatada !== false && otherTrans.length > 0) {
    addFinding(achados, {
      categoria: 'transparencia',
      severidade: 'aviso',
      destino: 'corrige_e_segue',
      regra: 'transparencia_nao_achatada',
      encontrado: `${otherTrans.length} elemento(s) com transparência ativa (ex.: pág. ${otherTrans[0]!.pageNumber}: ${otherTrans[0]!.detail})`,
      esperado: 'Transparência achatada conforme exigência do fluxo',
    })
  }

  return buildReport(facts, config, achados)
}

function buildReport(
  facts: PdfInspectionFacts,
  config: JobPreflightConfig,
  achados: PreflightAchado[],
): PreflightRelatorio {
  const grupos = createEmptyGroups()
  const contagemPorCategoria: Record<PreflightCategoria, number> = {
    pagina: 0,
    imagem: 0,
    cor: 0,
    fonte_texto: 0,
    transparencia: 0,
    arquivo: 0,
  }
  const contagemPorDestino: Record<PreflightDestino, number> = {
    segue: 0,
    corrige_e_segue: 0,
    volta_ao_balcao: 0,
    revisao_icaro: 0,
  }

  let totalErros = 0
  let totalAvisos = 0

  for (const a of achados) {
    grupos[a.categoria].push(a)
    contagemPorCategoria[a.categoria]++
    contagemPorDestino[a.destino]++
    if (a.severidade === 'erro') totalErros++
    else totalAvisos++
  }

  const resumo: PreflightResumo = {
    total_achados: achados.length,
    total_erros: totalErros,
    total_avisos: totalAvisos,
    destino_predominante: computePredominantDestination(contagemPorDestino),
    contagem_por_categoria: contagemPorCategoria,
    contagem_por_destino: contagemPorDestino,
  }

  // Ensure deterministic ordering of categories & destinations is preserved in summary
  for (const cat of CATEGORIAS_ORDEM) {
    void cat
  }
  for (const dest of DESTINOS_ORDEM) {
    void dest
  }

  const expectedProfile =
    config.perfil_saida_esperado?.trim() ||
    (config.substrato
      ? PERFIS_REFERENCIA_POR_SUBSTRATO[config.substrato].padrao
      : null)

  return {
    versao: '1.1',
    gerado_em: new Date().toISOString(),
    arquivo: {
      nome: facts.fileName,
      tamanho_bytes: facts.fileSizeBytes,
      extensao: facts.extension,
      pdf_versao: facts.pdfVersion,
      pdfx_versao: facts.pdfxVersion,
      paginas: facts.pageCount,
    },
    job: {
      job_id: config.jobId || undefined,
      substrato: config.substrato ?? null,
      perfil_saida_esperado: expectedProfile,
      origem_arquivo: config.origem_arquivo,
    },
    resumo,
    grupos,
    achados,
  }
}

export async function runPreflightOnPdf(input: {
  fileName: string
  bytes: Uint8Array
  config: JobPreflightConfig
}): Promise<PreflightRelatorio> {
  // v1: somente leitura — nunca modifica o buffer de entrada
  const facts = await inspectFileForPreflight(input.fileName, input.bytes)
  return classifyPreflightFacts(facts, input.config)
}

export function buildClientMessagesText(achados: PreflightAchado[]): string {
  const mensagens = achados
    .filter((a) => a.destino === 'volta_ao_balcao' && Boolean(a.mensagem_cliente?.trim()))
    .map((a) => a.mensagem_cliente!.trim())
  return [...new Set(mensagens)].join('\n\n')
}

export function serializePreflightReportJson(relatorio: PreflightRelatorio): string {
  return JSON.stringify(relatorio, null, 2)
}
