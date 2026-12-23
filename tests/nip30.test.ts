import { describe, expect, it } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import {
  APP_SET_D,
  coordOf,
  EMOJI_LIST,
  EMOJI_SET,
  isShortcode,
  isValidEvent,
  listedSets,
  parseSet,
  serversOf,
  setsOf,
  toShortcode,
  withEmoji,
  withListedSet,
  withoutEmoji,
} from '../src/lib/nip30'

const sk = generateSecretKey()
const me = getPublicKey(sk)
const signed = (t: Parameters<typeof finalizeEvent>[0]) => finalizeEvent(t, sk)

describe('名前（shortcode）', () => {
  it('英数字・ハイフン・アンダースコアだけ', () => {
    expect(isShortcode('blob_cat-2')).toBe(true)
    expect(isShortcode('ねこ')).toBe(false)
    expect(isShortcode('a b')).toBe(false)
    expect(isShortcode('')).toBe(false)
    expect(isShortcode('x'.repeat(41))).toBe(false)
  })
  it('入力を名前の形に寄せる', () => {
    expect(toShortcode(' Happy Cat ')).toBe('Happy_Cat')
    expect(toShortcode('ｈｉ！')).toBe('hi')
    expect(toShortcode('ねこ')).toBe('')
  })
})

describe('セットの読み書き', () => {
  it('はじめてのセットは d と title を持つ', () => {
    const t = withEmoji(null, APP_SET_D, { shortcode: 'hi', url: 'https://x.test/a.png' }, 100)
    expect(t.kind).toBe(EMOJI_SET)
    expect(t.tags).toEqual([['d', APP_SET_D], ['title', '絵文字'], ['emoji', 'hi', 'https://x.test/a.png']])
  })
  it('知らないタグを残して足し、外す', () => {
    const prev = signed({ kind: EMOJI_SET, created_at: 100, content: '', tags: [['d', APP_SET_D], ['image', 'https://x.test/c.png'], ['emoji', 'a', 'https://x.test/a.png']] })
    const added = withEmoji(prev, APP_SET_D, { shortcode: 'b', url: 'https://x.test/b.png' }, 50)
    expect(added.created_at).toBe(101)
    expect(added.tags).toContainEqual(['image', 'https://x.test/c.png'])
    expect(added.tags.filter((t) => t[0] === 'emoji').map((t) => t[1])).toEqual(['a', 'b'])
    expect(() => withEmoji(prev, APP_SET_D, { shortcode: 'a', url: 'https://x.test/z.png' })).toThrow()
    const removed = withoutEmoji(signed(added), 'a', 200)
    expect(removed.tags.filter((t) => t[0] === 'emoji').map((t) => t[1])).toEqual(['b'])
    expect(removed.tags).toContainEqual(['image', 'https://x.test/c.png'])
  })
  it('https でない画像と、形の違う名前は読まない', () => {
    const e = signed({
      kind: EMOJI_SET,
      created_at: 1,
      content: '',
      tags: [['d', 'x'], ['emoji', 'ok', 'https://x.test/ok.png'], ['emoji', 'bad', 'http://x.test/b.png'], ['emoji', 'ね', 'https://x.test/n.png'], ['emoji', 'ok', 'https://x.test/dup.png']],
    })
    expect(parseSet(e)!.emojis).toEqual([{ shortcode: 'ok', url: 'https://x.test/ok.png' }])
  })
  it('自分のセットは d ごとに新しいものだけ。このアプリのセットが先', () => {
    const old = signed({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', APP_SET_D]] })
    const cur = signed({ kind: EMOJI_SET, created_at: 2, content: '', tags: [['d', APP_SET_D], ['emoji', 'a', 'https://x.test/a.png']] })
    const other = signed({ kind: EMOJI_SET, created_at: 5, content: '', tags: [['d', 'cats'], ['title', 'ねこ']] })
    const sets = setsOf([old, other, cur], me)
    expect(sets.map((s) => s.d)).toEqual([APP_SET_D, 'cats'])
    expect(sets[0]!.emojis.length).toBe(1)
    expect(sets[1]!.title).toBe('ねこ')
  })
  it('署名の合わないイベントは使わない', () => {
    const e = signed({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', 'x']] })
    expect(isValidEvent(e)).toBe(true)
    expect(isValidEvent({ ...e, tags: [['d', 'y']] })).toBe(false)
  })
})

describe('リアクションに出す（kind:10030）', () => {
  const coord = coordOf(EMOJI_SET, me, APP_SET_D)
  it('セットを入れ・外し、ほかのタグは残す', () => {
    const prev = signed({ kind: EMOJI_LIST, created_at: 10, content: '', tags: [['emoji', 'z', 'https://x.test/z.png'], ['a', `30030:${'0'.repeat(64)}:other`]] })
    const on = withListedSet(prev, coord, true, 20)
    expect(listedSets(signed(on)).has(coord)).toBe(true)
    expect(on.tags).toContainEqual(['emoji', 'z', 'https://x.test/z.png'])
    const off = withListedSet(signed(on), coord, false, 30)
    expect(listedSets(signed(off)).has(coord)).toBe(false)
    expect(off.tags.length).toBe(2)
  })
})

describe('画像の置き場所（kind:10063）', () => {
  it('https の server だけ、順番どおり', () => {
    const e = signed({ kind: 10063, created_at: 1, content: '', tags: [['server', 'https://a.test/'], ['server', 'http://b.test'], ['server', 'https://c.test']] })
    expect(serversOf(e)).toEqual(['https://a.test', 'https://c.test'])
    expect(serversOf(null)).toEqual([])
  })
})

describe('登録しているリアクション', () => {
  const other = generateSecretKey()
  const otherPk = getPublicKey(other)
  it('リストに直接入っている絵文字を読み、外せる', async () => {
    const { listedEmojis, withoutListedEmoji } = await import('../src/lib/nip30')
    const list = signed({ kind: EMOJI_LIST, created_at: 5, content: '', tags: [['emoji', 'a', 'https://x.test/a.png'], ['emoji', 'b', 'https://x.test/b.png'], ['a', 'keep']] })
    expect(listedEmojis(list).map((e) => e.shortcode)).toEqual(['a', 'b'])
    const t = withoutListedEmoji(list, 'a', 6)
    expect(t.tags).toEqual([['emoji', 'b', 'https://x.test/b.png'], ['a', 'keep']])
  })
  it('ほかの人のセットは、座標の作者と合うものだけ、リストの順で', async () => {
    const { setsByCoord } = await import('../src/lib/nip30')
    const theirs = finalizeEvent({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', 'cats'], ['emoji', 'nya', 'https://x.test/n.png']] }, other)
    const fake = signed({ kind: EMOJI_SET, created_at: 9, content: '', tags: [['d', 'cats'], ['emoji', 'evil', 'https://x.test/e.png']] })
    const mine = signed({ kind: EMOJI_SET, created_at: 1, content: '', tags: [['d', 'dogs']] })
    const coords = [coordOf(EMOJI_SET, otherPk, 'cats'), coordOf(EMOJI_SET, me, 'dogs')]
    const sets = setsByCoord([fake, mine, theirs], coords)
    expect(sets.map((s) => s.coord)).toEqual(coords)
    expect(sets[0]!.emojis.map((e) => e.shortcode)).toEqual(['nya'])
  })
})

describe('セットを切るとき', () => {
  it('同じ名前でリストに直接入っている絵文字も外す。入れるときは触らない', () => {
    const coord = coordOf(EMOJI_SET, me, APP_SET_D)
    const prev = signed({
      kind: EMOJI_LIST,
      created_at: 1,
      content: '',
      tags: [['a', coord], ['emoji', 'nullnull', 'https://x.test/n.png'], ['emoji', 'other', 'https://x.test/o.png']],
    })
    const off = withListedSet(prev, coord, false, 2, ['nullnull'])
    expect(off.tags).toEqual([['emoji', 'other', 'https://x.test/o.png']])
    const on = withListedSet(signed(off), coord, true, 3, ['other'])
    expect(on.tags).toEqual([['emoji', 'other', 'https://x.test/o.png'], ['a', coord]])
  })
})
