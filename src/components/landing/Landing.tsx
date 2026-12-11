// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { useState } from 'react'
import {
  ArrowRight,
  Shapes,
  Type,
  Image as ImageIcon,
  Download,
  Smartphone,
  Layers,
  Sparkles,
  Palette,
  Undo2,
  Presentation,
  Printer,
  Video,
  Ruler,
  Heart,
  Star,
  Users,
  Bot,
  Server,
  ChevronDown,
  Check,
} from 'lucide-react'
import { Github, Instagram } from '@/components/icons/BrandIcons'
import { useAppStore } from '@/store/app-store'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth/client'

// ── Editor mockup (IBD studio chrome) ─────────────────────────

function EditorMockup() {
  return (
    <div className="relative w-full aspect-[16/10] rounded-xl border border-[#2e333d] bg-[#20232a] shadow-2xl overflow-hidden">
      {/* window chrome */}
      <div className="flex items-center gap-2 px-4 py-2.5 bg-[#181a1f] border-b border-[#2e333d]">
        <span className="h-2.5 w-2.5 rounded-full bg-[#f29ca6]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#e5a93c]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#52b788]" />
        <span className="ml-3 px-2.5 py-0.5 rounded bg-[#282c35] border border-[#3a404d] font-mono text-[10px] text-[#b6bcc8]">
          90 × 50 mm · Sangria 3 mm · 300 DPI · SRA3 (21 up)
        </span>
      </div>
      <div className="flex h-[calc(100%-37px)]">
        {/* dark rail */}
        <div className="w-12 bg-[#181a1f] border-r border-[#2e333d] flex flex-col items-center pt-3 gap-3">
          {[Printer, Shapes, Type, ImageIcon, Layers].map((Icon, i) => (
            <div
              key={i}
              className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                i === 0 ? 'bg-[#282c35] text-[#f0c419] border border-[#3a404d]' : 'text-[#8890a0]'
              }`}
            >
              <Icon size={15} />
            </div>
          ))}
        </div>
        {/* panel */}
        <div className="w-20 sm:w-28 bg-[#20232a] border-r border-[#2e333d] p-2.5 grid grid-cols-2 gap-2 content-start">
          {['#f0c419', '#68a8e8', '#52b788', '#e5a93c', '#f29ca6', '#e4e7ee'].map((c) => (
            <div key={c} className="aspect-square rounded-md border border-[#3a404d]" style={{ background: c }} />
          ))}
        </div>
        {/* canvas workspace */}
        <div className="flex-1 bg-[#14161a] flex items-center justify-center p-4">
          <div className="relative w-52 h-36 sm:w-72 sm:h-44 rounded-md overflow-hidden shadow-lg border border-[#3a404d] bg-[#20232a] p-4 flex flex-col justify-between">
            {/* bleed / trim / safe lines */}
            <div className="absolute inset-1.5 border border-dashed border-[#f29ca6]/70 pointer-events-none" />
            <div className="absolute inset-3 border border-[#f0c419]/90 pointer-events-none" />
            <div className="relative z-10 flex items-center justify-between">
              <div className="h-3 w-20 rounded bg-[#f0c419]" />
              <div className="font-mono text-[9px] text-[#68a8e8]">TRIM 90×50</div>
            </div>
            <div className="relative z-10 space-y-1.5">
              <div className="h-3.5 rounded bg-[#e4e7ee]" style={{ width: '72%' }} />
              <div className="h-2.5 rounded bg-[#8890a0]/60" style={{ width: '48%' }} />
            </div>
            <div className="relative z-10 flex items-center justify-between">
              <div className="h-3.5 w-16 rounded bg-[#282c35] border border-[#3a404d]" />
              <div className="font-mono text-[9px] text-[#52b788]">78.2% APROVEIT.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Feature cards ────────────────────────────────────────────

const FEATURES = [
  {
    icon: Ruler,
    title: 'Editor em milímetros (mm)',
    text: 'Alterne entre modo Digital (px) e Impresso (mm) com 150/300 DPI, sangria, margem de segurança e réguas calibradas em milímetros.',
  },
  {
    icon: Printer,
    title: 'Imposição direta & Preflight',
    text: 'Sugestão automática de folhas (Nobel T9/T8/T4, SRA3, A3, 66×96, 76×112), corte misto 0°+90°, pinça e checagem de DPI.',
  },
  {
    icon: Shapes,
    title: 'Editor vetorial e raster',
    text: 'Formas, linhas, tabelas, gráficos, QR Code, stickers e imagens com transformação fluida e guias inteligentes.',
  },
  {
    icon: Type,
    title: 'Tipografia & Fontes TTF',
    text: '369 famílias Google Fonts com carregamento sob demanda e incorporação real de subconjuntos TTF no PDF exportado.',
  },
  {
    icon: Palette,
    title: '366 templates gratuitos',
    text: 'Cartões, panfletos, cartazes, apresentações, posts sociais, logos e miniaturas prontos para personalizar sem marca d’água.',
  },
  {
    icon: Layers,
    title: 'Camadas, animações e áudio',
    text: 'Controle completo de camadas, grupos, animações por elemento, transições de página e efeitos sonoros.',
  },
  {
    icon: Download,
    title: 'Exportação digital + gráfica',
    text: 'PNG, JPG, WebP, SVG, PDF vetorial, PDF Imposto com marcas de corte e registro, PPTX, GIF animado e Vídeo.',
  },
  {
    icon: Smartphone,
    title: 'Desktop, tablet e celular',
    text: 'Interface técnica adaptativa com suporte a toque, zoom por gestos e salvamento automático local ou em banco.',
  },
]

const BIG_FEATURES = [
  {
    icon: Printer,
    title: 'Da arte à folha imposta em 1 clique',
    text: 'Desenhe sua peça em mm com sangria, escolha a melhor folha sugerida pelo motor Folha e exporte o PDF vetorial já montado com marcas de corte, registro e rodapé de oficina.',
  },
  {
    icon: Users,
    title: 'Colaboração & Digital completo',
    text: 'Edição colaborativa em tempo real, comentários por pino, 366 templates, animações, vídeo/GIF, PPTX e kits de marca — tudo preservado e gratuito.',
  },
  {
    icon: Bot,
    title: 'IA com sua chave (BYOK) & MCP',
    text: 'Remoção de fundo local no navegador, geração de texto e camadas mágicas usando suas próprias chaves de API, além de servidor MCP e REST API v1.',
  },
]

const TEMPLATE_SHOWCASE = [
  { label: 'Cartão 90×50 mm', from: '#20232a', to: '#282c35', icon: Printer, title: 'IMPRESSO MM' },
  { label: 'Post Social', from: '#20232a', to: '#181a1f', icon: Instagram, title: 'CAMPANHA' },
  { label: 'Apresentação', from: '#282c35', to: '#20232a', icon: Presentation, title: 'DECK 16:9' },
  { label: 'Cartaz A3', from: '#f0c419', to: '#ddb211', icon: Printer, title: 'EVENTO A3', dark: true },
  { label: 'Vídeo / Reels', from: '#14161a', to: '#20232a', icon: Video, title: 'MOTION' },
  { label: 'Identidade', from: '#20232a', to: '#282c35', icon: Server, title: 'BRAND KIT' },
]

const FAQ = [
  {
    q: 'O Folha DesignProd substitui a criação digital ou o cálculo de imposição?',
    a: 'Ele une os dois: você mantém todos os recursos digitais (posts, vídeos, GIF, PPTX, SVG, IA) e ganha o modo Impresso em milímetros com sangria, sugestão de folhas, preflight e exportação de PDF vetorial imposto.',
  },
  {
    q: 'Preciso criar conta para usar?',
    a: 'Não. Você pode abrir o editor e começar imediatamente. Contas gratuitas são opcionais para organizar pastas, histórico de versões e chaves de IA.',
  },
  {
    q: 'Como funciona a exportação de PDF Imposto?',
    a: 'O motor transforma a sua página em um Form XObject vetorial dentro do PDF e replica cada unidade conforme as coordenadas do motor IBD Folha (incluindo corte misto 0°+90°), adicionando marcas de corte, registro e rodapé técnico.',
  },
  {
    q: 'Posso conectar agentes de IA via MCP?',
    a: 'Sim. O endpoint /api/mcp e a API REST v1 permitem que agentes criem e editem designs via token pessoal ou de operador.',
  },
]

function FaqItem({ q, a, defaultOpen = false }: { q: string; a: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-xl border border-[#2e333d] bg-[#20232a] overflow-hidden">
      <button
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-[#e4e7ee]"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="text-[15px] font-bold">{q}</span>
        <ChevronDown size={17} className={`shrink-0 text-[#8890a0] transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <p className="px-5 pb-5 text-sm text-[#b6bcc8] leading-relaxed">{a}</p>}
    </div>
  )
}

export function Landing() {
  const goDashboard = useAppStore((s) => s.goDashboard)
  const { user } = useAuth()

  return (
    <div className="min-h-screen flex flex-col bg-[#181a1f] text-[#e4e7ee]">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-50 border-b border-[#2e333d] bg-[#181a1f]/92 backdrop-blur-lg">
        <nav className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Folha DesignProd home">
            <Logo size={30} />
          </button>
          <div className="hidden md:flex items-center gap-1 text-sm font-medium text-[#b6bcc8]">
            <a href="#features" className="px-3 py-2 rounded-lg hover:bg-[#282c35] hover:text-[#e4e7ee] transition">Recursos</a>
            <a href="#collab" className="px-3 py-2 rounded-lg hover:bg-[#282c35] hover:text-[#e4e7ee] transition">Fluxo F2</a>
            <a href="#templates" className="px-3 py-2 rounded-lg hover:bg-[#282c35] hover:text-[#e4e7ee] transition">Formatos</a>
            <a href="#faq" className="px-3 py-2 rounded-lg hover:bg-[#282c35] hover:text-[#e4e7ee] transition">FAQ</a>
            <a href="#opensource" className="px-3 py-2 rounded-lg hover:bg-[#282c35] hover:text-[#e4e7ee] transition">Código aberto</a>
          </div>
          <div className="flex items-center gap-2">
            <a href="https://github.com/icarobragaotaviano/ibd-folha-designprod" target="_blank" rel="noreferrer">
              <Button variant="ghost" size="sm" className="rounded-lg text-[#b6bcc8] hover:text-[#e4e7ee] hover:bg-[#282c35] gap-1.5">
                <Github size={16} /> <span className="hidden sm:inline">GitHub</span>
              </Button>
            </a>
            {user && (
              <span className="hidden sm:inline font-mono text-xs text-[#8890a0]">
                @{user.username}
              </span>
            )}
            <Button size="sm" className="btn-cv rounded-lg px-4" onClick={goDashboard}>
              {user ? 'Meus projetos' : 'Abrir estúdio'}
            </Button>
          </div>
        </nav>
      </header>

      <main className="flex-1">
        {/* ── Hero ── */}
        <section className="relative overflow-hidden border-b border-[#2e333d]">
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pt-14 pb-20 sm:pt-20 sm:pb-24 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#3a404d] bg-[#20232a] px-4 py-1.5 font-mono text-[11px] font-semibold text-[#f0c419] animate-fade-up">
              <Sparkles size={13} /> SUÍTE IBD · DESIGN DIGITAL + ARTE EM MM + IMPOSIÇÃO DIRETA
            </div>
            <h1 className="mt-6 text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.06] text-[#e4e7ee] animate-fade-up delay-100">
              Crie em pixels ou milímetros.
              <br />
              <span className="text-[#f0c419]">Imponha direto para a gráfica.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-[#b6bcc8] animate-fade-up delay-200">
              O Folha DesignProd une um estúdio completo de criação digital (templates, vetores, vídeo, GIF, PPTX e IA)
              com edição técnica em milímetros, sangria, sugestão automática de folha e exportação de PDF vetorial imposto.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 animate-fade-up delay-300">
              <Button size="lg" className="btn-cv rounded-lg px-8 text-base h-12 gap-2" onClick={goDashboard}>
                Abrir Estúdio Agora <ArrowRight size={18} />
              </Button>
              <a href="https://github.com/icarobragaotaviano/ibd-folha-designprod" target="_blank" rel="noreferrer" className="w-full sm:w-auto">
                <Button size="lg" variant="outline" className="rounded-lg border-[#3a404d] bg-[#20232a] text-[#e4e7ee] hover:bg-[#282c35] px-8 text-base h-12 gap-2 w-full sm:w-auto">
                  <Github size={18} /> Ver Repositório
                </Button>
              </a>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#8890a0] animate-fade-up delay-300">
              {['Modo Digital (px) + Impresso (mm)', 'Marcas de corte & registro vetoriais', 'Exportação em 9 formatos', 'Sem marca d’água'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-[#52b788]" /> {t}
                </span>
              ))}
            </div>
            <div className="mt-12 sm:mt-16 animate-fade-up delay-300">
              <EditorMockup />
            </div>
          </div>
        </section>

        {/* ── Stats strip ── */}
        <section className="border-b border-[#2e333d] bg-[#20232a]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid grid-cols-2 sm:grid-cols-5 gap-6 text-center">
            {[
              ['MIT', 'licença aberta'],
              ['369', 'fontes Google'],
              ['366', 'templates'],
              ['150/300', 'DPI em mm'],
              ['9', 'formatos export'],
            ].map(([num, label]) => (
              <div key={label}>
                <div className="text-3xl sm:text-4xl font-extrabold font-mono text-[#f0c419]">{num}</div>
                <div className="mt-1 text-xs font-mono uppercase tracking-wider text-[#8890a0]">{label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Big differentiators ── */}
        <section id="collab" className="mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24">
          <div className="text-center">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Do layout criativo à <span className="text-[#f0c419]">chaparia e guilhotina</span>
            </h2>
            <p className="mt-4 text-[#b6bcc8] max-w-2xl mx-auto">
              Tudo em um só ambiente: criação visual completa, cálculo real de folhas IBD e fechamento de PDF pronto para produção.
            </p>
          </div>
          <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-5">
            {BIG_FEATURES.map((f) => (
              <div
                key={f.title}
                className="group rounded-xl border border-[#2e333d] bg-[#20232a] p-7 hover:border-[#f0c419]/60 transition-all"
              >
                <div className="h-11 w-11 rounded-lg bg-[#282c35] border border-[#3a404d] flex items-center justify-center text-[#f0c419]">
                  <f.icon size={21} />
                </div>
                <h3 className="mt-5 text-lg font-bold text-[#e4e7ee]">{f.title}</h3>
                <p className="mt-2.5 text-sm text-[#b6bcc8] leading-relaxed">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Features grid ── */}
        <section id="features" className="bg-[#14161a] border-y border-[#2e333d]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24">
            <h2 className="text-center text-3xl sm:text-4xl font-extrabold tracking-tight">
              Arsenal completo para <span className="text-[#f0c419]">design e pré-impressão</span>
            </h2>
            <p className="mt-4 text-center text-[#b6bcc8] max-w-2xl mx-auto">
              Recursos profissionais de estúdio digital somados ao motor de aproveitamento gráfico do IBD Folha.
            </p>
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="group rounded-xl border border-[#2e333d] bg-[#20232a] p-6 hover:border-[#68a8e8]/60 transition-all"
                >
                  <div className="h-10 w-10 rounded-lg flex items-center justify-center bg-[#282c35] border border-[#3a404d] text-[#f0c419]">
                    <f.icon size={19} />
                  </div>
                  <h3 className="mt-4 font-bold text-[#e4e7ee]">{f.title}</h3>
                  <p className="mt-2 text-sm text-[#b6bcc8] leading-relaxed">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Templates ── */}
        <section id="templates" className="py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="text-center">
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                Formatos <span className="text-[#f0c419]">digitais e gráficos</span>
              </h2>
              <p className="mt-4 text-[#b6bcc8] max-w-2xl mx-auto">
                Comece com templates prontos ou ative o modo Impresso (mm) para cartões, panfletos, tags, cartazes e grandes formatos.
              </p>
            </div>
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {TEMPLATE_SHOWCASE.map((t) => (
                <button
                  key={t.label}
                  onClick={goDashboard}
                  className="group text-left"
                  aria-label={`Open ${t.label}`}
                >
                  <div
                    className="aspect-[4/5] rounded-xl overflow-hidden border border-[#2e333d] group-hover:border-[#f0c419] transition-all flex flex-col items-center justify-center gap-3"
                    style={{ background: `linear-gradient(140deg, ${t.from}, ${t.to})` }}
                  >
                    <t.icon size={22} className={t.dark ? 'text-[#16181d]' : 'text-[#f0c419]'} />
                    <div className={`text-xs font-mono font-bold tracking-wider ${t.dark ? 'text-[#16181d]' : 'text-[#e4e7ee]'}`}>
                      {t.title}
                    </div>
                  </div>
                  <div className="mt-2 text-sm font-medium text-center text-[#b6bcc8] group-hover:text-[#f0c419] transition-colors">
                    {t.label}
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-10 text-center">
              <Button variant="outline" className="rounded-lg border-[#3a404d] bg-[#20232a] text-[#e4e7ee] hover:bg-[#282c35] px-6 gap-2" onClick={goDashboard}>
                Explorar todos os templates <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section id="faq" className="bg-[#14161a] border-y border-[#2e333d] py-16 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-center text-3xl sm:text-4xl font-extrabold tracking-tight">
              Perguntas <span className="text-[#f0c419]">frequentes</span>
            </h2>
            <div className="mt-10 space-y-3">
              {FAQ.map((f, i) => (
                <FaqItem key={f.q} q={f.q} a={f.a} defaultOpen={i === 0} />
              ))}
            </div>
          </div>
        </section>

        {/* ── Open source ── */}
        <section id="opensource" className="mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24">
          <div className="grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#3a404d] bg-[#20232a] px-4 py-1.5 font-mono text-xs font-semibold text-[#f0c419]">
                <Star size={14} /> CÓDIGO ABERTO · VERCEL READY
              </div>
              <h2 className="mt-5 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                Infraestrutura aberta para <span className="text-[#f0c419]">produção gráfica</span>
              </h2>
              <p className="mt-5 text-[#b6bcc8] leading-relaxed">
                Construído em Next.js, TypeScript e Konva com motor de imposição IBD Folha e licença MIT.
                Faça deploy direto na Vercel ou hospede em sua própria infraestrutura.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <a href="https://github.com/icarobragaotaviano/ibd-folha-designprod" target="_blank" rel="noreferrer">
                  <Button size="lg" className="btn-cv rounded-lg px-8 gap-2 h-12 w-full sm:w-auto">
                    <Github size={18} /> Ver código-fonte
                  </Button>
                </a>
                <Button
                  size="lg"
                  variant="outline"
                  className="rounded-lg border-[#3a404d] bg-[#20232a] text-[#e4e7ee] hover:bg-[#282c35] px-8 h-12 w-full sm:w-auto"
                  onClick={goDashboard}
                >
                  Testar agora
                </Button>
              </div>
            </div>
            <div className="rounded-xl border border-[#2e333d] bg-[#20232a] overflow-hidden shadow-xl">
              <div className="flex items-center gap-2 px-4 py-2.5 bg-[#181a1f] border-b border-[#2e333d]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#f29ca6]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#e5a93c]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#52b788]" />
                <span className="ml-2 font-mono text-xs text-[#8890a0]">terminal — ibd-folha-designprod</span>
              </div>
              <div className="font-mono text-xs sm:text-sm leading-relaxed bg-[#14161a] p-5 overflow-x-auto">
                <div className="text-[#8890a0]"># clone e execute o Folha DesignProd</div>
                <div><span className="text-[#f0c419]">$</span> <span className="text-[#e4e7ee]">git clone https://github.com/icarobragaotaviano/ibd-folha-designprod</span></div>
                <div><span className="text-[#f0c419]">$</span> <span className="text-[#e4e7ee]">cd ibd-folha-designprod &amp;&amp; npm install</span></div>
                <div><span className="text-[#f0c419]">$</span> <span className="text-[#e4e7ee]">npm run dev</span></div>
                <div className="mt-3 text-[#52b788]">✓ pronto em http://localhost:3000</div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Final CTA ── */}
        <section className="relative overflow-hidden border-t border-[#2e333d] bg-[#20232a]">
          <div className="relative mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-20 text-center">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Pronto para criar e <span className="text-[#f0c419]">fechar arquivo</span>?
            </h2>
            <p className="mt-4 text-[#b6bcc8]">
              Sem assinatura, sem marca d’água. Abra o estúdio e produza em digital ou milímetros agora.
            </p>
            <Button size="lg" className="btn-cv rounded-lg px-10 text-base h-12 gap-2 mt-8" onClick={goDashboard}>
              Começar agora <ArrowRight size={18} />
            </Button>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="mt-auto border-t border-[#2e333d] bg-[#181a1f]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo size={24} />
            <span className="text-xs font-mono text-[#8890a0]">
              © 2026 IBD Folha DesignProd · MIT License (ver THIRD_PARTY_NOTICES.md)
            </span>
          </div>
          <div className="flex items-center gap-5 text-sm text-[#8890a0]">
            <a href="https://github.com/icarobragaotaviano/ibd-folha-designprod" target="_blank" rel="noreferrer" className="hover:text-[#e4e7ee] transition-colors inline-flex items-center gap-1.5">
              <Github size={15} /> GitHub
            </a>
            <a href="#features" className="hover:text-[#e4e7ee] transition-colors">Recursos</a>
            <a href="#faq" className="hover:text-[#e4e7ee] transition-colors">FAQ</a>
            <Heart size={13} className="text-[#f0c419]" />
          </div>
        </div>
      </footer>
    </div>
  )
}
