import { describe, expect, it } from 'vitest'
import { injectJpegDpi, injectPngDpi, inspectRasterDpi } from './raster-dpi'

describe('studio/raster-dpi', () => {
  it('injects and reads back 300 DPI in a PNG pHYs chunk', () => {
    const fakePng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      // IHDR (len=13)
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0,
      0x1f, 0x15, 0xc4, 0x89,
      // IEND (len=0)
      0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ])
    const stamped = injectPngDpi(fakePng, 300)
    expect(inspectRasterDpi(stamped, 'image/png')).toEqual({
      dpiX: 300,
      dpiY: 300,
      source: 'PNG pHYs',
    })
  })

  it('injects and reads back 300 DPI in JPEG JFIF header', () => {
    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9])
    const stamped = injectJpegDpi(fakeJpg, 300)
    expect(inspectRasterDpi(stamped, 'image/jpeg')).toEqual({
      dpiX: 300,
      dpiY: 300,
      source: 'JPEG JFIF',
    })
  })
})
