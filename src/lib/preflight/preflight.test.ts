import { describe, expect, it } from 'vitest'
import {
  CATEGORIAS_ORDEM,
  SYNTHETIC_BALCAO_SAMPLES,
  buildClientMessagesText,
  runPreflightOnPdf,
  serializePreflightReportJson,
  type JobPreflightConfig,
  type PreflightCategoria,
} from './index'

function getSample(id: string) {
  const sample = SYNTHETIC_BALCAO_SAMPLES.find((s) => s.id === id)
  if (!sample) throw new Error(`Sample ${id} not found`)
  return sample
}

describe('Módulo de Preflight Categorizado (v1 + Adendo v1.1 cor/ICC)', () => {
  it('não modifica os bytes do PDF de entrada (v1 somente leitura)', async () => {
    const sample = getSample('cmyk-swop-cor')
    const bytes = sample.buildBytes()
    const snapshot = new Uint8Array(bytes)

    await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes,
      config: sample.defaultConfig,
    })

    expect(bytes).toEqual(snapshot)
  })

  it('classifica PDF com foto RGB de WhatsApp/celular (142 ppi) para volta_ao_balcao com mensagens claras', async () => {
    const sample = getSample('whatsapp-rgb')
    const relatorio = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes: sample.buildBytes(),
      config: sample.defaultConfig,
    })

    expect(relatorio.resumo.destino_predominante).toBe('volta_ao_balcao')
    const ppiFinding = relatorio.achados.find((a) => a.regra === 'ppi_efetivo_minimo')
    expect(ppiFinding).toBeDefined()
    expect(ppiFinding?.categoria).toBe('imagem')
    expect(ppiFinding?.severidade).toBe('erro')
    expect(ppiFinding?.destino).toBe('volta_ao_balcao')
    expect(ppiFinding?.encontrado).toContain('142 ppi')
    expect(ppiFinding?.mensagem_cliente).toBeTruthy()

    const rgbFinding = relatorio.achados.find((a) => a.regra === 'rgb_sem_perfil')
    expect(rgbFinding?.categoria).toBe('cor')
    expect(rgbFinding?.destino).toBe('volta_ao_balcao')
    expect(rgbFinding?.mensagem_cliente).toContain('RGB')

    const clientText = buildClientMessagesText(relatorio.achados)
    expect(clientText.length).toBeGreaterThan(20)
  })

  it('aprova PDF/X-1a limpo com Output Intent FOGRA39, sangria 3mm, marcas de corte e K100', async () => {
    const sample = getSample('pdfx-fogra39')
    const relatorio = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes: sample.buildBytes(),
      config: sample.defaultConfig,
    })

    expect(relatorio.arquivo.pdfx_versao).toBe('PDF/X-1a:2001')
    expect(relatorio.resumo.total_erros).toBe(0)
    expect(relatorio.resumo.total_avisos).toBe(0)
    expect(relatorio.resumo.destino_predominante).toBe('segue')
  })

  it('classifica CMYK de outra praça (SWOP), TAC > 330%, preto de registro, texto 4 cores e overprint como revisao_icaro sem mensagem de perfil ao cliente', async () => {
    const sample = getSample('cmyk-swop-cor')
    const relatorio = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes: sample.buildBytes(),
      config: sample.defaultConfig,
    })

    const swopOutIntent = relatorio.achados.find((a) => a.regra === 'output_intent_ausente')
    expect(swopOutIntent?.destino).toBe('revisao_icaro')
    expect(swopOutIntent?.encontrado).toContain('SWOP')
    expect(swopOutIntent?.mensagem_cliente).toBeUndefined()

    const cmykOutro = relatorio.achados.find((a) => a.regra === 'cmyk_outro_perfil')
    expect(cmykOutro?.destino).toBe('revisao_icaro')
    expect(cmykOutro?.esperado).toContain('Preserve Numbers')
    expect(cmykOutro?.mensagem_cliente).toBeUndefined()

    const tac = relatorio.achados.find((a) => a.regra === 'tac_acima_do_teto')
    expect(tac?.severidade).toBe('erro')
    expect(tac?.destino).toBe('revisao_icaro')
    expect(tac?.encontrado).toContain('400%')

    const regBlack = relatorio.achados.find((a) => a.regra === 'preto_registro')
    expect(regBlack?.severidade).toBe('erro')
    expect(regBlack?.destino).toBe('revisao_icaro')
    expect(regBlack?.esperado).toContain('C50 M40 Y40 K100')

    const texto4c = relatorio.achados.find((a) => a.regra === 'texto_pequeno_4_cores')
    expect(texto4c?.severidade).toBe('erro')
    expect(texto4c?.destino).toBe('revisao_icaro')
    expect(texto4c?.mensagem_cliente).toContain('K100')

    const overprint = relatorio.achados.find((a) => a.regra === 'overprint_inesperado')
    expect(overprint?.severidade).toBe('erro')
    expect(overprint?.destino).toBe('revisao_icaro')

    const fontUnemb = relatorio.achados.find((a) => a.regra === 'fonte_nao_incorporada')
    expect(fontUnemb?.categoria).toBe('fonte_texto')
    expect(fontUnemb?.destino).toBe('revisao_icaro')
  })

  it('classifica arquivo interno com Display P3, sRGB, transparência, JPEG2000 transparente e TAC alto como corrige_e_segue', async () => {
    const sample = getSample('interno-p3-transparencia')
    const relatorio = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes: sample.buildBytes(),
      config: sample.defaultConfig,
    })

    const rgbComPerfil = relatorio.achados.filter((a) => a.regra === 'rgb_com_perfil')
    expect(rgbComPerfil.length).toBeGreaterThanOrEqual(2)
    for (const item of rgbComPerfil) {
      expect(item.severidade).toBe('aviso')
      expect(item.destino).toBe('corrige_e_segue')
      expect(item.esperado).toContain('Intent sugerido')
    }
    expect(rgbComPerfil.some((a) => a.esperado.includes('Perceptual'))).toBe(true)
    expect(rgbComPerfil.some((a) => a.esperado.includes('Relative Colorimetric + BPC'))).toBe(true)

    const tac = relatorio.achados.find((a) => a.regra === 'tac_acima_do_teto')
    expect(tac?.destino).toBe('corrige_e_segue')

    const jpx = relatorio.achados.find((a) => a.regra === 'jpeg2000_transparente')
    expect(jpx?.categoria).toBe('transparencia')
    expect(jpx?.severidade).toBe('erro')
    expect(jpx?.destino).toBe('corrige_e_segue')

    const trans = relatorio.achados.find((a) => a.regra === 'transparencia_nao_achatada')
    expect(trans?.categoria).toBe('transparencia')
    expect(trans?.destino).toBe('corrige_e_segue')

    const textoVivo = relatorio.achados.find((a) => a.regra === 'texto_vivo_curvas')
    expect(textoVivo?.categoria).toBe('fonte_texto')
    expect(textoVivo?.destino).toBe('corrige_e_segue')
  })

  it('trata substrato ausente e toner digital sem assumir perfil offset', async () => {
    const sample = getSample('pdfx-fogra39')
    const bytes = sample.buildBytes()

    const semSubstrato: JobPreflightConfig = {
      substrato: null,
      origem_arquivo: 'cliente',
    }
    const relSem = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes,
      config: semSubstrato,
    })
    const subFinding = relSem.achados.find((a) => a.regra === 'substrato_nao_informado')
    expect(subFinding?.destino).toBe('volta_ao_balcao')
    expect(subFinding?.mensagem_cliente).toBeTruthy()
    expect(relSem.achados.some((a) => a.regra === 'tac_acima_do_teto')).toBe(false)

    const tonerSemPerfil: JobPreflightConfig = {
      substrato: 'toner',
      perfil_saida_esperado: '',
      origem_arquivo: 'cliente',
    }
    const relTonerSem = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes,
      config: tonerSemPerfil,
    })
    const tonerMissing = relTonerSem.achados.find(
      (a) => a.regra === 'perfil_saida_esperado_ausente',
    )
    expect(tonerMissing?.destino).toBe('revisao_icaro')

    const tonerComOffset: JobPreflightConfig = {
      substrato: 'toner',
      perfil_saida_esperado: 'FOGRA39',
      origem_arquivo: 'cliente',
    }
    const relTonerOffset = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes,
      config: tonerComOffset,
    })
    expect(
      relTonerOffset.achados.some((a) => a.regra === 'perfil_offset_em_toner'),
    ).toBe(true)

    const tonerConfigurado: JobPreflightConfig = {
      substrato: 'toner',
      perfil_saida_esperado: 'AccurioPress C4080',
      origem_arquivo: 'cliente',
    }
    const relTonerOk = await runPreflightOnPdf({
      fileName: sample.fileName,
      bytes,
      config: tonerConfigurado,
    })
    const divToner = relTonerOk.achados.find((a) => a.regra === 'output_intent_ausente')
    expect(divToner?.destino).toBe('revisao_icaro')
    expect(divToner?.esperado).toBe('AccurioPress C4080')
  })

  it('classifica extensão incompatível (.png) e PDF corrompido como volta_ao_balcao e cobre todas as 6 categorias', async () => {
    const seenCategories = new Set<PreflightCategoria>()

    for (const sample of SYNTHETIC_BALCAO_SAMPLES) {
      const rel = await runPreflightOnPdf({
        fileName: sample.fileName,
        bytes: sample.buildBytes(),
        config: sample.defaultConfig,
      })

      for (const a of rel.achados) {
        seenCategories.add(a.categoria)
        if (a.destino === 'volta_ao_balcao') {
          expect(a.mensagem_cliente?.trim().length).toBeGreaterThan(0)
        }
      }

      const json = serializePreflightReportJson(rel)
      expect(() => JSON.parse(json)).not.toThrow()
    }

    for (const cat of CATEGORIAS_ORDEM) {
      expect(seenCategories.has(cat)).toBe(true)
    }
  })
})
