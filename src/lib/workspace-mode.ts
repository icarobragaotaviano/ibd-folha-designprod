export function isSharedWorkspace(): boolean {
  const raw = (
    process.env.DESIGNPROD_SHARED_WORKSPACE ??
    process.env.STUDIO_SHARED_WORKSPACE ??
    ''
  )
    .trim()
    .toLowerCase()
  return raw === '1' || raw === 'true' || raw === 'yes'
}
