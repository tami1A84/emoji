// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { passkeyHostAllowed, rpIdFor } from '../src/lib/keys'

describe('パスキーの場所', () => {
  it('*.atwig.xyz では家族で共通の atwig.xyz', () => {
    expect(rpIdFor('emoji.atwig.xyz')).toBe('atwig.xyz')
    expect(rpIdFor('contact.atwig.xyz')).toBe('atwig.xyz')
    expect(rpIdFor('evilatwig.xyz')).toBe('evilatwig.xyz')
    expect(rpIdFor('localhost')).toBe('localhost')
  })
  it('パスキーを作れるのは emoji.atwig.xyz と localhost', () => {
    expect(passkeyHostAllowed('emoji.atwig.xyz')).toBe(true)
    expect(passkeyHostAllowed('localhost')).toBe(true)
    expect(passkeyHostAllowed('www.atwig.xyz')).toBe(false)
    expect(passkeyHostAllowed('emoji-xyz.vercel.app')).toBe(false)
  })
})
