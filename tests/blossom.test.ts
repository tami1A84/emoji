import { describe, expect, it } from 'vitest'
import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure'
import { base64url, checkDescriptor, sha256Hex, upload, uploadAuth } from '../src/lib/blossom'

const sk = generateSecretKey()
const sign = async (t: Parameters<typeof finalizeEvent>[0]) => finalizeEvent(t, sk)
const bytes = new Uint8Array([1, 2, 3])

describe('Blossom', () => {
  it('許可は1つの置き場所と1つの画像だけに使える', async () => {
    const sha = await sha256Hex(bytes)
    const t = uploadAuth('https://cdn.example.com', sha, 1000)
    expect(t.kind).toBe(24242)
    expect(t.tags).toEqual([['t', 'upload'], ['x', sha], ['server', 'cdn.example.com'], ['expiration', '1300']])
  })
  it('Base64url はパディングなし', () => {
    expect(base64url('??>')).toBe('Pz8-')
    expect(base64url('a')).toBe('YQ')
  })
  it('返ってきた記述は、同じハッシュの https だけ受け取る', () => {
    expect(checkDescriptor({ sha256: 'ab', url: 'https://x.test/ab.png' }, 'ab')).toBe('https://x.test/ab.png')
    expect(checkDescriptor({ sha256: 'cd', url: 'https://x.test/ab.png' }, 'ab')).toBeNull()
    expect(checkDescriptor({ sha256: 'ab', url: 'http://x.test/ab.png' }, 'ab')).toBeNull()
  })
  it('受け取らなかった置き場所は飛ばし、次へ送る', async () => {
    const sha = await sha256Hex(bytes)
    const calls: string[] = []
    const fetchFn = async (url: string, init: RequestInit) => {
      calls.push(url)
      const auth = JSON.parse(atob(String((init.headers as Record<string, string>).Authorization).slice(6).replace(/-/g, '+').replace(/_/g, '/')))
      expect(auth.tags).toContainEqual(['server', new URL(url).hostname])
      if (url.startsWith('https://a.test')) return new Response('no', { status: 402 })
      return new Response(JSON.stringify({ sha256: sha, url: `https://b.test/${sha}.png` }), { status: 201 })
    }
    const r = await upload(bytes, 'image/png', ['https://a.test', 'https://b.test'], sign, fetchFn)
    expect(calls).toEqual(['https://a.test/upload', 'https://b.test/upload'])
    expect(r.url).toBe(`https://b.test/${sha}.png`)
  })
  it('Face ID を閉じたら、ほかを試さない', async () => {
    const cancel = async () => {
      throw Object.assign(new Error('x'), { name: 'NotAllowedError' })
    }
    let n = 0
    await expect(upload(bytes, 'image/png', ['https://a.test', 'https://b.test'], cancel, async () => (n++, new Response()))).rejects.toThrow()
    expect(n).toBe(0)
  })
  it('どこにも届かなければ投げる', async () => {
    await expect(upload(bytes, 'image/png', ['https://a.test'], sign, async () => new Response('', { status: 500 }))).rejects.toThrow('not uploaded')
  })
})
