// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import {
  Search,
  Plus,
  MoreHorizontal,
  Pencil,
  Copy,
  Trash2,
  RotateCcw,
  ChevronDown,
  Printer,
  Square,
  FileImage,
  LayoutGrid,
  FolderOpen,
  CircleHelp,
  AlertTriangle,
  Folder,
  FolderPlus,
  FolderMinus,
  Check,
  SlidersHorizontal,
  Maximize,
  Monitor,
  Loader2,
  HardDriveDownload,
  Cloud,
  Upload,
  Tag,
  Ruler,
  ShieldCheck,
  Hash,
  Wrench,
} from 'lucide-react'
import { useAppStore } from '@/store/app-store'
import { useEditorStore } from '@/store/editor-store'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createPage } from '@/lib/types'
import { DEFAULT_PRINT_SPEC, artboardSizePx, type PrintDpi, type PrintSpec } from '@/lib/imposition/units'
import { importAdvancedFile } from '@/lib/studio/file-import'
import { fetchDriveStatus, type DriveFileListItem } from '@/lib/drive/browser-upload'
import { cn } from '@/lib/utils'
import {
  ApiError,
  createDesign,
  createFolder,
  deleteDesign,
  deleteDesignForever,
  deleteFolder,
  duplicateDesign,
  fetchDesign,
  listTrash,
  moveDesignToFolder,
  renameDesign,
  renameFolder,
  restoreDesign,
  timeAgo,
  useDesigns,
  useFolders,
  type DesignMeta,
} from './hooks'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/hooks/use-toast'

const PROJECTS_FIRST_KEY = 'canvix-dashboard-projects-first'

/**
 * "Show projects first" as an external store for useSyncExternalStore —
 * the React pattern for state owned by the platform instead of React.
 * localStorage is the source of truth: the toggle writes it and pings
 * the subscribers, and a cross-tab change arrives as a 'storage' event.
 * The server snapshot is false, so hydration renders the default order
 * and the saved order applies after mount — no setState-in-effect, no
 * hydration mismatch.
 */
const projectsFirstListeners = new Set<() => void>()

function subscribeProjectsFirst(listener: () => void) {
  projectsFirstListeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROJECTS_FIRST_KEY) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    projectsFirstListeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function readProjectsFirst(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(PROJECTS_FIRST_KEY) === 'true'
  } catch {
    return false
  }
}

function writeProjectsFirst(value: boolean) {
  try {
    window.localStorage.setItem(PROJECTS_FIRST_KEY, String(value))
  } catch {
    // The preference still applies to this tab; it just won't persist.
  }
  for (const listener of projectsFirstListeners) listener()
}

interface GraphicPreset {
  id: string
  name: string
  widthMm: number
  heightMm: number
  bleedMm: number
  dpi?: PrintDpi
  hint: string
}

const PRINT_PRESETS: GraphicPreset[] = [
  { id: 'card', name: 'Cartão 90×50', widthMm: 90, heightMm: 50, bleedMm: 3, hint: '90 × 50 mm' },
  { id: 'a6', name: 'Panfleto A6', widthMm: 105, heightMm: 148, bleedMm: 3, hint: '105 × 148 mm' },
  { id: 'a5', name: 'Folheto A5', widthMm: 148, heightMm: 210, bleedMm: 3, hint: '148 × 210 mm' },
  { id: 'a4', name: 'Folder A4', widthMm: 210, heightMm: 297, bleedMm: 3, hint: '210 × 297 mm' },
  { id: 'a3', name: 'Cartaz A3', widthMm: 297, heightMm: 420, bleedMm: 3, hint: '297 × 420 mm' },
  { id: 'tag', name: 'Tag 50×90', widthMm: 50, heightMm: 90, bleedMm: 3, hint: '50 × 90 mm' },
  { id: 'sticker', name: 'Adesivo 50×50', widthMm: 50, heightMm: 50, bleedMm: 2, hint: '50 × 50 mm' },
  { id: 'banner', name: 'Banner 600×900', widthMm: 600, heightMm: 900, bleedMm: 5, dpi: 150, hint: '600 × 900 mm' },
]

function newBlankPages() {
  return [createPage()]
}

/** v0.8: translate server-side DB trouble into a toast that says what to DO
 *  (the #1 confusion after switching database hosts, e.g. Neon → Supabase). */
function apiErrorToast(error: unknown, fallbackTitle: string) {
  if (error instanceof ApiError) {
    const detail =
      error.code === 'DB_NOT_MIGRATED'
        ? ' — run  npm run db:setup  once'
        : error.code === 'DB_UNREACHABLE'
          ? ' — check DATABASE_URL (see /api/health)'
          : error.fix
            ? ` — ${error.fix}`
            : ''
    toast({ title: `${error.message}${detail}`, variant: 'destructive' })
  } else {
    toast({ title: fallbackTitle, variant: 'destructive' })
  }
}

