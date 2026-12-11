import type {
  JobPreflightConfig,
  PreflightCategoria,
  PreflightDestino,
  SubstratoTipo,
} from './types'

export const CATEGORIAS_ORDEM: readonly PreflightCategoria[] = [
  'pagina',
  'imagem',
  'cor',
  'fonte_texto',
  'transparencia',
  'arquivo',
] as const

export const DESTINOS_ORDEM: readonly PreflightDestino[] = [
  'volta_ao_balcao',
  'revisao_icaro',
  'corrige_e_segue',
  'segue',
] as const

export const CATEGORIAS_META: Record<
  PreflightCategoria,
  { titulo: string; descricao: string }
> = {
  pagina: {
    titulo: 'Página & Gabarito',
    descricao: 'Tamanho final, sangria, PageBoxes e marcas de corte',
  },
  imagem: {
    titulo: 'Imagens & Resolução',
    descricao: 'PPI efetivo no tamanho final, RGB x CMYK e compressão',
  },
  cor: {
    titulo: 'Cor & Perfis ICC',
    descricao: 'Output Intent, perfis ICC por substrato, TAC, preto composto e overprint',
  },
  fonte_texto: {
    titulo: 'Fontes & Texto',
    descricao: 'Incorporação de fontes e texto vivo x curvas',
  },
  transparencia: {
    titulo: 'Transparência',
    descricao: 'Transparência não achatada e JPEG2000 transparente',
  },
  arquivo: {
    titulo: 'Arquivo & Padrão PDF',
    descricao: 'Conformidade PDF/X, sintaxe e extensão compatível com impressão',
  },
}

export const DESTINOS_META: Record<
  PreflightDestino,
  { titulo: string; resumo: string }
> = {
  segue: {
    titulo: 'Segue',
    resumo: 'Aviso leve; não bloqueia a impressão',
  },
  corrige_e_segue: {
    titulo: 'Corrige e segue',
    resumo: 'Correção automática segura (classificação na v1)',
  },
  volta_ao_balcao: {
    titulo: 'Volta ao balcão',
    resumo: 'Falta informação ou arquivo do cliente; atendimento resolve',
  },
  revisao_icaro: {
    titulo: 'Revisão Ícaro',
    resumo: 'Decisão técnica necessária antes de imprimir',
  },
}

/**
 * Parâmetros oficiais de regra (v1 + Adendo v1.1):
 * - TAC: couché 300–330% / não revestido 260–280% / toner 240–280%
 * - Preto composto neutro: C50 M40 Y40 K100
 * - Texto pequeno: K100
 * - PPI efetivo: 300–350 em papelaria, piso ~240–250
 */
export const TAC_LIMITS: Record<
  SubstratoTipo,
  { min: number; max: number; label: string }
> = {
  couche: {
    min: 300,
    max: 330,
    label: 'Couché / revestido (300–330%)',
  },
  nao_revestido: {
    min: 260,
    max: 280,
    label: 'Não revestido / offset (260–280%)',
  },
  toner: {
    min: 240,
    max: 280,
    label: 'Toner digital (240–280%)',
  },
}

export const PRETO_COMPOSTO_NEUTRO = {
  c: 50,
  m: 40,
  y: 40,
  k: 100,
  label: 'C50 M40 Y40 K100',
} as const

export const PPI_PARAMS = {
  pisoMin: 240,
  pisoMax: 250,
  idealMin: 300,
  idealMax: 350,
} as const

export const PERFIS_REFERENCIA_POR_SUBSTRATO: Record<
  SubstratoTipo,
  { padrao: string | null; sugestoes: string[]; nota: string }
> = {
  couche: {
    padrao: 'FOGRA39',
    sugestoes: ['FOGRA39', 'PSO Coated v3 (FOGRA51)'],
    nota: 'Fluxo offset BR: FOGRA39 como referência mais aceita; PSO Coated v3 (FOGRA51) quando confirmado.',
  },
  nao_revestido: {
    padrao: 'PSO Uncoated v3 (FOGRA52)',
    sugestoes: ['PSO Uncoated v3 (FOGRA52)'],
    nota: 'Não revestido / offset: PSO Uncoated v3 (FOGRA52) como referência.',
  },
  toner: {
    padrao: null,
    sugestoes: ['AccurioPress C4080'],
    nota: 'Toner digital: configurar perfil_saida_esperado do equipamento; nunca assumir perfil offset.',
  },
}

export const SUBSTRATOS_LABEL: Record<SubstratoTipo, string> = {
  couche: 'Couché / Revestido',
  nao_revestido: 'Não Revestido / Offset',
  toner: 'Toner Digital (ex.: AccurioPress C4080)',
}

export const PERFIS_OUTRA_PRACA_PATTERN =
  /swop|gracol|japan\s*color|snap|cgats/i

export const OFFSET_PROFILE_PATTERN =
  /fogra\s*(39|51|52)|iso\s*coated|pso\s*(coated|uncoated)|coated\s*fogra/i

export const DEFAULT_JOB_PREFLIGHT_CONFIG: JobPreflightConfig = {
  jobId: '',
  substrato: 'couche',
  perfil_saida_esperado: 'FOGRA39',
  origem_arquivo: 'cliente',
  formato_esperado_mm: null,
  sangria_esperada_mm: 3,
  exigir_transparencia_achatada: true,
  exigir_texto_em_curvas: false,
  exigir_marcas_corte: false,
  exigir_pdfx: true,
}

export const MENSAGENS_CLIENTE = {
  ppiBaixo:
    'A foto enviada está em baixa resolução para este tamanho. Pode enviar o arquivo original?',
  compressaoExcessiva:
    'A imagem enviada perdeu qualidade pela compressão (como envio por WhatsApp). Pode enviar o arquivo original sem compactação?',
  rgbFoto:
    'A imagem veio em RGB (cor de tela). Para imprimir, as cores podem mudar um pouco. Se tiver o arquivo original ou em CMYK, pode enviar? Se não tiver, imprimimos assim mesmo com essa diferença.',
  substratoNaoInformado:
    '[Uso interno — atendimento] Confirmar o papel/substrato do pedido antes de fechar o arquivo.',
  extensaoIncompativel: (ext: string) =>
    `O arquivo enviado (${ext || 'formato incompatível'}) não é adequado para impressão. Pode enviar o PDF fechado ou o arquivo editável original?`,
  arquivoQuebrado:
    'Não foi possível abrir o arquivo PDF porque ele está corrompido ou incompleto. Pode gerar e enviar o PDF novamente?',
  textoPequenoEditavel:
    'O arquivo veio com textos pequenos em 4 cores. Se tiver o arquivo editável ou puder exportar o PDF com o texto pequeno em preto puro (K100), pode enviar?',
} as const
