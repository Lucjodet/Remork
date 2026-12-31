import { afterEach, expect, it, vi } from 'vitest'
import { recordings } from '../src/sound'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('keeps the other recordings when one cannot be decoded', async () => {
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string) => new Response(url.includes('band.m4a') ? 'bad' : 'ok'))
  const buffer = {} as AudioBuffer
  const songs = await recordings({
    async decodeAudioData(bytes) {
      if (bytes.byteLength === 3) throw new Error('bad recording')
      return buffer
    },
  })
  expect(songs.boxing).toBe(buffer)
  expect(songs.shouts).toBe(buffer)
  expect(songs.band).toBeUndefined()
  expect(warning).toHaveBeenCalledExactlyOnceWith('Could not load roadside band.', expect.any(Error))
})

it('skips failed downloads and never passes HTTP errors to the decoder', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('shouts.m4a')) throw new Error('network failure')
    return new Response('missing', { status: 404 })
  })
  const decodeAudioData = vi.fn()
  const songs = await recordings({ decodeAudioData })
  expect(decodeAudioData).not.toHaveBeenCalled()
  expect(Object.values(songs).every((buffer) => !buffer)).toBe(true)
})
