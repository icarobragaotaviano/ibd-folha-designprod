// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
import { cn } from '@/lib/utils'

/** IBD Folha DesignProd mark — geometric yellow emblem inside raised slate badge */
export function LogoMark({ className, size = 36 }: { className?: string; size?: number }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-md border border-[#3a404d] bg-[#282c35] shrink-0 select-none',
        className
      )}
      style={{ width: size, height: size, padding: Math.max(4, Math.round(size * 0.16)) }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 108 151"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <polygon
          points="53.0,0.0 107.5,27.5 107.5,123.5 53.5,150.5 0.0,123.5 0.0,27.0 7.0,24.0 7.0,119.5 53.5,143.0 100.5,119.5 100.5,31.5 53.5,8.0 23.0,24.5 23.0,109.0 53.5,124.5 84.5,109.0 84.5,80.5 62.0,70.0 84.5,59.0 84.5,39.0 53.5,24.0 55.0,16.5 92.0,35.0 92.0,62.5 77.0,70.0 92.0,77.5 92.0,113.0 52.0,131.0 15.5,113.0 15.5,19.0"
          fill="#FFD401"
        />
      </svg>
    </span>
  )
}

/** Full IBD Folha DesignProd wordmark lockup */
export function Logo({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <LogoMark size={size} />
      <span className="inline-flex flex-col leading-none">
        <span
          className="font-bold tracking-tight text-[#e4e7ee]"
          style={{ fontSize: Math.max(14, Math.round(size * 0.56)) }}
        >
          folha designprod<span className="text-[#f0c419]">.</span>
        </span>
        <span className="font-mono text-[9px] font-semibold tracking-[0.14em] uppercase text-[#8890a0] mt-0.5">
          IBD · DESIGN &amp; IMPOSIÇÃO
        </span>
      </span>
    </span>
  )
}
