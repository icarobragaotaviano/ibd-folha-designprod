// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
