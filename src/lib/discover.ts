// ほかの人の絵文字をさがす（pattern.find）。フォローしている人のセットと、貼り付けたリンクの先を読む。
// 読むだけ。受け取ったものは確かめてから使い、文字は文字として見せる（checks/untrusted-content）。

import type { Event } from 'nostr-tools'
import { decode } from 'nostr-tools/nip19'
import { EMOJI_SET, emojiOf, isValidEvent, newer, parseSet, type Emoji, type EmojiSet } from './nip30'
import { AGGREGATORS, query } from './relays'

const HEX64 = /^[0-9a-f]{64}$/

export type Ref =
  | { type: 'set'; pubkey: string; d: string; relays: string[] }
  | { type: 'event'; id: string; relays: string[] }
  | { type: 'author'; pubkey: string; relays: string[] }

const BECH32 = /\b(?:nostr:)?((?:naddr|nevent|note|npub|nprofile)1[02-9ac-hj-np-z]{6,})\b/i

/** 貼り付けた文字から、セット・投稿・人のどれかを取り出す（nostr: のリンクや、njump などの URL の中でも）。 */
export function parseRef(text: string): Ref | null {
  const m = BECH32.exec(text.trim())
  if (!m) return null
  const relays = (xs: unknown) => (Array.isArray(xs) ? xs.filter((r): r is string => typeof r === 'string' && /^wss:\/\//.test(r)).slice(0, 4) : [])
  try {
    const r = decode(m[1]!.toLowerCase() as `npub1${string}`) as { type: string; data: unknown }
    if (r.type === 'naddr') {
      const a = r.data as { kind: number; pubkey: string; identifier: string; relays?: string[] }
      if (a.kind !== EMOJI_SET || !HEX64.test(a.pubkey)) return null
      return { type: 'set', pubkey: a.pubkey, d: a.identifier, relays: relays(a.relays) }
    }
    if (r.type === 'nevent') {
      const e = r.data as { id: string; relays?: string[] }
      return HEX64.test(e.id) ? { type: 'event', id: e.id, relays: relays(e.relays) } : null
    }
    if (r.type === 'note') return typeof r.data === 'string' && HEX64.test(r.data) ? { type: 'event', id: r.data, relays: [] } : null
    if (r.type === 'npub') return typeof r.data === 'string' && HEX64.test(r.data) ? { type: 'author', pubkey: r.data, relays: [] } : null
    if (r.type === 'nprofile') {
      const p = r.data as { pubkey: string; relays?: string[] }
      return HEX64.test(p.pubkey) ? { type: 'author', pubkey: p.pubkey, relays: relays(p.relays) } : null
    }
  } catch {
    /* 形の合わないものは、なかったことにする */
  }
  return null
}

/** セットを座標ごとにいちばん新しいものにして、絵文字のあるものだけを新しい順に。 */
export function newestSets(events: Event[], exclude: string | null = null, max = 60): EmojiSet[] {
  const best = new Map<string, Event>()
  for (const e of events) {
    if (e.kind !== EMOJI_SET || e.pubkey === exclude || !isValidEvent(e)) continue
    const s = parseSet(e)
    if (!s) continue
    const prev = best.get(s.coord)
    if (!prev || newer(e, prev)) best.set(s.coord, e)
  }
  return [...best.values()]
    .map(parseSet)
    .filter((s): s is EmojiSet => !!s && s.emojis.length > 0)
    .sort((a, b) => b.event.created_at - a.event.created_at)
    .slice(0, max)
}

/** 投稿に使われている絵文字（同じ名前は最初のもの）。 */
export function emojisOfPost(e: Event): Emoji[] {
  const seen = new Set<string>()
  const out: Emoji[] = []
  for (const t of e.tags) {
    const em = emojiOf(t)
    if (em && !seen.has(em.shortcode)) (seen.add(em.shortcode), out.push(em))
  }
  return out
}

/** 関係リスト（kind:3）からフォローしている人。 */
export function followsOf(e: Event | null): string[] {
  const out = new Set<string>()
  for (const t of e?.tags ?? []) if (t[0] === 'p' && t[1] && HEX64.test(t[1])) out.add(t[1])
  return [...out].slice(0, 1000)
}

/** プロフィール（kind:0）の表示名。文字として見せる。制御文字は落とし、長さを切る。 */
export function displayName(e: Event): string | null {
  try {
    const o = JSON.parse(e.content) as Record<string, unknown>
    const v = [o.display_name, o.displayName, o.name].find((x) => typeof x === 'string' && x.trim())
    if (typeof v !== 'string') return null
    return v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 40) || null
  } catch {
    return null
  }
}

const uniq = (xs: string[]) => [...new Set(xs)]
const chunks = <T>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))

