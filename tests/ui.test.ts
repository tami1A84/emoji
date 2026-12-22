// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'

vi.mock('nosskey-sdk', () => ({ NosskeyManager: class { getCurrentKeyInfo() { return null } } }))

const { homeScreen } = await import('../src/ui/home')
const { state } = await import('../src/lib/store')
const { parseSet, APP_SET_D, EMOJI_SET } = await import('../src/lib/nip30')

const sk = generateSecretKey()
const me = getPublicKey(sk)

describe('一覧', () => {
  beforeEach(() => {
    state.me = me
    state.sets = []
  })
  it('空のときは見出しだけ', () => {
    const el = homeScreen({ open: () => {}, make: () => {}, menu: () => {} })
    expect(el.querySelector('.large-title')!.textContent).toBe('絵文字')
    expect(el.querySelectorAll('.set').length).toBe(0)
  })
  it('自分の絵文字を、台と名前で並べる', () => {
    const e = finalizeEvent({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', APP_SET_D], ['emoji', 'hi', 'https://x.test/hi.png']] }, sk)
    state.sets = [parseSet(e)!]
    const opened: string[] = []
    const el = homeScreen({ open: (_s, em) => opened.push(em.shortcode), make: () => {}, menu: () => {} })
    expect(el.querySelector('.set-head h2')!.textContent).toBe('自分の絵文字')
    expect(el.querySelector('.tile-name')!.textContent).toBe('hi')
    expect(el.querySelector('.stage img')!.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(el.querySelector('input[type=checkbox]')!.hasAttribute('switch')).toBe(true)
    ;(el.querySelector('.tile') as HTMLButtonElement).click()
    expect(opened).toEqual(['hi'])
  })
})
