// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
'use client'

import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { useAppStore } from '@/store/app-store'
import { Dashboard } from '@/components/dashboard/Dashboard'
import { ErrorBoundary, DevCrashHook, DevCrashProbe } from '@/components/ErrorBoundary'
import { readDesignIdFromLocation, isDesignPath, replaceUrl } from '@/lib/design-url'
import { getLocalDesign, isLocalDesignId } from '@/lib/local-designs'

const Editor = dynamic(() => import('@/components/editor/Editor'), {
  ssr: false,
  loading: () => (
    <div className="h-screen w-full flex items-center justify-center bg-[#14161a]">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 rounded-full border-4 border-[#f0c419] border-t-transparent animate-spin" />
        <p className="text-sm text-[#8890a0] font-medium">Carregando estúdio…</p>
      </div>
    </div>
  ),
})

/**
 * v0.5: collaboration deep links — /design/<id> (canonical, v0.11.4) or the
 * legacy /?design=<id> / /?d=<id> query forms open the editor directly.
 */
function DeepLinkHandler() {
  useEffect(() => {
    try {
      const designId = readDesignIdFromLocation()
      if (!designId) return
      const openEditor = useAppStore.getState().openEditor
      if (isLocalDesignId(designId)) {
        void getLocalDesign(designId).then((design) => {
          if (design && Array.isArray(design.pages)) {
            openEditor(design)
          } else if (isDesignPath()) {
            replaceUrl('/')
            useAppStore.getState().goDashboard()
          }
        })
        return
      }
      void fetch(`/api/designs/${encodeURIComponent(designId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((design) => {
          if (design && Array.isArray(design.pages)) {
            openEditor(design)
          } else if (isDesignPath()) {
            // /design/<unknown-id> — reset cleanly to dashboard
            replaceUrl('/')
            useAppStore.getState().goDashboard()
          }
        })
        .catch(() => {
          /* bad link — stay on dashboard */
        })
    } catch {
      /* SSR guard */
    }
  }, [])
  return null
}

/**
 * The single-page Folha DesignProd shell — starts directly in Dashboard and
 * supports /design/<id> deep links.
 */
export function AppShell() {
  const view = useAppStore((s) => s.view)

  if (view === 'editor') {
    return (
      <ErrorBoundary label="editor">
        <Editor />
        <DevCrashProbe />
      </ErrorBoundary>
    )
  }
  return (
    <>
      <DeepLinkHandler />
      <DevCrashHook />
      <ErrorBoundary label="dashboard">
        <Dashboard />
      </ErrorBoundary>
    </>
  )
}
