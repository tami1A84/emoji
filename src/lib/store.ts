// 状態：自分、関係リスト、自分の絵文字のセット、絵文字リスト（登録しているほかの人のセットと絵文字）、画像の置き場所。端末の保存は表示を速くするためだけ（platform.safari）。

import type { Event, EventTemplate } from 'nostr-tools'
import { DEFAULT_SERVERS, upload } from './blossom'
import { BLOCKS_KIND, BlockBook } from './blocks'
import { forgetFollowed } from './discover'
import { openOwn, sign } from './keys'
import {
  APP_SET_D,
  coordOf,
  EMOJI_LIST,
  EMOJI_SET,
  isValidEvent,
  listedEmojis,
  listedSets,
  newer,
  newestOf,
  parseCoord,
  serversOf,
  SERVER_LIST,
  setsByCoord,
  setsOf,
  withEmoji,
  withListedEmoji,
  withListedSet,
  withoutEmoji,
  withoutListedEmoji,
  type Emoji,
  type EmojiSet,
} from './nip30'
import { AGGREGATORS, FALLBACK, publish, query, relayList } from './relays'

export interface State {
  me: string | null
  read: string[]
  write: string[]
  sets: EmojiSet[]
  /** 絵文字リストに入っている、ほかの人のセット（リストの順） */
  listed: EmojiSet[]
  /** 絵文字リストに直接入っている絵文字 */
  listEmojis: Emoji[]
  list: Event | null
  servers: string[]
  loaded: boolean
}

export const state: State = { me: null, read: [], write: [], sets: [], listed: [], listEmojis: [], list: null, servers: [], loaded: false }

const listeners = new Set<() => void>()
export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
let queued = false
function emit() {
  if (queued) return
  queued = true
  queueMicrotask(() => {
    queued = false
    for (const fn of listeners) fn()
  })
}

const uniq = (xs: string[]) => [...new Set(xs)]
export const readRelays = () => uniq([...state.write, ...state.read, FALLBACK]).slice(0, 12)
export const writeRelays = () => uniq([...state.write, FALLBACK]).slice(0, 10)

// ── ブロックした人（@twig のアプリで共通の一覧。読むだけ） ──────────
// 人が出るのは「さがす」だけなので、開くのもそこを押したときだけ
const blocks = new BlockBook('emoji', (payload) => openOwn(payload), emit, false)
export const isBlocked = (pubkey: string) => blocks.has(pubkey)
let askedFor = ''

/** 「さがす」を押した処理の中で呼ぶ。一覧が変わっていれば、1回だけ Face ID を出して開く。 */
export function openBlocks() {
  if (!blocks.locked || askedFor === blocks.list.sealed) return
  askedFor = blocks.list.sealed
  void blocks.open().catch(() => {})
}

// ── 端末の保存（鍵ごと） ─────────────────────
const CACHE = (pk: string) => `emoji:cache:${pk}`
let raw: Event[] = []
/** ほかの人のセット。自分のものとは分けて持つ */
let others: Event[] = []

function saveCache() {
  if (!state.me) return
  try {
    localStorage.setItem(CACHE(state.me), JSON.stringify([...raw, ...others].slice(-300)))
  } catch {
    /* いっぱいなら保存しない（表示は読み直せる） */
  }
}

function loadCache(pk: string): Event[] {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE(pk)) ?? '[]')
    return Array.isArray(v) ? v.filter(isValidEvent) : []
  } catch {
    return []
  }
}

export function forget(pk: string) {
  forgetFollowed(pk)
  blocks.forget(pk)
  askedFor = ''
  try {
    localStorage.removeItem(CACHE(pk))
  } catch {
    /* 消せなくても次のサインインで上書きする */
  }
  Object.assign(state, { me: null, read: [], write: [], sets: [], listed: [], listEmojis: [], list: null, servers: [], loaded: false })
  raw = []
  others = []
}

