import { generateKeyPairSync } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getDriveConfigStatus,
  isDriveConfigured,
  isFileInManagedFolder,
  listDriveFiles,
  parseServiceAccountCredentials,
  resetDriveCachesForTests,
  signUploadSessionToken,
  uploadBufferToDrive,
  verifyUploadSessionToken,
} from './client'

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const SERVICE_EMAIL = 'designprod-bot@test-project.iam.gserviceaccount.com'
const FOLDER_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz'

describe('Google Drive Service Account client', () => {
  const savedEnv = { ...process.env }

  beforeEach(() => {
    resetDriveCachesForTests()
    delete process.env.GOOGLE_DRIVE_FOLDER_ID
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON
    delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
    delete process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
  })

  afterEach(() => {
    vi.restoreAllMocks()
    process.env = { ...savedEnv }
  })

  it('reports unconfigured when env vars are missing', () => {
    expect(isDriveConfigured()).toBe(false)
    expect(getDriveConfigStatus()).toEqual({
      configured: false,
      folderIdSet: false,
      credentialsSet: false,
    })
  })

  it('parses raw JSON, base64 JSON, and split email + escaped private key', () => {
    process.env.GOOGLE_DRIVE_FOLDER_ID = FOLDER_ID
    const jsonPayload = JSON.stringify({ client_email: SERVICE_EMAIL, private_key: privateKey })
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON = jsonPayload
    expect(parseServiceAccountCredentials()).toEqual({
      clientEmail: SERVICE_EMAIL,
      privateKey: privateKey.trim(),
      folderId: FOLDER_ID,
    })

    process.env.GOOGLE_SERVICE_ACCOUNT_JSON = Buffer.from(jsonPayload, 'utf8').toString('base64')
    expect(parseServiceAccountCredentials()?.clientEmail).toBe(SERVICE_EMAIL)

    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = SERVICE_EMAIL
    process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey.replace(/\n/g, '\\n')
    expect(parseServiceAccountCredentials()?.privateKey).toContain('BEGIN PRIVATE KEY')
    expect(isDriveConfigured()).toBe(true)
  })

  it('signs and verifies HMAC upload session tokens (anti-SSRF)', () => {
    process.env.GOOGLE_DRIVE_FOLDER_ID = FOLDER_ID
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = SERVICE_EMAIL
    process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey

    const sessionUri = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc123'
    const token = signUploadSessionToken(sessionUri)
    expect(verifyUploadSessionToken(token)).toBe(sessionUri)

    const tampered = `${token.slice(0, -4)}XXXX`
    expect(verifyUploadSessionToken(tampered)).toBeNull()
    expect(() => signUploadSessionToken('https://evil.example/upload')).toThrow()
  })

  it('exchanges JWT once (caches token), ensures subfolder, uploads multipart, lists files, and verifies folder parent', async () => {
    process.env.GOOGLE_DRIVE_FOLDER_ID = FOLDER_ID
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = SERVICE_EMAIL
    process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === 'https://oauth2.googleapis.com/token') {
        expect(init?.method).toBe('POST')
        return new Response(JSON.stringify({ access_token: 'tok-123', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/drive/v3/files?q=') && url.includes('application%2Fvnd.google-apps.folder')) {
        return new Response(JSON.stringify({ files: [{ id: 'sub-pdf-1', name: 'PDFs-Impostos' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/upload/drive/v3/files?uploadType=multipart')) {
        return new Response(
          JSON.stringify({
            id: 'drv-file-1',
            name: 'cartao-imposto-10up.pdf',
            mimeType: 'application/pdf',
            size: '1234',
            webViewLink: 'https://drive.google.com/file/d/drv-file-1/view',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/drive/v3/files?q=') && url.includes('orderBy=modifiedTime')) {
        return new Response(
          JSON.stringify({
            files: [
              {
                id: 'drv-bkp-1',
                name: 'cartao.designprod.json',
                mimeType: 'application/json',
                size: '512',
                modifiedTime: '2026-12-10T12:00:00Z',
                webViewLink: 'https://drive.google.com/file/d/drv-bkp-1/view',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/drive/v3/files/drvFileManaged123')) {
        return new Response(
          JSON.stringify({
            id: 'drvFileManaged123',
            name: 'ok.json',
            mimeType: 'application/json',
            size: '100',
            parents: ['sub-pdf-1'],
            trashed: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/drive/v3/files/drvFileForeign999')) {
        return new Response(
          JSON.stringify({
            id: 'drvFileForeign999',
            name: 'secret.json',
            mimeType: 'application/json',
            size: '100',
            parents: ['other-folder-outside'],
            trashed: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      throw new Error(`Unexpected fetch URL: ${url}`)
    })

    vi.stubGlobal('fetch', fetchMock)

    const uploaded = await uploadBufferToDrive({
      name: 'cartao-imposto-10up.pdf',
      mimeType: 'application/pdf',
      bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
      category: 'imposed-pdf',
    })
    expect(uploaded.id).toBe('drv-file-1')
    expect(uploaded.size).toBe(1234)

    const listed = await listDriveFiles('imposed-pdf')
    expect(listed).toHaveLength(1)
    expect(listed[0]!.id).toBe('drv-bkp-1')

    expect(await isFileInManagedFolder('drvFileManaged123')).toBe(true)
    expect(await isFileInManagedFolder('drvFileForeign999')).toBe(false)

    // OAuth token endpoint hit only once due to caching
    const oauthCalls = fetchMock.mock.calls.filter(
      ([u]) => String(u) === 'https://oauth2.googleapis.com/token',
    )
    expect(oauthCalls).toHaveLength(1)
  })
})
