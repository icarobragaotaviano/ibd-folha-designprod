import { createHash, createHmac, createSign, timingSafeEqual } from 'node:crypto'

export type DriveCategory = 'media' | 'imposed-pdf' | 'export' | 'backup'

const CATEGORY_FOLDERS: Record<DriveCategory, string> = {
  media: 'Midias',
  'imposed-pdf': 'PDFs-Impostos',
  export: 'Exportacoes',
  backup: 'Backups-JSON',
}

const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3'
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'
const MULTIPART_THRESHOLD_BYTES = 4 * 1024 * 1024
const TOKEN_TTL_MS = 50 * 60 * 1000
const GOOGLE_UPLOAD_PREFIX = 'https://www.googleapis.com/upload/drive/v3/files'
const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/

export interface DriveCredentials {
  clientEmail: string
  privateKey: string
  folderId: string
}

export interface DriveUploadedFile {
  id: string
  name: string
  mimeType: string
  size: number
  webViewLink: string
}

export interface DriveFileSummary {
  id: string
  name: string
  mimeType: string
  size: number
  modifiedTime: string
  webViewLink: string
}

export interface DriveFileMetadata {
  id: string
  name: string
  mimeType: string
  size: number
  parents?: string[]
  webViewLink?: string
}

let cachedToken: { token: string; expiresAt: number; cacheKey: string } | null = null
const cachedSubfolders = new Map<string, string>()

export function resetDriveCachesForTests(): void {
  cachedToken = null
  cachedSubfolders.clear()
}

export function isValidDriveFileId(fileId: string): boolean {
  return DRIVE_FILE_ID_RE.test(fileId)
}

export function parseServiceAccountCredentials(): DriveCredentials | null {
  const folderId = (process.env.GOOGLE_DRIVE_FOLDER_ID ?? '').trim()
  if (!folderId) return null

  const rawJson = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? '').trim()
  if (rawJson) {
    const candidates = [rawJson]
    if (!rawJson.startsWith('{')) {
      try {
        candidates.push(Buffer.from(rawJson, 'base64').toString('utf8'))
      } catch {
        // ignore base64 decode failure
      }
    }
    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate) as {
          client_email?: unknown
          private_key?: unknown
        }
        const clientEmail =
          typeof parsed.client_email === 'string' ? parsed.client_email.trim() : ''
        const privateKey =
          typeof parsed.private_key === 'string'
            ? parsed.private_key.replace(/\\n/g, '\n').trim()
            : ''
        if (clientEmail && privateKey) {
          return { clientEmail, privateKey, folderId }
        }
      } catch {
        // try next candidate
      }
    }
  }

  const clientEmail = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? '').trim()
  const privateKey = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? '')
    .replace(/\\n/g, '\n')
    .trim()
  if (clientEmail && privateKey) {
    return { clientEmail, privateKey, folderId }
  }

  return null
}

export function getDriveConfigStatus(): {
  configured: boolean
  folderIdSet: boolean
  credentialsSet: boolean
} {
  const folderIdSet = Boolean((process.env.GOOGLE_DRIVE_FOLDER_ID ?? '').trim())
  const creds = parseServiceAccountCredentials()
  if (creds) {
    return { configured: true, folderIdSet: true, credentialsSet: true }
  }
  const hasAnyCreds = Boolean(
    (process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? '').trim() ||
      ((process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? '').trim() &&
        (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? '').trim()),
  )
  return {
    configured: false,
    folderIdSet,
    credentialsSet: hasAnyCreds,
  }
}

