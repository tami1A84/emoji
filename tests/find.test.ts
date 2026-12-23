// @vitest-environment happy-dom
// ほかの人の絵文字をさがして追加する（pattern.find）。
import { describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { naddrEncode, neventEncode, noteEncode, nprofileEncode, npubEncode } from 'nostr-tools/nip19'
import type { Event } from 'nostr-tools'

const sk = generateSecretKey()
const me = getPublicKey(sk)
const otherSk = generateSecretKey()
const other = getPublicKey(otherSk)
const relayEvents: Event[] = []

vi.mock('../src/lib/keys', () => ({
  sign: async (t: Parameters<typeof finalizeEvent>[0]) => finalizeEvent(t, sk),
  currentPubkey: () => me,
}))
vi.mock('../src/lib/relays', () => ({
  AGGREGATORS: ['wss://a'],
  FALLBACK: 'wss://f',
  relayList: () => ({ read: [], write: [] }),
  query: async (_r: string[], f: { kinds?: number[]; authors?: string[]; ids?: string[]; '#d'?: string[] }) =>
    relayEvents.filter(
      (e) =>
        (!f.kinds || f.kinds.includes(e.kind)) &&
        (!f.authors || f.authors.includes(e.pubkey)) &&
        (!f.ids || f.ids.includes(e.id)) &&
        (!f['#d'] || e.tags.some((t) => t[0] === 'd' && f['#d']!.includes(t[1]!))),
    ),
  publish: async (_r: string[], e: Event) => (relayEvents.push(e), ['wss://f']),
}))

const d = await import('../src/lib/discover')
const store = await import('../src/lib/store')
const { homeScreen } = await import('../src/ui/home')
const { EMOJI_LIST, EMOJI_SET, coordOf, listedEmojis, listedSets, withListedEmoji } = await import('../src/lib/nip30')

const set = (key: Uint8Array, dTag: string, at: number, emojis: [string, string][], title = dTag) =>
  finalizeEvent({ kind: EMOJI_SET, created_at: at, content: '', tags: [['d', dTag], ['title', title], ...emojis.map(([c, u]) => ['emoji', c, u])] }, key)

describe('貼り付けたリンク', () => {
  it('セット・投稿・人を取り出す', () => {
    const id = 'a'.repeat(64)
    expect(d.parseRef(naddrEncode({ kind: EMOJI_SET, pubkey: other, identifier: 'cats', relays: ['wss://r.test', 'http://bad'] }))).toEqual({
      type: 'set',
      pubkey: other,
      d: 'cats',
      relays: ['wss://r.test'],
    })
    expect(d.parseRef(`nostr:${neventEncode({ id })}`)).toEqual({ type: 'event', id, relays: [] })
    expect(d.parseRef(`https://njump.me/${noteEncode(id)}`)).toEqual({ type: 'event', id, relays: [] })
    expect(d.parseRef(npubEncode(other))).toEqual({ type: 'author', pubkey: other, relays: [] })
    expect(d.parseRef(nprofileEncode({ pubkey: other }))?.type).toBe('author')
  })
  it('絵文字のセットでない naddr や、形の合わないものは取らない', () => {
    expect(d.parseRef(naddrEncode({ kind: 30023, pubkey: other, identifier: 'x' }))).toBeNull()
    expect(d.parseRef('npub1qqqqqqq')).toBeNull()
    expect(d.parseRef('ねこ')).toBeNull()
  })
})

describe('読んだものの扱い', () => {
  it('セットは座標ごとに新しいものだけ、自分のものと空のものと署名の合わないものは除く', () => {
    const old = set(otherSk, 'cats', 1, [['a', 'https://x.test/a.png']])
    const fresh = set(otherSk, 'cats', 2, [['b', 'https://x.test/b.png']])
    const empty = set(otherSk, 'none', 3, [])
    const mine = set(sk, 'mine', 4, [['m', 'https://x.test/m.png']])
    const forged = { ...JSON.parse(JSON.stringify(set(otherSk, 'fake', 5, [['f', 'https://x.test/f.png']]))), sig: '0'.repeat(128) }
    const out = d.newestSets([old, fresh, empty, mine, forged], me)
    expect(out.map((s) => s.emojis[0]!.shortcode)).toEqual(['b'])
  })
  it('投稿の絵文字とフォローと名前', () => {
    const post = finalizeEvent({ kind: 1, created_at: 1, content: ':a: :b:', tags: [['emoji', 'a', 'https://x.test/a.png'], ['emoji', 'a', 'https://x.test/z.png'], ['emoji', 'b', 'http://x.test/b.png']] }, otherSk)
    expect(d.emojisOfPost(post)).toEqual([{ shortcode: 'a', url: 'https://x.test/a.png' }])
    const contacts = finalizeEvent({ kind: 3, created_at: 1, content: '', tags: [['p', other], ['p', 'nothex'], ['p', other]] }, sk)
    expect(d.followsOf(contacts)).toEqual([other])
    const prof = finalizeEvent({ kind: 0, created_at: 1, content: JSON.stringify({ name: 'ねこ\u202e\u0007' }), tags: [] }, otherSk)
    expect(d.displayName(prof)).toBe('ねこ')
  })
})

describe('リストに絵文字を直接入れる', () => {
  const e = { shortcode: 'neko', url: 'https://x.test/n.png' }
  it('足す・同じなら送らない・同じ名前で違う画像なら入れない', () => {
    const t = withListedEmoji(null, e)!
    expect(t.tags).toEqual([['emoji', 'neko', 'https://x.test/n.png']])
    const prev = finalizeEvent({ kind: EMOJI_LIST, created_at: 1, content: '', tags: [['a', 'x'], ['emoji', 'neko', 'https://x.test/n.png']] }, sk)
    expect(withListedEmoji(prev, e)).toBeNull()
    expect(() => withListedEmoji(prev, { ...e, url: 'https://x.test/other.png' })).toThrow('duplicate shortcode')
  })
})

describe('追加する', () => {
  it('フォローしている人のセットが並び、追加すると一覧に出て、スイッチで外せる', async () => {
    const cats = set(otherSk, 'cats', 10, [['nya', 'https://x.test/nya.png']], 'ねこ')
    relayEvents.push(finalizeEvent({ kind: 3, created_at: 1, content: '', tags: [['p', other]] }, sk), cats)
    store.start(me)
    await store.load()

    const found = await d.followedSets(me, [])
    expect(found.map((s) => s.title)).toEqual(['ねこ'])
    const s = found[0]!
    expect(store.isListed(s.coord)).toBe(false)

    await store.addSet(s)
    expect(listedSets(store.state.list).has(coordOf(EMOJI_SET, other, 'cats'))).toBe(true)
    expect(store.state.listed.map((x) => x.title)).toEqual(['ねこ'])
    const titles = [...homeScreen({ open: () => {}, make: () => {}, find: () => {}, menu: () => {} }).querySelectorAll('h2')].map((h) => h.textContent)
    expect(titles).toContain('ねこ')
    expect(store.isAdded(s.emojis[0]!)).toBe(true)

    await store.setListed(store.state.listed[0]!, false)
    expect(listedSets(store.state.list).has(s.coord)).toBe(false)
  })

  it('投稿の絵文字を1つ追加すると「登録した絵文字」に出て、同じ名前の別の画像は入らない', async () => {
    const post = finalizeEvent({ kind: 1, created_at: 1, content: ':wan:', tags: [['emoji', 'wan', 'https://x.test/wan.png']] }, otherSk)
    relayEvents.push(post)
    const found = await d.resolveRef(d.parseRef(neventEncode({ id: post.id }))!, [])
    expect(found.post).toEqual([{ shortcode: 'wan', url: 'https://x.test/wan.png' }])
    await store.addListedEmoji(found.post[0]!)
    expect(listedEmojis(store.state.list).map((x) => x.shortcode)).toContain('wan')
    expect(store.isAdded(found.post[0]!)).toBe(true)
    await expect(store.addListedEmoji({ shortcode: 'wan', url: 'https://x.test/other.png' })).rejects.toThrow('duplicate shortcode')
  })

  it('一覧の上に「さがす」がある', () => {
    let opened = 0
    const el = homeScreen({ open: () => {}, make: () => {}, find: () => opened++, menu: () => {} })
    el.querySelector<HTMLButtonElement>('button[aria-label="さがす"]')!.click()
    expect(opened).toBe(1)
  })
})
