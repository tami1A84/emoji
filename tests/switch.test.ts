// @vitest-environment happy-dom
// 「リアクション」のスイッチ：押したら、届くまで押した側のまま（読み直しで一覧が描き直されても戻らない）。
import { describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import type { Event } from 'nostr-tools'

const sk = generateSecretKey()
const me = getPublicKey(sk)
const relayEvents: Event[] = []
let release: () => void = () => {}
const log: string[] = []

vi.mock('../src/lib/keys', () => ({
  sign: async (t: Parameters<typeof finalizeEvent>[0]) => (log.push('sign'), finalizeEvent(t, sk)),
  currentPubkey: () => me,
}))
vi.mock('../src/lib/relays', () => ({
  AGGREGATORS: ['wss://a'],
  FALLBACK: 'wss://f',
  relayList: () => ({ read: [], write: [] }),
  query: async () => (log.push('query'), [...relayEvents]),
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
    const draw = () => homeScreen({ open: () => {}, make: () => {}, find: () => {}, menu: () => {} }).querySelector<HTMLInputElement>('input[type=checkbox]')!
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

  it('押したらまず署名する（Face ID が押した操作から遅れて断られないように）。新しい版が届いていれば当て直す', async () => {
    const coord = coordOf(EMOJI_SET, me, APP_SET_D)
    const other = `${EMOJI_SET}:${'1'.repeat(64)}:x`
    // ほかの端末で、リストに別のセットが足されていた（手元より新しい）
    relayEvents.push(finalizeEvent({ kind: EMOJI_LIST, created_at: Math.floor(Date.now() / 1000) + 5, content: '', tags: [['a', other]] }, sk))
    log.length = 0
    // 手元ではオフ → オンにする
    const done = store.setListed(store.state.sets[0]!, true)
    await tick()
    await tick()
    release()
    await done
    expect(log[0]).toBe('sign')
    const list = store.state.list!
    expect(list.tags).toContainEqual(['a', other])
    expect(list.tags).toContainEqual(['a', coord])
  })

  it('セットが外れていても、セットの絵文字がリストに直接残っていればオンに見せ、切ると消える', async () => {
    const set = store.state.sets[0]!
    const coord = set.coord
    // セットの a はないが、同じ名前（a）の絵文字がリストに直接入っている
    relayEvents.push(finalizeEvent({ kind: EMOJI_LIST, created_at: Math.floor(Date.now() / 1000) + 20, content: '', tags: [['emoji', 'a', 'https://x.test/a.png']] }, sk))
    await store.load()
    expect(store.isListed(coord)).toBe(false)
    expect(store.isShown(set)).toBe(true)
    const done = store.setListed(set, false)
    await tick()
    await tick()
    release()
    await done
    expect(store.isShown(set)).toBe(false)
    expect(store.state.list!.tags.some((t) => t[0] === 'emoji' && t[1] === 'a')).toBe(false)
  })
})
