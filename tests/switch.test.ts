// @vitest-environment happy-dom
// 「リアクション」のスイッチ：押したら、届くまで押した側のまま（読み直しで一覧が描き直されても戻らない）。
import { describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import type { Event } from 'nostr-tools'

const sk = generateSecretKey()
const me = getPublicKey(sk)
const relayEvents: Event[] = []
let release: () => void = () => {}

vi.mock('../src/lib/keys', () => ({
  sign: async (t: Parameters<typeof finalizeEvent>[0]) => finalizeEvent(t, sk),
  currentPubkey: () => me,
}))
vi.mock('../src/lib/relays', () => ({
  AGGREGATORS: ['wss://a'],
  FALLBACK: 'wss://f',
  relayList: () => ({ read: [], write: [] }),
  query: async () => [...relayEvents],
  // 届くのを、テストが release() を呼ぶまで待たせる
  publish: (_r: string[], e: Event) =>
    new Promise<string[]>((r) => {
      release = () => {
        relayEvents.push(e)
        r(['wss://f'])
      }
    }),
}))

const store = await import('../src/lib/store')
const { homeScreen } = await import('../src/ui/home')
const { APP_SET_D, EMOJI_LIST, EMOJI_SET, coordOf } = await import('../src/lib/nip30')

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('リアクションのスイッチ', () => {
  it('オフにしたら、読み直しのあとも届くまでオフで、届いたらリストから外れている', async () => {
    const coord = coordOf(EMOJI_SET, me, APP_SET_D)
    relayEvents.push(
      finalizeEvent({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', APP_SET_D], ['emoji', 'a', 'https://x.test/a.png']] }, sk),
      finalizeEvent({ kind: EMOJI_LIST, created_at: 1, content: '', tags: [['a', coord]] }, sk),
    )
    store.start(me)
    await store.load()
    const draw = () => homeScreen({ open: () => {}, make: () => {}, menu: () => {} }).querySelector<HTMLInputElement>('input[type=checkbox]')!
    expect(draw().checked).toBe(true)

    const done = store.setListed(store.state.sets[0]!, false)
    await tick()
    await tick()
    // 読み直しのあとに描き直しても、押した側（オフ）
    expect(draw().checked).toBe(false)
    expect(draw().disabled).toBe(true)
    release()
    await done
    expect(draw().checked).toBe(false)
    expect(draw().disabled).toBe(false)
    expect(store.isListed(coord)).toBe(false)
  })
})