const KINDS = [EMOJI_SET, EMOJI_LIST, SERVER_LIST, 10002]

function absorb(events: Event[]) {
  const me = state.me
  if (!me) return
  const seen = new Set([...raw, ...others].map((e) => e.id))
  for (const e of events) {
    if (seen.has(e.id) || !KINDS.includes(e.kind)) continue
    if (e.pubkey !== me && e.kind !== EMOJI_SET) continue
    if (!isValidEvent(e)) continue
    seen.add(e.id)
    ;(e.pubkey === me ? raw : others).push(e)
  }
  // 置き換えられるものは、いちばん新しい版だけを残す
  const sets = setsOf(raw, me)
  const list = newestOf(raw, me, EMOJI_LIST)
  const servers = newestOf(raw, me, SERVER_LIST)
  const relays = newestOf(raw, me, 10002)
  raw = [...sets.map((s) => s.event), list, servers, relays].filter((e): e is Event => !!e)
  // リストに入っているほかの人のセット。一度読んだものは、リストから外しても画面にいる間は残す（戻せるように）
  const coords = [...listedSets(list)].filter((c) => parseCoord(c)?.pubkey !== me)
  const known = new Set(state.listed.map((s) => s.coord))
  const listed = setsByCoord(others, [...coords, ...[...known].filter((c) => !coords.includes(c))])
  others = listed.map((s) => s.event)
  state.sets = sets
  state.listed = listed
  state.listEmojis = listedEmojis(list)
  state.list = list
  state.servers = serversOf(servers)
  if (relays) Object.assign(state, relayList(relays))
  emit()
}

// ── 読む ─────────────────────────────
let lastLoad = 0

export function start(pk: string) {
  state.me = pk
  blocks.start(pk)
  raw = []
  others = []
  state.listed = []
  absorb(loadCache(pk))
}

export async function load() {
  const me = state.me
  if (!me) return
  lastLoad = Date.now()
  absorb(await query(AGGREGATORS, { kinds: [10002], authors: [me] }, 4000))
  if (state.me !== me) return
  const [mine, blocked] = await Promise.all([
    query(readRelays(), { kinds: [EMOJI_SET, EMOJI_LIST, SERVER_LIST], authors: [me], limit: 200 }, 6000),
    query(readRelays(), { kinds: [BLOCKS_KIND], authors: [me] }, 5000),
  ])
  if (state.me !== me) return
  absorb(mine)
  blocks.take(blocked.filter(isValidEvent))
  await loadListed()
  if (state.me !== me) return
  state.loaded = true
  saveCache()
  emit()
}

/** 絵文字リストに入っているほかの人のセットを、作者ごとにまとめて読む。 */
async function loadListed() {
  const me = state.me!
  const byAuthor = new Map<string, string[]>()
  for (const c of [...listedSets(state.list)].slice(0, 100)) {
    const p = parseCoord(c)
    if (!p || p.pubkey === me) continue
    byAuthor.set(p.pubkey, [...(byAuthor.get(p.pubkey) ?? []), p.d])
  }
  if (!byAuthor.size) return
  const relays = uniq([...readRelays(), ...AGGREGATORS.slice(0, 2)])
  const got = await Promise.all([...byAuthor].map(([author, ds]) => query(relays, { kinds: [EMOJI_SET], authors: [author], '#d': ds }, 5000)))
  absorb(got.flat())
}

/** 1分たって戻ってきたら読み直す。 */
export function refreshIfStale() {
  if (state.me && Date.now() - lastLoad > 60_000) void load()
}

// ── 並べる ─────────────────────────────

export const appSetCoord = () => (state.me ? coordOf(EMOJI_SET, state.me, APP_SET_D) : '')

/** 切り替えている途中のスイッチ（座標 → 押した側）。届くまでは押した側で見せる。 */
const switching = new Map<string, boolean>()

