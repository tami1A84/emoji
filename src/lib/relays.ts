// リレーとの通信（flow.publish）。共通部品：nostr-tools の SimplePool（メッセージ・リレー・カレンダーと同じ）。
// 読むときは REQ と CLOSE だけ。署名して送るのは、人が押したときだけ。

import { SimplePool } from 'nostr-tools/pool'
import type { Event, Filter } from 'nostr-tools'
import { relayUrl } from './format'

/** プロフィールと関係リストを探すアグリゲーター（オーナーの指定、foundation.family）。 */
export const AGGREGATORS = [
  'wss://directory.yabu.me',
  'wss://yabu.me',
  'wss://purplepag.es',
  'wss://user.kindpag.es',
  'wss://indexer.coracle.social',
]
/** 取れないときの代わり。 */
export const FALLBACK = 'wss://yabu.me'

export const pool = new SimplePool({ enablePing: true, enableReconnect: true })

const uniq = (xs: string[]) => [...new Set(xs)]

export async function query(relays: string[], filter: Filter, maxWait = 5000): Promise<Event[]> {
  const targets = uniq(relays)
  if (!targets.length) return []
  try {
    return await pool.querySync(targets, filter, { maxWait })
  } catch {
    return []
  }
}

/** 送る。OK true を返したリレーの一覧。timeoutMs のあいだ返らなければ、そこまでの分。 */
export async function publish(relays: string[], event: Event, timeoutMs = 12000): Promise<string[]> {
  const targets = uniq(relays)
  if (!targets.length) return []
  const ok: string[] = []
  const ps = pool.publish(targets, event, { maxWait: timeoutMs })
  await Promise.race([
    Promise.allSettled(ps.map((p, i) => p.then(() => void ok.push(targets[i]!)))),
    new Promise((r) => setTimeout(r, timeoutMs)),
  ])
  return ok
}

/** kind:10002 の読み込み用・書き込み用。 */
export function relayList(e: Event | null): { read: string[]; write: string[] } {
  const read: string[] = []
  const write: string[] = []
  for (const t of e?.tags ?? []) {
    if (t[0] !== 'r') continue
    const url = relayUrl(t[1])
    if (!url) continue
    if (t[2] !== 'write') read.push(url)
    if (t[2] !== 'read') write.push(url)
  }
  return { read: uniq(read).slice(0, 10), write: uniq(write).slice(0, 10) }
}