export function isDriveConfigured(): boolean {
  return parseServiceAccountCredentials() !== null
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function createServiceJwt(creds: DriveCredentials, nowSec = Math.floor(Date.now() / 1000)): string {
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64Url(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: DRIVE_SCOPE,
      aud: OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  )
  const unsigned = `${header}.${claims}`
  const signer = createSign('RSA-SHA256')
  signer.update(unsigned)
  signer.end()
  const sig = signer.sign(creds.privateKey)
  return `${unsigned}.${base64Url(sig)}`
}

export async function getDriveAccessToken(): Promise<{ token: string; creds: DriveCredentials }> {
  const creds = parseServiceAccountCredentials()
  if (!creds) {
    throw new Error('Google Drive Service Account não configurada.')
  }
  const cacheKey = createHash('sha256')
    .update(`${creds.clientEmail}:${creds.folderId}`)
    .digest('hex')
  if (cachedToken && cachedToken.cacheKey === cacheKey && cachedToken.expiresAt > Date.now()) {
    return { token: cachedToken.token, creds }
  }

  const assertion = createServiceJwt(creds)
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Falha ao autenticar no Google Drive (${res.status}): ${detail.slice(0, 200)}`)
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number }
  if (!json.access_token) {
    throw new Error('Google OAuth não retornou access_token.')
  }
  const ttlMs = json.expires_in ? Math.min(TOKEN_TTL_MS, Math.max(60_000, (json.expires_in - 120) * 1000)) : TOKEN_TTL_MS
  cachedToken = { token: json.access_token, expiresAt: Date.now() + ttlMs, cacheKey }
  return { token: json.access_token, creds }
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

export async function ensureSubfolder(category: DriveCategory): Promise<string> {
  const { token, creds } = await getDriveAccessToken()
  const folderName = CATEGORY_FOLDERS[category]
  const cacheKey = `${creds.folderId}:${folderName}`
  const hit = cachedSubfolders.get(cacheKey)
  if (hit) return hit

  const q = `name = '${escapeDriveQueryLiteral(folderName)}' and '${escapeDriveQueryLiteral(creds.folderId)}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  const searchUrl = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true`
  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!searchRes.ok) {
    const detail = await searchRes.text().catch(() => '')
    throw new Error(`Falha ao buscar subpasta no Drive (${searchRes.status}): ${detail.slice(0, 200)}`)
  }
  const searchBody = (await searchRes.json()) as { files?: { id: string; name: string }[] }
  if (searchBody.files?.[0]?.id) {
    cachedSubfolders.set(cacheKey, searchBody.files[0].id)
    return searchBody.files[0].id
  }

  const createRes = await fetch(`${DRIVE_API}/files?fields=id,name&supportsAllDrives=true`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [creds.folderId],
    }),
  })
  if (!createRes.ok) {
    const detail = await createRes.text().catch(() => '')
    throw new Error(`Falha ao criar subpasta "${folderName}" no Drive (${createRes.status}): ${detail.slice(0, 200)}`)
  }
  const created = (await createRes.json()) as { id?: string }
  if (!created.id) {
    throw new Error(`Google Drive não retornou id ao criar subpasta "${folderName}".`)
  }
  cachedSubfolders.set(cacheKey, created.id)
  return created.id
}

function normalizeUploadedFile(raw: Record<string, unknown>, fallbackName: string, fallbackMime: string, fallbackSize: number): DriveUploadedFile {
  const id = typeof raw.id === 'string' ? raw.id : ''
  return {
    id,
    name: typeof raw.name === 'string' ? raw.name : fallbackName,
    mimeType: typeof raw.mimeType === 'string' ? raw.mimeType : fallbackMime,
    size: Number(raw.size) || fallbackSize,
    webViewLink:
      typeof raw.webViewLink === 'string'
        ? raw.webViewLink
        : `https://drive.google.com/file/d/${id}/view`,
  }
}

export async function initResumableUpload(opts: {
  name: string
  mimeType: string
  totalSize: number
  category: DriveCategory
  description?: string
}): Promise<{ sessionUri: string; folderId: string }> {
  const { token } = await getDriveAccessToken()
  const folderId = await ensureSubfolder(opts.category)
  const url = `${DRIVE_UPLOAD_API}/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,size,webViewLink`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': opts.mimeType,
      'X-Upload-Content-Length': String(opts.totalSize),
    },
    body: JSON.stringify({
      name: opts.name,
      parents: [folderId],
      ...(opts.description ? { description: opts.description } : {}),
    }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Falha ao iniciar upload resumível no Drive (${res.status}): ${detail.slice(0, 200)}`)
  }
  const sessionUri = res.headers.get('location')
  if (!sessionUri || !sessionUri.startsWith(GOOGLE_UPLOAD_PREFIX)) {
    throw new Error('Google Drive não retornou Location válida para upload resumível.')
  }
  return { sessionUri, folderId }
}

export async function appendResumableChunk(opts: {
  sessionUri: string
  chunk: Uint8Array
  offset: number
  totalSize: number
  mimeType: string
}): Promise<{ done: boolean; file?: DriveUploadedFile }> {
  if (!opts.sessionUri.startsWith(GOOGLE_UPLOAD_PREFIX)) {
    throw new Error('Session URI inválida para upload no Google Drive.')
  }
  const end = opts.offset + opts.chunk.byteLength - 1
  const res = await fetch(opts.sessionUri, {
    method: 'PUT',
    headers: {
      'Content-Type': opts.mimeType || 'application/octet-stream',
      'Content-Length': String(opts.chunk.byteLength),
      'Content-Range': `bytes ${opts.offset}-${end}/${opts.totalSize}`,
    },
    body: Buffer.from(opts.chunk),
  })

  if (res.status === 308) {
    return { done: false }
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Falha no chunk de upload no Drive (${res.status}): ${detail.slice(0, 200)}`)
  }
  const raw = (await res.json()) as Record<string, unknown>
  return {
    done: true,
    file: normalizeUploadedFile(raw, 'arquivo', opts.mimeType, opts.totalSize),
  }
}

