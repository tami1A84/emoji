// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'

vi.mock('nosskey-sdk', () => ({ NosskeyManager: class { getCurrentKeyInfo() { return null } } }))

const { homeScreen } = await import('../src/ui/home')
const { state } = await import('../src/lib/store')
const { parseSet, APP_SET_D, EMOJI_SET } = await import('../src/lib/nip30')
const { openDetail } = await import('../src/ui/detail')

const sk = generateSecretKey()
const me = getPublicKey(sk)

describe('一覧', () => {
  beforeEach(() => {
    state.me = me
    state.sets = []
    state.listed = []
    state.listEmojis = []
  })
  it('空のときは見出しだけ', () => {
    const el = homeScreen({ open: () => {}, make: () => {}, find: () => {}, menu: () => {} })
    expect(el.querySelector('.large-title')!.textContent).toBe('絵文字')
    expect(el.querySelectorAll('.set').length).toBe(0)
  })
  it('自分の絵文字を、台と名前で並べる', () => {
    const e = finalizeEvent({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', APP_SET_D], ['emoji', 'hi', 'https://x.test/hi.png']] }, sk)
    state.sets = [parseSet(e)!]
    const opened: string[] = []
    const el = homeScreen({ open: (_s, em) => opened.push(em.shortcode), make: () => {}, find: () => {}, menu: () => {} })
    expect(el.querySelector('.set-head h2')!.textContent).toBe('自分の絵文字')
    expect(el.querySelector('.tile-name')!.textContent).toBe('hi')
    expect(el.querySelector('.stage img')!.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(el.querySelector('input[type=checkbox]')!.hasAttribute('switch')).toBe(true)
    ;(el.querySelector('.tile') as HTMLButtonElement).click()
    expect(opened).toEqual(['hi'])
  })
  it('登録しているほかの人のセットと、リストの絵文字も並べる', () => {
    const other = generateSecretKey()
    const theirs = finalizeEvent({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', 'cats'], ['title', 'ねこ'], ['emoji', 'nya', 'https://x.test/n.png']] }, other)
    state.listed = [parseSet(theirs)!]
    state.listEmojis = [{ shortcode: 'wave', url: 'https://x.test/w.png' }]
    const places: string[] = []
    const el = homeScreen({ open: (p) => places.push(p.kind), make: () => {}, find: () => {}, menu: () => {} })
    expect([...el.querySelectorAll('.set-head h2')].map((x) => x.textContent)).toEqual(['ねこ', '登録した絵文字'])
    expect(el.querySelectorAll('.set')[1]!.querySelector('input')).toBeNull()
    for (const t of el.querySelectorAll<HTMLButtonElement>('.tile')) t.click()
    expect(places).toEqual(['listed', 'list'])
  })
  it('ほかの人のセットの絵文字は、消すボタンを出さない', () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
    const other = generateSecretKey()
    const set = parseSet(finalizeEvent({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', 'cats'], ['emoji', 'nya', 'https://x.test/n.png']] }, other))!
    openDetail({ kind: 'listed', set }, set.emojis[0]!)
    expect(document.querySelector('dialog .destructive')).toBeNull()
    document.querySelector('dialog')!.remove()
    openDetail({ kind: 'list' }, { shortcode: 'wave', url: 'https://x.test/w.png' })
    expect(document.querySelector('dialog .destructive')!.textContent).toBe('リストから外す')
  })
})