/** リアクションに出ているか（kind:10030 にセットが入っているか）。切り替えの途中は押した側。 */
export function isListed(coord: string): boolean {
  return switching.get(coord) ?? listedSets(state.list).has(coord)
}

/**
 * スイッチに見せる状態：セットがリストに入っているか、セットの絵文字がリストに直接入っているか。
 * どちらかがあれば、ほかのアプリのリアクションの候補に出ているので、オンに見せる（切れば両方外れる）。
 */
export function isShown(set: EmojiSet): boolean {
  const pending = switching.get(set.coord)
  if (pending !== undefined) return pending
  if (listedSets(state.list).has(set.coord)) return true
  const names = new Set(set.emojis.map((e) => e.shortcode))
  return listedEmojis(state.list).some((e) => names.has(e.shortcode))
}

export function isSwitching(coord: string): boolean {
  return switching.has(coord)
}

/** もう入っている絵文字か（自分のセット、リアクションに出ているセット、リストに直接入っているもの。名前と画像が同じもの）。 */
export function isAdded(emoji: Emoji): boolean {
  const same = (e: Emoji) => e.shortcode === emoji.shortcode && e.url === emoji.url
  if (state.listEmojis.some(same) || state.sets.some((s) => s.emojis.some(same))) return true
  const on = listedSets(state.list)
  return state.listed.some((s) => on.has(s.coord) && s.emojis.some(same))
}

export function allEmojis(): Emoji[] {
  return state.sets.flatMap((s) => s.emojis)
}

export function hasShortcode(code: string, d = APP_SET_D): boolean {
  return !!state.sets.find((s) => s.d === d)?.emojis.some((e) => e.shortcode === code)
}

// ── 書く（人が押したときだけ） ──────────────────

async function signAndSend(template: EventTemplate): Promise<Event> {
  const ev = await sign(template)
  const ok = await publish(writeRelays(), ev)
  if (!ok.length) throw new Error('not delivered')
  absorb([ev])
  saveCache()
  return ev
}

/** 書く直前に、最新の版を読み直す（foundation.family）。 */
async function latest(filter: { kinds: number[]; '#d'?: string[] }): Promise<Event | null> {
  const me = state.me!
  absorb(await query(readRelays(), { ...filter, authors: [me] }, 4000))
  const kind = filter.kinds[0]!
  if (kind === EMOJI_SET) return state.sets.find((s) => s.d === filter['#d']?.[0])?.event ?? null
  return newestOf(raw, me, kind)
}

type Filter = { kinds: number[]; '#d'?: string[] }

/**
 * 押した操作のすぐあとに署名して送る。Face ID（パスキー）は、押した操作から時間がたつと Safari に断られるので、
 * 最新の読み直し（リレーの返事を数秒待つ）より先に、手元の版で署名する。読み直して手元より新しい版があれば、
 * その版に当て直してもう一度署名する（鍵は60秒覚えているので、Face ID は出ない）。build が null を返したら送らない。
 */
async function signThenSend(filter: Filter, base: Event | null, build: (prev: Event | null) => EventTemplate | null): Promise<Event | null> {
  const first = build(base)
  if (!first) return null
  let ev = await sign(first)
  const fresh = await latest(filter)
  if (fresh && fresh.id !== base?.id && (!base || newer(fresh, base))) {
    const again = build(fresh)
    if (!again) return null
    ev = await sign(again)
  }
  const ok = await publish(writeRelays(), ev)
  if (!ok.length) throw new Error('not delivered')
  absorb([ev])
  saveCache()
  return ev
}

export type AddStep = 'upload' | 'save'

/**
 * 絵文字を追加する：画像を送り、選んだ自分のセット（初めは「自分の絵文字」）に足す。
 * 「自分の絵文字」のときだけ、リアクションに出ていなければ出す（ほかのセットはスイッチのまま）。
 */
