'use client'

import { SuiteNavBar, type SuiteModuleId } from './SuiteNavBar'

export function SuiteAppFrame({
  active,
  title,
  src,
}: {
  active: SuiteModuleId
  title: string
  src: string
}) {
  return (
    <div className="h-screen w-full flex flex-col bg-[#14161a] text-[#e4e7ee] overflow-hidden">
      <SuiteNavBar active={active} standaloneHref={src} />
      <iframe
        src={src}
        title={title}
        className="flex-1 w-full min-h-0 border-0 bg-[#111110]"
      />
    </div>
  )
}