export async function uploadBufferToDrive(opts: {
  name: string
  mimeType: string
  bytes: Uint8Array
  category: DriveCategory
  description?: string
}): Promise<DriveUploadedFile> {
  if (opts.bytes.byteLength > MULTIPART_THRESHOLD_BYTES) {
    const { sessionUri } = await initResumableUpload({
      name: opts.name,
      mimeType: opts.mimeType,
      totalSize: opts.bytes.byteLength,
      category: opts.category,
      description: opts.description,
    })
    const CHUNK = 3 * 1024 * 1024
    let offset = 0
    while (offset < opts.bytes.byteLength) {
      const slice = opts.bytes.subarray(offset, Math.min(offset + CHUNK, opts.bytes.byteLength))
      const res = await appendResumableChunk({
        sessionUri,
        chunk: slice,
        offset,
        totalSize: opts.bytes.byteLength,
        mimeType: opts.mimeType,
      })
      offset += slice.byteLength
      if (res.done && res.file) return res.file
    }
    throw new Error('Upload resumível terminou sem metadados do arquivo.')
  }

  const { token } = await getDriveAccessToken()
  const folderId = await ensureSubfolder(opts.category)
  const boundary = `designprod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  const metadataPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({
      name: opts.name,
      parents: [folderId],
      ...(opts.description ? { description: opts.description } : {}),
    })}\r\n--${boundary}\r\nContent-Type: ${opts.mimeType || 'application/octet-stream'}\r\n\r\n`,
    'utf8',
  )
  const closing = Buffer.from(`\r\n--${boundary}--`, 'utf8')
  const body = Buffer.concat([metadataPart, Buffer.from(opts.bytes), closing])

  const res = await fetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(body.byteLength),
      },
      body,
    },
  )
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Falha ao enviar arquivo para o Drive (${res.status}): ${detail.slice(0, 200)}`)
  }
  const raw = (await res.json()) as Record<string, unknown>
  return normalizeUploadedFile(raw, opts.name, opts.mimeType, opts.bytes.byteLength)
}

export async function downloadDriveFile(
  fileId: string,
  rangeHeader?: string | null,
): Promise<{ status: number; bytes: Uint8Array; contentRange?: string; contentType?: string }> {
  if (!isValidDriveFileId(fileId)) {
    throw new Error('ID de arquivo do Google Drive inválido.')
  }
  const { token } = await getDriveAccessToken()
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  }
  if (rangeHeader) {
    headers.Range = rangeHeader
  }
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers },
  )
  if (!res.ok && res.status !== 206) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Falha ao baixar arquivo do Drive (${res.status}): ${detail.slice(0, 200)}`)
  }
  const bytes = new Uint8Array(await res.arrayBuffer())
  return {
    status: res.status,
    bytes,
    contentRange: res.headers.get('content-range') ?? undefined,
    contentType: res.headers.get('content-type') ?? undefined,
  }
}

