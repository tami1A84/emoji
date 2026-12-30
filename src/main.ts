// 起動と画面。画面は一覧だけ（#/）。つくる・絵文字・確認はシート。

import './app.css'
import './desktop.css'
import { backupCurrent, currentPubkey, signOut } from './lib/keys'
import { watchOtherTabs } from './lib/other-tab'
import { h, replaceChildren, saveFile } from './lib/dom'
import { npub, shortNpub } from './lib/format'
import type { Emoji } from './lib/nip30'
import { deskMode, onDeskChange } from './lib/desk'
import { followKeyboard } from './lib/keyboard'
import { startShortcuts } from './lib/shortcuts'
import { forget, load, refreshIfStale, start, state, subscribe } from './lib/store'
import { confirmSheet, copyNear, errorSheet, homeScreenNotice, transition } from './ui/common'
import { detailPane, openDetail, samePlace } from './ui/detail'
import { homeScreen, makeDock, type Place } from './ui/home'
import { sideNav } from './ui/side'
import { openFind } from './ui/find'
import { openMaker } from './ui/maker'
import { openMenu } from './ui/menu'
import { followSigner } from './ui/other-signin'
import { signinScreen } from './ui/signin'

const app = document.getElementById('app')!
let pendingRender = false

// パソコンでは、左にセットの名前、真ん中に絵文字、広いウインドウでは右に選んだ絵文字を並べる（foundation.desktop）
const side = sideNav((title) => {
  only = title
  filter()
  window.scrollTo(0, 0)
})
const detail = h('aside', { class: 'pane-detail', 'aria-label': '絵文字' })
/** 左で選んだセットの名前。null は「すべて」 */
let only: string | null = null
/** 右の列に出している絵文字 */
let picked: { place: Place; emoji: Emoji } | null = null

const sameEmoji = (a: Emoji, b: Emoji) => a.shortcode === b.shortcode && a.url === b.url
const isPicked = (place: Place, emoji: Emoji) =>
  !!picked && deskMode() === 'three' && samePlace(picked.place, place) && sameEmoji(picked.emoji, emoji)

function open(place: Place, emoji: Emoji, tile: HTMLElement) {
  if (deskMode() !== 'three') return openDetail(place, emoji)
  picked = { place, emoji }
  paintDetail()
  for (const t of app.querySelectorAll('.tile[aria-current]')) t.removeAttribute('aria-current')
  tile.setAttribute('aria-current', 'true')
}

function closeDetail() {
  picked = null
  paintDetail()
  app.querySelector('.tile[aria-current]')?.removeAttribute('aria-current')
}

function paintDetail() {
  replaceChildren(detail, picked ? detailPane(picked.place, picked.emoji, closeDetail) : h('p', { class: 'pane-empty' }, '絵文字が選択されていません'))
}

/** 左で選んだセットだけを見せて、左の印を合わせる。 */
function filter() {
  const sets = [...app.querySelectorAll<HTMLElement>('.home > .set')]
  const titles = sets.map((s) => s.getAttribute('aria-label') ?? '')
  if (only && !titles.includes(only)) only = null
  for (const [i, s] of sets.entries()) s.hidden = !!only && titles[i] !== only
  side.update(titles, only)
}

function arrange() {
  const root = document.documentElement
  const mode = state.me ? deskMode() : 'one'
  if (mode === 'one') {
    side.el.remove()
    detail.remove()
    delete root.dataset.desk
    return
  }
  root.dataset.desk = mode
  filter()
  if (!side.el.isConnected) app.before(side.el)
  if (mode === 'two') return detail.remove()
  // 届いた一覧から消えていたら、右も閉じる
  if (picked && !app.querySelector('.tile[aria-current]')) picked = null
  paintDetail()
  if (!detail.isConnected) app.after(detail)
}

function render() {
  if (!state.me) return
  if (document.querySelector('dialog[open]')) return void (pendingRender = true)
  document.body.dataset.screen = 'home'
  const y = window.scrollY
  replaceChildren(
    app,
    homeScreen({ open, isPicked, make, find: openFind, menu }),
    homeScreenNotice(),
    makeDock(() => make()),
  )
  arrange()
  window.scrollTo(0, y)
}

function make(d?: string) {
  openMaker(() => transition(() => render()), d)
}

function menu(anchor: HTMLElement) {
  openMenu(anchor, [
    { label: 'Nostr IDをコピー', icon: 'copy', onSelect: () => void copyNear(anchor, npub(state.me!)) },
    // 隠した入り口から入っているときは、この端末に鍵がない
    ...(backupCurrent() ? [{ label: 'バックアップを保存', onSelect: () => void saveBackup(), separated: true }] : []),
    { label: 'サインアウト', onSelect: () => void onSignOut() },
  ])
}

function saveBackup() {
  const info = backupCurrent()
  if (!info) return errorSheet('保存できませんでした。もう一度お試しください。')
  const name = `emoji-backup-${shortNpub(info.pubkey).replace('…', '-')}.json`
  const blob = new Blob([JSON.stringify(info, null, 2)], { type: 'application/json' })
  const file = new File([blob], name, { type: 'application/json' })
  try {
    saveFile(file)
  } catch {
    errorSheet('保存できませんでした。もう一度お試しください。')
  }
}

async function onSignOut() {
  if (!(await confirmSheet(null, 'サインアウト'))) return
  const me = state.me
  signOut()
  if (me) forget(me)
  picked = only = null
  arrange()
  location.hash = '#/'
  signinScreen(begin)
}

function begin(pubkey: string) {
  start(pubkey)
  render()
  void load()
}

document.addEventListener(
  'close',
  () => {
    if (!pendingRender) return
    pendingRender = false
    requestAnimationFrame(() => render())
  },
  true,
)

subscribe(() => render())

const wake = () => {
  if (document.visibilityState === 'visible') refreshIfStale()
}
document.addEventListener('visibilitychange', wake)
window.addEventListener('pageshow', wake)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('/sw.js')
}

followKeyboard()
followSigner()
watchOtherTabs(currentPubkey)

onDeskChange(() => state.me && render())
startShortcuts({
  back: () => detail.querySelector<HTMLElement>('.round'),
  search: () => app.querySelector<HTMLElement>('.topbar [aria-label="さがす"]'),
  create: () => app.querySelector<HTMLElement>('.make-button'),
})

const me = currentPubkey()
if (me) begin(me)
else {
  replaceChildren(app, h('div'))
  signinScreen(begin)
}