export async function addEmoji(png: Uint8Array, shortcode: string, onStep?: (s: AddStep) => void, d = APP_SET_D): Promise<Emoji> {
  if (!state.me) throw new Error('no key')
  onStep?.('upload')
  const servers = uniq([...state.servers, ...DEFAULT_SERVERS])
  const { url } = await upload(png, 'image/png', servers, sign)
  onStep?.('save')
  // 読み直して取れなくても、手元にあるセットに当てる（ほかのタグを落とさないように）
  const prev = (await latest({ kinds: [EMOJI_SET], '#d': [d] })) ?? state.sets.find((s) => s.d === d)?.event ?? null
  if (!prev && d !== APP_SET_D) throw new Error('no set')
  const emoji = { shortcode, url }
  await signAndSend(withEmoji(prev, d, emoji))
  if (d !== APP_SET_D) return emoji
  const coord = appSetCoord()
  if (!isListed(coord)) {
    try {
      const list = await latest({ kinds: [EMOJI_LIST] })
      if (!listedSets(list).has(coord)) await signAndSend(withListedSet(list, coord, true))
    } catch {
      /* セットには入っている。リアクションの切り替えは、あとから押せる */
    }
  }
  return emoji
}

/** 絵文字を足せる自分のセット（「自分の絵文字」を先に）。まだ「自分の絵文字」がなければ、それも選べる。 */
export function ownSets(): { d: string; title: string }[] {
  const out = state.sets.map((s) => ({ d: s.d, title: s.d === APP_SET_D ? '自分の絵文字' : s.title }))
  if (!out.some((s) => s.d === APP_SET_D)) out.unshift({ d: APP_SET_D, title: '自分の絵文字' })
  return out
}

export async function removeEmoji(set: EmojiSet, shortcode: string) {
  const base = state.sets.find((s) => s.d === set.d)?.event ?? set.event
  await signThenSend({ kinds: [EMOJI_SET], '#d': [set.d] }, base, (prev) => withoutEmoji(prev ?? base, shortcode))
}

/** 絵文字リストに直接入っている絵文字を外す。 */
export async function removeListedEmoji(shortcode: string) {
  const base = state.list
  if (!base) throw new Error('no list')
  await signThenSend({ kinds: [EMOJI_LIST] }, base, (prev) => withoutListedEmoji(prev ?? base, shortcode))
}

/**
 * 「リアクション」のスイッチ。押したらすぐ署名し、最新のリストに当て直して送る（signThenSend）。
 * 読み直しで一覧が描き直されても、スイッチは押した側のまま。届いたら、届いたリストで見せる。届かなければ元に戻る。
 */
export async function setListed(set: EmojiSet, on: boolean) {
  if (switching.has(set.coord)) return
  switching.set(set.coord, on)
  emit()
  try {
    // 切るときは、同じ名前でリストに直接入っている絵文字も外す（両方に入っていると、ほかのアプリの候補に残るため）
    const names = new Set(set.emojis.map((e) => e.shortcode))
    const copies = (prev: Event | null) => listedEmojis(prev).some((e) => names.has(e.shortcode))
    await signThenSend({ kinds: [EMOJI_LIST] }, state.list, (prev) =>
      listedSets(prev).has(set.coord) === on && (on || !copies(prev)) ? null : withListedSet(prev, set.coord, on, undefined, names),
    )
  } finally {
    switching.delete(set.coord)
    emit()
  }
}

/**
 * ほかの人のセットを追加する：リストに入れ（リアクションのスイッチと同じ流れ）、一覧に並べる。
 * 切るときは一覧のスイッチで外す（PR #5, #6 の動きのまま）。
 */
export async function addSet(set: EmojiSet) {
  await setListed(set, true)
  absorb([set.event])
  saveCache()
}

/** 絵文字を1つ、リストに直接入れる。同じ名前で画像が違うものがあれば 'duplicate shortcode'。 */
export async function addListedEmoji(emoji: Emoji) {
  await signThenSend({ kinds: [EMOJI_LIST] }, state.list, (prev) => withListedEmoji(prev, emoji))
}
