// @vitest-environment happy-dom
// いまあるセットに絵文字を足す（オーナーの依頼、2026-12-24）。
import { describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import type { Event } from 'nostr-tools'

const sk = generateSecretKey()
const me = getPublicKey(sk)
const relayEvents: Event[] = []

vi.mock('../src/lib/keys', () => ({
  sign: async (t: Parameters<typeof finalizeEvent>[0]) => finalizeEvent(t, sk),
  currentPubkey: () => me,
}))
vi.mock('../src/lib/blossom', () => ({
  DEFAULT_SERVERS: ['https://b.test'],
  upload: async () => ({ url: 'https://b.test/new.png' }),
}))
vi.mock('../src/lib/relays', () => ({
  AGGREGATORS: ['wss://a'],
  FALLBACK: 'wss://f',
  relayList: () => ({ read: [], write: [] }),
  query: async (_r: string[], f: { kinds?: number[]; authors?: string[]; '#d'?: string[] }) =>
    relayEvents.filter(
      (e) =>
        (!f.kinds || f.kinds.includes(e.kind)) &&
        (!f.authors || f.authors.includes(e.pubkey)) &&
        (!f['#d'] || e.tags.some((t) => t[0] === 'd' && f['#d']!.includes(t[1]!))),
    ),
  publish: async (_r: string[], e: Event) => (relayEvents.push(e), ['wss://f']),
}))

const store = await import('../src/lib/store')
const { homeScreen } = await import('../src/ui/home')
const { APP_SET_D, EMOJI_LIST, EMOJI_SET, coordOf, listedSets } = await import('../src/lib/nip30')

describe('いまあるセットに足す', () => {
  it('選んだセットに入り、ほかのタグは残り、リアクションのリストは変えない', async () => {
    const cats = finalizeEvent(
      { kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', 'cats'], ['title', 'ねこ'], ['image', 'https://x.test/cover.png'], ['emoji', 'nya', 'https://x.test/nya.png']] },
      sk,
    )
    const app = finalizeEvent({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', APP_SET_D], ['emoji', 'a', 'https://x.test/a.png']] }, sk)
    const list = finalizeEvent({ kind: EMOJI_LIST, created_at: 1, content: '', tags: [['a', coordOf(EMOJI_SET, me, APP_SET_D)]] }, sk)
    relayEvents.push(cats, app, list)
    store.start(me)
    await store.load()

    expect(store.ownSets().map((s) => s.title)).toEqual(['自分の絵文字', 'ねこ'])
    expect(store.hasShortcode('nya', 'cats')).toBe(true)
    expect(store.hasShortcode('nya')).toBe(false)

    const listBefore = store.state.list!.id
    await store.addEmoji(new Uint8Array([1]), 'mew', undefined, 'cats')
    const set = store.state.sets.find((s) => s.d === 'cats')!
    expect(set.emojis.map((e) => e.shortcode)).toEqual(['nya', 'mew'])
    expect(set.event.tags).toContainEqual(['image', 'https://x.test/cover.png'])
    expect(set.title).toBe('ねこ')
    expect(store.state.list!.id).toBe(listBefore)
    expect(listedSets(store.state.list).has(set.coord)).toBe(false)
    // 「自分の絵文字」はそのまま
    expect(store.state.sets.find((s) => s.d === APP_SET_D)!.emojis.map((e) => e.shortcode)).toEqual(['a'])
  })

  it('自分のセットの最後に「追加」のますがあり、押すとそのセットでつくる画面を開く', () => {
    const opened: (string | undefined)[] = []
    const el = homeScreen({ open: () => {}, make: (d) => opened.push(d), find: () => {}, menu: () => {} })
    const adds = [...el.querySelectorAll<HTMLButtonElement>('.add-tile')]
    expect(adds.map((b) => b.getAttribute('aria-label'))).toEqual(['自分の絵文字に追加', 'ねこに追加'])
    adds[1]!.click()
    expect(opened).toEqual(['cats'])
  })
})