export interface Found {
  sets: EmojiSet[]
  /** 投稿に使われている絵文字 */
  post: Emoji[]
}

/** フォローしている人のセット。 */
export async function followedSets(me: string, relays: string[]): Promise<EmojiSet[]> {
  const where = uniq([...relays, ...AGGREGATORS.slice(0, 3)])
  const lists = (await query(where, { kinds: [3], authors: [me] }, 5000)).filter((e) => e.pubkey === me && isValidEvent(e))
  const list = lists.reduce<Event | null>((a, e) => (!a || newer(e, a) ? e : a), null)
  const follows = followsOf(list)
  if (!follows.length) return []
  const got = await Promise.all(chunks(follows, 150).map((authors) => query(uniq([...relays, ...AGGREGATORS.slice(0, 2)]), { kinds: [EMOJI_SET], authors, limit: 300 }, 6000)))
  return newestSets(got.flat().filter((e) => follows.includes(e.pubkey)), me)
}

// ── 前回のフォローしている人のセット ──
// さがすシートを開いたらすぐ出して、裏で読み直す。表示を速くするためだけで、書き込みの元にしない。鍵ごと。サインアウトで消す。

const SAVED = (me: string) => `emoji:found:${me}`
const MAX_SAVED = 500_000

export function savedFollowed(me: string): { sets: EmojiSet[]; names: Map<string, string> } {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED(me)) ?? 'null') as { events?: unknown; names?: unknown } | null
    const events = Array.isArray(v?.events) ? (v.events as Event[]) : []
    const names = Array.isArray(v?.names) ? (v.names as unknown[]) : []
    const pairs = names.filter((x): x is [string, string] => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string')
    return { sets: newestSets(events, me), names: new Map(pairs) }
  } catch {
    return { sets: [], names: new Map() }
  }
}

export function saveFollowed(me: string, sets: EmojiSet[], names: Map<string, string>) {
  const events: Event[] = []
  let size = 0
  for (const s of sets) {
    size += JSON.stringify(s.event).length
    if (size > MAX_SAVED) break
    events.push(s.event)
  }
  try {
    localStorage.setItem(SAVED(me), JSON.stringify({ events, names: [...names] }))
  } catch {
    /* いっぱいなら保存しない（次に読み直す） */
  }
}

export function forgetFollowed(me: string) {
  try {
    localStorage.removeItem(SAVED(me))
  } catch {
    /* 消せなくても、次に読み直して上書きする */
  }
}

/** 貼り付けたリンクの先。 */
export async function resolveRef(ref: Ref, relays: string[]): Promise<Found> {
  const where = uniq([...ref.relays, ...relays, ...AGGREGATORS.slice(0, 2)])
  if (ref.type === 'set') {
    const got = await query(where, { kinds: [EMOJI_SET], authors: [ref.pubkey], '#d': [ref.d] }, 5000)
    return { sets: newestSets(got.filter((e) => e.pubkey === ref.pubkey), null), post: [] }
  }
  if (ref.type === 'author') {
    const got = await query(where, { kinds: [EMOJI_SET], authors: [ref.pubkey], limit: 100 }, 5000)
    return { sets: newestSets(got.filter((e) => e.pubkey === ref.pubkey), null), post: [] }
  }
  const got = (await query(where, { ids: [ref.id] }, 5000)).find((e) => e.id === ref.id && isValidEvent(e))
  if (!got) return { sets: [], post: [] }
  if (got.kind === EMOJI_SET) return { sets: newestSets([got], null), post: [] }
  return { sets: [], post: emojisOfPost(got) }
}

/** 作者の名前（読めたものだけ）。 */
export async function namesOf(pubkeys: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const want = uniq(pubkeys).slice(0, 100)
  if (!want.length) return out
  const got = await query(AGGREGATORS.slice(0, 3), { kinds: [0], authors: want }, 4000)
  const best = new Map<string, Event>()
  for (const e of got) {
    if (e.kind !== 0 || !want.includes(e.pubkey) || !isValidEvent(e)) continue
    const prev = best.get(e.pubkey)
    if (!prev || newer(e, prev)) best.set(e.pubkey, e)
  }
  for (const [pk, e] of best) {
    const n = displayName(e)
    if (n) out.set(pk, n)
  }
  return out
}
