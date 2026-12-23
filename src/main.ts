// 起動と画面。画面は一覧だけ（#/）。つくる・絵文字・確認はシート。

import './app.css'
import { backupCurrent, currentPubkey, signOut } from './lib/keys'
import { h, replaceChildren } from './lib/dom'
import { npub, shortNpub } from './lib/format'
import { followKeyboard } from './lib/keyboard'
import { forget, load, refreshIfStale, start, state, subscribe } from './lib/store'
import { confirmSheet, copyNear, errorSheet, homeScreenNotice, transition } from './ui/common'
import { openDetail } from './ui/detail'
import { homeScreen, makeDock } from './ui/home'
import { openFind } from './ui/find'
import { openMaker } from './ui/maker'
import { openMenu } from './ui/menu'
import { signinScreen } from './ui/signin'

const app = document.getElementById('app')!
let pendingRender = false

function render() {
  if (!state.me) return
  if (document.querySelector('dialog[open]')) return void (pendingRender = true)
  document.body.dataset.screen = 'home'
  const y = window.scrollY
  replaceChildren(
    app,
    homeScreen({ open: openDetail, make, find: openFind, menu }),
    homeScreenNotice(),
    makeDock(make),
  )
  window.scrollTo(0, y)
}

function make() {
  openMaker(() => transition(() => render()))
}

function menu(anchor: HTMLElement) {
  openMenu(anchor, [
    { label: 'Nostr IDをコピー', icon: 'copy', onSelect: () => void copyNear(anchor, npub(state.me!)) },
    { label: 'バックアップを保存', onSelect: () => void saveBackup(), separated: true },
    { label: 'サインアウト', onSelect: () => void onSignOut() },
  ])
}

async function saveBackup() {
  const info = backupCurrent()
  if (!info) return errorSheet('保存できませんでした。もう一度お試しください。')
  const name = `emoji-backup-${shortNpub(info.pubkey).replace('…', '-')}.json`
  const blob = new Blob([JSON.stringify(info, null, 2)], { type: 'application/json' })
  const file = new File([blob], name, { type: 'application/json' })
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] })
    else {
      const url = URL.createObjectURL(blob)
      h('a', { href: url, download: name }).click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  } catch (e) {
    if ((e as { name?: string })?.name !== 'AbortError') errorSheet('保存できませんでした。もう一度お試しください。')
  }
}

async function onSignOut() {
  if (!(await confirmSheet(null, 'サインアウト'))) return
  const me = state.me
  signOut()
  if (me) forget(me)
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

const me = currentPubkey()
if (me) begin(me)
else {
  replaceChildren(app, h('div'))
  signinScreen(begin)
}
