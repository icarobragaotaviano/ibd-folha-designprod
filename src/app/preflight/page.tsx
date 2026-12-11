'use client'

import { SuiteNavBar } from '@/components/suite/SuiteNavBar'
import { PreflightReportView } from '@/components/preflight/PreflightReportView'

export default function PreflightPage() {
  return (
    <div className="min-h-screen bg-[#181a1f] text-[#e4e7ee] flex flex-col">
      <SuiteNavBar active="preflight" />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 flex-1">
        <PreflightReportView />
      </main>
    </div>
  )
}