export function Dashboard() {
  const openEditor = useAppStore((s) => s.openEditor)
  const loadEditorDesign = useEditorStore((s) => s.loadDesign)
  const setPrintSpec = useEditorStore((s) => s.setPrintSpec)
  // v0.14 (D6): folder organization — activeFolder null = "All designs"
  // (the root, the pre-v0.14 view). The designs hook refetches on switch.
  const [activeFolder, setActiveFolder] = useState<string | null>(null)
  const { designs, loading, refresh, dbIssue, storageMode, hasMore, loadMore } = useDesigns(activeFolder)
  const { folders, refresh: refreshFolders } = useFolders()
  const [helpOpen, setHelpOpen] = useState(false)
  const [driveConfigured, setDriveConfigured] = useState(false)
  const [driveImportOpen, setDriveImportOpen] = useState(false)
  const [driveFiles, setDriveFiles] = useState<DriveFileListItem[]>([])
  const [driveLoading, setDriveLoading] = useState(false)
  const [importingFileId, setImportingFileId] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void fetchDriveStatus().then((s) => {
      if (live) setDriveConfigured(s.configured)
    })
    return () => {
      live = false
    }
  }, [])

  const openDriveImport = async () => {
    setDriveImportOpen(true)
    setDriveLoading(true)
    try {
      const res = await fetch('/api/drive/files?category=backup', { cache: 'no-store' })
      if (!res.ok) throw new Error('Falha ao listar backups no Drive.')
      const body = (await res.json()) as { files?: DriveFileListItem[] }
      setDriveFiles(body.files ?? [])
    } catch (err) {
      toast({
        title: 'Erro ao carregar backups do Drive',
        description: err instanceof Error ? err.message : 'Erro inesperado.',
        variant: 'destructive',
      })
      setDriveFiles([])
    } finally {
      setDriveLoading(false)
    }
  }

  const importDriveBackup = async (file: DriveFileListItem) => {
    setImportingFileId(file.id)
    try {
      const res = await fetch(`/api/drive/files/${encodeURIComponent(file.id)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('Não foi possível baixar o backup do Drive.')
      const parsed = (await res.json()) as {
        name?: unknown
        width?: unknown
        height?: unknown
        pages?: unknown
        printSpec?: Record<string, unknown>
      }
      const pages = Array.isArray(parsed.pages) && parsed.pages.length ? (parsed.pages as ReturnType<typeof newBlankPages>) : newBlankPages()
      const name =
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim()
          : file.name.replace(/\.designprod\.json$/i, '') || 'Backup do Drive'
      const width = Number.isFinite(parsed.width) ? Number(parsed.width) : 1080
      const height = Number.isFinite(parsed.height) ? Number(parsed.height) : 1080
      const record = await createDesign({
        name,
        width,
        height,
        pages,
        source: 'drive-backup',
        folderId: activeFolder,
      })
      openEditor(record)
      loadEditorDesign(record)
      if (parsed.printSpec && typeof parsed.printSpec === 'object') {
        setPrintSpec(parsed.printSpec)
      }
      setDriveImportOpen(false)
      toast({ title: `“${name}” restaurado do Google Drive` })
    } catch (err) {
      toast({
        title: 'Falha ao importar backup',
        description: err instanceof Error ? err.message : 'Arquivo inválido.',
        variant: 'destructive',
      })
    } finally {
      setImportingFileId(null)
    }
  }

  const [query, setQuery] = useState('')
  const [customOpen, setCustomOpen] = useState(false)
  const [customUnit, setCustomUnit] = useState<'mm' | 'px'>('mm')
  const [customW, setCustomW] = useState('210')
  const [customH, setCustomH] = useState('297')
  const [customBleed, setCustomBleed] = useState('3')
  const [customDpi, setCustomDpi] = useState<PrintDpi>(300)
  const [creating, setCreating] = useState(false)
  const [importingFile, setImportingFile] = useState(false)
  const importInputRef = useRef<HTMLInputElement>(null)
  const [renameTarget, setRenameTarget] = useState<{ id: string; name: string } | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  // v0.4: trash + sort
  const [trashOpen, setTrashOpen] = useState(false)
  const [trash, setTrash] = useState<DesignMeta[] | null>(null)
  // issue #129: localStorage-backed layout preference — see the store
  // above the component. useSyncExternalStore handles the whole
  // lifecycle: false on the server (hydration matches), the saved
  // value on the client after mount, live updates from the toggle
  // and from other tabs.
  const projectsFirst = useSyncExternalStore(subscribeProjectsFirst, readProjectsFirst, () => false)
  const sectionOrder = projectsFirst ? ['projects', 'discovery'] : ['discovery', 'projects']

  const [sort, setSort] = useState<'recent' | 'name'>('recent')
  // v0.14 (D6): the create/rename folder dialog (one dialog, two modes)
  const [folderDialog, setFolderDialog] = useState<
    { mode: 'create' } | { mode: 'rename'; id: string; name: string } | null
  >(null)
  const [folderValue, setFolderValue] = useState('')

  const refreshTrash = useCallback(async () => {
    try {
      setTrash(await listTrash())
    } catch {
      setTrash([])
    }
  }, [])

  const toggleTrash = (open: boolean) => {
    setTrashOpen(open)
    if (open && trash === null) void refreshTrash()
  }

  const doRestore = async (id: string, name: string) => {
    try {
      await restoreDesign(id)
      await Promise.all([refresh(), refreshTrash()])
      toast({ title: `“${name}” restored` })
    } catch {
      toast({ title: 'Could not restore', variant: 'destructive' })
    }
  }

  const doDeleteForever = async (id: string, name: string) => {
    try {
      await deleteDesignForever(id)
      await refreshTrash()
      toast({ title: `“${name}” deleted forever` })
    } catch {
      toast({ title: 'Could not delete', variant: 'destructive' })
    }
  }

  const filteredDesigns = useMemo(
    () =>
      (designs ?? [])
        .filter((d) => d.name.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) =>
          sort === 'name'
            ? a.name.localeCompare(b.name)
            : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        ),
    [designs, query, sort]
  )

  // ── actions ─────────────────────────────────────────────────
  const startBlank = async (w: number, h: number, name?: string) => {
    setCreating(true)
    try {
      const record = await createDesign({
        name: name ?? 'Projeto Digital',
        width: w,
        height: h,
        pages: newBlankPages(),
        folderId: activeFolder,
      })
      openEditor(record)
      loadEditorDesign(record)
      setPrintSpec({ ...DEFAULT_PRINT_SPEC, enabled: false })
      useEditorStore.getState().setPanel('elements')
    } catch (error) {
      apiErrorToast(error, 'Não foi possível criar o projeto')
    } finally {
      setCreating(false)
    }
  }

  const startPrintProject = async (preset: {
    name: string
    widthMm: number
    heightMm: number
    bleedMm?: number
    dpi?: PrintDpi
  }) => {
    setCreating(true)
    try {
      const bleed = Math.max(0, Math.min(30, preset.bleedMm ?? 3))
      const dpi: PrintDpi = preset.dpi === 150 ? 150 : 300
      const safeMarginMm = Math.min(4, Math.max(2, Math.floor(Math.min(preset.widthMm, preset.heightMm) * 0.08)))
      const spec: PrintSpec = {
        ...DEFAULT_PRINT_SPEC,
        enabled: true,
        showPrintGuides: true,
        trimWidthMm: preset.widthMm,
        trimHeightMm: preset.heightMm,
        bleedMm: bleed,
        safeMarginMm,
        dpi,
      }
      const { width, height } = artboardSizePx(spec)
      const record = await createDesign({
        name: preset.name,
        width,
        height,
        pages: newBlankPages(),
        folderId: activeFolder,
      })
      openEditor(record)
      loadEditorDesign(record)
      setPrintSpec(spec)
      useEditorStore.getState().setPanel('print')
    } catch (error) {
      apiErrorToast(error, 'Não foi possível criar o projeto gráfico')
    } finally {
      setCreating(false)
    }
  }

  const handleImportFile = async (file: File) => {
    setImportingFile(true)
    try {
      if (/\.json$/i.test(file.name)) {
        const parsed = JSON.parse(await file.text()) as {
          name?: unknown
          width?: unknown
          height?: unknown
          pages?: unknown
          printSpec?: Partial<PrintSpec>
        }
        const pages = Array.isArray(parsed.pages) && parsed.pages.length
          ? (parsed.pages as ReturnType<typeof newBlankPages>)
          : newBlankPages()
        const name =
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
            : file.name.replace(/\.designprod\.json$|\.json$/i, '') || 'Projeto Importado'
        const width = Number.isFinite(parsed.width) ? Number(parsed.width) : 1080
        const height = Number.isFinite(parsed.height) ? Number(parsed.height) : 1080
        const record = await createDesign({
          name,
          width,
          height,
          pages,
          source: 'json-import',
          folderId: activeFolder,
        })
        openEditor(record)
        loadEditorDesign(record)
        if (parsed.printSpec && typeof parsed.printSpec === 'object') {
          setPrintSpec({ ...DEFAULT_PRINT_SPEC, ...parsed.printSpec })
          useEditorStore.getState().setPanel(parsed.printSpec.enabled ? 'print' : 'elements')
        } else {
          setPrintSpec({ ...DEFAULT_PRINT_SPEC, enabled: false })
        }
        toast({ title: `“${name}” importado com sucesso` })
        return
      }

      const result = await importAdvancedFile(file, { dpi: 300 })
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'Arquivo Importado'
      const record = await createDesign({
        name: baseName,
        width: result.widthPx,
        height: result.heightPx,
        pages: result.pages,
        source: `import:${result.format}`,
        folderId: activeFolder,
      })
      openEditor(record)
      loadEditorDesign(record)
      if (result.detectedPrintSpec) {
        setPrintSpec({ ...DEFAULT_PRINT_SPEC, ...result.detectedPrintSpec })
        useEditorStore.getState().setPanel('print')
      } else {
        setPrintSpec({ ...DEFAULT_PRINT_SPEC, enabled: false })
        useEditorStore.getState().setPanel('elements')
      }
      toast({
        title: `Arquivo ${result.format.toUpperCase()} importado`,
        description: result.warnings[0] ?? `${result.pages.length} página(s) carregada(s).`,
      })
    } catch (err) {
      toast({
        title: 'Erro ao importar arquivo',
        description: err instanceof Error ? err.message : 'Formato não suportado ou arquivo inválido.',
        variant: 'destructive',
      })
    } finally {
      setImportingFile(false)
    }
  }

  const openDesign = async (id: string) => {
    try {
      const record = await fetchDesign(id)
      openEditor(record)
      loadEditorDesign(record)
    } catch {
      toast({ title: 'Could not open design', variant: 'destructive' })
    }
  }

  const doDuplicate = async (d: DesignMeta) => {
    try {
      // v0.14 (D6): the copy stays in the design's folder — but only when
      // that folder is one of the caller's own (foreign folders 404)
      const mineFolder =
        d.folderId && (folders ?? []).some((f) => f.id === d.folderId) ? d.folderId : null
      await duplicateDesign(d.id, mineFolder)
      await Promise.all([refresh(), refreshFolders()])
      toast({ title: 'Design duplicated' })
    } catch {
      toast({ title: 'Could not duplicate', variant: 'destructive' })
    }
  }

  const doDelete = async (id: string) => {
    setDeleteTarget(null)
    try {
      await deleteDesign(id)
      await refresh()
      toast({ title: 'Design deleted' })
    } catch {
      toast({ title: 'Could not delete', variant: 'destructive' })
    }
  }

  const doRename = async () => {
    if (!renameTarget) return
    const target = renameTarget
    setRenameTarget(null)
    if (!renameValue.trim()) return
    try {
      await renameDesign(target.id, renameValue.trim())
      await refresh()
    } catch {
      toast({ title: 'Could not rename', variant: 'destructive' })
    }
  }

  // ── v0.14 (D6): folder actions ──────────────────────────────
  const openCreateFolder = () => {
    setFolderValue('')
    setFolderDialog({ mode: 'create' })
  }

  const openRenameFolder = (id: string, name: string) => {
    setFolderValue(name)
    setFolderDialog({ mode: 'rename', id, name })
  }

  const doFolderSubmit = async () => {
    if (!folderDialog) return
    const dialog = folderDialog
    const name = folderValue.trim()
    setFolderDialog(null)
    if (!name) return
    try {
      if (dialog.mode === 'create') {
        const folder = await createFolder(name)
        await refreshFolders()
        toast({ title: `Folder “${folder.name}” created` })
      } else {
        await renameFolder(dialog.id, name)
        await refreshFolders()
        toast({ title: 'Folder renamed' })
      }
    } catch (error) {
      apiErrorToast(error, 'Could not save the folder')
    }
  }

  const doDeleteFolder = async (id: string, name: string) => {
    const ok = window.confirm(
      `Delete the folder “${name}”?\n\nThe designs inside are NOT deleted — they return to All designs.`,
    )
    if (!ok) return
    try {
      await deleteFolder(id)
      if (activeFolder === id) setActiveFolder(null)
      await Promise.all([refreshFolders(), refresh()])
      toast({ title: `Folder “${name}” deleted — its designs are in All designs` })
    } catch {
      toast({ title: 'Could not delete the folder', variant: 'destructive' })
    }
  }

  const doMoveDesign = async (id: string, folderId: string | null, name: string) => {
    try {
      await moveDesignToFolder(id, folderId)
      await Promise.all([refresh(), refreshFolders()])
      toast({
        title: folderId
          ? `“${name}” moved to “${(folders ?? []).find((f) => f.id === folderId)?.name ?? 'folder'}”`
          : `“${name}” moved to All designs`,
      })
    } catch (error) {
      apiErrorToast(error, 'Could not move the design')
    }
  }

  return (
    <div className="min-h-screen flex bg-[#181a1f] text-[#e4e7ee]">
      {/* ── IBD left rail (desktop) ── */}
      <nav className="hidden md:flex w-[72px] shrink-0 flex-col items-center bg-[#14161a] border-r border-[#2e333d] py-3 gap-1 sticky top-0 h-screen" aria-label="Primary">
        <button
          onClick={() => setCustomOpen(true)}
          className="h-9 w-9 rounded-lg bg-[#f0c419] hover:bg-[#ddb211] text-[#16181d] flex items-center justify-center shadow-md transition-colors"
          aria-label="Create a design"
          title="Create a design"
        >
          <Plus size={20} />
        </button>
        <div className="h-3" />
        {[
          { label: 'Início', icon: LayoutGrid, active: true },
          { label: 'Projetos', icon: FolderOpen, target: 'recents' },
        ].map((item) => (
          <button
            key={item.label}
            onClick={() => item.target && document.getElementById(`cv-${item.target}`)?.scrollIntoView({ behavior: 'smooth' })}
            className={cn(
              'w-14 py-2.5 rounded-2xl flex flex-col items-center gap-1 transition-colors',
              item.active ? 'bg-[#2A2C35] text-white' : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
            )}
            aria-label={item.label}
            aria-current={item.active ? 'page' : undefined}
          >
            <item.icon size={19} />
            <span className="text-[9px] font-medium leading-none">{item.label}</span>
          </button>
        ))}
        <div className="w-8 h-px bg-[#2e333d] my-1" />
        {[
          { label: 'Folha', href: '/folha', icon: Printer },
          { label: 'Numera', href: '/numera-bloco', icon: Hash },
          { label: 'Preflight', href: '/preflight', icon: ShieldCheck },
          { label: 'DesignProd', href: '/designprod', icon: Wrench },
        ].map((app) => (
          <Link
            key={app.href}
            href={app.href}
            className="w-14 py-2 rounded-2xl flex flex-col items-center gap-1 text-white/60 hover:text-[#f0c419] hover:bg-white/[0.06] transition-colors"
            title={app.label}
          >
            <app.icon size={17} />
            <span className="text-[9px] font-medium leading-none">{app.label}</span>
          </Link>
        ))}
        <div className="mt-auto flex flex-col items-center gap-2">
          <button
            onClick={() => setHelpOpen(true)}
            className="w-9 h-9 rounded-lg text-white/50 hover:text-[#f0c419] hover:bg-white/10 flex items-center justify-center transition-colors"
            aria-label="Ajuda e atalhos"
            title="Ajuda e atalhos"
          >
            <CircleHelp size={18} />
          </button>
        </div>
      </nav>

      <div className="flex-1 min-w-0 flex flex-col">
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 border-b border-[#2e333d] bg-[#181a1f]/92 backdrop-blur-lg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center gap-3">
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Folha DesignProd" className="shrink-0">
            <Logo size={26} />
          </button>
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar projetos"
              className="pl-10 h-10 rounded-lg bg-[#20232a] border-[#2e333d] text-[#e4e7ee] placeholder:text-[#8890a0] focus-visible:ring-[#f0c419]/50 focus-visible:border-[#f0c419]/60"
              aria-label="Search designs"
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-1.5 mr-1">
              {storageMode && (
                <span
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#20232a] border border-[#2e333d] text-[11px] font-mono text-[#b6bcc8]"
                  title={
                    storageMode === 'cloud'
                      ? 'Conectado ao Supabase Postgres (workspace compartilhado)'
                      : 'Banco desconectado — operando com salvamento local no navegador'
                  }
                >
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      storageMode === 'cloud' ? 'bg-[#52b788]' : 'bg-[#e5a93c]',
                    )}
                  />
                  {storageMode === 'cloud' ? 'Supabase Nuvem' : 'Modo Local'}
                </span>
              )}
              {driveConfigured && (
                <span
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#20232a] border border-[#2e333d] text-[11px] font-mono text-[#b6bcc8]"
                  title="Google Drive Service Account ativa para mídias, PDFs e backups"
                >
                  <Cloud size={12} className="text-[#68a8e8]" />
                  Drive Ativo
                </span>
              )}
            </div>
            <input
              ref={importInputRef}
              type="file"
              accept=".pdf,.ai,.svg,.psd,.eps,.png,.jpg,.jpeg,.webp,.tif,.tiff,.json,.designprod.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleImportFile(file)
                e.target.value = ''
              }}
            />
            <nav
              className="hidden xl:flex items-center gap-1 rounded-lg bg-[#20232a] border border-[#2e333d] p-1"
              aria-label="Módulos da Suíte IBD"
            >
              <Link
                href="/folha"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-semibold text-[#e4e7ee] hover:text-[#f0c419] hover:bg-[#282c35] transition-colors"
              >
                <Printer size={13} className="text-[#f0c419]" />
                Folha
              </Link>
              <Link
                href="/numera-bloco"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-semibold text-[#e4e7ee] hover:text-[#f0c419] hover:bg-[#282c35] transition-colors"
              >
                <Hash size={13} className="text-[#f0c419]" />
                Numera Bloco
              </Link>
              <Link
                href="/preflight"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-semibold text-[#e4e7ee] hover:text-[#f0c419] hover:bg-[#282c35] transition-colors"
              >
                <ShieldCheck size={13} className="text-[#f0c419]" />
                Preflight
              </Link>
              <Link
                href="/designprod"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-semibold text-[#e4e7ee] hover:text-[#f0c419] hover:bg-[#282c35] transition-colors"
              >
                <Wrench size={13} className="text-[#f0c419]" />
                DesignProd
              </Link>
            </nav>
            <Button
              size="sm"
              variant="outline"
              asChild
              className="xl:hidden rounded-lg px-3 gap-1.5 h-10 border-[#2e333d] bg-[#20232a] text-[#e4e7ee] hover:border-[#f0c419] hover:bg-[#282c35] hover:text-white"
            >
              <Link href="/preflight">
                <ShieldCheck size={15} className="text-[#f0c419]" />
                <span className="hidden sm:inline">Preflight</span>
              </Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={importingFile}
              className="rounded-lg px-3 gap-1.5 h-10 border-[#2e333d] bg-[#20232a] text-[#e4e7ee] hover:border-[#f0c419] hover:bg-[#282c35] hover:text-white"
              onClick={() => importInputRef.current?.click()}
            >
              {importingFile ? <Loader2 size={15} className="animate-spin text-[#f0c419]" /> : <Upload size={15} className="text-[#f0c419]" />}
              <span className="hidden sm:inline">Importar Arquivo</span>
            </Button>
            {driveConfigured && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg px-3 gap-1.5 h-10 border-[#2e333d] bg-[#20232a] text-[#e4e7ee] hover:border-[#68a8e8] hover:bg-[#282c35] hover:text-white"
                onClick={() => void openDriveImport()}
              >
                <HardDriveDownload size={15} className="text-[#68a8e8]" />
                <span className="hidden sm:inline">Importar do Drive</span>
              </Button>
            )}
            <Button
              size="sm"
              className="btn-cv rounded-lg px-4 gap-1.5 h-10"
              onClick={() => setCustomOpen(true)}
            >
              <Plus size={16} /> <span className="hidden sm:inline">Novo tamanho</span>
            </Button>
            {/* ── preferences menu ── */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="h-10 w-10 rounded-lg bg-[#282c35] border border-[#3a404d] text-[#e4e7ee] hover:border-[#f0c419] hover:text-[#f0c419] flex items-center justify-center shrink-0 transition-colors"
                  aria-label="Preferências"
                  title="Preferências e ajuda"
                >
                  <SlidersHorizontal size={17} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 bg-[#20232a] border-[#2e333d] text-[#e4e7ee]">
                <div className="px-3 py-2.5 border-b border-[#2e333d]">
                  <div className="text-[12px] font-semibold text-[#f0c419]">
                    {storageMode === 'cloud' ? 'Supabase Nuvem ativo' : 'Armazenamento local ativo'}
                  </div>
                  <div className="text-[11px] text-[#8890a0]">
                    {driveConfigured
                      ? 'Google Drive integrado para mídias, PDFs e backups'
                      : 'Projetos salvos e exportáveis diretamente'}
                  </div>
                </div>
                <DropdownMenuCheckboxItem checked={projectsFirst} onCheckedChange={writeProjectsFirst}>
                  Mostrar projetos primeiro
                </DropdownMenuCheckboxItem>
                {driveConfigured && (
                  <DropdownMenuItem className="gap-2" onClick={() => void openDriveImport()}>
                    <HardDriveDownload size={14} className="text-[#68a8e8]" /> Importar backup do Drive
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="gap-2" onClick={() => setHelpOpen(true)}>
                  <CircleHelp size={14} /> Ajuda e atalhos
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pb-20">
        {/* ── Hero ── */}
        <section className="pt-8 pb-2">
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-center">
            O que vamos <span className="text-brand-gradient">produzir</span> hoje?
          </h1>
          <p className="mt-2 text-center text-sm text-[#8890a0]">Crie em pixels ou milímetros, salve localmente e exporte pronto para produção.</p>
        </section>

        {sectionOrder.map((section) => section === 'discovery' ? (
          <Fragment key={section}>
            {/* ── Novo Projeto Gráfico (em mm) ── */}
            <section className={projectsFirst ? 'pt-12' : 'pt-6'}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Printer size={18} className="text-[#f0c419]" />
                  Novo Projeto Gráfico (em mm)
                </h2>
                <span className="text-xs font-mono text-[#8890a0]">300 DPI · Sangria + Imposição</span>
              </div>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-9 gap-3">
                {PRINT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => void startPrintProject(preset)}
                    disabled={creating}
                    className="group flex flex-col items-center gap-2 rounded-xl border border-[#2e333d] bg-[#20232a] p-4 hover:border-[#f0c419]/60 hover:bg-[#282c35] transition-all disabled:opacity-50"
                    aria-label={`Criar ${preset.name}`}
                  >
                    <span className="h-10 w-10 rounded-lg bg-[#282c35] border border-[#3a404d] text-[#f0c419] flex items-center justify-center group-hover:scale-110 transition-transform">
                      {preset.id === 'tag' || preset.id === 'sticker' ? (
                        <Tag size={18} />
                      ) : preset.id === 'card' ? (
                        <Square size={18} />
                      ) : (
                        <Printer size={18} />
                      )}
                    </span>
                    <span className="text-[13px] font-semibold text-center leading-tight">{preset.name}</span>
                    <span className="text-[11px] font-mono text-white/45">{preset.hint}</span>
                  </button>
                ))}
                <button
                  onClick={() => setCustomOpen(true)}
                  disabled={creating}
                  className="group flex flex-col items-center gap-2 rounded-xl border border-dashed border-[#3a404d] bg-transparent p-4 hover:border-[#f0c419]/60 hover:bg-[#20232a] transition-all disabled:opacity-50"
                  aria-label="Tamanho personalizado"
                >
                  <span className="h-10 w-10 rounded-lg bg-[#282c35] border border-[#3a404d] text-[#f0c419] flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Maximize size={19} />
                  </span>
                  <span className="text-[13px] font-semibold text-center leading-tight">Personalizado</span>
                  <span className="text-[11px] font-mono text-white/45">mm ou px</span>
                </button>
              </div>
            </section>
          </Fragment>
        ) : (
          <Fragment key={section}>
            {/* ── v0.8: database setup banner (host switch / missing migration) ── */}
            {dbIssue && (
              <section className="mt-6 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 flex items-start gap-3">
                <AlertTriangle className="size-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-amber-200">Database needs attention</p>
                  <p className="text-white/70 mt-1">
                    Designs and templates can’t be saved until the database is set up on this host.
                    Run <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-200">npm run db:setup</code> in the project
                    (migrations + template seed), then reload. Full diagnosis:{' '}
                    <a href="/api/health" target="_blank" rel="noreferrer" className="underline text-amber-200 hover:text-amber-100">
                      /api/health
                    </a>
                  </p>
                </div>
              </section>
            )}

            {/* ── Recent designs ── */}
            <section id="cv-recents" className={cn(projectsFirst ? 'pt-6' : 'pt-12', 'scroll-mt-20')}>
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-xl font-bold">
                  {activeFolder
                    ? (folders ?? []).find((f) => f.id === activeFolder)?.name ?? 'Folder'
                    : 'Recent designs'}
                </h2>
                {/* v0.4: canva-style sort control */}
                <div className="flex items-center gap-1 rounded-full border border-white/10 p-0.5" role="group" aria-label="Sort designs">
                  {(['recent', 'name'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setSort(mode)}
                      className={cn(
                        'h-7 px-3 rounded-full text-[11.5px] font-semibold transition-colors',
                        sort === mode ? 'bg-[#f0c419] text-[#16181d] font-semibold' : 'text-white/55 hover:text-white'
                      )}
                      aria-pressed={sort === mode}
                    >
                      {mode === 'recent' ? 'Recent' : 'Name'}
                    </button>
                  ))}
                </div>
              </div>

              {/* v0.14 (D6): folder chips — All designs + the caller's folders. */}
              <div className="mt-3 flex items-center gap-2 flex-wrap" role="group" aria-label="Design folders">
                <button
                  onClick={() => setActiveFolder(null)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium border transition-colors',
                    activeFolder === null
                      ? 'bg-[#f0c419] text-[#16181d] border-transparent font-semibold'
                      : 'bg-transparent border-[#2e333d] text-[#b6bcc8] hover:border-[#3a404d] hover:text-[#e4e7ee]'
                  )}
                  aria-pressed={activeFolder === null}
                >
                  <LayoutGrid size={14} /> All designs
                </button>
                {(folders ?? []).map((f) => (
                  <span
                    key={f.id}
                    className={cn(
                      'inline-flex items-center rounded-full border transition-colors',
                      activeFolder === f.id
                        ? 'bg-[#f0c419] text-[#16181d] border-transparent font-semibold'
                        : 'bg-transparent border-[#2e333d] text-[#b6bcc8] hover:border-[#3a404d]',
                    )}
                  >
                    <button
                      onClick={() => setActiveFolder(f.id)}
                      className="inline-flex items-center gap-1.5 rounded-l-full pl-3.5 py-1.5 pr-1.5 text-sm font-medium hover:text-white transition-colors"
                      aria-pressed={activeFolder === f.id}
                      aria-label={`Open folder ${f.name}`}
                    >
                      <Folder size={14} /> {f.name}
                      <span className="text-xs text-white/40">{f.designCount}</span>
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 rounded-r-full text-white/50 hover:bg-white/10 hover:text-white"
                          aria-label={`Options for folder ${f.name}`}
                        >
                          <MoreHorizontal size={13} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-40 bg-[#16181D] border-white/10 text-white">
                        <DropdownMenuItem onClick={() => openRenameFolder(f.id, f.name)}>
                          <Pencil size={14} className="mr-2" /> Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => void doDeleteFolder(f.id, f.name)}>
                          <Trash2 size={14} className="mr-2" /> Delete folder
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                ))}
                <button
                  onClick={openCreateFolder}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium border border-dashed border-white/20 text-white/50 hover:border-white/40 hover:text-white transition-colors"
                  aria-label="New folder"
                >
                  <FolderPlus size={14} /> New folder
                </button>
              </div>
              {loading ? (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i}>
                      <div className="cv-skeleton w-full aspect-[4/3]" />
                      <div className="cv-skeleton h-3.5 w-2/3 mt-2.5" />
                      <div className="cv-skeleton h-2.5 w-1/3 mt-1.5" />
                    </div>
                  ))}
                </div>
              ) : filteredDesigns.length === 0 ? (
                <div className="mt-6 rounded-2xl border-2 border-dashed border-white/12 p-10 text-center">
                  <div className="mx-auto h-14 w-14 rounded-2xl bg-brand-gradient-soft flex items-center justify-center text-[#f0c419]">
                    {activeFolder ? <Folder size={24} /> : <Plus size={24} />}
                  </div>
                  <p className="mt-4 font-semibold">{activeFolder ? 'This folder is empty' : 'No designs yet'}</p>
                  <p className="mt-1 text-sm text-white/45">
                    {activeFolder
                      ? 'Open a design’s ⋯ menu and “Move to folder”, or create something new — it lands here.'
                      : 'Pick a preset or template above to get started.'}
                  </p>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {filteredDesigns.map((d) => (
                    <div key={d.id} className="group">
                      <button
                        onClick={() => openDesign(d.id)}
                        className="relative block w-full rounded-xl overflow-hidden border border-white/10 shadow-lg shadow-black/30 group-hover:shadow-xl group-hover:-translate-y-0.5 transition-all bg-[#0F1015]"
                        style={{ aspectRatio: `${d.width} / ${d.height}` }}
                        aria-label={`Open ${d.name}`}
                      >
                        {d.thumbnail ? (
                          <img src={d.thumbnail} alt={d.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-white/30 text-xs font-medium">
                            {d.width} × {d.height}
                          </span>
                        )}
                      </button>
                      <div className="mt-2 flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate text-white/85">{d.name}</div>
                          <div className="text-xs text-white/40">{timeAgo(d.updatedAt)}</div>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg shrink-0 text-white/60 hover:bg-white/10 hover:text-white" aria-label={`Options for ${d.name}`}>
                              <MoreHorizontal size={15} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44 bg-[#16181D] border-white/10 text-white">
                            <DropdownMenuItem onClick={() => openDesign(d.id)}>
                              <Pencil size={14} className="mr-2" /> Open
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setRenameTarget({ id: d.id, name: d.name }); setRenameValue(d.name) }}>
                              <Pencil size={14} className="mr-2" /> Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void doDuplicate(d)}>
                              <Copy size={14} className="mr-2" /> Duplicate
                            </DropdownMenuItem>
                            <DropdownMenuSub>
                              <DropdownMenuSubTrigger className="gap-2">
                                <Folder size={14} /> Move to folder
                              </DropdownMenuSubTrigger>
                              <DropdownMenuSubContent className="w-44 bg-[#16181D] border-white/10 text-white">
                                {(folders ?? []).length === 0 ? (
                                  <DropdownMenuItem disabled>
                                    Create a folder first — “New folder” above
                                  </DropdownMenuItem>
                                ) : (
                                  (folders ?? []).map((f) => (
                                    <DropdownMenuItem
                                      key={f.id}
                                      onClick={() => void doMoveDesign(d.id, f.id, d.name)}
                                      className="gap-2"
                                    >
                                      {d.folderId === f.id ? (
                                        <Check size={14} className="text-[#f0c419]" />
                                      ) : (
                                        <span className="w-[14px]" />
                                      )}
                                      <span className="truncate">{f.name}</span>
                                    </DropdownMenuItem>
                                  ))
                                )}
                                {d.folderId && (
                                  <>
                                    <DropdownMenuSeparator className="bg-white/10" />
                                    <DropdownMenuItem onClick={() => void doMoveDesign(d.id, null, d.name)}>
                                      <FolderMinus size={14} className="mr-2" /> Remove from folder
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuSubContent>
                            </DropdownMenuSub>
                            <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => setDeleteTarget(d.id)}>
                              <Trash2 size={14} className="mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {hasMore && !loading && (
                <div className="mt-6 flex justify-center">
                  <Button
                    variant="outline"
                    className="rounded-full px-6 gap-2 border-white/15 text-white/80 hover:bg-white/10 hover:text-white"
                    onClick={() => void loadMore()}
                  >
                    Load more designs
                  </Button>
                </div>
              )}
            </section>
          </Fragment>
        ))}

        {/* ── Trash (v0.4 — soft-deleted designs) ── */}
        <section id="cv-trash" className="pt-12 scroll-mt-20">
          <button
            onClick={() => toggleTrash(!trashOpen)}
            className="flex items-center gap-2 w-full text-left group"
            aria-expanded={trashOpen}
            aria-controls="trash-list"
          >
            <ChevronDown size={18} className={cn('text-white/50 transition-transform', trashOpen ? '' : '-rotate-90')} />
            <h2 className="text-xl font-bold group-hover:text-[#f0c419] transition-colors">Trash</h2>
            {trash !== null && (
              <span className="text-xs text-white/40 font-medium">· {trash.length} item{trash.length === 1 ? '' : 's'}</span>
            )}
          </button>

          {trashOpen && (
            <div id="trash-list" className="mt-4">
              {trash === null ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i}>
                      <div className="cv-skeleton w-full aspect-[4/3]" />
                      <div className="cv-skeleton h-3.5 w-2/3 mt-2.5" />
                    </div>
                  ))}
                </div>
              ) : trash.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 p-8 text-center text-sm text-white/45">
                  Trash is empty. Deleted designs land here first — nothing is lost forever.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {trash.map((d) => (
                    <div key={d.id} className="group opacity-80 hover:opacity-100 transition-opacity">
                      <div
                        className="relative rounded-xl overflow-hidden border border-white/10 bg-[#0F1015] grayscale group-hover:grayscale-0 transition-all"
                        style={{ aspectRatio: `${d.width} / ${d.height}` }}
                      >
                        {d.thumbnail ? (
                          <img src={d.thumbnail} alt={d.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-white/30 text-xs font-medium">
                            {d.width} × {d.height}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate text-white/85">{d.name}</div>
                          <div className="text-xs text-white/40">
                            deleted {timeAgo(d.deletedAt ?? d.updatedAt)}
                          </div>
                        </div>
                        <div className="flex gap-0.5 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
                            onClick={() => void doRestore(d.id, d.name)}
                            aria-label={`Restore ${d.name}`}
                            title="Restore"
                          >
                            <RotateCcw size={14} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 rounded-lg text-white/60 hover:bg-red-500/15 hover:text-red-400"
                            onClick={() => void doDeleteForever(d.id, d.name)}
                            aria-label={`Delete ${d.name} forever`}
                            title="Delete forever"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="mt-auto border-t border-[#2e333d] bg-[#14161a]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-[#8890a0]">
          <div className="flex items-center gap-2.5">
            <Logo size={20} />
            <span className="font-mono text-xs">© 2026 IBD · Armazenamento local e exportação direta</span>
          </div>
        </div>
      </footer>
      </div>{/* end flex-1 column */}

      {/* ── Get help FAB ── */}
      <button
        onClick={() => setHelpOpen(true)}
        className="fixed bottom-5 right-5 z-50 h-12 w-12 rounded-full bg-[#f0c419] hover:bg-[#ddb211] text-[#16181d] flex items-center justify-center shadow-xl transition-colors"
        aria-label="Get help"
        title="Get help"
      >
        <CircleHelp size={22} />
      </button>

      {/* ── Help & shortcuts modal ── */}
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="rounded-[28px] sm:max-w-md bg-[#16181D] border-white/10 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CircleHelp size={18} className="text-[#68a8e8]" /> Ajuda e atalhos
            </DialogTitle>
            <DialogDescription className="text-white/55">Atalhos e recursos de produção gráfica.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto cv-scroll-dark">
            <div>
              <div className="text-[12px] font-bold text-white/85 mb-2 uppercase tracking-wide">Atalhos do editor</div>
              <div className="space-y-1.5">
                {[
                  ['Ctrl+Z / Ctrl+Shift+Z', 'Desfazer / refazer'],
                  ['Ctrl+D', 'Duplicar'],
                  ['Ctrl+G / Ctrl+Shift+G', 'Agrupar / desagrupar'],
                  ['Ctrl+U', 'Ligar / desligar guias inteligentes'],
                  ['Alt + arrastar', 'Ignorar snap temporariamente'],
                  ['Shift+R', 'Mostrar / ocultar réguas'],
                  ['Espaço + arrastar', 'Mover prancheta (Pan)'],
                  ['Arrastar da régua', 'Puxar guia manual'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between text-[12px]">
                    <span className="text-white/70">{v}</span>
                    <kbd className="text-[10px] font-semibold bg-white/[0.08] border border-white/10 rounded-md px-2 py-1">{k}</kbd>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-bold text-white/85 mb-2 uppercase tracking-wide">Fluxo de produção</div>
              <ul className="text-[12px] text-white/70 space-y-1.5 leading-relaxed">
                <li>· <b className="text-white/90">Imposição / Corte</b> — configure formato mm, sangria e folha</li>
                <li>· <b className="text-white/90">Importar</b> — PDF, Illustrator (.ai), SVG vetorial, PSD e EPS</li>
                <li>· <b className="text-white/90">Ferramentas</b> — posicionamento exato em mm e repetições</li>
                <li>· <b className="text-white/90">Exportar</b> — PDF/X-1a CMYK, PDF/X-4 e marcas de corte</li>
              </ul>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Custom size dialog (mm / px) ── */}
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent className="rounded-[24px] sm:max-w-md bg-[#181a1f] border-[#2e333d] text-[#e4e7ee]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ruler size={17} className="text-[#f0c419]" /> Novo Projeto Personalizado
            </DialogTitle>
            <DialogDescription className="text-white/55">Escolha medidas gráficas em milímetros (com sangria) ou pixels.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#14161a] border border-[#2e333d]">
            <button
              type="button"
              onClick={() => {
                setCustomUnit('mm')
                setCustomW('210')
                setCustomH('297')
              }}
              className={cn(
                'h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors',
                customUnit === 'mm' ? 'bg-[#f0c419] text-[#14161a]' : 'text-white/65 hover:text-white',
              )}
            >
              <Printer size={14} /> Impressão (mm)
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomUnit('px')
                setCustomW('1080')
                setCustomH('1080')
              }}
              className={cn(
                'h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors',
                customUnit === 'px' ? 'bg-[#68a8e8] text-[#14161a]' : 'text-white/65 hover:text-white',
              )}
            >
              <Monitor size={14} /> Digital (px)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-mono text-white/60" htmlFor="custom-w">
                Largura ({customUnit})
              </label>
              <Input
                id="custom-w"
                type="number"
                min={customUnit === 'mm' ? 10 : 40}
                max={customUnit === 'mm' ? 3000 : 8000}
                value={customW}
                onChange={(e) => setCustomW(e.target.value)}
                className="mt-1 bg-[#20232a] border-[#2e333d] text-white font-mono [color-scheme:dark]"
              />
            </div>
            <div>
              <label className="text-xs font-mono text-white/60" htmlFor="custom-h">
                Altura ({customUnit})
              </label>
              <Input
                id="custom-h"
                type="number"
                min={customUnit === 'mm' ? 10 : 40}
                max={customUnit === 'mm' ? 3000 : 8000}
                value={customH}
                onChange={(e) => setCustomH(e.target.value)}
                className="mt-1 bg-[#20232a] border-[#2e333d] text-white font-mono [color-scheme:dark]"
              />
            </div>
          </div>

          {customUnit === 'mm' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-mono text-white/60" htmlFor="custom-bleed">
                  Sangria (mm)
                </label>
                <Input
                  id="custom-bleed"
                  type="number"
                  min={0}
                  max={30}
                  step="0.5"
                  value={customBleed}
                  onChange={(e) => setCustomBleed(e.target.value)}
                  className="mt-1 bg-[#20232a] border-[#2e333d] text-white font-mono [color-scheme:dark]"
                />
              </div>
              <div>
                <span className="text-xs font-mono text-white/60 block">Resolução base</span>
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  {([150, 300] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCustomDpi(d)}
                      className={cn(
                        'h-9 rounded-lg border text-xs font-mono font-semibold transition-colors',
                        customDpi === d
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
          )}

          <DialogFooter>
            <Button variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => setCustomOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="btn-cv"
              onClick={() => {
                const w = Number(customW)
                const h = Number(customH)
                if (customUnit === 'mm') {
                  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 10 || h < 10 || w > 3000 || h > 3000) {
                    toast({ title: 'Dimensões em mm devem estar entre 10 e 3000', variant: 'destructive' })
                    return
                  }
                  const bleed = Math.max(0, Math.min(30, Number(customBleed) || 0))
                  setCustomOpen(false)
                  void startPrintProject({
                    name: `Projeto ${w}×${h}mm`,
                    widthMm: w,
                    heightMm: h,
                    bleedMm: bleed,
                    dpi: customDpi,
                  })
                } else {
                  const wp = Math.round(w)
                  const hp = Math.round(h)
                  if (!Number.isFinite(wp) || !Number.isFinite(hp) || wp < 40 || hp < 40 || wp > 8000 || hp > 8000) {
                    toast({ title: 'Dimensões em px devem estar entre 40 e 8000', variant: 'destructive' })
                    return
                  }
                  setCustomOpen(false)
                  void startBlank(wp, hp, `Digital ${wp}×${hp}px`)
                }
              }}
            >
              Criar Projeto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Rename dialog ── */}
      <Dialog open={!!renameTarget} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent className="rounded-[28px] sm:max-w-sm bg-[#16181D] border-white/10 text-white">
          <DialogHeader>
            <DialogTitle>Rename design</DialogTitle>
          </DialogHeader>
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && doRename()} className="bg-white/[0.06] border-white/10 text-white" />
          <DialogFooter>
            <Button variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => setRenameTarget(null)}>Cancel</Button>
            <Button className="btn-cv" onClick={doRename}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete confirm dialog (moves to Trash) ── */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="rounded-[28px] sm:max-w-sm bg-[#16181D] border-white/10 text-white">
          <DialogHeader>
            <DialogTitle>Delete this design?</DialogTitle>
            <DialogDescription className="text-white/55">
              It will move to your Trash. You can restore it anytime — or delete it forever from there.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteTarget && doDelete(deleteTarget)}>Move to Trash</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── v0.14 (D6): create / rename folder dialog ── */}
      <Dialog open={!!folderDialog} onOpenChange={(open) => !open && setFolderDialog(null)}>
        <DialogContent className="rounded-[28px] sm:max-w-sm bg-[#16181D] border-white/10 text-white">
          <DialogHeader>
            <DialogTitle>{folderDialog?.mode === 'rename' ? 'Rename folder' : 'New folder'}</DialogTitle>
            {folderDialog?.mode === 'create' && (
              <DialogDescription className="text-white/55">
                Folders organize your designs — deleting one never deletes the designs inside.
              </DialogDescription>
            )}
          </DialogHeader>
          <Input
            value={folderValue}
            onChange={(e) => setFolderValue(e.target.value)}
            autoFocus
            maxLength={60}
            placeholder="Folder name"
            onKeyDown={(e) => e.key === 'Enter' && void doFolderSubmit()}
            className="bg-white/[0.06] border-white/10 text-white"
            aria-label="Folder name"
          />
          <DialogFooter>
            <Button variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => setFolderDialog(null)}>Cancel</Button>
            <Button className="btn-cv" onClick={() => void doFolderSubmit()}>
              {folderDialog?.mode === 'rename' ? 'Save' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Google Drive backups import dialog ── */}
      <Dialog open={driveImportOpen} onOpenChange={setDriveImportOpen}>
        <DialogContent className="rounded-[24px] sm:max-w-lg bg-[#16181D] border-[#2e333d] text-[#e4e7ee]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HardDriveDownload size={18} className="text-[#68a8e8]" /> Importar Backup do Google Drive
            </DialogTitle>
            <DialogDescription className="text-[#8890a0]">
              Backups editáveis salvos na pasta <span className="font-mono text-[#b6bcc8]">Backups-JSON</span> do estúdio.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[52vh] overflow-y-auto space-y-2 pr-1">
            {driveLoading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-sm text-[#8890a0]">
                <Loader2 size={16} className="animate-spin text-[#68a8e8]" /> Listando backups no Drive…
              </div>
            ) : driveFiles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#2e333d] p-6 text-center text-sm text-[#8890a0]">
                Nenhum arquivo encontrado em Backups-JSON. Use Exportar → Backup JSON no Drive no editor.
              </div>
            ) : (
              driveFiles.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#2e333d] bg-[#20232a] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#e4e7ee] truncate">{file.name}</div>
                    <div className="text-[11px] font-mono text-[#8890a0]">
                      {(file.size / 1024).toFixed(1)} KB
                      {file.modifiedTime ? ` · ${timeAgo(file.modifiedTime)}` : ''}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="btn-cv shrink-0 h-8 px-3 text-xs"
                    disabled={importingFileId !== null}
                    onClick={() => void importDriveBackup(file)}
                  >
                    {importingFileId === file.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      'Restaurar'
                    )}
                  </Button>
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-[#2e333d] bg-transparent text-[#e4e7ee] hover:bg-[#282c35]"
              onClick={() => setDriveImportOpen(false)}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