export async function listDriveFiles(
  category: DriveCategory,
  pageSize = 30,
): Promise<DriveFileSummary[]> {
  const { token } = await getDriveAccessToken()
  const folderId = await ensureSubfolder(category)
  const q = `'${escapeDriveQueryLiteral(folderId)}' in parents and trashed = false`
  const clamped = Math.max(1, Math.min(100, Math.round(pageSize)))
  const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&orderBy=modifiedTime%20desc&pageSize=${clamped}&fields=files(id,name,mimeType,size,modifiedTime,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Falha ao listar arquivos do Drive (${res.status}): ${detail.slice(0, 200)}`)
  }
  const body = (await res.json()) as { files?: Record<string, unknown>[] }
  return (body.files ?? []).map((f) => {
    const id = typeof f.id === 'string' ? f.id : ''
    return {
      id,
      name: typeof f.name === 'string' ? f.name : 'arquivo',
      mimeType: typeof f.mimeType === 'string' ? f.mimeType : 'application/octet-stream',
      size: Number(f.size) || 0,
      modifiedTime: typeof f.modifiedTime === 'string' ? f.modifiedTime : '',
      webViewLink:
        typeof f.webViewLink === 'string'
          ? f.webViewLink
          : `https://drive.google.com/file/d/${id}/view`,
    }
  })
}

export async function getDriveFileMetadata(fileId: string): Promise<DriveFileMetadata | null> {
  if (!isValidDriveFileId(fileId)) return null
  const { token } = await getDriveAccessToken()
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,parents,webViewLink,trashed&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (res.status === 404) return null
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Falha ao consultar metadados no Drive (${res.status}): ${detail.slice(0, 200)}`)
  }
  const raw = (await res.json()) as Record<string, unknown>
  if (raw.trashed === true) return null
  return {
    id: typeof raw.id === 'string' ? raw.id : fileId,
    name: typeof raw.name === 'string' ? raw.name : 'arquivo',
    mimeType: typeof raw.mimeType === 'string' ? raw.mimeType : 'application/octet-stream',
    size: Number(raw.size) || 0,
    parents: Array.isArray(raw.parents) ? (raw.parents as string[]) : undefined,
    webViewLink: typeof raw.webViewLink === 'string' ? raw.webViewLink : undefined,
  }
}

export async function isFileInManagedFolder(fileId: string): Promise<boolean> {
  const creds = parseServiceAccountCredentials()
  if (!creds) return false
  const meta = await getDriveFileMetadata(fileId)
  if (!meta?.parents?.length) return false
  if (meta.parents.includes(creds.folderId)) return true
  const categories: DriveCategory[] = ['media', 'imposed-pdf', 'export', 'backup']
  for (const cat of categories) {
    const folderId = await ensureSubfolder(cat)
    if (meta.parents.includes(folderId)) return true
  }
  return false
}

function hmacSecretForCreds(creds: DriveCredentials): Buffer {
  return createHash('sha256')
    .update(`designprod-drive-upload:${creds.clientEmail}:${creds.privateKey}`)
    .digest()
}

export function signUploadSessionToken(sessionUri: string): string {
  const creds = parseServiceAccountCredentials()
  if (!creds) throw new Error('Google Drive Service Account não configurada.')
  if (!sessionUri.startsWith(GOOGLE_UPLOAD_PREFIX)) {
    throw new Error('Session URI inválida.')
  }
  const payload = JSON.stringify({
    u: sessionUri,
    exp: Date.now() + 30 * 60 * 1000,
  })
  const b64 = base64Url(payload)
  const sig = createHmac('sha256', hmacSecretForCreds(creds)).update(b64).digest()
  return `${b64}.${base64Url(sig)}`
}

export function verifyUploadSessionToken(token: string): string | null {
  const creds = parseServiceAccountCredentials()
  if (!creds) return null
  const dot = token.indexOf('.')
  if (dot <= 0) return null
  const b64 = token.slice(0, dot)
  const sigB64 = token.slice(dot + 1)
  if (!b64 || !sigB64) return null

  const expected = base64Url(
    createHmac('sha256', hmacSecretForCreds(creds)).update(b64).digest(),
  )
  const a = Buffer.from(sigB64, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null

  try {
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/')
    const decoded = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as {
      u?: unknown
      exp?: unknown
    }
    if (
      typeof decoded.u !== 'string' ||
      !decoded.u.startsWith(GOOGLE_UPLOAD_PREFIX) ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Date.now()
    ) {
      return null
    }
    return decoded.u
  } catch {
    return null
  }
}
